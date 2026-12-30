import { useRef, useState, type DragEvent } from 'react';
import { ImportError } from '../lib/errors';
import { parseExport, type ParsedExport } from '../lib/parse';
import { Button, ScreenTitle } from '../ui/components';

export function ImportScreen({
  returning,
  onParsed,
  onBack,
}: {
  returning: boolean;
  onParsed: (parsed: ParsedExport) => void;
  onBack: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [over, setOver] = useState(false);
  const [error, setError] = useState('');

  const read = async (files: File[]) => {
    if (reading || files.length === 0) return;
    setReading(true);
    setError('');
    try {
      onParsed(await parseExport(files));
    } catch (e) {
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

      <section className="card stack-sm" aria-labelledby="how">
        <h2 id="how" className="section-title">
          1. Request your export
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

      <section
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
          2. Choose the file
        </h2>
        <p>Pick the ZIP. If your phone unzipped it, pick following.json and every followers file together.</p>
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
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <Button full aria-disabled={reading} onClick={() => !reading && input.current?.click()}>
          {reading ? 'Reading…' : 'Choose file'}
        </Button>
        <p role="status" className="sr-only">
          {reading ? 'Reading your export' : ''}
        </p>
      </section>

      <p className="small fine-print push">
        IG Followers Tracker is independent and not affiliated with Instagram or Meta.
      </p>
    </main>
  );
}
