import type { Role } from '@/domain/types';

export const ROLE_LABEL: Record<Role, string> = { coordinacion: 'Coordinación', administracion: 'Administración', docente: 'Docente', alumno: 'Alumno' };
export const PUBLIC_NAV = [
  { href: '/', label: 'Talleres' },
  { href: '/cineclub', label: 'Cineclub' },
  { href: '/verificar', label: 'Verificar certificado' },
];
export const ROLE_NAV: Record<Role, { href: string; label: string }[]> = {
  alumno: [{ href: '/mi-cursada', label: 'Mi cursada' }],
  docente: [{ href: '/docente', label: 'Mis comisiones' }],
  administracion: [
    { href: '/gestion/pagos', label: 'Pagos' },
    { href: '/gestion/certificados', label: 'Certificados' },
    { href: '/gestion/asociados', label: 'Asociados y horas' },
    { href: '/gestion/informes', label: 'Informes' },
  ],
  coordinacion: [
    { href: '/gestion', label: 'Tablero' },
    { href: '/gestion/comisiones', label: 'Comisiones' },
    { href: '/gestion/solicitudes', label: 'Solicitudes' },
    { href: '/gestion/pagos', label: 'Pagos' },
    { href: '/gestion/certificados', label: 'Certificados' },
    { href: '/gestion/asociados', label: 'Asociados y horas' },
    { href: '/gestion/informes', label: 'Informes' },
    { href: '/gestion/historial', label: 'Historial' },
  ],
};
