export type ImportErrorCode =
  | 'no-files'
  | 'html'
  | 'bad-zip'
  | 'zip-too-big'
  | 'bad-json'
  | 'unknown-format'
  | 'missing-both'
  | 'missing-followers'
  | 'missing-following'
  | 'missing-part'
  | 'mixed-exports';

const MESSAGES: Record<ImportErrorCode, (detail: string) => string> = {
  'no-files': () => 'Choose the ZIP from Instagram, or the JSON files inside it.',
  html: () =>
    'This export is in HTML format, which IG Followers Tracker can’t read. Request a new export and set the format to JSON.',
  'bad-zip': () =>
    'This ZIP can’t be opened. The download may be incomplete, so try downloading it again.',
  'zip-too-big': () =>
    'This ZIP is too large to read here. Unzip it and choose the followers and following JSON files, or request an export with only “Followers and following”.',
  'bad-json': (file) => `${file} isn’t valid JSON. Try downloading the export again.`,
  'unknown-format': (file) =>
    `IG Followers Tracker couldn’t find any usernames in ${file}. Instagram may have changed its export format.`,
  'missing-both': () =>
    'No followers or following files were found. Request an export that includes “Followers and following”, in JSON format.',
  'missing-followers': () =>
    'The followers file is missing. Choose followers_1.json as well (and followers_2.json and so on, if you have them).',
  'missing-following': () => 'The following file is missing. Choose following.json as well.',
  'missing-part': (file) =>
    `${file} is missing, so some followers would look like they left. Choose all the followers files together.`,
  'mixed-exports': () =>
    'These files come from more than one export or account. Choose the files from one export at a time.',
};

export class ImportError extends Error {
  constructor(
    readonly code: ImportErrorCode,
    detail = '',
  ) {
    super(MESSAGES[code](detail));
    this.name = 'ImportError';
  }
}
