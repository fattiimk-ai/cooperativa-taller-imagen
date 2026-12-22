import type { ReactNode } from 'react';

import { Badge, input } from '@/components/ui';
import type { EnrollmentStatus } from '@/db/schema';
import type { Cursada } from '@/domain/cursadas';
import { fmtDate, money } from '@/domain/dates';
import type { InstallmentState } from '@/domain/rules';

type Tone = 'green' | 'amber' | 'red' | 'blue' | 'gray';
export const STATUS: Record<EnrollmentStatus, [string, Tone]> = {
  preinscripta: ['Preinscripta', 'amber'], confirmada: ['Confirmada', 'blue'], cursando: ['Cursando', 'blue'], finalizada: ['Finalizada', 'gray'],
  certificada: ['Certificada', 'green'], vencida: ['Vencida', 'red'], baja: ['Baja', 'red'], cancelada: ['Cancelada', 'gray'],
};
const INSTALLMENT: Record<InstallmentState, Tone> = { Pagada: 'green', Pendiente: 'amber', Vencida: 'red', 'Becada parcial': 'blue', Anulada: 'gray' };

export const StatusBadge = ({ status }: { status: EnrollmentStatus }) => <Badge tone={STATUS[status][1]}>{STATUS[status][0]}</Badge>;
export const InstallmentBadge = ({ state }: { state: InstallmentState }) => <Badge tone={INSTALLMENT[state]}>{state}</Badge>;
export const pct = (n: number | null) => (n === null ? 'Sin datos' : `${String(n)} %`);

export function Field({ label, children, ...props }: { label: string; children?: ReactNode } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      {children ?? <input className={input} required {...props} />}
    </label>
  );
}
export function Select({ label, options, ...props }: { label: string; options: [string, string][] } & React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      <select className={input} required {...props}>
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </label>
  );
}
export function PersonFields({ me }: { me?: { name: string; doc: string; phone: string; email: string } | null }) {
  return (
    <>
      <Field label="Nombre y apellido" name="name" autoComplete="name" defaultValue={me?.name} />
      <Field label="Documento" name="doc" defaultValue={me?.doc} />
      <Field label="Teléfono" name="phone" type="tel" autoComplete="tel" defaultValue={me?.phone} />
      <Field label="E-mail" name="email" type="email" autoComplete="email" defaultValue={me?.email} />
    </>
  );
}

/** Cuotas de una cursada: la ficha, el portal y el recibo muestran los mismos importes. */
export function Installments({ c, action }: { c: Cursada; action?: (line: Cursada['money']['lines'][number]) => ReactNode }) {
  return (
    <ul className="divide-y divide-brand/10">
      {c.money.lines.map((l) => (
        <li className="py-3" key={l.id}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">Cuota {l.number} · vence {fmtDate(l.dueDate)}</span>
            <span className="flex items-center gap-2">
              <InstallmentBadge state={l.state} />
              <b className="tabular-nums">{money(l.state === 'Anulada' ? l.base : l.total)}</b>
            </span>
          </div>
          {(l.discount > 0 || l.surcharge > 0) && (
            <p className="text-sm text-muted">
              Cuota {money(l.base)}{l.discount > 0 && ` − beca ${money(l.discount)}`}{l.surcharge > 0 && ` + recargo ${money(l.surcharge)}`}
            </p>
          )}
          {action?.(l)}
        </li>
      ))}
    </ul>
  );
}
