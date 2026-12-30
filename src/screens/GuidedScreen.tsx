import { useEffect, useRef } from 'react';
import { formatWindow } from '../lib/dates';
import type { Overview } from '../lib/history';
import type { Session } from '../lib/types';
import { Avatar, Button, Progress } from '../ui/components';

export function GuidedScreen({
  session,
  overview,
  onAnswer,
  onBack,
  onStop,
}: {
  session: Session;
  overview: Overview;
  onAnswer: (result: 'done' | 'skipped') => void;
  onBack: () => void;
  onStop: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const name = session.queue[session.index] ?? '';
  useEffect(() => heading.current?.focus(), [name]);

  const departure = overview.departures.find((d) => d.username === name);
  const note = departure
    ? `Left ${formatWindow(departure.from, departure.to)}`
    : overview.isFollower.has(name)
      ? 'Follows you'
      : overview.partial
        ? 'Not in this followers list'
        : 'Doesn’t follow you back';

  return (
    <main className="screen">
      <div className="row">
        <div className="grow stack">
          <div className="strong">
            {session.index + 1} of {session.queue.length}
          </div>
          <Progress value={session.index} max={session.queue.length} />
        </div>
        <Button variant="secondary" onClick={onStop}>
          Stop
        </Button>
      </div>

      <div className="card stack center">
        <Avatar name={name} big />
        <h1 ref={heading} tabIndex={-1} className="subtitle handle">
          @{name}
        </h1>
        <p>{note}</p>
      </div>
      <p>Open the profile, tap Following, then Unfollow. Come back here and tap Done.</p>

      <div className="stack push">
        {/* A real link, so the person makes every click on Instagram themselves. */}
        <a
          className="button primary full"
          href={`https://www.instagram.com/${encodeURIComponent(name)}/`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Open profile<span className="sr-only"> of {name} on Instagram, in a new tab</span>
        </a>
        <div className="row">
          <Button variant="secondary" className="button secondary full" onClick={() => onAnswer('done')}>
            Done
          </Button>
          <Button variant="secondary" className="button secondary full" onClick={() => onAnswer('skipped')}>
            Skip
          </Button>
        </div>
        {session.index > 0 && (
          <Button variant="ghost" onClick={onBack}>
            Back to {session.queue[session.index - 1]}
          </Button>
        )}
      </div>
    </main>
  );
}
