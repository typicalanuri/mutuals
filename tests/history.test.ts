import { describe, expect, it } from 'vitest';
import { formatWindow } from '../src/lib/dates';
import { buildOverview, compareImports, findDepartures, looksIncomplete } from '../src/lib/history';
import type { Decision } from '../src/lib/types';
import { makeImport } from './samples';

const at = (day: string, hour = 13) => new Date(`${day}T${hour}:00:00`).getTime();
const gone = (list: { username: string }[]) => list.map((d) => d.username);

describe('compareImports', () => {
  it('finds followers who are gone, with the two export dates', () => {
    const result = compareImports(makeImport('2026-11-01', ['a', 'b']), makeImport('2026-12-01', ['b', 'c']));
    expect(result).toEqual([
      { username: 'a', from: '2026-11-01', to: '2026-12-01', noticedAt: expect.any(Number) },
    ]);
  });

  it('spots a likely rename by its follow time', () => {
    const [d] = compareImports(
      makeImport('2026-11-01', [{ u: 'old', t: 5 }]),
      makeImport('2026-12-01', [{ u: 'new', t: 5 }]),
    );
    expect(d).toMatchObject({ username: 'old', renamedTo: 'new' });
  });

  it('does not guess a rename when several accounts share the time', () => {
    const [d] = compareImports(
      makeImport('2026-11-01', [{ u: 'old', t: 5 }]),
      makeImport('2026-12-01', [{ u: 'x', t: 5 }, { u: 'y', t: 5 }]),
    );
    expect(d?.renamedTo).toBeUndefined();
  });
});

describe('findDepartures', () => {
  it('has nothing to compare after one import', () => {
    expect(findDepartures([makeImport('2026-11-01', ['a'])])).toEqual([]);
  });

  it('keeps earlier leavers, with their original dates, after later imports', () => {
    const result = findDepartures([
      makeImport('2026-10-01', ['a', 'b', 'c']),
      makeImport('2026-11-01', ['b', 'c']),
      makeImport('2026-12-01', ['c']),
    ]);
    expect(result).toMatchObject([
      { username: 'b', from: '2026-11-01', to: '2026-12-01' },
      { username: 'a', from: '2026-10-01', to: '2026-11-01' },
    ]);
  });

  it('drops people who came back, and dates a second exit afresh', () => {
    const imports = [
      makeImport('2026-09-01', ['a']),
      makeImport('2026-10-01', []),
      makeImport('2026-11-01', ['a']),
    ];
    expect(findDepartures(imports)).toEqual([]);
    expect(findDepartures([...imports, makeImport('2026-12-01', [])])).toMatchObject([
      { username: 'a', from: '2026-11-01' },
    ]);
  });

  it('goes by export date, not the order files were added', () => {
    const newer = makeImport('2026-12-01', ['b'], [], 1);
    const older = makeImport('2026-11-01', ['a', 'b'], [], 2);
    expect(gone(findDepartures([newer, older]))).toEqual(['a']);
  });
});

describe('buildOverview', () => {
  const before = makeImport('2026-11-01', ['kai', 'remy', 'old', 'noor'], ['kai', 'remy', 'noor', 'brand']);
  const after = makeImport('2026-12-01', ['noor'], ['kai', 'remy', 'noor', 'brand']);
  const view = (decisions: Decision[], imports = [before, after]) => buildOverview({ imports, decisions });

  it('lists who left, and who of them is still followed', () => {
    const v = view([]);
    expect(gone(v.departures)).toEqual(['kai', 'old', 'remy']);
    expect(v.toUnfollow).toEqual(['kai', 'remy']);
    expect(v.notFollowingBack).toEqual(['kai', 'remy', 'brand']);
  });

  it('leaves out kept people and people marked done', () => {
    const v = view([
      { username: 'kai', kind: 'kept', at: at('2026-12-01') },
      { username: 'remy', kind: 'unfollowed', at: at('2026-12-01') },
    ]);
    expect(v.toUnfollow).toEqual([]);
    expect(v.following).toEqual(['kai', 'noor', 'brand']);
    expect(gone(v.departures)).toContain('remy');
  });

  it('asks again when a kept person comes back and leaves again', () => {
    const decisions: Decision[] = [{ username: 'kai', kind: 'kept', at: at('2026-12-01') }];
    const v = view(decisions, [
      before,
      after,
      makeImport('2026-12-10', ['noor', 'kai'], ['kai']),
      makeImport('2026-12-20', ['noor'], ['kai']),
    ]);
    expect(v.toUnfollow).toEqual(['kai']);
  });

  it('lets a later export overrule Done, but not one from the same day', () => {
    const decisions: Decision[] = [{ username: 'kai', kind: 'unfollowed', at: at('2026-12-05') }];
    const stillThere = (day: string) => [before, after, makeImport(day, ['noor'], ['kai'])];
    expect(view(decisions, stillThere('2026-12-05')).isFollowing.has('kai')).toBe(false);
    expect(view(decisions, stillThere('2026-12-06')).toUnfollow).toEqual(['kai']);
  });

  it('works before the first import', () => {
    expect(view([], []).latest).toBeNull();
  });
});

describe('looksIncomplete', () => {
  const many = Array.from({ length: 100 }, (_, i) => `user${i}`);
  const first = makeImport('2026-11-01', many);
  it('flags a sharp drop and accepts a normal one', () => {
    expect(looksIncomplete([first], makeImport('2026-12-01', many.slice(0, 40)))).toBe(true);
    expect(looksIncomplete([first], makeImport('2026-12-01', many.slice(0, 95)))).toBe(false);
    expect(looksIncomplete([], first)).toBe(false);
  });
});

describe('formatWindow', () => {
  it('shows both dates', () => {
    expect(formatWindow('2026-12-01', '2026-12-28')).toBe('between Dec 1 and Dec 28, 2026');
    expect(formatWindow('2025-12-01', '2026-01-02')).toBe('between Dec 1, 2025 and Jan 2, 2026');
    expect(formatWindow('2026-12-01', '2026-12-01')).toBe('on Dec 1, 2026');
  });
});
