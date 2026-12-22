'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { expireOnOpen, resetDemo } from '@/app/actions';
import { button } from '@/components/ui';

/** Compartir es siempre manual: abre WhatsApp con el texto armado, o se copia. */
export function Share({ text }: { text: string }) {
  const [copied, setCopied] = useState('');
  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      <a className={button.secondary} href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">Compartir por WhatsApp</a>
      <button type="button" className={button.secondary} onClick={() => {
        navigator.clipboard.writeText(text).then(() => setCopied('Texto copiado.'), () => setCopied('No se pudo copiar.'));
      }}>Copiar texto</button>
      <span role="status" className="text-sm">{copied}</span>
    </div>
  );
}

export const PrintButton = () => <button type="button" className={button.primary} onClick={() => window.print()}>Imprimir</button>;

export function ExpireOnOpen() {
  const router = useRouter();
  useEffect(() => {
    void expireOnOpen().then((n) => { if (n) router.refresh(); }).catch(() => {});
  }, [router]);
  return null;
}

export function ResetDemo() {
  const router = useRouter();
  const [state, setState] = useState<'idle' | 'confirm' | 'busy' | string>('idle');
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={button.secondary} disabled={state === 'busy'} onClick={() => {
        if (state !== 'confirm') return setState('confirm');
        setState('busy');
        void resetDemo().then((r) => { setState(r.message); router.refresh(); }, () => setState('No se pudo reiniciar.'));
      }}>
        {state === 'confirm' ? 'Confirmar: se reemplazan los datos' : state === 'busy' ? 'Reiniciando…' : 'Reiniciar datos de ejemplo'}
      </button>
      {!['idle', 'confirm', 'busy'].includes(state) && <span role="status" className="text-sm">{state}</span>}
    </div>
  );
}
