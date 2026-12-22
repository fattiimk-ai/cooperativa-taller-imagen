import Link from 'next/link';

import { button } from '@/components/ui';
import { arDate, fmtDate, hours, money } from '@/domain/dates';
import { publicOffer } from '@/domain/offer';
import { SINGLE_DISCOUNT } from '@/domain/rules';

type Workshop = Awaited<ReturnType<typeof publicOffer>>[number];
type Commission = Workshop['commissions'][number];

const photo = (id: string, w: number) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=75`;

function Price({ price }: { price: Workshop['price'] }) {
  if (!price) return <p className="text-muted">Valor a confirmar.</p>;
  if (price.installments <= 1)
    return (
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className="font-display text-4xl leading-none tabular-nums">{money(price.total)}</span>
        <span className="text-muted">en un pago</span>
      </p>
    );
  const single = price.total - Math.round((price.total * SINGLE_DISCOUNT) / 100);
  return (
    <div>
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className="font-display text-4xl leading-none tabular-nums">
          {price.installments} cuotas de {money(price.installmentAmount)}
        </span>
        <span className="text-muted">total {money(price.total)}</span>
      </p>
      <p className="mt-1 font-semibold">
        En un solo pago: {money(single)} ({SINGLE_DISCOUNT} % de descuento)
      </p>
    </div>
  );
}

function CommissionRow({ c, today }: { c: Commission; today: string }) {
  const full = c.free === 0;
  const started = c.startDate <= today;
  const fill = c.capacity ? Math.round(((c.capacity - c.free) / c.capacity) * 100) : 100;
  const bar = full ? 'bg-rec' : c.free <= 3 ? 'bg-warn' : 'bg-ok';
  return (
    <li className="grid grid-cols-1 gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6">
      <div className="min-w-0">
        <p className="break-words text-lg font-bold leading-snug">{c.name}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-muted">
          {started && (
            <span className="inline-flex items-center gap-1.5 rounded-sm border border-info bg-info/10 px-1.5 text-sm font-bold text-info-ink">
              <span aria-hidden className="size-2 rounded-full bg-info" />
              En curso
            </span>
          )}
          {started ? 'Empezó el' : 'Arranca el'} {fmtDate(c.startDate)}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          {/* pista de cupo: lo pintado ya está ocupado */}
          <span aria-hidden className="relative block h-3 w-36 overflow-hidden rounded-sm bg-brand/10">
            <span className={`absolute inset-y-0 left-0 ${bar}`} style={{ width: `${fill}%` }} />
            <span className="absolute inset-0 bg-[repeating-linear-gradient(90deg,transparent_0_10px,white_10px_12px)]" />
          </span>
          <span className="text-sm font-bold">
            {full ? 'Completa · lista de espera' : c.free === 1 ? 'Queda 1 lugar' : `Quedan ${c.free} lugares`}
          </span>
        </div>
      </div>
      <Link
        aria-label={`${full ? 'Anotarme en espera' : 'Inscribirme'}: ${c.name}`}
        className={`${full ? button.secondary : button.primary} w-full sm:w-48`}
        href={`/comisiones/${c.id}`}
      >
        {full ? 'Anotarme en espera' : 'Inscribirme'}
      </Link>
    </li>
  );
}

function WorkshopFrame({ w, today, index }: { w: Workshop; today: string; index: number }) {
  return (
    <article className="grid grid-cols-1 overflow-hidden rounded-lg border-2 border-brand bg-white lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      {/* fotograma */}
      <div className="flex flex-col bg-brand">
        <div aria-hidden className="sprockets" />
        <div className="relative aspect-[4/3] lg:aspect-auto lg:min-h-80 lg:flex-1">
          {w.image && (
            <img alt="" className="absolute inset-0 size-full object-cover" loading={index ? 'lazy' : undefined} src={w.image} />
          )}
          <span className="absolute left-3 top-3 -rotate-3 border-2 border-brand bg-screen px-3 pt-1 font-display text-2xl leading-tight">
            {w.level ? `Nivel ${w.level}` : w.modality}
          </span>
        </div>
        <div aria-hidden className="sprockets" />
      </div>

      <div className="min-w-0 p-4 sm:p-8">
        <h3 className="break-words font-display text-4xl leading-[0.95] sm:text-5xl">{w.name}</h3>
        <p className="mt-3 max-w-prose text-lg leading-7">{w.description}</p>

        <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-y border-brand/20 py-4 sm:grid-cols-3">
          <div className="col-span-2 sm:col-span-1">
            <dt className="text-sm text-muted">Horario</dt>
            <dd className="font-semibold leading-snug">{w.scheduleText}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Modalidad</dt>
            <dd className="font-semibold leading-snug">{w.modality}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Duración</dt>
            <dd className="font-semibold leading-snug">
              {w.meetings} {w.meetings === 1 ? 'encuentro' : 'encuentros'} de {hours(w.durationMin)}
            </dd>
          </div>
          {w.modules.length > 1 && (
            <div className="col-span-full">
              <dt className="text-sm text-muted">Módulos</dt>
              <dd className="font-semibold leading-snug">{w.modules.join(' · ')}</dd>
            </div>
          )}
        </dl>

        {w.level === 2 && (
          <p className="mt-4 border-l-4 border-brand bg-screen px-3 py-2">
            Para entrar necesitás el Nivel 1 aprobado, o que aprobemos tu experiencia previa.
          </p>
        )}

        <div className="mt-5">
          <Price price={w.price} />
        </div>

        {w.commissions.length ? (
          <ul className="mt-5 divide-y divide-brand/20 border-t-2 border-brand">
            {w.commissions.map((c) => (
              <CommissionRow c={c} key={c.id} today={today} />
            ))}
          </ul>
        ) : (
          <p className="mt-5 border-t-2 border-brand pt-4 text-muted">Todavía no hay comisiones abiertas.</p>
        )}
      </div>
    </article>
  );
}

export default async function Home() {
  const workshops = await publicOffer();
  const today = arDate(new Date());

  return (
    <main>
      {/* afiche */}
      <section className="overflow-hidden bg-brand text-screen">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 py-10 sm:px-6 md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] md:py-14">
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-semibold text-screen/80">
              <span aria-hidden className="size-3 rounded-full bg-rec motion-safe:animate-pulse" />
              Talleres de cine en cooperativa
            </p>
            <h1 className="mt-4 font-display text-[5rem] leading-[0.86] sm:text-[7rem] md:text-[6.5rem] lg:text-[9.5rem]">
              Acá se aprende <span className="text-rec">filmando</span>
            </h1>
            <p className="mt-5 max-w-md text-xl leading-7 text-screen/85">
              Vení a rodar en equipo: elegí tu taller, agarrá la cámara y contá lo tuyo.
            </p>
            <a
              className="mt-8 inline-flex min-h-14 items-center gap-3 rounded-md bg-rec px-7 pt-1 font-display text-2xl text-white transition hover:brightness-110 focus-visible:outline-screen"
              href="#talleres"
            >
              Ver talleres
              <svg aria-hidden className="mb-1 size-5" fill="none" stroke="currentColor" strokeWidth={2.4} viewBox="0 0 24 24">
                <path d="M12 4v16M5 13l7 7 7-7" />
              </svg>
            </a>
          </div>

          <figure className="relative mx-auto w-full max-w-sm rotate-1 bg-screen p-3 text-brand">
            <div className="relative aspect-[4/5] overflow-hidden bg-brand">
              <img
                alt="Equipo de rodaje mirando la cámara sobre un riel, entre haces de luz"
                className="size-full object-cover"
                fetchPriority="high"
                src={photo('photo-1695014192203-291edf9e4842', 900)}
              />
              <span aria-hidden className="absolute right-3 top-3 flex items-center gap-2 bg-brand/80 px-2 py-0.5 text-sm font-bold tabular-nums text-screen">
                <span className="size-2 rounded-full bg-rec" />
                REC 00:00:24:00
              </span>
            </div>
            <figcaption className="flex items-end justify-between gap-3 pt-3">
              <span className="font-display text-3xl leading-none">
                Luz, cámara,
                <br />
                cooperativa
              </span>
              <span className="-rotate-6 border-4 border-double border-rec px-2 pt-1 text-center font-display text-xl leading-none text-rec-ink">
                Desde
                <br />
                2014
              </span>
            </figcaption>
          </figure>
        </div>
        <div aria-hidden className="sprockets" />
      </section>

      {/* cartelera */}
      <section className="scroll-mt-32 py-14 sm:py-20" id="talleres">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="font-display text-5xl leading-none sm:text-7xl">Talleres en cartelera</h2>
          <p className="mt-3 max-w-prose text-lg text-muted">Elegí tu comisión y reservá tu lugar.</p>
          <div className="mt-10 grid grid-cols-1 gap-8">
            {workshops.map((w, i) => (
              <WorkshopFrame index={i} key={w.id} today={today} w={w} />
            ))}
          </div>
          {!workshops.length && <p className="mt-8 text-muted">Todavía no hay talleres publicados.</p>}
        </div>
      </section>

      {/* cineclub */}
      <section className="bg-brand text-screen">
        <div className="mx-auto grid max-w-6xl grid-cols-1 md:grid-cols-2">
          <div className="relative aspect-[16/10] md:aspect-auto md:min-h-96">
            <img
              alt="Sala de cine a oscuras con butacas rojas"
              className="absolute inset-0 size-full object-cover"
              loading="lazy"
              src={photo('photo-1524712245354-2c4e5e7121c0', 1200)}
            />
          </div>
          <div className="px-4 py-12 sm:px-10 md:py-16">
            <h2 className="font-display text-5xl leading-[0.95] sm:text-6xl">Los viernes, cineclub</h2>
            <p className="mt-4 max-w-md text-lg leading-7 text-screen/85">
              En enero y febrero apagamos las luces y ponemos una peli. Entrás gratis; solo reservá, que son 30 lugares.
            </p>
            {/* entrada */}
            <dl className="mt-6 flex max-w-sm divide-x-2 divide-dashed divide-brand bg-screen text-brand">
              {[
                ['Viernes', '19:00'],
                ['Entrada', 'Gratis'],
                ['Lugares', '30'],
              ].map(([k, v]) => (
                <div className="flex-1 px-3 py-3 text-center" key={k}>
                  <dt className="text-sm font-semibold text-muted">{k}</dt>
                  <dd className="font-display text-3xl leading-none">{v}</dd>
                </div>
              ))}
            </dl>
            <Link
              className="mt-6 inline-flex min-h-12 items-center rounded-md border-2 border-screen px-6 text-lg font-bold transition-colors hover:bg-screen hover:text-brand"
              href="/cineclub"
            >
              Ir al cineclub
            </Link>
          </div>
        </div>
      </section>

      {/* verificación */}
      <section className="py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col items-start gap-5 border-4 border-double border-brand p-5 sm:p-8 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
              <h2 className="font-display text-3xl leading-none sm:text-4xl">¿Te mostraron un certificado nuestro?</h2>
              <p className="mt-2 text-lg text-muted">Chequeá que sea auténtico.</p>
            </div>
            <Link className={`${button.secondary} w-full shrink-0 md:w-auto`} href="/verificar">
              Verificar certificado
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
