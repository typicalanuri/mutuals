import { strToU8, zipSync } from 'fflate';
import type { ImportRecord, Person } from '../src/lib/types';

/** Everything here is made up. */
export const FOLDER = 'connections/followers_and_following/';

export const follower = (name: string, timestamp = 1700000000) => ({
  title: '',
  media_list_data: [],
  string_list_data: [{ href: `https://www.instagram.com/${name}`, value: name, timestamp }],
});

/** The newer shape for following: username in `title`, none in `value`. */
export const followed = (name: string, timestamp = 1700000000) => ({
  title: name,
  string_list_data: [{ href: `https://www.instagram.com/_u/${name}`, timestamp }],
});

export const following = (...names: string[]) => ({
  relationships_following: names.map((n) => followed(n)),
});

export const jsonFile = (name: string, data: unknown, lastModified = Date.UTC(2026, 10, 5, 12)) =>
  new File([typeof data === 'string' ? data : JSON.stringify(data)], name, { lastModified });

export function zipFile(name: string, contents: Record<string, unknown>, mtime = '2026-11-03T12:00:00') {
  const files = Object.fromEntries(
    Object.entries(contents).map(([path, data]) => [
      path,
      strToU8(typeof data === 'string' ? data : JSON.stringify(data)),
    ]),
  );
  return new File([zipSync(files, { mtime }) as Uint8Array<ArrayBuffer>], name);
}

let nextId = 1;
export function makeImport(
  exportDate: string,
  followers: (string | Person)[],
  followingNames: string[] = [],
  importedAt = new Date(`${exportDate}T12:00:00`).getTime(),
): ImportRecord {
  const person = (p: string | Person): Person => (typeof p === 'string' ? { u: p } : p);
  return {
    id: nextId++,
    exportDate,
    importedAt,
    followers: followers.map(person),
    following: followingNames.map(person),
  };
}
