import type { Session } from './types';

export const startSession = (queue: string[]): Session => ({ queue, index: 0, results: {} });

export const isFinished = (s: Session): boolean => s.index >= s.queue.length;

export function answer(s: Session, result: 'done' | 'skipped'): Session {
  const current = s.queue[s.index];
  if (current === undefined) return s;
  return { ...s, index: s.index + 1, results: { ...s.results, [current]: result } };
}

/** Returns to the previous person and forgets the answer given for them. */
export function goBack(s: Session): Session {
  const previous = s.queue[s.index - 1];
  if (previous === undefined) return s;
  const { [previous]: _forgotten, ...results } = s.results;
  return { ...s, index: s.index - 1, results };
}

/** Drops people still waiting who, by a newer export, are no longer followed. */
export function prune(s: Session, isFollowing: ReadonlySet<string>): Session {
  const waiting = s.queue.slice(s.index).filter((u) => isFollowing.has(u));
  return { ...s, queue: [...s.queue.slice(0, s.index), ...waiting] };
}

/** Takes someone out of a paused round, after the user chose to keep them. */
export const dropWaiting = (s: Session, name: string): Session => ({
  ...s,
  queue: s.queue.filter((u, i) => i < s.index || u !== name),
});

export const doneCount = (s: Session): number =>
  Object.values(s.results).filter((r) => r === 'done').length;
