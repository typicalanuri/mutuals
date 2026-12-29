import { describe, expect, it } from 'vitest';
import { ImportError, type ImportErrorCode } from '../src/lib/errors';
import { normalizeUsername, parseExport, readEntry } from '../src/lib/parse';
import { FOLDER, follower, following, jsonFile, zipFile } from './samples';

const NOW = new Date('2026-12-28T12:00:00').getTime();
const users = (people: { u: string }[]) => people.map((p) => p.u);

async function errorCode(files: File[]): Promise<ImportErrorCode> {
  const error = await parseExport(files, NOW).then(
    () => null,
    (e: unknown) => e,
  );
  if (!(error instanceof ImportError)) throw new Error(`Expected an ImportError, got ${error}`);
  return error.code;
}

describe('readEntry', () => {
  it('reads string_list_data[].value', () => {
    expect(readEntry(follower('noor.bakes', 5))).toEqual({ u: 'noor.bakes', t: 5 });
  });
  it('falls back to title', () => {
    expect(readEntry({ title: 'theo_climbs', string_list_data: [{ href: 'https://x.test' }] })).toEqual({
      u: 'theo_climbs',
    });
  });
  it.each([
    'https://www.instagram.com/maya.reads',
    'https://www.instagram.com/_u/maya.reads',
    'https://instagram.com/Maya.Reads/?hl=en',
  ])('falls back to the href %s', (href) => {
    expect(readEntry({ title: '', string_list_data: [{ href, value: '' }] })?.u).toBe('maya.reads');
  });
  it('gives up when there is no username', () => {
    expect(readEntry({ title: 'Not A Username', string_list_data: [] })).toBeNull();
    expect(readEntry(null)).toBeNull();
    expect(readEntry({ string_list_data: [{ href: 'https://example.com/someone' }] })).toBeNull();
  });
});

describe('normalizeUsername', () => {
  it('ignores case, spaces and a leading @', () => {
    expect(normalizeUsername(' @June.Makes ')).toBe('june.makes');
  });
  it('rejects anything that cannot be a username', () => {
    expect(normalizeUsername('june makes')).toBeNull();
    expect(normalizeUsername('a'.repeat(31))).toBeNull();
    expect(normalizeUsername('')).toBeNull();
  });
});

describe('parseExport', () => {
  it('reads a ZIP, joins split follower files and removes duplicates', async () => {
    const zip = zipFile('export.zip', {
      [`${FOLDER}followers_1.json`]: [follower('noor.bakes'), follower('Theo_Climbs')],
      [`${FOLDER}followers_2.json`]: [follower('theo_climbs'), follower('kai.surfs')],
      [`${FOLDER}following.json`]: following('noor.bakes', 'NOOR.bakes', 'pixel.pete'),
      [`${FOLDER}recently_unfollowed_profiles.json`]: { relationships_unfollowed_users: [follower('zed')] },
      [`${FOLDER}following_hashtags.json`]: { relationships_following_hashtags: [] },
      'media/photo.jpg': 'not really a photo',
    });
    const result = await parseExport([zip], NOW);
    expect(users(result.followers)).toEqual(['noor.bakes', 'theo_climbs', 'kai.surfs']);
    expect(users(result.following)).toEqual(['noor.bakes', 'pixel.pete']);
    expect(result.exportDate).toBe('2026-11-03');
    expect(result.unreadable).toBe(0);
  });

  it('reads loose JSON files in any order', async () => {
    const result = await parseExport(
      [
        jsonFile('following.json', following('a')),
        jsonFile('followers_2.json', [follower('c')]),
        jsonFile('followers_1 (1).json', { relationships_followers: [follower('b')] }),
      ],
      NOW,
    );
    expect(users(result.followers).sort()).toEqual(['b', 'c']);
    expect(users(result.following)).toEqual(['a']);
    expect(result.exportDate).toBe('2026-11-05');
  });

  it('takes the username and date from the ZIP name', async () => {
    const zip = zipFile('instagram-June.Makes-2026-11-20-aB3x.zip', {
      [`${FOLDER}followers_1.json`]: [],
      [`${FOLDER}following.json`]: following(),
    });
    expect(await parseExport([zip], NOW)).toMatchObject({ username: 'june.makes', exportDate: '2026-11-20' });
  });

  it('never dates an export before its newest follow, or in the future', async () => {
    const newest = new Date('2026-12-10T12:00:00').getTime() / 1000;
    const files = (modified: number) => [
      jsonFile('followers_1.json', [follower('a', newest)], modified),
      jsonFile('following.json', following(), modified),
    ];
    expect((await parseExport(files(Date.UTC(2026, 0, 1, 12)), NOW)).exportDate).toBe('2026-12-10');
    expect((await parseExport(files(Date.UTC(2030, 0, 1, 12)), NOW)).exportDate).toBe('2026-12-28');
  });

  it('counts entries it cannot read', async () => {
    const result = await parseExport(
      [
        jsonFile('followers_1.json', [follower('a'), { title: '', string_list_data: [] }]),
        jsonFile('following.json', following('a')),
      ],
      NOW,
    );
    expect(result.unreadable).toBe(1);
  });
});

describe('parseExport errors', () => {
  const followers = jsonFile('followers_1.json', [follower('a')]);
  const followingJson = jsonFile('following.json', following('a'));

  it('explains HTML exports', async () => {
    expect(
      await errorCode([
        zipFile('e.zip', { [`${FOLDER}followers_1.html`]: '<html>', [`${FOLDER}following.html`]: '<html>' }),
      ]),
    ).toBe('html');
    expect(await errorCode([jsonFile('start_here.html', '<html>')])).toBe('html');
    expect(await errorCode([jsonFile('followers_1.json', '<!doctype html>'), followingJson])).toBe('html');
  });

  it('names what is missing', async () => {
    expect(await errorCode([])).toBe('no-files');
    expect(await errorCode([followers])).toBe('missing-following');
    expect(await errorCode([followingJson])).toBe('missing-followers');
    expect(await errorCode([zipFile('e.zip', { 'media/a.json': {} })])).toBe('missing-both');
  });

  it('refuses a gap in the follower files, which would look like people left', async () => {
    expect(await errorCode([jsonFile('followers_2.json', [follower('a')]), followingJson])).toBe('missing-part');
  });

  it('refuses two exports at once', async () => {
    const zip = () =>
      zipFile('e.zip', { [`${FOLDER}followers_1.json`]: [], [`${FOLDER}following.json`]: following() });
    expect(await errorCode([zip(), zip()])).toBe('mixed-exports');
  });

  it('rejects damaged files', async () => {
    const whole = zipFile('e.zip', { [`${FOLDER}followers_1.json`]: [follower('a')] });
    expect(await errorCode([new File([whole.slice(0, whole.size - 40)], 'e.zip')])).toBe('bad-zip');
    expect(await errorCode([new File(['hello'], 'e.zip')])).toBe('bad-zip');
    expect(await errorCode([jsonFile('followers_1.json', '[{'), followingJson])).toBe('bad-json');
  });

  it('rejects JSON it does not recognize instead of reporting zero followers', async () => {
    expect(await errorCode([jsonFile('followers_1.json', { other: 1 }), followingJson])).toBe('unknown-format');
    expect(await errorCode([jsonFile('followers_1.json', [{ name: 'x' }]), followingJson])).toBe('unknown-format');
  });
});
