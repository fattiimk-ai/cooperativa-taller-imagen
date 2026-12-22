import Link from 'next/link';

import { NavLink } from '@/components/nav-link';
import { SignOutButton } from '@/components/sign-out-button';
import { PUBLIC_NAV, ROLE_LABEL, ROLE_NAV } from '@/lib/nav';
import { getViewer } from '@/lib/viewer';

const quiet =
  'inline-flex min-h-11 items-center rounded-md px-2 text-[0.95rem] font-semibold text-screen/85 transition-colors hover:text-screen sm:px-3';

/** El logo es el nombre compuesto en tipografía. */
export function Wordmark() {
  return (
    <span className="block font-display leading-none">
      <span className="block text-[0.8rem] tracking-[0.34em] text-screen/70">Cooperativa</span>
      <span className="flex items-center gap-1.5 whitespace-nowrap text-2xl sm:text-[1.7rem]">
        Taller Imagen
        <span aria-hidden className="size-2 rounded-full bg-rec" />
      </span>
    </span>
  );
}

export async function SiteHeader() {
  const viewer = await getViewer();
  const links = !viewer ? PUBLIC_NAV : viewer.role === 'alumno' ? [...ROLE_NAV.alumno, ...PUBLIC_NAV] : ROLE_NAV[viewer.role];
  const items = links.map((l) => <NavLink href={l.href} key={l.href} label={l.label} />);

  return (
    <header className="sticky top-0 z-20 bg-brand text-screen print:hidden">
      <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
        <Link className="shrink-0 py-2" href="/">
          <Wordmark />
        </Link>
        {!viewer && (
          <nav aria-label="Secciones" className="hidden flex-1 justify-center gap-1 self-stretch md:flex [&>a]:min-h-16">
            {items}
          </nav>
        )}
        <div className="flex shrink-0 items-center sm:gap-1">
          {viewer ? (
            <>
              <span className="mr-2 hidden border border-screen/40 px-2 py-0.5 font-display text-base sm:inline">
                {ROLE_LABEL[viewer.role]}
              </span>
              <Link className={quiet} href="/account" title={viewer.name}>
                Cuenta
              </Link>
              <SignOutButton className={`${quiet} cursor-pointer`} />
            </>
          ) : (
            <>
              <Link className={quiet} href="/login">
                Ingresar
              </Link>
              <Link
                className="inline-flex min-h-11 items-center whitespace-nowrap rounded-md bg-screen px-3 text-[0.95rem] font-bold text-brand transition-colors hover:bg-white sm:px-4"
                href="/register"
              >
                Crear cuenta
              </Link>
            </>
          )}
        </div>
      </div>

      {/* pista de la línea de tiempo: se desliza en pantallas angostas */}
      <div className={`border-t border-screen/15 ${viewer ? '' : 'md:hidden'}`}>
        <div className="mx-auto flex max-w-6xl items-stretch px-1 sm:px-3">
          {viewer && (
            <span className="flex shrink-0 items-center border-r border-screen/20 px-3 font-display text-base text-screen/70 sm:hidden">
              {ROLE_LABEL[viewer.role]}
            </span>
          )}
          <nav aria-label="Secciones" className="relative flex min-w-0 flex-1 overflow-x-auto [scrollbar-width:thin]">
            {items}
          </nav>
        </div>
      </div>
      <div aria-hidden className="ruler h-1.5 border-b-2 border-rec" />
    </header>
  );
}
