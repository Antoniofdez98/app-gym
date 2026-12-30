# Barzen

App para gestionar boxes, gimnasios y estudios de barre, pilates y yoga: reservas de clases con lista de espera, socios y tarifas, y las sesiones de cada día. Un solo código para web, Android e iOS.

- **App:** [Expo](https://expo.dev) (React Native) con Expo Router, en `src/`.
- **Servidor:** [Supabase](https://supabase.com) (Postgres y cuentas de usuario), en `supabase/`.

## Qué hace

| Atletas | Entrenadores | Administración |
| --- | --- | --- |
| Reservar, cancelar y lista de espera | Pasar lista y apuntar o quitar gente | Aceptar altas, roles y bloqueos |
| Ver el WOD y apuntar su resultado | Publicar el WOD | Tarifas, contrataciones y pagos en efectivo, TPV o transferencia |
| Ranking del día | Crear, cambiar o anular clases | Horario semanal y ajustes |
| Pagar su cuota o su bono en la app | Cronómetro, también en la pizarra | Cobrar por la app, si quiere |
| Marcas personales y constancia | | Renovar las mensualidades de todos a la vez |
| Cronómetro | | Avisos a todos los socios |
| | | Poner el logo y el color del gimnasio |

Una misma instalación sirve a muchos gimnasios. Cada uno tiene sus socios, tarifas, clases, WOD y ajustes, y no ve nada de los demás. Una persona puede estar en varios con la misma cuenta: al abrir la app elige en cuál entra, y dentro cambia de uno a otro en Perfil, «Estás en», o tocando el logo del centro en Clases (en el ordenador, en el menú). Si solo puede entrar en uno, no se le pregunta.

- **Tipo de centro** (box, gimnasio o estudio): se elige al darlo de alta y se cambia en Ajustes. Decide los nombres («WOD», «Entreno» o «Sesión»), las actividades ya hechas del horario, además de «Otra» para escribir cualquiera (también al crear una clase), y los tipos de entrenamiento que Planning ofrece primero. En un estudio no hay ranking ni marcas.
- **Dar de alta un gimnasio:** quien lleva la plataforma lo crea en Perfil, «Gestionar los centros», con el correo de quien lo administrará, y la app le manda la invitación por correo. También enseña el enlace, para enviarlo por otra vía. Sirve una vez, durante 7 días y solo con ese correo; se puede retirar o cambiar por otro. Quien lleva la plataforma no ve los datos de los socios, salvo lo que se denuncia del centro o de quien lo administra, o que se invite como administrador de un gimnasio; esa invitación queda a la vista del gimnasio en Ajustes, «Cambios de administración».
- **Contrato de datos** (el encargo del tratamiento que exige el RGPD): está hecho y **apagado**. En `/panel/contract`, quien lleva la plataforma escribe el texto, lo activa o deja de pedirlo, y ve quién lo ha aceptado. Activo, quien administra un centro lo lee en Gestión, escribe los datos del negocio y de quien firma y lo acepta; hasta entonces no puede invitar, importar ni aceptar altas. Se guarda quién, cuándo, con qué cuenta y qué texto, y se puede descargar una copia. Un texto nuevo se vuelve a pedir, pero no para a quien aceptó el anterior. A los centros que lo firman aparte, y a los de demostración, se les marca «No pedírselo». El texto no va en el repositorio. Antes de activarlo:
  1. La asesoría da por buenos el texto y esta forma de aceptarlo, y no quedan huecos entre `[[` y `]]` (con alguno no se puede activar).
  2. Se marcan los centros a los que no hay que pedírselo.
  3. `landing/pages/privacidad.html` y las declaraciones de las tiendas cuentan que se guardan los datos de quien lo acepta, también si borra su cuenta.
- **Unirse como socio:** con el código del gimnasio o su enlace, `https://tu-web/join/<código>`. El gimnasio acepta cada alta.
- **Invitar a una persona concreta:** en Socios, «Invitar a una persona», la administración escribe su correo y la app le manda la invitación. También da el enlace, para copiarlo o enviarlo por WhatsApp. Quien lo abre y entra con ese correo queda dentro sin que nadie la acepte. Sirve una vez, durante 7 días; se puede retirar o cambiar por otro. Salen como mucho 25 correos al día por centro y 40 entre todos, para no agotar el plan gratuito de Resend, que también manda los de confirmar la cuenta; pasado el tope, queda el enlace. Quien se registra con el correo invitado sin abrir el enlace ve la invitación al entrar. Se puede elegir la tarifa al invitar: empieza el día que entra y queda pendiente de pago, salvo que cueste 0 €. Para una clase de prueba, un bono de 1 clase a 0 €.
- **Traer los socios de otro programa** (WodBuster o cualquiera): en Socios, «Importar», con un Excel (.xlsx), un CSV o la lista copiada y pegada. Las columnas se reconocen solas y se pueden corregir. No crea cuentas ni manda correos: cada persona se registra con ese mismo correo y, al entrar con el enlace del correo que recibe, pasa sin esperar y con la tarifa que tenía. Si la confirmación por correo está desactivada, hay que aceptar su alta. Lo que nadie usa se borra a los 90 días. Falta probarlo con un archivo real de WodBuster.
- **Datos personales:** el correo y el teléfono de un socio solo los ven esa persona y la administración de su gimnasio. Los entrenadores ven el nombre.
- **Foto de perfil:** es opcional. Cada persona pone, cambia o quita la suya en Perfil, y es la misma en todos sus centros. La ve la gente de esos centros en «Quién va», al pasar lista, en el ranking y en Socios; quien no pone ninguna sale con sus iniciales. La administración de cualquiera de ellos puede quitarla, y entonces se quita en todos, pero no poner otra. Se guarda en la base de datos como un JPEG de 192 × 192 píxeles, sin los datos de la foto original (como el lugar), y se borra con la cuenta.
- **Normas de uso:** están en `/normas` (`landing/pages/normas.html`). Hay que aceptarlas para entrar en un centro, una vez por cuenta. Si cambian en algo que afecte a la gente, cambia también la fecha de `private.terms_version`: la app las vuelve a pedir a todos.
- **Filtro de palabras:** el servidor rechaza insultos y palabras sexuales en los nombres, los avisos, los entrenamientos, las actividades y el nombre del centro. La lista está en `private.banned_words` y solo mira palabras enteras, sin nada que pueda ser un apellido. No mira las fotos ni se entera de quien escribe la palabra disfrazada: para eso está «Denunciar».
- **Denunciar:** en una clase, en un entrenamiento, en un aviso y en Perfil. Lo de otro socio llega a la administración del centro (Gestión, «Por atender»), que puede quitarle la foto o bloquearle. Lo que publica el centro, y lo que se denuncia de quien lo administra, llega a quien lleva la plataforma («Gestionar los centros»). Las dos reciben un aviso en el móvil. No se dice quién denuncia, y se borran seis meses después de revisarlas.
- **Abre con lo último que se vio:** el horario, las reservas y la tarifa propias y los avisos del centro se guardan en el dispositivo (`src/lib/saved-queries.ts`), así que la app pinta al momento y lo nuevo llega después; sin conexión, es lo que enseña. No guarda nada de otros socios, vale solo para esa cuenta y esa versión de la app, y se borra al cerrar sesión.

Reglas de reserva (los plazos se cambian en Gestión, Ajustes):

- Se puede reservar con 7 días de antelación. En vez de eso, el centro puede abrir las reservas una vez a la semana: el día y a la hora que elija, por ejemplo el domingo a las 20:00, se abre entera la semana siguiente, de lunes a domingo.
- El personal puede apuntar a un socio antes de que se abran.
- Con la clase llena se entra en lista de espera. Cuando alguien cancela, entra la primera persona.
- Quedarse en lista de espera sin llegar a entrar no gasta la clase.
- Cancelar con menos de 2 horas gasta la clase. Quien entró desde la lista de espera ya fuera de plazo puede salir sin gastarla.
- Las mensualidades pueden ser ilimitadas, traer un número de clases al mes (las que no se usan no pasan al siguiente) o tener un límite semanal, de lunes a domingo. Los bonos tienen un número de clases y caducan a los días que se diga.
- Una mensualidad puede ir por mes natural (acaba el último día del mes en que empieza) o durar un mes desde que empieza. Si se cobra sola por la app, el mes cuenta siempre desde el día en que se contrató.
- Cada tarifa vale para todas las actividades o solo para algunas, por ejemplo sin open box. Con varias a la vez se gasta primero la mensualidad y, entre dos iguales, la que sirve para menos actividades.

Renovar tarifas (Gestión, «Renovar tarifas», solo para la administración):

- Salen las mensualidades que acaban en 10 días o menos, ya marcadas, y sin marcar las que acabaron hace menos de un mes. La nueva empieza al día siguiente o, si ya había acabado, hoy.
- Se renuevan con el precio y las condiciones que tenga hoy la tarifa, y quedan pendientes de pago. No salen las cuotas que se cobran solas, los bonos, las tarifas retiradas ni quien ya tiene la siguiente.

«Por atender» (Gestión) tiene una fila por asunto. Con varias personas, los pagos pendientes y las tarifas que acaban abren su lista (`manage/tasks`).

Avisos a los socios (Gestión, «Avisos a los socios»): se ven arriba en Clases hasta el día elegido, y llegan al móvil de quien no los haya apagado. No se pueden cambiar, solo borrar, y hay un máximo de cinco al día. Cada persona puede ocultarlos en su dispositivo.

Marcas personales (WOD, «Mis marcas»):

- Pesos por repeticiones, tiempos de WOD conocidos y de distancias, y máximo de repeticiones, con su evolución. Solo las ve cada persona, ni siquiera su gimnasio, y son distintas en cada box.
- El máximo a una repetición se estima con series de hasta 10 (fórmula de Epley), y de él salen los porcentajes.
- Para añadir un ejercicio basta una línea en `src/lib/records.ts`. Su identificador se guarda en la base de datos: no se cambia.

Constancia (Clases, «Mis reservas»): semanas seguidas viniendo, clases del año y total. La semana en curso no rompe la racha, y tampoco las semanas en que no vino nadie al box. Cuenta como visita lo mismo que en «Dejan de venir».

Cronómetro (icono en WOD, en cada WOD y en la pizarra): AMRAP, por tiempo, EMOM y Tabata, con diez segundos para prepararse, pitidos y, en el móvil, vibración. Abierto desde un WOD se pone solo según su texto. La pantalla no se apaga mientras cuenta; si se bloquea el móvil, el tiempo sigue bien pero no suena.

Generador de plannings (pestaña Planning, para atletas y personal):

- Se elige modalidad, bloques (calentamiento, fuerza, WOD…), formato del WOD, enfoque, días, duración, nivel y material. Cada ejercicio o bloque se puede cambiar por otro.
- El personal lo publica como WOD en los días que quiera. Cualquiera puede verlo en grande con «Pizarra».
- No usa IA ni servicios externos: combina el catálogo de `src/lib/planner/exercises.ts` con las reglas de `generate.ts`. Para añadir un ejercicio basta una línea en el catálogo.
- Cada persona ve solo los suyos. Se conservan los 50 últimos, además de los que marque con «Guardar» (hasta 100), que no se borran solos. El personal puede rellenar un WOD nuevo con uno guardado.

Logo y color de cada gimnasio (Gestión, Ajustes):

- El color sustituye al azul noche en botones, días elegidos y menús. Puede ser cualquiera: la app lo aclara u oscurece un poco si hace falta para que se lea con el tema claro y con el oscuro.
- El logo sale en Clases, en el menú de las pantallas anchas, en la pizarra y al abrir el enlace para unirse. Se guarda en la base de datos como un PNG de 480 × 240 píxeles como mucho; no hace falta configurar ningún almacén de archivos.
- El icono de la app en el móvil y su nombre en las tiendas son los mismos para todos.

Socios que dejan de venir (Gestión, «Dejan de venir», solo para la administración):

- Salen quienes llevan 14 días sin venir (el plazo se cambia ahí mismo), quienes en las tres últimas semanas vienen la mitad que antes o menos, y quienes tienen tarifa y no han venido nunca.
- No sale quien ya tiene otra clase reservada, salvo que reserve y falte. Tampoco quien lleva más de dos meses sin tarifa.
- Si nadie viene al box en cuatro días seguidos o más, se entiende que estaba cerrado y esos días no cuentan.
- Si no se pasa lista, cuenta la reserva. Con la lista pasada, las faltas no cuentan como visita y el resultado es más fiable.
- Desde ahí se abre WhatsApp, el teléfono o el correo con un mensaje propuesto. La app no envía nada por su cuenta. Al marcar a alguien como contactado se aparta hasta la fecha elegida, y se ve si ha vuelto.

Avisos al móvil (solo en las apps de Android e iOS):

| Quién | Cuándo |
| --- | --- |
| Atletas | Entran desde la lista de espera, se anula su clase, el personal les quita, les aceptan el alta, y un recordatorio de cada clase reservada |
| Atletas | No se ha podido cobrar su cuota o su bono |
| Todos | El box publica un aviso |
| Administración | Un socio denuncia a otro (no se puede apagar) |
| Administración | Alguien pide el alta, y los lunes a las 10:00 si hay socios que dejan de venir |

- El recordatorio sale una hora antes de que acabe el plazo para cancelar. Si eso cae antes de las 8:00, sale a las 20:00 del día anterior.
- Cada persona elige los suyos en Perfil, «Avisos en el móvil», y por separado en cada box. Al cerrar sesión, ese móvil deja de recibirlos.
- Los encola la base de datos (`private.notify`) y los manda cada minuto al servicio de Expo (`private.push_tick`). No hay ningún servidor más que mantener.

Cobros online (opcionales en cada gimnasio, con [Stripe](https://stripe.com/es)):

- **Cada gimnasio cobra en su propia cuenta de Stripe**, que conecta en Gestión, «Cobros online». Él paga las comisiones y desde su panel hace las devoluciones. El dinero no pasa por quien lleva la plataforma, que no cobra comisión.
- Mientras las funciones de cobro no estén publicadas o les falten las claves, «Cobros online» dice que todavía no está disponible.
- La administración elige qué tarifas se venden en la app. Las demás siguen como siempre: las asigna a mano y anota si se han pagado en efectivo, por TPV o por transferencia. Se pueden usar las dos formas a la vez.
- Las mensualidades se renuevan solas cada mes hasta que el socio o la administración las cancelan; al cancelar, valen hasta el final del mes pagado. Quien ya tiene una mensualidad en marcha empieza a pagar cuando le acabe. Los bonos se pagan una vez.
- Si se domicilia, el socio puede reservar desde el primer momento, aunque el banco tarda unos días en confirmar. Si lo rechaza, pierde la tarifa y las reservas que tuviera con ella.
- Si el gimnasio desconecta su cuenta de Stripe, los pagos que estaban en curso quedan «sin confirmar» y sus tarifas, pendientes: tiene que mirar en Stripe si se cobraron y anotarlo en la ficha del socio.
- Si falla la renovación, el socio recibe un aviso y Stripe lo reintenta los días que el gimnasio tenga configurados. Mientras tanto puede reservar en el mes en curso, pero no en el siguiente.
- A quien está bloqueado, o en un gimnasio cerrado, se le cancela la cuota en vez de cobrarle el mes siguiente. Al borrar la cuenta se cancelan todas las suyas.
- **La app no emite facturas.** La página de pago es de Stripe: aquí no se guardan tarjetas ni cuentas bancarias.

## Panel de la plataforma

En `/panel`, solo para quien lleva la plataforma:

- **Estado:** si la web y el servidor responden, la disponibilidad de los últimos 14 días, los fallos de la app y de las tareas del servidor, y cuánto usa la app cada gimnasio. Son cifras: no enseña datos de los socios. La app apunta sus fallos sin decir de quién son, y se borran a los 30 días.
- **Roadmap:** cada punto con su estado, y un filtro para ver, por ejemplo, solo lo que depende de ti.
- **Documentación:** los documentos internos.

  El roadmap y los documentos se guardan en el servidor, no en este repositorio, que es público. Se suben desde una carpeta con un `panel.json`, explicado en `scripts/publish-docs.mjs`. Solo sube lo que ha cambiado, y no hay que volver a publicar la web:

  ```bash
  SUPABASE_PROJECT_REF=<ref> SUPABASE_ACCESS_TOKEN=<token> npm run docs:publish -- <carpeta>/panel.json
  ```

El panel está dentro de la propia web: si la web se cae, no se puede abrir, pero al volver enseña cuándo y cuánto falló.

## Página para otros centros

`landing/` es la página que presenta la app a otros gimnasios, con el generador funcionando y un formulario de contacto. No es una pantalla de Expo Router: es HTML ya escrito, para que cargue rápido y la lean los buscadores y las vistas previas de los enlaces.

- **Verla:** `npm run landing:preview` la deja en `dist-landing/`, con un responsable de ejemplo y sin enviar nada. Sírvela con `python3 -m http.server -d dist-landing` y abre `/boxes.html`.
- **Instalar la app sin las tiendas:** `/instalar` lleva al último APK. Al compilar uno nuevo, ejecuta en GitHub la acción «Publicar APK» (`.github/workflows/android.yml`) con su enlace de Expo, que caduca a las dos semanas. El botón de iPhone lleva al enlace público de TestFlight, que está en `LANDING_TESTFLIGHT` (`.github/workflows/web.yml`).
- **Las demás páginas públicas:** `landing/pages/` tiene la privacidad de la app, la ayuda, cómo borrar la cuenta y cómo instalarla. Se compilan y se publican a la vez que esta. **Si la app empieza a guardar otro dato o a usar otra empresa, cambia `privacidad.html`**, su fecha y las declaraciones de datos de las tiendas.
- **Publicarla:** `npm run build:web` la añade a `dist/` solo si están el responsable y el correo (`LANDING_…` en `.env.example`). Sin ellos, la web sale sin la página. Si faltan el NIF y la dirección, el aviso legal dice que están pendientes: la ley los exige, así que complétalos cuanto antes con `LANDING_OWNER_DETAILS`. Para cambiar cualquiera de estos datos basta con volver a compilar y desplegar.
- **Solicitudes:** llegan a `contact_requests` y solo las ve quien lleva la plataforma, en Perfil, «Gestionar los centros». La app no avisa por correo ni al móvil: Perfil muestra cuántas hay sin responder. Se borran al año, como dice el texto de privacidad. Si cambias el plazo o la región del servidor, cambia también ese texto.
- **Vista previa al enviar el enlace:** `landing/share.png`, y `public/share.png` para la app. Son de 1200 × 630.
- **Imágenes (`landing/img/`):** son todas capturas de la app con datos inventados: rehazlas si la app cambia de aspecto. Los fondos son los colores y el disco de la marca, en `styles.css`.
- **Lo que dice tiene que ser verdad:** las apps de las tiendas, los avisos y el cobro online salen como «en preparación». Cámbialo en `landing/index.html` cuando deje de ser así.
- **Precios:** están en `#precios` y en la pregunta «¿Cuánto cuesta?». Los tramos de socios del formulario son los mismos. Cuando haya 10 centros fundadores, quita su oferta de los dos sitios.

## Probarla en tu ordenador

Hacen falta Node 22.13 o posterior y Docker.

```bash
npm install
npx supabase start            # la primera vez descarga varias imágenes
cp .env.example .env.local    # copia la «Publishable key» que muestra `npx supabase status`
npm run web
```

Cuentas de demostración, todas con la contraseña `demo1234`: `plataforma@demo.test` (da de alta gimnasios), `admin@demo.test`, `coach@demo.test`, `atleta@demo.test` y `pendiente@demo.test`. Hay dos gimnasios, con códigos `box-demo` y `norte`; `coach` y `atleta` están en los dos. Las cuentas nuevas hay que confirmarlas: los correos que manda la app en local se ven en http://127.0.0.1:54324. Para volver a los datos iniciales: `npx supabase db reset`.

Para probar los cobros, copia `supabase/functions/.env.example` a `supabase/functions/.env`, pon tu clave de **pruebas** de Stripe y reinicia Supabase. Con la [CLI de Stripe](https://docs.stripe.com/stripe-cli), `stripe listen --forward-connect-to http://127.0.0.1:54321/functions/v1/stripe-webhook` trae los avisos a tu ordenador y muestra el secreto del webhook. Sin esas claves todo lo demás funciona igual.

Para verla en un móvil de la misma wifi, pon en `.env.local` la IP de tu ordenador en vez de `127.0.0.1` y ejecuta `npm start`. Los avisos no funcionan en Expo Go para Android: hace falta una compilación propia (`npx eas-cli build --profile development`).

## Publicarla

1. **Servidor.** Crea un proyecto en Supabase y sube el esquema. Los datos de demostración no se suben.

   ```bash
   npx supabase link
   npx supabase db push
   ```

   El plan gratuito no envía correos a cualquiera ni deja cambiar las plantillas sin un SMTP propio. Para una prueba sin él, desactiva la confirmación por correo (*Confirm email*): se entra al crear la cuenta, pero no se puede recuperar la contraseña. Actívala antes de que entren socios de verdad.

   En Authentication, pon la dirección de la web como *Site URL*, añade `https://tu-web/**` a las *Redirect URLs*, deja activada la confirmación por correo, exige 8 caracteres de contraseña y configura un SMTP propio (el de serie solo sirve para pruebas). Además:

   - *Email Templates*: copia `supabase/templates/confirmation.html` y `recovery.html`, con los asuntos de `supabase/config.jsonc`. **Sin esto no funcionan los enlaces de los correos**: la app no acepta los de serie.
   - Exige la contraseña actual para cambiarla y activa la protección contra contraseñas filtradas (depende del plan contratado).
   - Revisa los límites de *Rate Limits*. El captcha (*Attack Protection*) necesita además añadirlo a las pantallas de entrada y registro: no lo actives sin hacerlo.

2. **Tu cuenta de plataforma.** Regístrate en la app sin código y ejecuta esto en el editor SQL de Supabase. A partir de ahí, los gimnasios se dan de alta desde la app.

   ```sql
   insert into public.platform_admins select id from auth.users where email = 'tu@correo.com';
   ```

   Para que el servidor vigile la web cada 10 minutos, dile su dirección cuando la tengas:

   ```sql
   insert into private.monitor (web_url) values ('https://tu-web');
   ```

3. **Cobros online** (se puede dejar para más adelante). Hazlo primero entero con las claves de pruebas de Stripe.

   - Crea una cuenta de Stripe para la plataforma, activa *Connect* y completa su perfil. Es distinta de las cuentas de los gimnasios.
   - En *Webhooks*, añade el destino `https://<proyecto>.supabase.co/functions/v1/stripe-webhook` para los eventos de **cuentas conectadas** (no los de tu cuenta): `account.updated`, `account.application.deauthorized`, `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.created`, `invoice.finalized`, `invoice.updated`, `invoice.paid`, `invoice.payment_failed`, `invoice.voided`, `invoice.marked_uncollectible`, `charge.refunded`, `charge.dispute.created`, `charge.dispute.updated` y `charge.dispute.closed`.
   - Guarda las claves en Supabase, nunca en el repositorio, y publica las funciones:

     ```bash
     npx supabase secrets set STRIPE_SECRET_KEY=… STRIPE_WEBHOOK_SECRET=… WEB_URL=https://tu-web
     npx supabase functions deploy
     ```

   - Elige con qué se puede pagar en los centros: en el panel de Stripe de la plataforma, en los métodos de pago de *Connect*. Las cuentas nuevas empiezan con la domiciliación (SEPA) y Bizum apagados, y con otros encendidos que aquí apenas se usan, como BLIK o Bancontact.
   - Después, cada gimnasio elige en su panel de Stripe, en *Métodos de pago*, si acepta domiciliación (SEPA) y Bizum, además de la tarjeta. Bizum solo sirve para los bonos: no permite cobros que se repiten. En *Billing* decide cuántos días se reintenta un cobro fallido; al terminar, la suscripción tiene que quedar cancelada.
   - Si un aviso de Stripe no llega, el cobro se queda a medias en la app. El panel lo dice en rojo cuando una cuota lleva más de un día sin renovarse o un pago más de 15 días en curso. Mira entonces en el panel de Stripe las entregas del *webhook* y reenvía las que fallaron: Stripe solo las repite durante tres días.

4. **Web.** `npm run build:web` genera `dist/`, que sirve cualquier alojamiento estático. Tiene que devolver `index.html` en las rutas que no existan, salvo bajo `/_expo/` y `/assets/`, y mandar las cabeceras de `public/_headers`. Esas dos carpetas llevan la huella del contenido en el nombre de cada archivo y el navegador las guarda un año, así que lo que falte ahí tiene que contestar 404 (aquí lo hace `hosting/not-found.js`): si contestara con la app, se quedaría guardada con ese nombre. Si tu Supabase usa un dominio propio, cámbialo ahí. Está en Cloudflare Workers: la acción «Publicar web» (`.github/workflows/web.yml`) compila la rama principal y la publica en el dominio de `wrangler.jsonc`, con el secreto `CLOUDFLARE_API_TOKEN` del repositorio. Aplica antes las migraciones que necesite. A mano es `npx wrangler@4 deploy`. Usa el plan gratuito, que no cobra ni limita las visitas a archivos. `hosting/www/` lleva `www` al dominio, y `hosting/expo/` es la página que queda en la dirección anterior (`npx eas-cli deploy --prod --export-dir hosting/expo`) para que sigan sirviendo los enlaces ya repartidos. Las condiciones de ese plan prohíben pedir datos de tarjetas en la propia web: los cobros van siempre en las páginas de Stripe. La política de contenido (CSP) sí vale en cualquier alojamiento, porque `scripts/finish-web.mjs` la copia dentro de cada página al compilar; las demás cabeceras, no. Con `EXPO_PUBLIC_WEB_URL` ese paso completa también la vista previa de los enlaces y escribe `sitemap.xml`. `asyncRoutes` está desactivado en `app.json` porque EAS Hosting no servía los archivos con corchetes en el nombre. Necesita las variables de `.env.example`.

   La página para vender la app a otros centros va en la misma web, en `/boxes`, y solo se publica si defines `LANDING_OWNER` y `LANDING_EMAIL`, de `.env.example`. Mira «Página para otros centros».

   **Invitaciones por correo.** Las manda la Edge Function `invite-email` con [Resend](https://resend.com). Crea allí una clave que solo pueda enviar (*Sending access*) desde tu dominio, guárdala en los secretos de las Edge Functions como `RESEND_API_KEY`, junto a `WEB_URL` con la dirección de la web, y despliégala con `npx supabase functions deploy invite-email --no-verify-jwt`. El remitente está en `handler.ts`. Sin la clave, la app da el enlace para enviarlo a mano. No actives el seguimiento de clics de Resend: cambia los enlaces y dejarían de abrir la app. `npm run test:invites` la prueba contra un Resend de mentira.

   **Copias de seguridad.** El plan gratuito de Supabase no las hace. La Edge Function `backup` entrega todos los datos, leídos por trozos para no llenar la memoria del servidor, a una tarea diaria de GitHub Actions, que los cifra y los guarda en un repositorio **privado**. La tarea se identifica con el token que GitHub firma para cada ejecución, así que no hay contraseñas: basta con poner el número de ese repositorio en el secreto `BACKUP_REPOSITORY_ID` de las Edge Functions (sin él, la función no contesta a nadie) y desplegarla con `npx supabase functions deploy backup --no-verify-jwt`. El panel dice de cuándo es la última y avisa si pasan 36 horas. La función tiene 2 segundos de procesador: en las pruebas alcanzó para unos 400 MB de datos (un millón de filas). Bastante antes conviene tener las copias del plan de pago de Supabase. Para recuperar una, crea un proyecto con las mismas migraciones y sigue las instrucciones de `scripts/restore.sql`. No incluye los archivos de Storage, que la app no usa, ni las claves del servidor. `npm run test:backup` hace el viaje completo en local y vacía la base de datos: `npx supabase db reset` la devuelve.

   **Avisar si algo falla.** Hay dos avisos, y los dos miran lo que el panel enseña en rojo: la web, las tareas programadas, la copia y los cobros que se quedan a medias.

   El primero lo manda el propio servidor. Cada 10 minutos lo comprueba todo y, si ve un fallo del que no ha avisado, escribe un correo a quien lleva la plataforma, a la dirección con la que entra; cuando deja de fallar, escribe otro. Para la web espera a que falle dos veces seguidas, así que el correo llega entre 13 y 23 minutos después de que se caiga. Como mucho manda 8 al día, porque salen del mismo cupo de Resend que los correos de las cuentas. Los entrega la Edge Function `health-alert`, con los mismos secretos que las invitaciones: despliégala con `npx supabase functions deploy health-alert --no-verify-jwt` y dile a la base de datos dónde está:

   ```sql
   update private.monitor set alert_url = 'https://<tu-proyecto>.supabase.co/functions/v1/health-alert';
   ```

   Sin esa dirección no se manda nada. En el panel, «Avisos por correo» tiene un botón para mandar uno de prueba y avisa si alguno no consigue salir. `npm run test:alerts` lo prueba contra un Resend de mentira.

   El segundo es para cuando es el servidor el que no contesta, porque entonces tampoco puede escribir. `.github/workflows/watch.yml` le pregunta cada 15 minutos con `platform_ok`, que contesta sí o no. Si falla, abre una incidencia asignada a quien tiene el repositorio, y GitHub le escribe un correo; al arreglarse, la cierra. GitHub no garantiza ese horario: en un repositorio con poca actividad puede pasar horas sin ejecutarla. Pon en ese archivo la dirección y la clave pública de tu servidor. GitHub solo la ejecuta desde la rama principal del repositorio.

5. **Android e iOS.** Con una cuenta de Expo, más las de Google Play y Apple Developer. Las variables de `.env.example` se definen en EAS (`npx eas-cli env:create`).

   ```bash
   npx eas-cli build --platform all --profile production
   npx eas-cli submit --platform all
   ```

   Para que lleguen los avisos, antes de compilar:

   - `npx eas-cli init` enlaza la app con tu proyecto de Expo y guarda su `projectId` en `app.json`.
   - **iOS:** al compilar, acepta que EAS active *Push Notifications* y cree la clave de Apple.
   - **Android:** crea un proyecto en [Firebase](https://console.firebase.google.com) con una app Android de identificador `app.barzen`. Descarga su `google-services.json` y guárdalo en EAS: `npx eas-cli env:create preview --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --visibility sensitive`, y lo mismo con `production`. `app.config.js` lo añade al compilar. Después genera una clave en *Service accounts* y súbela con `npx eas-cli credentials` (*Push Notifications, FCM V1*). **Esa clave es secreta: no la subas al repositorio.**
   - Opcional: si activas *Enhanced Security for Push Notifications* en Expo, guarda el token de acceso en Supabase: `select vault.create_secret('<token>', 'expo_access_token');`.

   Si un aviso falla, el motivo queda en los registros de Postgres, en líneas que empiezan por «avisos:».

   El identificador de `app.json`, `app.barzen` en las dos plataformas, no se puede cambiar una vez publicada la app. En Android tiene que estar en `google-services.json`: si no, la compilación falla. Las versiones de prueba anteriores a este cambio eran otra app para el móvil (`com.antoniofdez98.appgym`): no se actualizan, se desinstalan.

   La primera versión de iPhone se compila desde un ordenador, con `npx eas-cli build --platform ios --profile production --auto-submit`: pide entrar con la cuenta de Apple y guarda la firma en Expo. El perfil `preview` compila la de iPhone para el simulador, sin cuenta de Apple.

   **Cambios sin pasar por las tiendas.** `npm run app:update -- production "Qué cambia"` manda pantallas y lógica a las apps ya instaladas (EAS Update); con `preview`, a las de prueba. Cada una lo descarga al abrirse y lo usa la vez siguiente, o al volver tras media hora fuera. Si ha cambiado algo nativo (una dependencia, `app.json`, los iconos), el comando se niega: sube `version` en `app.json` y compila otra. Las tiendas no dejan cambiar así para qué sirve la app. Las apps compiladas antes de añadir `expo-updates` no reciben nada. El plan gratuito de Expo admite 1.000 personas al mes.

   Lo que piden las tiendas está en la web: `/privacidad` (política de privacidad), `/ayuda` (dirección de soporte) y `/borrar-cuenta` (Google Play exige poder pedirlo sin la app). La app enlaza las dos primeras desde Perfil. En iPhone la app no se ofrece como app de iPad: añadirlo más adelante se puede (`supportsTablet`), quitarlo no. `eas submit` deja la versión de Android en la prueba interna; a producción se pasa desde Play Console.

## Comprobaciones

```bash
npm run typecheck && npm run lint && npm test
npm run test:db    # reglas de reserva y permisos, con `npx supabase start` en marcha
npm run test:race  # reservas simultáneas, contra el mismo servidor
npm run test:payments  # cobros de punta a punta, con un Stripe de mentira
npm run build:web && npm run test:e2e    # recorridos en el navegador, con `.env.local` apuntando a él
```

La primera vez, `npx playwright install chromium`. Los cobros en el navegador necesitan las claves de mentira: `cp supabase/tests/stripe.env supabase/functions/.env` y reiniciar Supabase. Sin ellas, esas pruebas se saltan. Las pruebas cambian los datos de demostración: `npx supabase db reset` los devuelve.

**En móviles simulados:** cada pull request que toca la app lanza «Móviles simulados» (`.github/workflows/mobile.yml`), que la compila, la abre en un Android y en un iPhone y hace los recorridos de `e2e/mobile/` con [Maestro](https://docs.maestro.dev), contra un servidor de prueba propio. Las capturas quedan dos semanas en la ejecución, en «Artifacts», y la prueba mira en cada una que la hora y la batería se lean y que nada pase por debajo. Buscan los textos que se ven o que leen los lectores de pantalla: si cambias uno, cambia también el recorrido. No prueban los avisos al móvil.

Tras cambiar el esquema, crea una migración nueva en `supabase/migrations/` y ejecuta `npm run db:types`.
