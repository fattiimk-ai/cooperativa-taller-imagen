// Every word the account pages and their e-mails show, in one place: translate the site by editing only this file.
export const text = {
  signIn: {
    title: 'Ingresá a tu cuenta',
    lead: 'Entrá para ver tu cursada.',
    submit: 'Ingresar',
    forgot: '¿Olvidaste tu contraseña?',
    other: '¿Todavía no tenés cuenta?',
    otherLink: 'Creá tu cuenta',
  },
  signUp: {
    title: 'Creá tu cuenta',
    lead: 'Te lleva menos de un minuto.',
    submit: 'Crear cuenta',
    other: '¿Ya tenés cuenta?',
    otherLink: 'Ingresá',
  },
  fields: {
    name: 'Nombre y apellido',
    email: 'E-mail',
    password: 'Contraseña',
    newPassword: 'Contraseña nueva',
    currentPassword: 'Contraseña actual',
    code: 'Código',
  },
  google: 'Continuar con Google',
  orEmail: 'o con tu e-mail',
  googleFailed: 'El ingreso con Google no terminó. Probá de nuevo.',
  googleNotLinked:
    'Este e-mail ya tiene cuenta con contraseña. Ingresá con ella.',
  wait: 'Un momento…',
  verifyingHuman: 'Comprobando que sos una persona…',
  failed: 'Algo falló. Probá de nuevo.',
  passwordHint: 'Al menos 8 caracteres.',
  /** loginfix: inside another site's frame, a browser that keeps no sign-in there */
  framedBlocked:
    'Ingresaste, pero este navegador no guarda la sesión dentro de otra web. Abrí la app en una pestaña propia.',
  openNewTab: 'Abrir en otra pestaña',
  /** ownermail: the preview's sign-in and sign-up only — its accounts live in the preview's own database */
  previewAccounts:
    'Vista previa: las cuentas creadas acá son de prueba. La web publicada tiene sus propias cuentas.',
  /** what a wrong, old or over-tried code answers (better-auth's codes) */
  codeErrors: {
    INVALID_OTP: 'El código no es correcto.',
    OTP_EXPIRED: 'El código venció. Pedí otro.',
    TOO_MANY_ATTEMPTS: 'Demasiados intentos. Pedí un código nuevo.',
  } as Partial<Record<string, string>>,
  verify: {
    title: 'Revisá tu e-mail',
    lead: (email: string) => `Te enviamos un código de 8 dígitos a ${email}.`,
    leadNoEmail: 'Escribí tu e-mail y el código de 8 dígitos.',
    submit: 'Confirmar e-mail',
    done: 'Tu e-mail quedó confirmado.',
  },
  resend: {
    send: 'Enviarme un código',
    again: 'Enviar otro código',
    wait: (seconds: number) => `Otro código en ${String(seconds)} s`,
    sent: 'Código enviado. Vale 10 minutos.',
  },
  forgot: {
    title: 'Cambiar contraseña',
    lead: 'Escribí tu e-mail y te enviamos un código.',
    sendCode: 'Enviar código',
    codeLead: (email: string) =>
      `Si ${email} tiene cuenta, llega un código.`,
    submit: 'Guardar contraseña',
    done: 'Contraseña cambiada. Ingresá con la nueva.',
    back: 'Volver al ingreso',
  },
  account: {
    title: 'Tu cuenta',
    signedInWith: (methods: string) => `Ingresás con ${methods}`,
    profile: 'Perfil',
    save: 'Guardar',
    saved: 'Guardado.',
    verified: 'Confirmado',
    unverified: 'Sin confirmar',
    confirmEmail: 'Confirmá tu e-mail',
    password: 'Contraseña',
    changePassword: 'Cambiar contraseña',
    passwordChanged: 'Contraseña cambiada. Se cerraron las otras sesiones.',
    devices: 'Dispositivos',
    unknownDevice: 'Dispositivo desconocido',
    signOut: 'Cerrar sesión',
    adminAccess: 'Acceso de coordinación',
    adminLead: (email: string) => `Confirmá ${email} para abrir las pantallas de coordinación.`,
    danger: 'Eliminar cuenta',
    dangerLead: 'Se elimina tu cuenta y se cierra la sesión. No se puede deshacer.',
    deleteConfirm: 'Eliminar mi cuenta',
    deleteFailed: 'No se pudo eliminar. Probá de nuevo.',
  },
  email: {
    verifySubject: 'Tu código de confirmación',
    resetSubject: 'Tu código para cambiar la contraseña',
    body: (code: string) =>
      `<p>Tu código es:</p><p style="font-size:28px;font-weight:600;letter-spacing:6px;font-family:monospace">${code}</p><p>Vale 10 minutos. Si no lo pediste, ignorá este mensaje.</p>`,
  },
};
