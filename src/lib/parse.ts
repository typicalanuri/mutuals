import { isDay, toDay } from './dates';
import { ImportError } from './errors';
import type { Day, Person } from './types';
import { listZip } from './zip';

export interface ParsedExport {
  followers: Person[];
  following: Person[];
  /** Entries in which no username could be found. */
  unreadable: number;
  /** Best guess at the day the export was made. */
  exportDate: Day;
  /** Username taken from the ZIP's file name, or ''. */
  username: string;
}

interface SourceFile {
  /** Path inside its ZIP, or just the name of a loose file. */
  path: string;
  modified: number | null;
  read(): Promise<Uint8Array>;
}

type Kind = 'followers' | 'following';

// A phone adds " (1)" when the same file name is downloaded twice.
const LIST_FILE = /^(followers|following)(?:_(\d+))?(?: ?\(\d+\))?\.(json|html?)$/i;
const EXPORT_NAME = /^instagram-([a-z0-9._]+)-(\d{4}-\d{2}-\d{2})(?:[-_ .(]|$)/i;

export function normalizeUsername(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.trim().replace(/^@/, '').toLowerCase();
  return /^[a-z0-9._]{1,30}$/.test(name) ? name : null;
}

function usernameFromHref(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const match = /^(?:https?:\/\/)?(?:www\.)?instagram\.com\/(?:_u\/)?([^/?#]+)/i.exec(raw.trim());
  return match ? normalizeUsername(match[1]) : null;
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Finds the username in an entry: string_list_data[].value, then title, then the href. */
export function readEntry(entry: unknown): Person | null {
  if (!isObject(entry)) return null;
  const items = Array.isArray(entry.string_list_data) ? entry.string_list_data.filter(isObject) : [];
  const first = <T>(pick: (item: Record<string, unknown>) => T | null): T | null => {
    for (const item of items) {
      const found = pick(item);
      if (found !== null) return found;
    }
    return null;
  };
  const u =
    first((i) => normalizeUsername(i.value)) ??
    normalizeUsername(entry.title) ??
    first((i) => usernameFromHref(i.href));
  if (!u) return null;
  const t = first((i) => (typeof i.timestamp === 'number' && i.timestamp > 0 ? i.timestamp : null));
  return t === null ? { u } : { u, t };
}

/** Gets the entries out of a list file, which is either a bare array or {"relationships_…": [...]}. */
function entriesOf(json: unknown, kind: Kind): unknown[] | null {
  if (Array.isArray(json)) return json;
  if (!isObject(json)) return null;
  const named = json[`relationships_${kind}`];
  return Array.isArray(named) ? named : null;
}

export function parseList(
  text: string,
  kind: Kind,
  fileName: string,
): { people: Person[]; unreadable: number } {
  const body = text.replace(/^\uFEFF/, '').trim();
  if (body.startsWith('<')) throw new ImportError('html');
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    throw new ImportError('bad-json', fileName);
  }
  const entries = entriesOf(json, kind);
  if (!entries) throw new ImportError('unknown-format', fileName);
  const people = entries.map(readEntry).filter((p) => p !== null);
  if (entries.length > 0 && people.length === 0) throw new ImportError('unknown-format', fileName);
  return { people, unreadable: entries.length - people.length };
}

export function dedupe(people: Person[]): Person[] {
  const seen = new Map<string, Person>();
  for (const p of people) {
    const known = seen.get(p.u);
    if (!known || (known.t === undefined && p.t !== undefined)) seen.set(p.u, p);
  }
  return [...seen.values()];
}

const baseName = (path: string) => path.slice(path.lastIndexOf('/') + 1);
const folder = (path: string) => path.slice(0, path.lastIndexOf('/') + 1);

async function collect(files: File[]): Promise<SourceFile[]> {
  const sources: SourceFile[] = [];
  for (const file of files) {
    const signature = new Uint8Array(await file.slice(0, 2).arrayBuffer());
    const zipped = signature[0] === 0x50 && signature[1] === 0x4b;
    if (zipped) sources.push(...(await listZip(file)));
    else if (/\.zip$/i.test(file.name)) throw new ImportError('bad-zip');
    else {
      sources.push({
        path: file.name,
        modified: file.lastModified || null,
        read: async () => new Uint8Array(await file.arrayBuffer()),
      });
    }
  }
  return sources;
}

function guessDate(files: File[], used: SourceFile[], people: Person[], now: number): Day {
  const named = files.map((f) => EXPORT_NAME.exec(f.name)?.[2]).find((d) => d && isDay(d));
  const modified = used.map((f) => f.modified).filter((m) => m !== null);
  let day = named ?? (modified.length ? toDay(Math.max(...modified)) : toDay(now));
  // An export can't be older than the newest follow in it, or come from the future.
  const newest = people.reduce((max, p) => Math.max(max, p.t ?? 0), 0);
  if (newest > 0 && toDay(newest * 1000) > day) day = toDay(newest * 1000);
  const today = toDay(now);
  return day > today ? today : day;
}

/** Reads one Instagram export, given as its ZIP or as the individual JSON files. */
export async function parseExport(files: File[], now = Date.now()): Promise<ParsedExport> {
  if (files.length === 0) throw new ImportError('no-files');
  const sources = await collect(files);

  const lists: { source: SourceFile; kind: Kind; part: number }[] = [];
  let sawHtml = false;
  for (const source of sources) {
    const match = LIST_FILE.exec(baseName(source.path));
    if (!match) {
      if (/\.html?$/i.test(source.path)) sawHtml = true;
      continue;
    }
    if (match[3]!.toLowerCase() !== 'json') {
      sawHtml = true;
      continue;
    }
    lists.push({
      source,
      kind: match[1]!.toLowerCase() as Kind,
      part: Number(match[2] ?? 1),
    });
  }

  const followerFiles = lists.filter((l) => l.kind === 'followers');
  const followingFiles = lists.filter((l) => l.kind === 'following');
  if (!followerFiles.length || !followingFiles.length) {
    if (sawHtml) throw new ImportError('html');
    if (!followerFiles.length && !followingFiles.length) throw new ImportError('missing-both');
    throw new ImportError(followerFiles.length ? 'missing-following' : 'missing-followers');
  }

  if (new Set(lists.map((l) => folder(l.source.path))).size > 1) throw new ImportError('mixed-exports');
  for (const group of [followerFiles, followingFiles]) {
    const parts = new Set(group.map((l) => l.part));
    if (parts.size < group.length) throw new ImportError('mixed-exports');
    for (let n = 1; n <= Math.max(...parts); n += 1) {
      if (!parts.has(n)) throw new ImportError('missing-part', `${group[0]!.kind}_${n}.json`);
    }
  }

  let unreadable = 0;
  const load = async (group: typeof lists): Promise<Person[]> => {
    const people: Person[] = [];
    for (const { source, kind } of group) {
      const text = new TextDecoder().decode(await source.read());
      const list = parseList(text, kind, baseName(source.path));
      unreadable += list.unreadable;
      for (const p of list.people) people.push(p);
    }
    return dedupe(people);
  };
  const followers = await load(followerFiles);
  const following = await load(followingFiles);

  return {
    followers,
    following,
    unreadable,
    exportDate: guessDate(files, lists.map((l) => l.source), [...followers, ...following], now),
    username:
      files.map((f) => normalizeUsername(EXPORT_NAME.exec(f.name)?.[1])).find((n) => n !== null) ?? '',
  };
}
