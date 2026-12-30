import { useRef, useState, type DragEvent } from 'react';
import { ImportError } from '../lib/errors';
import { parseExport, type ParsedExport } from '../lib/parse';
import { Button, DeleteAllDialog, ScreenTitle } from '../ui/components';

/** Adds newly picked files to the waiting ones. A file picked again replaces the earlier one. */
const merge = (waiting: File[], files: File[]) => [
  ...waiting.filter((w) => !files.some((f) => f.name === w.name)),
  ...files,
];

/** A complete new pick stands on its own. Otherwise it completes the files picked before. */
async function parseWith(waiting: File[], files: File[]): Promise<ParsedExport> {
  try {
    return await parseExport(files);
  } catch (e) {
    if (waiting.length === 0) throw e;
    return parseExport(merge(waiting, files));
  }
}

export function ImportScreen({
  returning,
  onParsed,
  onBack,
  onDeleteAll,
}: {
  returning: boolean;
  onParsed: (parsed: ParsedExport) => void;
  onBack: () => void;
  onDeleteAll: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [over, setOver] = useState(false);
  const [error, setError] = useState('');
  const [startingOver, setStartingOver] = useState(false);
  // Files picked one at a time wait here until the set is complete.
  const [waiting, setWaiting] = useState<File[]>([]);

  const read = async (files: File[]) => {
    if (reading || files.length === 0) return;
    setReading(true);
    setError('');
    try {
      onParsed(await parseWith(waiting, files));
    } catch (e) {
      const unfinished = e instanceof ImportError && e.code.startsWith('missing-') && e.code !== 'missing-both';
      setWaiting(unfinished ? merge(waiting, files) : []);
      setError(
        e instanceof ImportError
          ? e.message
          : 'This file couldn’t be read. Check that it finished downloading, then try again.',
      );
      setReading(false);
    }
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    void read([...e.dataTransfer.files]);
  };

  const how = (
    <section key="how" className="card stack-sm" aria-labelledby="how">
      <h2 id="how" className="section-title">
        {returning ? 'How to get a new export' : '1. Request your export'}
      </h2>
      <ol className="steps">
        <li>
          Open{' '}
          <a
            href="https://accountscenter.instagram.com/info_and_permissions/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Accounts Center
          </a>{' '}
          and choose <b>Export your information</b>, then <b>Create export</b>.
        </li>
        <li>
          Pick your Instagram profile, then <b>Export to device</b>.
        </li>
        <li>
          Under what to include, select only <b>Followers and following</b>.
        </li>
        <li>
          Change the date range from Last year to <b>All time</b>. Otherwise your older followers are left
          out.
        </li>
        <li>
          Set the format to <b>JSON</b>.
        </li>
        <li>Start the export. Instagram emails you when the download is ready.</li>
      </ol>
      <p className="small">Instagram sometimes renames these options.</p>
    </section>
  );
  const choose = (
    <section
      key="choose"
      className={`card drop stack-sm${over ? ' over' : ''}`}
      aria-labelledby="choose"
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
    >
      <h2 id="choose" className="section-title">
        {returning ? 'Choose the new file' : '2. Choose the file'}
      </h2>
      <p>Pick the ZIP. JSON files work too: you need following.json and every followers file, together or one after another.</p>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept=".zip,.json,.html,application/zip,application/json"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          void read(files);
        }}
      />
      {waiting.length > 0 && (
        <p>
          Ready so far: <b className="handle">{waiting.map((f) => f.name).join(', ')}</b>
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <Button full aria-disabled={reading} onClick={() => !reading && input.current?.click()}>
        {reading ? 'Reading…' : waiting.length > 0 ? 'Choose the next file' : 'Choose file'}
      </Button>
      <p role="status" className="sr-only">
        {reading ? 'Reading your export' : ''}
      </p>
    </section>
  );

  return (
    <main className="screen">
      <div className="row between">
        <div className="wordmark">IG Followers Tracker</div>
        {returning && (
          <Button variant="ghost" onClick={onBack}>
            Back
          </Button>
        )}
      </div>
      <div className="stack-sm">
        <ScreenTitle>{returning ? 'Add a new export' : 'See who stopped following you'}</ScreenTitle>
        <p className="lead">
          {returning
            ? 'IG Followers Tracker compares it with your earlier exports to find who left.'
            : 'IG Followers Tracker reads the export Instagram gives you. It never asks for your password, and your data stays in this browser.'}
        </p>
      </div>

      {returning ? [choose, how] : [how, choose]}

      {returning && (
        <section className="stack-sm" aria-labelledby="over">
          <h2 id="over" className="section-title">
            Start over
          </h2>
          <p>Adding a file keeps your history. To begin again with nothing saved, delete it first.</p>
          <Button full variant="secondary" onClick={() => setStartingOver(true)}>
            Start over
          </Button>
        </section>
      )}

      <p className="small fine-print push">
        IG Followers Tracker is independent and not affiliated with Instagram or Meta.
      </p>
      {startingOver && (
        <DeleteAllDialog
          title="Start over?"
          onDelete={onDeleteAll}
          onClose={() => setStartingOver(false)}
        />
      )}
    </main>
  );
}
