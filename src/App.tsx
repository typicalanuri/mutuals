import { useCallback, useEffect, useMemo, useState } from 'react';
import * as db from './lib/db';
import { buildOverview } from './lib/history';
import type { ParsedExport } from './lib/parse';
import { answer, dropWaiting, goBack, isFinished, prune, startSession } from './lib/session';
import type { AppData } from './lib/types';
import { ConfirmScreen } from './screens/ConfirmScreen';
import { GuidedScreen } from './screens/GuidedScreen';
import { ImportScreen } from './screens/ImportScreen';
import { ListsScreen, type Tab } from './screens/ListsScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { Button } from './ui/components';

type Route = 'lists' | 'import' | 'confirm' | 'unfollow' | 'settings';

const readRoute = (): Route => {
  const hash = location.hash.slice(1);
  return hash === 'import' || hash === 'confirm' || hash === 'unfollow' || hash === 'settings' ? hash : 'lists';
};

/** Screens live in the address, so the phone's back button works. */
function useRoute() {
  const [route, setRoute] = useState(readRoute);
  useEffect(() => {
    const update = () => setRoute(readRoute());
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  const go = useCallback((next: Route, replace = false) => {
    const url = `#${next}`;
    if (replace) history.replaceState(null, '', url);
    else history.pushState(null, '', url);
    setRoute(next);
    window.scrollTo(0, 0);
  }, []);
  return [route, go] as const;
}

export function App() {
  const [data, setData] = useState<AppData | null>(null);
  const [failed, setFailed] = useState(false);
  const [parsed, setParsed] = useState<ParsedExport | null>(null);
  const [tab, setTab] = useState<Tab>('unfollowed');
  const [route, go] = useRoute();

  const reload = useCallback(async () => {
    const next = await db.loadData();
    setData(next);
    return next;
  }, []);

  /** Writes, then re-reads, so the screen only ever shows what was really saved. */
  const save = async (work: () => Promise<void>) => {
    try {
      await work();
      const next = await reload();
      setFailed(false);
      return next;
    } catch (error) {
      console.error(error);
      setFailed(true);
      return null;
    }
  };

  useEffect(() => {
    reload().catch((error) => {
      console.error(error);
      setFailed(true);
    });
  }, [reload]);

  const overview = useMemo(
    () => buildOverview(data ?? { imports: [], decisions: [] }),
    [data],
  );

  const problem = failed && (
    <div role="alert" className="notice stack" style={{ position: 'fixed', inset: '16px 16px auto', zIndex: 1 }}>
      <p className="error">
        IG Followers Tracker couldn’t save or load your data. Private browsing or a full disk can cause this.
      </p>
      <div>
        <Button variant="secondary" onClick={() => location.reload()}>
          Try again
        </Button>
      </div>
    </div>
  );
  if (!data) return problem || null;

  /** After the exports change, drops people from the round who are no longer followed. */
  const refreshSession = async () => {
    const next = await db.loadData();
    if (!next.session) return;
    const session = prune(next.session, buildOverview(next).isFollowing);
    await db.saveProgress({ session: isFinished(session) ? null : session });
  };

  const deleteAll = async () => {
    if (await save(db.deleteEverything)) go('import', true);
  };

  const { session, imports, username } = data;
  const hasImports = imports.length > 0;
  let screen;

  if (route === 'confirm' && parsed) {
    screen = (
      <ConfirmScreen
        parsed={parsed}
        savedUsername={username}
        imports={imports}
        onChooseAnother={() => go('import', true)}
        onConfirm={async (name, record) => {
          const saved = await save(async () => {
            await db.addImport(name, record);
            // A round picked from a cut-off list may include people who do follow back.
            if (overview.partial) await db.saveProgress({ session: null });
            else await refreshSession();
          });
          if (!saved) return;
          // Asks the browser not to clear the history when space runs low.
          void navigator.storage?.persist?.().catch(() => false);
          setParsed(null);
          setTab('unfollowed');
          go('lists', true);
        }}
      />
    );
  } else if (!hasImports || route === 'import' || route === 'confirm') {
    screen = (
      <ImportScreen
        key={hasImports ? 'returning' : 'first'}
        returning={hasImports}
        onDeleteAll={deleteAll}
        onBack={() => go('lists', true)}
        onParsed={(result) => {
          setParsed(result);
          go('confirm');
        }}
      />
    );
  } else if (route === 'settings') {
    screen = (
      <SettingsScreen
        username={username}
        imports={imports}
        onBack={() => go('lists', true)}
        onImport={() => go('import')}
        onRemoveImport={(id) =>
          void save(async () => {
            await db.removeImport(id);
            await refreshSession();
          })
        }
        onDeleteAll={deleteAll}
      />
    );
  } else if (route === 'unfollow' && session && !isFinished(session)) {
    const current = session.queue[session.index]!;
    screen = (
      <GuidedScreen
        session={session}
        overview={overview}
        onStop={() => go('lists', true)}
        onBack={() => {
          const previous = goBack(session);
          void save(() => db.saveProgress({ session: previous, ...undoOf(session.index - 1) }));
        }}
        onAnswer={async (result) => {
          const next = answer(session, result);
          const saved = await save(() =>
            db.saveProgress({
              session: next,
              ...(result === 'done'
                ? { put: { username: current, kind: 'unfollowed' as const, at: Date.now() } }
                : {}),
            }),
          );
          if (saved && isFinished(next)) go('lists', true);
        }}
      />
    );
  } else {
    screen = (
      <ListsScreen
        username={username}
        overview={overview}
        session={session}
        tab={tab}
        onTab={setTab}
        onSettings={() => go('settings')}
        onImport={() => go('import')}
        onKeep={(name, keep) =>
          void save(() =>
            db.saveProgress(
              keep
                ? {
                    put: { username: name, kind: 'kept', at: Date.now() },
                    ...(session ? { session: dropWaiting(session, name) } : {}),
                  }
                : { remove: name },
            ),
          )
        }
        onStart={async (queue) => {
          if (await save(() => db.saveProgress({ session: startSession(queue) }))) go('unfollow');
        }}
        onResume={() => go('unfollow')}
        onUndo={async () => {
          if (!session) return;
          const undo = { session: goBack(session), ...undoOf(session.index - 1) };
          if (await save(() => db.saveProgress(undo))) go('unfollow');
        }}
        onEndRound={() => void save(() => db.saveProgress({ session: null }))}
      />
    );
  }

  /** Taking back a "Done" also forgets that the person was unfollowed. */
  function undoOf(index: number): { remove?: string } {
    const name = session?.queue[index];
    return name && session?.results[name] === 'done' ? { remove: name } : {};
  }

  return (
    <>
      {screen}
      {problem}
    </>
  );
}
