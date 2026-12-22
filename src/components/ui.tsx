import Link from 'next/link';
import type { ReactNode } from 'react';

// The app-page pieces every dashboard, list, admin and detail page uses (_system-docs/design.md §3–4). They read the
// project's tokens (bg-brand, font-display), so a new look in globals.css restyles every page at once.

const base =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md border-2 px-5 py-2 text-center text-base font-bold leading-tight transition-colors disabled:cursor-not-allowed disabled:opacity-50';

export const button = {
  primary: `${base} border-brand bg-brand text-white hover:bg-brand/80`,
  secondary: `${base} border-brand/30 bg-white text-brand hover:border-brand hover:bg-screen`,
};
export const input =
  'mt-1.5 min-h-11 w-full rounded-md border border-brand/35 bg-white px-3 py-2 text-base text-brand transition-colors placeholder:text-muted focus:border-brand';

/** An app page: the screen-white surface, the title row (title, one line, the main action), then the content. */
export function AppPage(props: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-[70dvh] bg-screen print:min-h-0 print:bg-white">
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 print:p-0">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-brand pb-4 print:hidden">
          <div className="min-w-0">
            <h1 className="break-words font-display text-4xl leading-none sm:text-5xl">{props.title}</h1>
            {props.description && <p className="mt-2 max-w-prose text-muted">{props.description}</p>}
          </div>
          {props.action}
        </div>
        <div className="mt-6 grid grid-cols-1 gap-6 print:mt-0">{props.children}</div>
      </main>
    </div>
  );
}

/** A white card; `title` (with `action` on its right) gives it a header row. */
export function Card(props: {
  title?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`min-w-0 rounded-lg border border-brand/20 bg-white ${props.className ?? ''}`}>
      {props.title && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-brand/15 px-4 py-3 sm:px-6">
          <h2 className="min-w-0 break-words font-display text-2xl leading-none">{props.title}</h2>
          {props.action}
        </div>
      )}
      <div className="p-4 sm:p-6">{props.children}</div>
    </section>
  );
}

/** One figure of a dashboard: put 2–4 in `grid gap-4 sm:grid-cols-2 lg:grid-cols-4`. */
export function Stat(props: { label: ReactNode; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="min-w-0 rounded-lg border border-brand/20 border-t-4 border-t-brand bg-white px-4 py-4 sm:px-5">
      <p className="font-semibold text-muted">{props.label}</p>
      <p className="mt-1 break-words font-display text-5xl leading-none tabular-nums sm:text-6xl">{props.value}</p>
      {props.hint && <p className="mt-2 text-sm text-muted">{props.hint}</p>}
    </div>
  );
}

type Tone = 'green' | 'amber' | 'red' | 'blue' | 'gray';

const tones: Record<Tone, [string, string]> = {
  green: ['border-ok bg-ok/15 text-ok-ink', 'bg-ok'],
  amber: ['border-warn bg-warn/20 text-warn-ink', 'bg-warn'],
  red: ['border-rec bg-rec/10 text-rec-ink', 'bg-rec'],
  blue: ['border-info bg-info/10 text-info-ink', 'bg-info'],
  gray: ['border-muted/50 bg-muted/10 text-brand/80', 'bg-muted'],
};
/** A status pill: green = done/paid, amber = pending, red = overdue/failed, blue = new/in progress, gray = draft. */
export function Badge(props: { tone?: Tone; children: ReactNode }) {
  const [pill, dot] = tones[props.tone ?? 'gray'];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-sm font-bold leading-snug ${pill}`}>
      <span aria-hidden className={`size-2 shrink-0 rounded-full ${dot}`} />
      {props.children}
    </span>
  );
}

/** What an empty list or a first-run dashboard shows: a title, one line of help and the action that fills it. */
export function EmptyState(props: { title: ReactNode; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-4 py-10 text-center">
      <div aria-hidden className="w-16 -rotate-6 border-2 border-brand">
        <div className="clap-stripes h-3 border-b-2 border-brand" />
        <div className="h-8 bg-brand" />
      </div>
      <p className="mt-5 font-display text-2xl leading-tight">{props.title}</p>
      {props.text && <p className="mt-1 max-w-sm text-muted">{props.text}</p>}
      {props.action && <div className="mt-5">{props.action}</div>}
    </div>
  );
}

/** A clapperboard: the card of one encounter (scene = what, take = its number, date already formatted). */
export function Slate(props: { scene: string; take: string | number; date: string; children: ReactNode }) {
  return (
    <article className="min-w-0 break-inside-avoid overflow-hidden rounded-lg border-2 border-brand bg-white">
      <div aria-hidden className="clap-stripes h-4 border-b-2 border-brand" />
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] bg-brand text-screen">
        <div className="col-span-2 border-b border-screen/30 px-4 py-2">
          <dt className="text-xs font-semibold text-screen/65">Escena</dt>
          <dd className="break-words font-display text-2xl leading-tight">{props.scene}</dd>
        </div>
        <div className="min-w-20 border-r border-screen/30 px-4 py-2">
          <dt className="text-xs font-semibold text-screen/65">Toma</dt>
          <dd className="font-display text-2xl leading-tight tabular-nums">{props.take}</dd>
        </div>
        <div className="min-w-0 px-4 py-2">
          <dt className="text-xs font-semibold text-screen/65">Fecha</dt>
          <dd className="break-words font-display text-2xl leading-tight tabular-nums">{props.date}</dd>
        </div>
      </dl>
      <div className="p-4">{props.children}</div>
    </article>
  );
}

const clips: Record<Tone, [string, string]> = {
  gray: ['bg-muted text-white', 'Programado'],
  green: ['bg-ok text-brand', 'Presente o cerrado'],
  red: ['bg-rec text-brand', 'Ausente'],
  amber: ['bg-warn text-brand', 'Justificado'],
  blue: ['bg-info text-brand', 'Próximo'],
};

/** A commission's encounters as a video-editing timeline; it scrolls sideways inside itself. */
export function Timeline(props: { items: { id: string; label: string; sub: string; tone: Tone; href?: string }[] }) {
  const present = (Object.keys(clips) as Tone[]).filter((t) => props.items.some((i) => i.tone === t));
  return (
    <div className="min-w-0 max-w-full overflow-hidden rounded-lg bg-brand text-screen">
      <div
        aria-label="Línea de tiempo de encuentros"
        className="overflow-x-auto [scrollbar-color:var(--color-muted)_transparent] [scrollbar-width:thin] print:overflow-visible"
        role="region"
        tabIndex={0}
      >
        <ol className="flex w-max min-w-full items-stretch gap-1 px-3 pb-3 print:w-auto print:flex-wrap">
          {props.items.map((item, n) => {
            const [color, state] = clips[item.tone];
            const clip = (
              <>
                <span className="block break-words font-display text-xl leading-none">{item.label}</span>
                <span className="mt-1 block break-words text-sm font-semibold leading-snug">{item.sub}</span>
                <span className="sr-only">, {state}</span>
              </>
            );
            const box = `block min-h-20 flex-1 rounded-sm px-2.5 py-2 ${color}`;
            return (
              <li className="relative flex w-32 shrink-0 flex-col sm:w-36" key={item.id}>
                <span aria-hidden className="ruler mb-1.5 block h-7 pt-1.5 text-xs tabular-nums text-screen/60">
                  {String(n + 1).padStart(2, '0')}
                </span>
                {item.tone === 'blue' && (
                  <span aria-hidden className="pointer-events-none absolute inset-y-0 -left-[3px] w-0.5 bg-rec">
                    <span className="absolute -left-[5px] top-0 border-x-[6px] border-t-8 border-x-transparent border-t-rec" />
                  </span>
                )}
                {item.href ? (
                  <Link className={`${box} transition hover:brightness-110 focus-visible:-outline-offset-4 focus-visible:outline-screen`} href={item.href}>
                    {clip}
                  </Link>
                ) : (
                  <div className={box}>{clip}</div>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      <ul aria-hidden className="flex flex-wrap gap-x-4 gap-y-1 border-t border-screen/20 px-3 py-2 text-sm text-screen/80">
        {present.map((t) => (
          <li className="flex items-center gap-1.5" key={t}>
            <span className={`size-3 rounded-sm ${clips[t][0]}`} />
            {clips[t][1]}
          </li>
        ))}
      </ul>
    </div>
  );
}
