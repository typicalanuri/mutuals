import { useState, type FormEvent } from 'react';
import { followersStart, isPartial } from '../lib/coverage';
import { formatDay, isDay, toDay } from '../lib/dates';
import { looksIncomplete, sortImports } from '../lib/history';
import { normalizeUsername, type ParsedExport } from '../lib/parse';
import type { ImportRecord, NewImport } from '../lib/types';
import { Avatar, Button, countOf, PartialNotice, ScreenTitle } from '../ui/components';

export function ConfirmScreen({
  parsed,
  savedUsername,
  imports,
  onConfirm,
  onChooseAnother,
}: {
  parsed: ParsedExport;
  savedUsername: string;
  imports: ImportRecord[];
  onConfirm: (username: string, record: NewImport) => void;
  onChooseAnother: () => void;
}) {
  const [name, setName] = useState(parsed.username || savedUsername);
  const [day, setDay] = useState(parsed.exportDate);
  const [errors, setErrors] = useState<{ name?: string; day?: string }>({});

  const username = normalizeUsername(name);
  const today = toDay(Date.now());
  const goodDay = isDay(day) && day <= today;
  const record: NewImport = {
    exportDate: day,
    importedAt: Date.now(),
    followers: parsed.followers,
    following: parsed.following,
  };
  const partial = isPartial(record);
  const start = followersStart(record);
  const latest = sortImports(imports.filter((i) => !isPartial(i))).at(-1);

  const warnings: string[] = [];
  if (savedUsername && username && username !== savedUsername) {
    warnings.push(
      `Your saved history is for @${savedUsername}. Only continue if you renamed that account. For a different account, delete your data in Settings first.`,
    );
  }
  if (goodDay && !partial && looksIncomplete(imports, record)) {
    warnings.push(
      'A lot of your followers are missing from this file. Check that the export was set to “All time” and is for the right account.',
    );
  }
  if (goodDay && latest && day < latest.exportDate) {
    warnings.push(
      `This is older than your latest export (${formatDay(latest.exportDate)}). It will fill in your history, and your lists will stay as they are.`,
    );
  }
  if (parsed.unreadable > 0) {
    warnings.push(`${countOf(parsed.unreadable, 'entry', 'entries')} had no username and will be left out.`);
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next = {
      ...(username ? {} : { name: 'Enter your username. It can have letters, numbers, dots and underscores.' }),
      ...(goodDay ? {} : { day: 'Enter the day you requested the export. It can’t be in the future.' }),
    };
    setErrors(next);
    if (username && goodDay) onConfirm(username, partial ? { ...record, complete: true } : record);
    else document.getElementById(next.name ? 'username' : 'export-date')?.focus();
  };

  return (
    <main className="screen">
      <div className="wordmark">IG Followers Tracker</div>
      <ScreenTitle>{partial ? 'Some followers are missing' : 'Lists found. Is this you?'}</ScreenTitle>
      {partial && <PartialNotice start={start} />}
      <form className="stack-sm grow" onSubmit={submit} noValidate>
        <div className="card stack center">
          <Avatar name={username ?? '?'} big />
          <div className="subtitle handle">{username ? `@${username}` : 'Your account'}</div>
          <p>
            {countOf(parsed.followers.length, 'follower')} ·{' '}
            {parsed.following.length.toLocaleString('en-US')} following
          </p>
        </div>

        <label className="field">
          <span>Your Instagram username</span>
          <input
            id="username"
            className="input"
            value={name}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? 'username-error' : undefined}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        {errors.name && (
          <p id="username-error" role="alert" className="error">
            {errors.name}
          </p>
        )}

        <label className="field">
          <span>Date of this export</span>
          <input
            id="export-date"
            className="input"
            type="date"
            max={today}
            value={day}
            aria-invalid={!!errors.day}
            aria-describedby={errors.day ? 'day-error day-help' : 'day-help'}
            onChange={(e) => setDay(e.target.value)}
          />
        </label>
        <p id="day-help" className="small">
          This is our best guess. Correct it if it’s wrong, because it’s used to show when people left.
        </p>
        {errors.day && (
          <p id="day-error" role="alert" className="error">
            {errors.day}
          </p>
        )}

        <div role="status" className="stack">
          {warnings.map((w) => (
            <p key={w} className="notice">
              {w}
            </p>
          ))}
        </div>

        <div className="stack push">
          {partial ? (
            <>
              <Button full onClick={onChooseAnother}>
                Choose another file
              </Button>
              <Button full variant="secondary" type="submit">
                This is my full list
              </Button>
            </>
          ) : (
            <>
              <Button full type="submit">
                Yes, show my lists
              </Button>
              <Button full variant="secondary" onClick={onChooseAnother}>
                Choose another file
              </Button>
            </>
          )}
        </div>
      </form>
    </main>
  );
}
