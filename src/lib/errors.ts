const messages: Record<string, string> = {
  // Reglas de negocio (supabase/migrations)
  not_allowed: 'No tienes permiso para hacer esto.',
  member_not_active: 'Esta cuenta no está activa.',
  class_not_found: 'Esta clase ya no existe.',
  class_cancelled: 'Esta clase se ha anulado.',
  class_started: 'La clase ya ha empezado.',
  class_in_past: 'Elige una fecha y hora futuras.',
  not_open_yet: 'Las reservas para esta clase aún no están abiertas.',
  already_booked: 'Ya hay una reserva para esta clase.',
  no_membership: 'No hay una tarifa activa para ese día. Habla con el gimnasio.',
  plan_limit_reached: 'Has agotado las clases de tu tarifa.',
  not_cancellable: 'Esta reserva ya no se puede cambiar.',
  plan_not_found: 'Esta tarifa ya no está disponible.',
  cannot_edit_self: 'No puedes cambiar tu propio rol ni tu acceso.',
  last_admin: 'Eres la única persona que administra uno de tus boxes. Nombra a otra antes de borrar tu cuenta.',
  wod_has_results: 'Este WOD ya tiene resultados: no se puede cambiar cómo se puntúa.',
  invalid_timezone: 'La zona horaria no existe. Ejemplo: Europe/Madrid.',
  gym_not_found: 'No hay ningún box con ese código. Revísalo con tu gimnasio.',
  already_member: 'Ya tienes una ficha en ese box.',
  invite_not_found: 'Esta invitación ya se ha usado o ha caducado. Pide otra.',
  invite_other_email: 'Esta invitación es para otro correo. Entra con esa cuenta.',
  password_needed: 'Por seguridad, cierra la sesión y entra con tu contraseña para aceptar. Si no la sabes, pide una nueva.',
  last_platform_admin: 'Eres la única persona que lleva la plataforma. Añade a otra antes de borrar tu cuenta.',
  // Supabase Auth
  invalid_credentials: 'El correo o la contraseña no son correctos.',
  email_not_confirmed: 'Confirma tu correo con el enlace que te enviamos.',
  user_already_exists: 'Ya hay una cuenta con ese correo.',
  email_exists: 'Ya hay una cuenta con ese correo.',
  weak_password: 'La contraseña es demasiado débil. Usa al menos 8 caracteres.',
  same_password: 'La contraseña nueva debe ser distinta de la anterior.',
  email_address_invalid: 'El correo no es válido.',
  validation_failed: 'Revisa el correo y la contraseña.',
  over_email_send_rate_limit: 'Has pedido demasiados correos. Espera unos minutos.',
  over_request_rate_limit: 'Demasiados intentos. Espera unos minutos.',
  // Postgres
  '23505': 'Ya existe uno igual.',
  '23503': 'No se puede borrar porque está en uso.',
  '23514': 'Hay algún dato fuera de los límites permitidos.',
  '42501': 'No tienes permiso para hacer esto.',
};

export function errorMessage(error: unknown): string {
  const { message = '', code = '' } = (error ?? {}) as { message?: string; code?: string };
  if (messages[message]) return messages[message];
  if (messages[code]) return messages[code];
  if (/fetch|network/i.test(message)) return 'Sin conexión. Comprueba internet y vuelve a intentarlo.';
  return 'Algo ha fallado. Vuelve a intentarlo.';
}
