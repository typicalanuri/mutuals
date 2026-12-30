import { useMemo, useState, type ReactNode } from 'react';
import { followersStart } from '../lib/coverage';
import { formatDay, formatWindow } from '../lib/dates';
import type { Overview } from '../lib/history';
import { doneCount, isFinished } from '../lib/session';
import type { Session } from '../lib/types';
import { Avatar, Button, Check, countOf, Dialog, PartialNotice, Progress, ScreenTitle, Tabs } from '../ui/components';

export type Tab = 'followers' | 'following' | 'unfollowed';

const PAGE = 200;

interface Row {
  name: string;
  note: string;
  bold?: boolean;
  action?: ReactNode;
}

export function ListsScreen({
  username,
  overview,
  session,
  tab,
  onTab,
  onKeep,
  onStart,
  onResume,
  onUndo,
  onEndRound,
  onSettings,
  onImport,
}: {
  username: string;
  overview: Overview;
  session: Session | null;
  tab: Tab;
  onTab: (tab: Tab) => void;
  onKeep: (username: string, keep: boolean) => void;
  onStart: (queue: string[]) => void;
  onResume: () => void;
  onUndo: () => void;
  onEndRound: () => void;
  onSettings: () => void;
  onImport: () => void;
}) {
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [onlyNotBack, setOnlyNotBack] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [confirming, setConfirming] = useState(false);

  const { followers, following, isFollower, isFollowing, departures, kept, unfollowed, partial } = overview;
  const firstImport = overview.comparable < 2;
  const windows = useMemo(
    () => new Map(departures.map((d) => [d.username, formatWindow(d.from, d.to)])),
    [departures],
  );

  const pick = (name: string) => {
    const next = new Set(picked);
    if (!next.delete(name)) next.add(name);
    setPicked(next);
  };
  const pickButton = (name: string) => (
    <Button
      variant={picked.has(name) ? 'primary' : 'secondary'}
      aria-pressed={picked.has(name)}
      onClick={() => pick(name)}
    >
      {picked.has(name) ? 'Selected' : 'Select'}
      <span className="sr-only"> {name}</span>
    </Button>
  );

  const followingRow = (name: string): Row => ({
    name,
    note: isFollower.has(name)
      ? 'Follows you back'
      : windows.has(name)
        ? `Unfollowed you ${windows.get(name)}`
        : partial
          ? 'Not in this followers list'
          : 'Doesn’t follow you back',
    bold: windows.has(name),
    action: pickButton(name),
  });

  // Picking people by hand applies everywhere except the list of leavers, where everyone is in unless kept.
  const picking = tab === 'following' || (tab === 'unfollowed' && firstImport);
  let rows: Row[];
  if (tab === 'followers') {
    rows = followers.map((name) => ({
      name,
      note: isFollowing.has(name) ? 'You follow each other' : 'You don’t follow them',
    }));
  } else if (picking) {
    const names = tab === 'unfollowed' || (onlyNotBack && !partial)
        ? overview.notFollowingBack : following;
    rows = names.map(followingRow);
  } else {
    rows = departures.map((d) => {
      const left = `Left ${formatWindow(d.from, d.to)}`;
      const canKeep = isFollowing.has(d.username);
      const isKept = kept.has(d.username);
      let note = left;
      if (unfollowed.has(d.username)) note = 'You unfollowed them';
      else if (d.renamedTo) note = `May have changed their name to ${d.renamedTo}`;
      else if (!canKeep) note = `${left}, you don’t follow them`;
      return {
        name: d.username,
        note,
        action: canKeep && (
          <Button
            variant={isKept ? 'primary' : 'secondary'}
            aria-pressed={isKept}
            onClick={() => onKeep(d.username, !isKept)}
          >
            {isKept ? 'Kept' : 'Keep'}
            <span className="sr-only"> {d.username}</span>
          </Button>
        ),
      };
    });
  }

  const search = query.trim().replace(/^@/, '').toLowerCase();
  const matches = search ? rows.filter((r) => r.name.includes(search)) : rows;
  const shown = matches.slice(0, limit);

  const targets = picking ? following.filter((u) => picked.has(u)) : overview.toUnfollow;
  const settled = departures.some((d) => kept.has(d.username) || unfollowed.has(d.username));
  const startLabel =
    picking || settled || targets.length === 1
      ? `Unfollow ${countOf(targets.length, 'account')}`
      : `Unfollow all ${targets.length.toLocaleString('en-US')}`;

  const changeTab = (next: Tab) => {
    onTab(next);
    setQuery('');
    setLimit(PAGE);
  };

  return (
    <main className="lists">
      <header className="lists-head">
        <ScreenTitle className="subtitle">@{username}</ScreenTitle>
        <div className="head-actions">
          <Button variant="secondary" onClick={onImport}>
            New file
          </Button>
          <Button variant="ghost" onClick={onSettings}>
            Settings
          </Button>
        </div>
      </header>
      <Tabs
        current={tab}
        onPick={changeTab}
        items={[
          { id: 'followers', label: 'Followers', count: followers.length },
          { id: 'following', label: 'Following', count: following.length },
          { id: 'unfollowed', label: 'Unfollowed', count: firstImport ? null : departures.length },
        ]}
      />
      <div className="panel" role="tabpanel" id="panel" aria-labelledby={`tab-${tab}`}>
        <label className="search">
          <span className="sr-only">Search this list</span>
          <input
            className="input"
            type="search"
            placeholder="Search this list"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(PAGE);
            }}
          />
        </label>
        <p role="status" className="sr-only">
          {search ? countOf(matches.length, 'match', 'matches') : ''}
        </p>
        {/* Focusable so that the keyboard can scroll lists without buttons. */}
        <div className="scroll" tabIndex={tab === 'followers' ? 0 : undefined} aria-label="Accounts" role="group">
          {partial && overview.latest && (
            <PartialNotice start={followersStart(overview.latest)}>
              <div>
                <Button variant="secondary" onClick={onImport}>
                  Add the full export
                </Button>
              </div>
            </PartialNotice>
          )}
          {tab === 'following' && !partial && (
            <div className="filters" role="group" aria-label="Filter">
              {[false, true].map((only) => (
                <button
                  key={String(only)}
                  type="button"
                  className="chip"
                  aria-pressed={onlyNotBack === only}
                  onClick={() => {
                    setOnlyNotBack(only);
                    setLimit(PAGE);
                  }}
                >
                  {only ? 'Doesn’t follow you back' : 'Everyone'}
                </button>
              ))}
            </div>
          )}
          {tab === 'unfollowed' && firstImport && !partial && (
            <>
              <div className="notice stack">
                <p>
                  <b>There’s nothing to compare yet.</b> Add another export in a few weeks and IG Followers Tracker will
                  show who left since {overview.latest && formatDay(overview.latest.exportDate)}.
                </p>
                <div>
                  <Button variant="secondary" onClick={onImport}>
                    Add another export
                  </Button>
                </div>
              </div>
              <h2 className="section-title">
                Doesn’t follow you back ({overview.notFollowingBack.length.toLocaleString('en-US')})
              </h2>
            </>
          )}
          {tab === 'unfollowed' && !firstImport && departures.length > 0 && (
            <p className="small">
              Exports don’t give exact dates. A renamed or deleted account can look like an unfollow.
            </p>
          )}

          {shown.length > 0 && (
            <ul className="people">
              {shown.map((r) => (
                <li key={r.name} className="person">
                  <Avatar name={r.name} />
                  <div className="person-text">
                    <div className="person-name">{r.name}</div>
                    <div className={`person-note${r.bold ? ' strong' : ''}`}>{r.note}</div>
                  </div>
                  {r.action}
                </li>
              ))}
            </ul>
          )}
          {matches.length > limit && (
            <Button variant="secondary" onClick={() => setLimit(limit + PAGE)}>
              Show more ({(matches.length - limit).toLocaleString('en-US')} left)
            </Button>
          )}
          {matches.length === 0 && !(partial && tab === 'unfollowed') && (
            <p className="empty">
              {search
                ? 'No accounts match that search.'
                : tab === 'unfollowed' && !firstImport
                  ? 'Good news: no one has left since your first export.'
                  : 'No accounts here.'}
            </p>
          )}
        </div>

        {tab !== 'followers' &&
          (session ? (
            <div className="footer">
              {isFinished(session) ? (
                <div className="stack-sm">
                  <div role="status" className="row">
                    <Check />
                    <div>
                      <div className="section-title">Unfollowed {countOf(doneCount(session), 'account')}</div>
                      <div>You now follow {countOf(following.length, 'account')}.</div>
                    </div>
                  </div>
                  <div className="row">
                    <Button variant="secondary" className="button secondary grow" onClick={onUndo}>
                      Undo last answer
                    </Button>
                    <Button className="button primary grow" onClick={onEndRound}>
                      Close
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="stack-sm">
                  <div className="stack">
                    <div className="strong">
                      {session.index} of {session.queue.length} answered
                    </div>
                    <Progress value={session.index} max={session.queue.length} />
                  </div>
                  <div className="row">
                    <Button variant="secondary" className="button secondary grow" onClick={onEndRound}>
                      End round
                    </Button>
                    <Button className="button primary grow" onClick={onResume}>
                      Resume
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            targets.length > 0 && (
              <div className="footer">
                <Button full onClick={() => setConfirming(true)}>
                  {startLabel}
                </Button>
              </div>
            )
          ))}
      </div>

      {confirming && (
        <Dialog
          title={`Unfollow ${countOf(targets.length, 'account')}?`}
          onClose={() => setConfirming(false)}
        >
          <p>
            IG Followers Tracker can’t unfollow for you. It opens one profile at a time, and you tap Unfollow on Instagram.
          </p>
          <p>To follow a private account again, you’ll need to send a new request.</p>
          {targets.length > 50 && (
            <p>That’s a long list. Instagram may limit accounts that unfollow many people quickly.</p>
          )}
          <ul className="notice names stack" tabIndex={0} aria-label="Accounts to unfollow">
            {targets.map((u) => (
              <li key={u} className="handle">
                {u}
              </li>
            ))}
          </ul>
          <div className="stack">
            <Button
              full
              onClick={() => {
                setPicked(new Set());
                onStart(targets);
              }}
            >
              Start with {targets[0]}
            </Button>
            <Button full variant="secondary" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
          </div>
        </Dialog>
      )}
    </main>
  );
}
