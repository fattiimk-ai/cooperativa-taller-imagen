import Link from 'next/link';

import { PUBLIC_NAV } from '@/lib/nav';

export function SiteFooter() {
  return (
    <footer className="bg-brand text-screen print:hidden">
      <div aria-hidden className="sprockets border-t border-screen/20" />
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-12 sm:px-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="font-display text-4xl leading-none sm:text-5xl">
            Cooperativa
            <br />
            Taller Imagen
          </p>
          <p className="mt-3 flex items-center gap-2 text-screen/75">
            <span aria-hidden className="size-2 rounded-full bg-rec" />
            Cooperativa de trabajo desde 2014
          </p>
        </div>
        <nav aria-label="Pie de página" className="flex flex-col sm:flex-row sm:gap-6">
          {PUBLIC_NAV.map((l) => (
            <Link
              className="inline-flex min-h-11 items-center font-semibold text-screen/80 underline-offset-4 transition-colors hover:text-screen hover:underline"
              href={l.href}
              key={l.href}
            >
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
