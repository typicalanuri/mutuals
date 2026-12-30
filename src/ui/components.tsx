import { formatDay } from '../lib/dates';
import type { Day } from '../lib/types';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  type ButtonHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react';

type Variant = 'primary' | 'secondary' | 'ghost';

export function Button({
  variant = 'primary',
  full = false,
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; full?: boolean }) {
  return <button type={type} className={`button ${variant}${full ? ' full' : ''}`} {...rest} />;
}

export function Avatar({ name, big = false }: { name: string; big?: boolean }) {
  // Some usernames start with a dot or underscore, which makes a poor initial.
  const initial = (/[a-z0-9]/i.exec(name)?.[0] ?? '?').toUpperCase();
  return (
    <div className={`avatar${big ? ' big' : ''}`} aria-hidden="true">
      {initial}
    </div>
  );
}

/** The main heading of a screen. It takes focus on arrival, so screen readers announce the change. */
export function ScreenTitle({ className = 'title', children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return (
    <h1 ref={ref} tabIndex={-1} className={className}>
      {children}
    </h1>
  );
}

export function Progress({ value, max }: { value: number; max: number }) {
  return (
    <div className="progress" aria-hidden="true">
      <div style={{ width: `${max ? Math.round((value / max) * 100) : 0}%` }} />
    </div>
  );
}

export function Check() {
  return (
    <svg aria-hidden="true" width="44" height="44" viewBox="0 0 44 44" style={{ flex: 'none' }}>
      <circle cx="22" cy="22" r="22" fill="#F2E4E1" />
      <path
        d="M14.5 22.5l5 5 10-11"
        fill="none"
        stroke="#3D3632"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Explains a followers list that was cut off by the export's date range, and how to fix it. */
export function PartialNotice({ start, children }: { start: Day | null; children?: ReactNode }) {
  return (
    <div className="notice stack">
      <p>
        <b>
          {start
            ? `This export only has followers since ${formatDay(start)}.`
            : 'This export has no followers in it.'}
        </b>{' '}
        Instagram leaves out older ones unless you choose “All time”, so people who follow you would look like
        they don’t.
      </p>
      <p>Request a new export and change the date range from “Last year” to “All time”.</p>
      {children}
    </div>
  );
}

/** A native modal dialog: the browser traps focus, closes on Escape and restores focus. */
export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  // A layout effect closes the dialog before React removes it, which is what lets focus go back.
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    heading.current?.focus();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="stack-sm">
        <h2 id="dialog-title" ref={heading} tabIndex={-1} className="subtitle">
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  );
}

export function DeleteAllDialog({
  title,
  onDelete,
  onClose,
}: {
  title: string;
  onDelete: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog title={title} onClose={onClose}>
      <p>
        This deletes your exports, history, Keep choices and progress from this browser. It can’t be undone.
      </p>
      <div className="stack">
        <Button
          full
          onClick={() => {
            onClose();
            onDelete();
          }}
        >
          Delete everything
        </Button>
        <Button full variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </Dialog>
  );
}

export interface TabItem<T extends string> {
  id: T;
  label: string;
  count: number | null;
}

export function Tabs<T extends string>({
  items,
  current,
  onPick,
}: {
  items: TabItem<T>[];
  current: T;
  onPick: (id: T) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const onKeyDown = (e: KeyboardEvent) => {
    const at = items.findIndex((t) => t.id === current);
    const target = {
      ArrowRight: (at + 1) % items.length,
      ArrowLeft: (at - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    }[e.key];
    if (target === undefined) return;
    e.preventDefault();
    onPick(items[target]!.id);
    list.current?.querySelectorAll<HTMLElement>('[role=tab]')[target]?.focus();
  };
  return (
    <div className="tabs" role="tablist" aria-label="Your lists" ref={list} onKeyDown={onKeyDown}>
      {items.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          id={`tab-${t.id}`}
          aria-controls="panel"
          aria-selected={t.id === current}
          tabIndex={t.id === current ? 0 : -1}
          className="tab"
          onClick={() => onPick(t.id)}
        >
          <span className="count">
            {t.count === null ? (
              <>
                <span aria-hidden="true">–</span>
                <span className="sr-only">Not known yet</span>
              </>
            ) : (
              t.count.toLocaleString('en-US')
            )}
          </span>
          <span>{t.label}</span>
        </button>
      ))}
    </div>
  );
}

export const countOf = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
