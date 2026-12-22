'use client';

// Todo formulario que escribe pasa por acá: id de envío (se conserva si se corta la conexión), revisión esperada,
// mensaje del resultado y, ante un conflicto, «Actualizar datos». Lo escrito no se borra si algo se rechaza.
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition, type FormEvent, type ReactNode } from 'react';

import { runAction } from '@/app/actions';
import type { Result } from '@/domain/types';
import { button } from '@/components/ui';

type Props = {
  type: string;
  revision?: number;
  values?: Record<string, string>;
  submit?: ReactNode;
  variant?: 'primary' | 'secondary';
  className?: string;
  /** Acción alternativa que se ofrece cuando no queda cupo, con los mismos datos. */
  fallback?: { type: string; label: string };
  children?: ReactNode;
};

export function CommandForm({ type, revision, values, submit, variant = 'primary', className = 'grid gap-3', fallback, children }: Props) {
  const router = useRouter();
  const ids = useRef<Record<string, string>>({});
  const form = useRef<HTMLFormElement>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [pending, start] = useTransition();

  function send(op: string, submitter?: HTMLElement | null) {
    const el = form.current!;
    if (!el.reportValidity()) return;
    const data: Record<string, unknown> = { ...values };
    const marks: Record<string, string> = {};
    for (const [k, v] of new FormData(el, submitter)) {
      if (k.startsWith('m:')) marks[k.slice(2)] = String(v);
      else data[k] = String(v);
    }
    if (el.dataset.marks !== undefined || Object.keys(marks).length) data.marks = marks;
    const id = (ids.current[op] ??= Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''));
    start(async () => {
      try {
        const r = await runAction(op, id, op === type ? (revision ?? null) : null, data);
        delete ids.current[op];
        setResult(r);
        if (r.ok) router.refresh();
      } catch {
        setResult({ ok: false, code: 'CONEXION', message: 'Se cortó la conexión. Volvé a enviar: no se va a duplicar.' });
      }
    });
  }

  return (
    <form
      ref={form}
      className={className}
      onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        send(type, (e.nativeEvent as SubmitEvent).submitter);
      }}
    >
      {children}
      {submit !== null && (
        <button className={button[variant]} disabled={pending} type="submit">
          {pending ? 'Guardando…' : (submit ?? 'Guardar')}
        </button>
      )}
      {result && (
        <div
          role="status"
          className={`col-span-full rounded-md border-l-4 px-3 py-2 text-sm ${result.ok ? 'border-ok bg-ok/10' : 'border-rec bg-rec/10'}`}
        >
          <p>{result.message}</p>
          {!result.ok && (
            <div className="mt-2 flex flex-wrap gap-2">
              {result.code === 'SIN_CUPO' && fallback && (
                <button type="button" className={button.primary} disabled={pending} onClick={() => send(fallback.type)}>
                  {fallback.label}
                </button>
              )}
              <button type="button" className={button.secondary} onClick={() => { setResult(null); router.refresh(); }}>
                Actualizar datos
              </button>
            </div>
          )}
        </div>
      )}
    </form>
  );
}
