import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { AppData, Decision, ImportRecord, NewImport, Session } from './types';

interface Schema extends DBSchema {
  imports: { key: number; value: NewImport & { id?: number } };
  decisions: { key: string; value: Decision };
  settings: { key: 'username' | 'session'; value: string | Session };
}

let connection: Promise<IDBPDatabase<Schema>> | null = null;

function open() {
  // The app was first called Mutuals. Renaming this would orphan everyone's saved history.
  connection ??= openDB<Schema>('mutuals', 1, {
    upgrade(db) {
      db.createObjectStore('imports', { keyPath: 'id', autoIncrement: true });
      db.createObjectStore('decisions', { keyPath: 'username' });
      db.createObjectStore('settings');
    },
    terminated() {
      connection = null;
    },
  }).catch((error) => {
    connection = null;
    throw error;
  });
  return connection;
}

export async function loadData(): Promise<AppData> {
  const tx = (await open()).transaction(['imports', 'decisions', 'settings']);
  const [imports, decisions, username, session] = await Promise.all([
    tx.objectStore('imports').getAll(),
    tx.objectStore('decisions').getAll(),
    tx.objectStore('settings').get('username'),
    tx.objectStore('settings').get('session'),
  ]);
  return {
    username: (username as string | undefined) ?? '',
    imports: imports as ImportRecord[],
    decisions,
    session: (session as Session | undefined) ?? null,
  };
}

export async function addImport(username: string, record: NewImport): Promise<void> {
  const tx = (await open()).transaction(['imports', 'settings'], 'readwrite');
  await Promise.all([
    tx.objectStore('imports').add(record),
    tx.objectStore('settings').put(username, 'username'),
    tx.done,
  ]);
}

export async function removeImport(id: number): Promise<void> {
  await (await open()).delete('imports', id);
}

/** Saves any mix of a decision and the guided round together, so they can't disagree. */
export async function saveProgress(change: {
  put?: Decision;
  remove?: string;
  session?: Session | null;
}): Promise<void> {
  const tx = (await open()).transaction(['decisions', 'settings'], 'readwrite');
  const decisions = tx.objectStore('decisions');
  const settings = tx.objectStore('settings');
  await Promise.all([
    change.put && decisions.put(change.put),
    change.remove !== undefined && decisions.delete(change.remove),
    change.session && settings.put(change.session, 'session'),
    change.session === null && settings.delete('session'),
    tx.done,
  ]);
}

export async function deleteEverything(): Promise<void> {
  const tx = (await open()).transaction(['imports', 'decisions', 'settings'], 'readwrite');
  await Promise.all([
    tx.objectStore('imports').clear(),
    tx.objectStore('decisions').clear(),
    tx.objectStore('settings').clear(),
    tx.done,
  ]);
}
