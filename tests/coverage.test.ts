import { describe, expect, it } from 'vitest';
import { followersStart, isPartial } from '../src/lib/coverage';
import { buildOverview, looksIncomplete } from '../src/lib/history';
import type { ImportRecord, Person } from '../src/lib/types';
import { makeImport } from './samples';

const time = (day: string) => new Date(`${day}T12:00:00`).getTime() / 1000;
/** `count` made-up accounts, followed ten days apart from `start`. */
const people = (prefix: string, count: number, start: string): Person[] =>
  Array.from({ length: count }, (_, i) => ({ u: `${prefix}${i}`, t: time(start) + i * 864_000 }));

const friends = people('friend', 100, '2020-01-05');
const recent = people('new', 10, '2026-02-01');
const record = (day: string, followers: Person[], following = friends): ImportRecord => ({
  ...makeImport(day, followers),
  following,
});

// The friends follow back, but a "Last year" export doesn't list them.
const cutOff = record('2026-12-01', recent);
const whole = record('2026-12-02', [...friends, ...recent]);

describe('isPartial', () => {
  it('spots a followers list cut off by the date range', () => {
    expect(isPartial(cutOff)).toBe(true);
    expect(followersStart(cutOff)).toBe('2026-02-01');
    expect(isPartial(record('2026-12-01', []))).toBe(true);
  });

  it('accepts whole lists, new accounts, and exports without times', () => {
    expect(isPartial(whole)).toBe(false);
    expect(isPartial(record('2026-12-01', people('f', 5, '2020-02-10')))).toBe(false);
    expect(isPartial(record('2026-12-01', recent, friends.slice(0, 5)))).toBe(false);
    expect(isPartial(makeImport('2026-12-01', ['a'], ['b', 'c']))).toBe(false);
  });

  it('takes the user’s word that a list is whole', () => {
    expect(isPartial({ ...cutOff, complete: true })).toBe(false);
  });
});

describe('a cut-off export', () => {
  const view = (...imports: ImportRecord[]) => buildOverview({ imports, decisions: [] });

  it('claims nothing about who follows back', () => {
    expect(view(cutOff)).toMatchObject({ partial: true, comparable: 0, notFollowingBack: [], toUnfollow: [] });
  });

  it('is corrected by adding the full export, whichever date is newer', () => {
    for (const full of [whole, { ...whole, exportDate: '2026-11-20' }]) {
      expect(view(cutOff, full)).toMatchObject({
        partial: false,
        comparable: 1,
        latest: full,
        notFollowingBack: [],
        departures: [],
      });
    }
  });

  it('never makes people look like they left', () => {
    const later = record('2026-12-20', whole.followers.slice(1));
    const v = view(whole, { ...cutOff, exportDate: '2026-12-10' }, later);
    expect(v.departures.map((d) => d.username)).toEqual(['friend0']);
    expect(looksIncomplete([cutOff], whole)).toBe(false);
  });
});
