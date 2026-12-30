import { useState } from 'react';
import { isPartial } from '../lib/coverage';
import { formatDay } from '../lib/dates';
import { compareImports, sortImports } from '../lib/history';
import type { ImportRecord } from '../lib/types';
import { Button, countOf, Dialog, ScreenTitle } from '../ui/components';

export function SettingsScreen({
  username,
  imports,
  onBack,
  onImport,
  onRemoveImport,
  onDeleteAll,
}: {
  username: string;
  imports: ImportRecord[];
  onBack: () => void;
  onImport: () => void;
  onRemoveImport: (id: number) => void;
  onDeleteAll: () => void;
}) {
  const [asking, setAsking] = useState<ImportRecord | 'all' | null>(null);
  const sorted = sortImports(imports);

  return (
    <main className="screen">
      <div className="row between">
        <div className="wordmark">IG Followers Tracker</div>
        <Button variant="ghost" onClick={onBack}>
          Back
        </Button>
      </div>
      <ScreenTitle>Settings</ScreenTitle>

      <section className="stack-sm" aria-labelledby="exports">
        <h2 id="exports" className="section-title">
          Your exports
        </h2>
        <ul className="people">
          {sorted
            .map((record, i) => ({
              record,
              partial: isPartial(record),
              before: sorted.slice(0, i).findLast((r) => !isPartial(r)),
            }))
            .reverse()
            .map(({ record, partial, before }) => (
              <li key={record.id} className="person">
                <div className="person-text">
                  <div className="person-name">{formatDay(record.exportDate)}</div>
                  <div className="person-note">
                    {countOf(record.followers.length, 'follower')}
                    {partial && `. Not compared: older followers are missing`}
                    {!partial &&
                      before &&
                      `, ${compareImports(before, record).length.toLocaleString('en-US')} left and ${compareImports(record, before).length.toLocaleString('en-US')} joined`}
                  </div>
                </div>
                {sorted.length > 1 && (
                  <Button variant="secondary" onClick={() => setAsking(record)}>
                    Remove<span className="sr-only"> the export from {formatDay(record.exportDate)}</span>
                  </Button>
                )}
              </li>
            ))}
        </ul>
        <Button full onClick={onImport}>
          Add a new export
        </Button>
      </section>

      <section className="stack-sm" aria-labelledby="data">
        <h2 id="data" className="section-title">
          Your data
        </h2>
        <p>
          Everything about @{username} is saved in this browser only. Keep your export files too: browsers can
          clear saved data, and adding the files again brings your history back.
        </p>
        <Button full variant="secondary" onClick={() => setAsking('all')}>
          Delete all my data
        </Button>
      </section>

      <p className="small fine-print push">IG Followers Tracker is independent and not affiliated with Instagram or Meta.</p>

      {asking && (
        <Dialog
          title={asking === 'all' ? 'Delete all your data?' : `Remove the ${formatDay(asking.exportDate)} export?`}
          onClose={() => setAsking(null)}
        >
          <p>
            {asking === 'all'
              ? 'This deletes your exports, history, Keep choices and progress from this browser. It can’t be undone.'
              : 'People who left will be worked out again from the exports that remain.'}
          </p>
          <div className="stack">
            <Button
              full
              onClick={() => {
                setAsking(null);
                if (asking === 'all') onDeleteAll();
                else onRemoveImport(asking.id);
              }}
            >
              {asking === 'all' ? 'Delete everything' : 'Remove export'}
            </Button>
            <Button full variant="secondary" onClick={() => setAsking(null)}>
              Cancel
            </Button>
          </div>
        </Dialog>
      )}
    </main>
  );
}
