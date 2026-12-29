import { inflateSync } from 'fflate';
import { ImportError } from './errors';

export interface ZipEntry {
  path: string;
  /** Last-modified time in ms, or null when the ZIP doesn't carry a usable one. */
  modified: number | null;
  read(): Promise<Uint8Array>;
}

const END_OF_DIRECTORY = 0x06054b50;
const DIRECTORY_ENTRY = 0x02014b50;
const LOCAL_ENTRY = 0x04034b50;

async function view(blob: Blob, start: number, end: number): Promise<DataView> {
  return new DataView(await blob.slice(start, end).arrayBuffer());
}

function dosTime(date: number, time: number): number | null {
  const year = 1980 + (date >> 9);
  const month = (date >> 5) & 15;
  const day = date & 31;
  if (year < 2010 || month < 1 || day < 1) return null;
  return new Date(year, month - 1, day, time >> 11, (time >> 5) & 63).getTime();
}

/**
 * Lists a ZIP by reading only its directory, and reads single files on demand.
 * A full Instagram export can hold gigabytes of photos, too much to load on a phone.
 */
export async function listZip(blob: Blob): Promise<ZipEntry[]> {
  const tailStart = Math.max(0, blob.size - 22 - 0xffff);
  const tail = await view(blob, tailStart, blob.size);
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== END_OF_DIRECTORY) end -= 1;
  if (end < 0) throw new ImportError('bad-zip');

  const count = tail.getUint16(end + 10, true);
  const size = tail.getUint32(end + 12, true);
  const offset = tail.getUint32(end + 16, true);
  if (count === 0xffff || offset === 0xffffffff) throw new ImportError('zip-too-big');
  if (offset + size > blob.size) throw new ImportError('bad-zip');

  const dir = await view(blob, offset, offset + size);
  const entries: ZipEntry[] = [];
  let at = 0;
  for (let i = 0; i < count; i += 1) {
    if (at + 46 > dir.byteLength || dir.getUint32(at, true) !== DIRECTORY_ENTRY) {
      throw new ImportError('bad-zip');
    }
    const method = dir.getUint16(at + 10, true);
    const time = dir.getUint16(at + 12, true);
    const date = dir.getUint16(at + 14, true);
    const packed = dir.getUint32(at + 20, true);
    const nameLength = dir.getUint16(at + 28, true);
    const skip = dir.getUint16(at + 30, true) + dir.getUint16(at + 32, true);
    const local = dir.getUint32(at + 42, true);
    const path = new TextDecoder().decode(new Uint8Array(dir.buffer, at + 46, nameLength));
    at += 46 + nameLength + skip;
    if (path.endsWith('/')) continue;

    entries.push({
      path,
      modified: dosTime(date, time),
      read: async () => {
        const head = await view(blob, local, local + 30);
        if (head.byteLength < 30 || head.getUint32(0, true) !== LOCAL_ENTRY) {
          throw new ImportError('bad-zip');
        }
        const start = local + 30 + head.getUint16(26, true) + head.getUint16(28, true);
        const data = new Uint8Array(await blob.slice(start, start + packed).arrayBuffer());
        if (method === 0) return data;
        if (method !== 8) throw new ImportError('bad-zip');
        try {
          return inflateSync(data);
        } catch {
          throw new ImportError('bad-zip');
        }
      },
    });
  }
  return entries;
}
