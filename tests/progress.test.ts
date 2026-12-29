import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { addImport, deleteEverything, loadData, removeImport, saveProgress } from '../src/lib/db';
import { answer, doneCount, dropWaiting, goBack, isFinished, prune, startSession } from '../src/lib/session';
import { EMPTY_DATA } from '../src/lib/types';
import { makeImport } from './samples';

describe('guided round', () => {
  it('moves through the queue and can step back', () => {
    let s = answer(answer(startSession(['a', 'b']), 'done'), 'skipped');
    expect(isFinished(s)).toBe(true);
    expect(doneCount(s)).toBe(1);
    s = goBack(goBack(s));
    expect(s).toEqual(startSession(['a', 'b']));
    expect(goBack(s)).toEqual(s);
  });

  it('drops waiting people who are no longer followed, but not past answers', () => {
    const s = answer(startSession(['a', 'b', 'c']), 'done');
    expect(prune(s, new Set(['c'])).queue).toEqual(['a', 'c']);
  });

  it('drops someone the user decides to keep while paused', () => {
    const s = answer(startSession(['a', 'b', 'c']), 'skipped');
    expect(dropWaiting(s, 'b').queue).toEqual(['a', 'c']);
    expect(dropWaiting(s, 'a').queue).toEqual(['a', 'b', 'c']);
  });
});

describe('database', () => {
  beforeEach(deleteEverything);
  const record = () => {
    const { id: _id, ...rest } = makeImport('2026-12-01', ['a'], ['b']);
    return rest;
  };

  it('saves imports, decisions and progress, and resumes them', async () => {
    await addImport('june.makes', record());
    const session = answer(startSession(['b', 'c']), 'done');
    await saveProgress({ put: { username: 'b', kind: 'unfollowed', at: 1 }, session });
    const data = await loadData();
    expect(data).toMatchObject({ username: 'june.makes', session });
    expect(data.imports).toHaveLength(1);
    expect(data.decisions).toHaveLength(1);

    await saveProgress({ remove: 'b', session: null });
    expect(await loadData()).toMatchObject({ decisions: [], session: null });
  });

  it('removes one import', async () => {
    await addImport('june.makes', record());
    await addImport('june.makes', record());
    await removeImport((await loadData()).imports[0]!.id);
    expect((await loadData()).imports).toHaveLength(1);
  });

  it('deletes everything', async () => {
    await addImport('june.makes', record());
    await saveProgress({ put: { username: 'b', kind: 'kept', at: 1 }, session: startSession(['b']) });
    await deleteEverything();
    expect(await loadData()).toEqual(EMPTY_DATA);
  });
});
