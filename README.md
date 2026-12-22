# Cooperativa Taller Imagen — gestión de la escuela de cine

Inscripciones, lista de espera, cuotas, asistencia, entregas, certificados, horas de asociados, cineclub e informes.

## Comandos (Node 22)

| Comando | Qué hace |
|---|---|
| `npm ci` | Instala dependencias |
| `npm run dev` | Aplica migraciones y levanta http://localhost:3100 |
| `npx tsx scripts/seed.ts` | Carga los datos de ejemplo si la base está vacía |
| `npx tsx scripts/seed.ts --reiniciar` | Reemplaza todo por los datos de ejemplo |
| `npx tsx --test tests/dominio.test.ts` | Pruebas de reglas (reloj fijo, base en memoria) |
| `npm run check` | Verificación completa antes de publicar |

Las variables de entorno están listadas en `.env.example` (solo nombres y valores de prueba).

## Tecnología y diferencias con lo pedido

Next.js (React) y Tailwind. En lugar de Supabase se usa la base de datos (SQLite) y las cuentas incluidas en la
plataforma de alojamiento: **no hay RLS**; el control por rol y por dueño se hace en el servidor en cada pantalla y
cada acción, y las reglas críticas están además en disparadores de la base. No existe ninguna clave de servicio en el navegador.

## Estructura

- `src/app/` pantallas y rutas · `src/components/` piezas visuales
- `src/domain/` reglas fuera de la interfaz: `rules.ts` (cuotas, asistencia, certificación), `ops.ts` (operaciones y permisos), `commands.ts` (idempotencia y revisiones), `cursadas.ts` (lecturas), `reports.ts`, `seed.ts`
- `src/db/schema.ts` tablas · `drizzle/` migraciones SQL (`0004_reglas.sql`: disparadores)

## Pantallas y permisos

| Ruta | Quién |
|---|---|
| `/`, `/comisiones/[id]`, `/cineclub`, `/verificar` | Público (solo datos autorizados) |
| `/mi-cursada` | Alumno: solo sus cursadas, pagos y certificados |
| `/docente/...` | Docente: solo sus comisiones, sin datos de dinero; coordinación |
| `/gestion/pagos`, `certificados`, `asociados`, `informes`, `inscripciones/[id]` | Administración y coordinación |
| `/gestion`, `comisiones`, `solicitudes`, `historial` | Coordinación |
| `/recibos/[id]`, `/certificados/[id]` | El alumno dueño, administración y coordinación |

Registrarse siempre crea un alumno (lo asigna la base); el rol no se elige ni se cambia desde formularios.

## Modelo

- **Cursada** = alumno + comisión + plan + estado. **Pagos**: nunca se borran; se anulan (`payment_voids`) y la deuda se calcula.
- **Certificado**: copia congelada de alumno, taller, horas, módulos, asistencia y regla; se anula con motivo.
- **Horas**: salen de encuentros cerrados, repartidas en partes iguales entre docentes.
- **Comandos y eventos**: cada acción guarda id, tipo, entidad, actor, momento, revisión esperada y datos; cada evento, estado anterior y nuevo, efecto y motivo.

### Estados de la inscripción

| Desde | Hecho | Hacia |
|---|---|---|
| — | preinscripción | Preinscripta |
| Preinscripta | primer pago | Confirmada |
| Preinscripta | 72 h sin pagar (48 h si vino de la lista) | Vencida |
| Confirmada | primer encuentro cerrado | Cursando |
| Confirmada / Cursando | cierre de la cursada | Finalizada |
| Finalizada | emisión del certificado | Certificada |
| Activas | baja o cancelación | Baja / Cancelada |

### Invariantes

El cupo no se supera; una cuota no se paga dos veces; máximo 2 becas por comisión; Nivel 2 exige Nivel 1 o solicitud
aprobada; un solo certificado vigente por cursada; lo confirmado no se borra; el mismo envío no se aplica dos veces;
una revisión vieja se rechaza; si algo falla a mitad, no queda nada escrito.

## Qué es simulado

- No hay cobros en línea: los pagos se registran a mano.
- No se envían correos ni SMS: botón de WhatsApp con texto armado y «Copiar texto».
- El certificado es una vista para imprimir con código; no tiene firma digital.
- Los encuentros se descargan como `.ics`; no se sincronizan calendarios.
- Las fotos son de archivo.

## Datos de ejemplo (ficticios)

45 alumnos, 8 asociados (A–H), 5 talleres, 9 comisiones, 86 encuentros, 60 inscripciones, 1 en lista de espera,
70 pagos (1 anulado), 12 certificados, 8 funciones de cineclub, 4 solicitudes de Nivel 2, 6 comandos y 2 propuestas.
Se reinician con el botón «Reiniciar datos de ejemplo» del tablero (solo en desarrollo) o con el comando de arriba.

Cuentas de prueba (solo desarrollo), contraseña `Claqueta2026!`: `coordinacion@example.com`,
`administracion@example.com`, `docente@example.com`, `alumno@example.com`, `alumno2@example.com`.
La cuenta del responsable de la app entra como coordinación.

### Caso de aceptación

1. `cm-n1-ultimo` (`/comisiones/cm-n1-ultimo`) tiene un lugar libre: preinscribir una cuenta nueva y anotar otra en la espera.
2. A las 72 h sin pago vence y pasa a la primera de la lista (se resuelve al abrir el tablero). Al pagar, queda Confirmada.
3. `alumno@example.com` tiene asistencia y trabajo aprobados con una cuota vencida: registrar el pago y emitir el certificado.

El paso del tiempo y los casos de falla y concurrencia se reproducen en las pruebas.

## Decisiones no especificadas

- El pago único con 10 % de descuento solo aplica a talleres que tienen cuotas.
- El recargo se calcula según la fecha declarada del pago.
- Las notas de crédito se usan como medio de pago de otro taller.
- Las 72 h se resuelven al abrir el tablero o «Mi cursada», sin proceso programado.
- Sin recuperación de contraseña por correo (no se envían correos).
- Los horarios se interpretan en hora de Argentina.
