import { isPartial } from './coverage';
import { toDay } from './dates';
import type { AppData, Day, Decision, ImportRecord, NewImport, Person } from './types';

/** Someone who was a follower in one export and wasn't in the next. */
export interface Departure {
  username: string;
  from: Day;
  to: Day;
  /** When the export that showed they were gone was added (ms). */
  noticedAt: number;
  /** Set when a new follower has the same follow time, which suggests a rename. */
  renamedTo?: string;
}

const names = (people: Person[]) => new Set(people.map((p) => p.u));

/** Oldest export first, whatever order they were added in. */
export function sortImports<T extends NewImport>(imports: T[]): T[] {
  return [...imports].sort(
    (a, b) => a.exportDate.localeCompare(b.exportDate) || a.importedAt - b.importedAt,
  );
}

function byUniqueTime(people: Person[]): Map<number, string> {
  const times = new Map<number, string | null>();
  for (const p of people) if (p.t !== undefined) times.set(p.t, times.has(p.t) ? null : p.u);
  return new Map([...times].filter((e): e is [number, string] => e[1] !== null));
}

/** Who left between two exports. */
export function compareImports(before: NewImport, after: NewImport): Departure[] {
  const had = names(before.followers);
  const has = names(after.followers);
  const lost = before.followers.filter((p) => !has.has(p.u));
  // Instagram keeps the follow time when an account changes its name.
  const lostTimes = byUniqueTime(lost);
  const newTimes = byUniqueTime(after.followers.filter((p) => !had.has(p.u)));
  return lost.map(({ u, t }) => {
    const departure: Departure = {
      username: u,
      from: before.exportDate,
      to: after.exportDate,
      noticedAt: after.importedAt,
    };
    const renamedTo = t !== undefined && lostTimes.has(t) ? newTimes.get(t) : undefined;
    return renamedTo ? { ...departure, renamedTo } : departure;
  });
}

/** Everyone who has left across all exports and hasn't come back, most recent first. */
export function findDepartures(imports: ImportRecord[]): Departure[] {
  const sorted = sortImports(imports);
  const gone = new Map<string, Departure>();
  for (let i = 1; i < sorted.length; i += 1) {
    for (const p of sorted[i]!.followers) gone.delete(p.u);
    for (const d of compareImports(sorted[i - 1]!, sorted[i]!)) gone.set(d.username, d);
  }
  return [...gone.values()].sort(
    (a, b) => b.to.localeCompare(a.to) || a.username.localeCompare(b.username),
  );
}

export interface Overview {
  /** Newest export with a whole followers list, or the newest of any kind if there is none. */
  latest: ImportRecord | null;
  /** The followers list is cut off, so nothing can be said about who doesn't follow back. */
  partial: boolean;
  /** How many exports can be compared. */
  comparable: number;
  followers: string[];
  /** Accounts still followed: the latest export, minus people marked Done since. */
  following: string[];
  isFollower: ReadonlySet<string>;
  isFollowing: ReadonlySet<string>;
  departures: Departure[];
  /** Leavers the user chose to keep following. */
  kept: ReadonlySet<string>;
  /** People the user marked as unfollowed. */
  unfollowed: ReadonlySet<string>;
  notFollowingBack: string[];
  /** Leavers who are still followed and not kept. */
  toUnfollow: string[];
}

/**
 * "Done" is the user's word. A later export that still lists the account overrules it.
 * An export from the same day may have been made earlier, so it doesn't.
 */
function stillUnfollowed(d: Decision, latest: ImportRecord, inExport: ReadonlySet<string>): boolean {
  return d.kind === 'unfollowed' && !(inExport.has(d.username) && latest.exportDate > toDay(d.at));
}

export function buildOverview(data: Pick<AppData, 'imports' | 'decisions'>): Overview {
  // An export with older followers missing would make them all look gone, so it is never compared.
  const whole = data.imports.filter((i) => !isPartial(i));
  const partial = whole.length === 0 && data.imports.length > 0;
  const latest = sortImports(partial ? data.imports : whole).at(-1) ?? null;
  const inExport = names(latest?.following ?? []);
  const unfollowed = new Set(
    latest
      ? data.decisions.filter((d) => stillUnfollowed(d, latest, inExport)).map((d) => d.username)
      : [],
  );
  const followers = (latest?.followers ?? []).map((p) => p.u);
  const following = (latest?.following ?? []).map((p) => p.u).filter((u) => !unfollowed.has(u));
  const isFollower = new Set(followers);
  const isFollowing = new Set(following);

  const departures = findDepartures(whole);
  const keptAt = new Map(
    data.decisions.filter((d) => d.kind === 'kept').map((d) => [d.username, d.at]),
  );
  // Keep covers the time they left then. If they come back and leave again, ask again.
  const kept = new Set(
    departures
      .filter((d) => (keptAt.get(d.username) ?? -Infinity) >= d.noticedAt)
      .map((d) => d.username),
  );

  return {
    latest,
    partial,
    comparable: whole.length,
    followers,
    following,
    isFollower,
    isFollowing,
    departures,
    kept,
    unfollowed,
    notFollowingBack: partial ? [] : following.filter((u) => !isFollower.has(u)),
    toUnfollow: departures
      .map((d) => d.username)
      .filter((u) => isFollowing.has(u) && !kept.has(u)),
  };
}

/**
 * True when so many followers vanished since the export before this one that the file
 * is probably incomplete (not "All time") or from another account.
 */
export function looksIncomplete(imports: ImportRecord[], next: NewImport): boolean {
  const before = sortImports(imports)
    .filter((i) => i.exportDate <= next.exportDate && !isPartial(i))
    .at(-1);
  if (!before) return false;
  const lost = compareImports(before, next).length;
  return lost >= 10 && lost > before.followers.length * 0.2;
}
