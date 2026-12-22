'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

/** Un enlace del encabezado: marca la sección actual y, en la fila deslizable del celular, la deja a la vista. */
export function NavLink({ href, label }: { href: string; label: string }) {
  const path = usePathname();
  const active = href === '/' || href === '/gestion' ? path === href : path === href || path.startsWith(`${href}/`);
  const ref = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const el = ref.current;
    const row = el?.parentElement;
    if (active && el && row && row.scrollWidth > row.clientWidth) row.scrollLeft = el.offsetLeft - 16;
  }, [active]);

  return (
    <Link
      aria-current={active ? 'page' : undefined}
      className={`inline-flex min-h-11 shrink-0 items-center whitespace-nowrap border-b-[3px] px-3 pt-[3px] text-[0.95rem] font-semibold transition-colors -outline-offset-4 ${
        active ? 'border-rec text-screen' : 'border-transparent text-screen/75 hover:border-screen/40 hover:text-screen'
      }`}
      href={href}
      ref={ref}
    >
      {label}
    </Link>
  );
}
