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
  no_membership: 'No hay una tarifa activa para ese día. Míralo en Perfil o habla con tu centro.',
  plan_limit_reached: 'Has agotado las clases de tu tarifa.',
  plan_excludes_class: 'Tu tarifa no incluye esta actividad. Habla con tu centro si quieres añadirla.',
  class_type_not_found: 'Esa actividad ya no existe.',
  not_cancellable: 'Esta reserva ya no se puede cambiar.',
  plan_not_found: 'Esta tarifa ya no está disponible.',
  cannot_edit_self: 'No puedes cambiar tu propio rol ni tu acceso.',
  last_admin: 'Eres la única persona que administra uno de tus centros. Nombra a otra antes de borrar tu cuenta.',
  wod_has_results: 'Este entrenamiento ya tiene resultados: no se puede cambiar cómo se puntúa.',
  invalid_timezone: 'La zona horaria no existe. Ejemplo: Europe/Madrid.',
  gym_not_found: 'No hay ningún centro con ese código. Revísalo con quien te lo ha dado.',
  already_member: 'Ya tienes una ficha en ese centro.',
  already_in_gym: 'Esa persona ya tiene ficha en tu centro. Búscala en Socios: puede estar por aceptar o bloqueada.',
  invite_not_found: 'Esta invitación ya se ha usado o ha caducado. Pide otra.',
  invite_other_email: 'Esta invitación es para otro correo. Entra con esa cuenta.',
  password_needed: 'Por seguridad, cierra la sesión y entra con tu contraseña para aceptar. Si no la sabes, pide una nueva.',
  email_unavailable: 'El envío de correos no está activado.',
  email_failed: 'No se ha podido enviar el correo.',
  email_already_sent: 'Esta invitación ya se ha enviado.',
  email_too_many: 'A esa persona ya le han llegado varias invitaciones hoy.',
  email_limit: 'Por hoy no se pueden enviar más invitaciones por correo.',
  last_platform_admin: 'Eres la única persona que lleva la plataforma. Añade a otra antes de borrar tu cuenta.',
  class_not_started: 'Podrás pasar lista desde 30 minutos antes de la clase.',
  invalid_score: 'El tiempo tiene que ser mayor que 0:00.',
  too_many_attempts: 'Demasiados códigos equivocados. Espera 10 minutos.',
  demo_gym: 'Este centro es de demostración y no puede cobrar de verdad.',
  payments_unavailable: 'Este centro no puede cobrar por la app ahora mismo.',
  already_subscribed: 'Ya tienes una cuota automática. Cancélala antes de contratar otra.',
  already_covered: 'Ya tienes la tarifa pagada para más de un mes. Podrás contratar la cuota cuando se acerque el final.',
  already_paid: 'Esta tarifa ya está pagada o se está cobrando.',
  other_subscription: 'Ya tienes otra cuota que se renueva. Cancélala antes de recuperar esta.',
  subscription_not_found: 'Esta cuota ya no está en marcha.',
  subscription_active: 'Todavía tienes una cuota automática. Cancélala en Perfil y vuelve a intentarlo.',
  invalid_logo: 'Esa imagen no sirve como logo. Prueba con un PNG o un JPG.',
  logo_too_big: 'La imagen pesa demasiado. Prueba con una más sencilla, sin fotos de fondo.',
  invalid_photo: 'Esa imagen no sirve como foto. Prueba con otra.',
  stripe_failed: 'Stripe no ha respondido bien. Vuelve a intentarlo en unos minutos.',
  import_too_big: 'Son demasiadas personas de una vez. Divide el archivo: caben 5.000.',
  invalid_until: 'Elige un día entre hoy y dentro de dos meses.',
  too_many_announcements: 'Ya habéis publicado 5 avisos en un día. Espera a mañana.',
  too_many_saved_plans: 'Ya tienes 100 plannings guardados. Quita alguno para guardar este.',
  too_many_records: 'Has llegado al límite de 1.000 marcas. Borra alguna antigua.',
  contract_needed: 'Antes de añadir socios hay que aceptar el contrato de datos. Está en Gestión.',
  contract_changed: 'El texto del contrato ha cambiado mientras lo leías. Vuelve a abrirlo para leer el nuevo.',
  contract_unfinished: 'Al contrato le faltan datos por rellenar: lo que va entre [[ y ]].',
  // Archivos para importar (src/lib/import)
  file_too_big: 'El archivo es demasiado grande. Deja solo la lista de socios.',
  old_excel: 'Es un Excel antiguo (.xls). Ábrelo y guárdalo como .xlsx o CSV.',
  unreadable_file: 'No se puede leer este archivo. Tiene que ser un Excel (.xlsx) o un CSV.',
  empty_file: 'No hay ninguna fila que leer.',
  // Supabase Auth
  invalid_credentials: 'El correo o la contraseña no son correctos.',
  email_not_confirmed: 'Confirma tu correo con el enlace que te enviamos.',
  user_already_exists: 'Ya hay una cuenta con ese correo.',
  email_exists: 'Ya hay una cuenta con ese correo.',
  weak_password: 'La contraseña es demasiado débil. Usa al menos 8 caracteres.',
  current_password_required: 'Escribe tu contraseña actual.',
  current_password_invalid: 'La contraseña actual no es correcta.',
  otp_expired: 'Este enlace ha caducado o ya se ha usado. Pide otro.',
  same_password: 'La contraseña nueva debe ser distinta de la anterior.',
  email_address_invalid: 'El correo no es válido.',
  validation_failed: 'Revisa el correo y la contraseña.',
  over_email_send_rate_limit: 'Has pedido demasiados correos. Espera unos minutos.',
  over_request_rate_limit: 'Demasiados intentos. Espera unos minutos.',
  // Postgres
  '23505': 'Ya existe uno igual.',
  '23503': 'No se puede borrar porque está en uso.',
  '23514': 'Hay algún dato fuera de los límites permitidos.',
  '22003': 'Hay algún número demasiado grande.',
  '22P02': 'La dirección no es correcta o ya no existe.',
  '42501': 'No tienes permiso para hacer esto.',
};

/** Lo que se le puede explicar a quien usa la app; null si es un fallo que no esperábamos. */
function known(error: unknown): string | null {
  const { message = '', code = '' } = (error ?? {}) as { message?: string; code?: string };
  if (messages[message]) return messages[message];
  if (messages[code]) return messages[code];
  if (/fetch|network/i.test(message)) return 'Sin conexión. Comprueba internet y vuelve a intentarlo.';
  return null;
}

export const errorMessage = (error: unknown) => known(error) ?? 'Algo ha fallado. Vuelve a intentarlo.';
export const isUnexpected = (error: unknown) => known(error) === null;
