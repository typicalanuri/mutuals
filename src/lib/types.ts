/** One account in a list. `t` is when the follow happened (Unix seconds), if the export says. */
export interface Person {
  u: string;
  t?: number;
}

/** A calendar day as YYYY-MM-DD, so it sorts as text and has no time zone. */
export type Day = string;

export interface NewImport {
  exportDate: Day;
  /** When it was added to IG Followers Tracker (ms). */
  importedAt: number;
  followers: Person[];
  following: Person[];
  /** Set when the user says the followers list is whole although it looks cut off. */
  complete?: true;
}

export interface ImportRecord extends NewImport {
  id: number;
}

export interface Decision {
  username: string;
  kind: 'kept' | 'unfollowed';
  at: number;
}

/** A guided unfollow round. Everything before `index` has been answered. */
export interface Session {
  queue: string[];
  index: number;
  results: Record<string, 'done' | 'skipped'>;
}

export interface AppData {
  username: string;
  imports: ImportRecord[];
  decisions: Decision[];
  session: Session | null;
}

export const EMPTY_DATA: AppData = { username: '', imports: [], decisions: [], session: null };
