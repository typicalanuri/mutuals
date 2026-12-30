import { toDay } from './dates';
import type { Day, NewImport, Person } from './types';

const DAY = 86_400;

/** The earliest follow in a list (Unix seconds), or null if no entry has a time. */
function oldest(people: Person[]): number | null {
  let min: number | null = null;
  for (const { t } of people) if (t !== undefined && (min === null || t < min)) min = t;
  return min;
}

export function followersStart(record: Pick<NewImport, 'followers'>): Day | null {
  const start = oldest(record.followers);
  return start === null ? null : toDay(start * 1000);
}

/**
 * True when the followers list looks cut off by the export's date range.
 *
 * Instagram's default range is "Last year". It drops older followers but still lists
 * everyone you follow, so most people would wrongly seem not to follow back. The sign is
 * many follows made long before the first follower in the file.
 */
export function isPartial(record: Pick<NewImport, 'followers' | 'following' | 'complete'>): boolean {
  if (record.complete) return false;
  const { followers, following } = record;
  if (followers.length === 0) return following.length >= 10;
  const firstFollower = oldest(followers);
  const firstFollowing = oldest(following);
  if (firstFollower === null || firstFollowing === null) return false;
  const earlier = following.filter((p) => p.t !== undefined && p.t < firstFollower).length;
  return (
    earlier >= 10 && earlier >= following.length * 0.25 && firstFollower - firstFollowing >= 90 * DAY
  );
}
