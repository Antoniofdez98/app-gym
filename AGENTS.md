This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Este proyecto

- Lee `README.md`. Interfaz, comentarios y documentación en español; identificadores en inglés.
- Aforo, plazos y tarifas se deciden en funciones SQL (`supabase/migrations/`), nunca en la app. La app no escribe en `bookings`.
- Hay muchos gimnasios. Toda tabla nueva lleva `gym_id` (o cuelga de una que lo lleva), RLS con `private.my_gyms(rol)` y una prueba de aislamiento en `supabase/tests/gyms.test.sql`. Toda consulta de lista filtra por `useGym().id` y lo incluye en su `queryKey`.
- `gyms.kind` es el tipo de centro (`box`, `gym`, `studio`). Los textos que cambian con él salen de `useWords()` (`src/lib/words.ts`): dentro de un centro no escribas «box» ni «WOD» a mano; fuera de él, di «centro».
- En el generador, barre, pilates y yoga (`studioModalities`) tienen sus propios ejercicios, bloques y material, y no se mezclan con los demás.
- `profiles` es una persona en un gimnasio: `profiles.id` no es `auth.uid()`; la cuenta es `profiles.user_id`.
- Los errores de negocio se lanzan en SQL con un código y se traducen en `src/lib/errors.ts`.
- Los días viajan como `AAAA-MM-DD` en la zona horaria del gimnasio. No uses la hora del dispositivo.
- `Alert.alert` no funciona en web: usa `confirm` de `src/components/ui.tsx`, y `toast` para decir que algo ha salido bien.
- El logo es la «z» de Barzen, hecha con dos barras y una diagonal, y va dentro de la palabra (`Mark` y `Wordmark`, en `src/components/brand.tsx`). La interfaz es azul noche sobre blanco, con la letra Figtree y formas de barra y de disco. El albaricoque de la diagonal y del disco (`spark`, con `onSpark` encima) solo señala lo elegido y no se usa para textos. El resto del color se reserva para las actividades, los avisos y el del gimnasio, que sustituye al azul noche en `primary`, `primaryEdge` y `accent` (`src/theme.ts`, corregido en `src/lib/contrast.ts` para que se lea). Usa `primary` con `onPrimary` para rellenar y `accent` para textos e iconos, nunca `primary` como color de texto. El logo se pinta con `GymLogo`. Todo se mira en claro y en oscuro: se elige en Perfil (`src/lib/appearance.ts`), así que usa `useColors` y no `useColorScheme`. Reutiliza `Screen`, `Columns`, `List`, `Row`, `Disclosure` y `Empty` de `ui.tsx` antes de crear piezas nuevas.
- Una persona se pinta con `Avatar`, con su `photo` si la consulta la da: enseña la foto o las iniciales. `profiles.photo` identifica la imagen, que está en `profile_photos`, una por cuenta y repetida en todas sus fichas, y solo se lee con `get_photos` y se cambia con `set_photo`. Una función nueva que liste personas devuelve también `photo`.
- Lo que pone una persona y ven otras tiene que poder denunciarse: lo exigen las tiendas. Una pantalla nueva que lo enseñe lleva `ReportLink`, y su tipo va en `report_content` (SQL) y en `src/app/(app)/report.tsx`. Quién revisa cada denuncia lo decide `private.is_platform_report`; ninguna función dice quién denuncia.
- Una columna nueva con texto que vean otras personas lleva el trigger `private.reject_offensive`. A `private.banned_words` solo van palabras que no sean también un apellido ni algo que se diga en un entrenamiento.
- Los estados van con `aria-*` (`aria-checked`, `aria-disabled`…): `accessibilityState` no llega a la web. Lo que se marca usa `Option` o `Chip`; lo que lleva a otra pantalla es un `Link` (`Row` con `href`), no un `Pressable` con `onPress`.
- Los botones de un formulario explican lo que falta con `needs`. Los días se eligen con `DateField`.
- Los iconos se importan desde `src/components/icons.ts`, uno por uno.
- Tras cambiar el esquema: migración nueva, `npm run test:db` y `npm run db:types`.
- Los avisos al móvil se encolan en SQL con `private.notify(ficha, tipo, título, texto, ruta, caducidad)`, nunca desde la app. Un tipo que se pueda apagar va también en el `check` de `profiles.notifications_off` y en `src/components/notifications.tsx`. Lo nativo está en `src/lib/push.native.ts`; `push.ts` es la versión web, sin avisos.
- Importar socios: `src/lib/import/` lee el archivo en el dispositivo y `import_members` lo guarda en `member_imports`. `private.claim_import` lo aplica a la ficha cuando el gimnasio la acepta o cuando la persona demuestra que el correo es suyo (`claim_email`, tras entrar con el enlace de un correo y elegir contraseña). Que esté confirmado no basta. No subas a este repositorio, que es público, archivos con datos de socios: en las pruebas, inventados.
- Hay dos invitaciones con enlace, y las dos se abren en `/invite/<token>`: `gym_invites`, para administrar un centro, la crea quien lleva la plataforma; `member_invites`, para ser socio, la crea la administración del centro, y la plataforma no la ve. De ambas se guarda solo la huella del enlace. El correo lo manda la Edge Function `invite-email`, y a quién y cuántos lo decide `invite_email` en SQL. Quien entra sin abrir el enlace ve sus invitaciones con `my_invites`, que exige haber demostrado que el correo es suyo (`private.owns_email`).
- Los enlaces que abren la app están en tres sitios que tienen que coincidir: `public/.well-known/` (Apple y Android), y `associatedDomains` e `intentFilters` en `app.json`.
- El contrato de datos con los centros (`data_contracts`, `contract_acceptances`) está apagado hasta que la plataforma active un texto en `/panel/contract`. No lo actives tú ni subas el texto al repositorio. Una vez activado, un texto no cambia: se activa otro. Toda vía nueva por la que el centro añada personas pasa por `private.lacks_contract` en SQL y por `NeedsContract` en la app.
- Cobros: la app llama a la Edge Function `payments`, y los estados llegan por `stripe-webhook`. Las tablas de cobros solo se escriben con las funciones SQL `stripe_*`, siempre con un objeto recién leído de Stripe, y el gimnasio se deduce de la cuenta, nunca de los metadatos. Lo común está en `supabase/functions/_shared/`, sin dependencias y sin `Deno`, para que `npm run test:payments` lo ejecute en Node con el Stripe de `supabase/tests/fake-stripe.ts`. La versión de la API de Stripe está fijada en `stripe.ts`: comprueba su documentación antes de cambiar una llamada.
- La página para vender la app (`landing/`) es HTML estático con sus propios estilos y sin dependencias. No publiques en ella clientes, cifras ni funciones que no existan. Su generador es el de `src/lib/planner/`: si cambias sus importaciones, mira `landing/build.mjs`.
- Quién deja de venir se decide en `private.absences`, no en la app. Una visita es tener plaza (`booked` o `attended`) en una clase ya pasada, y los días que el gimnasio estuvo parado no cuentan. Los textos y el mensaje propuesto están en `src/lib/absences.ts`.
- El cronómetro se calcula en `src/lib/timer.ts` a partir del tiempo transcurrido, nunca sumando ticks. En la web de iPhone los sonidos solo funcionan si se desbloquean al pulsar «Empezar» (`unlock` en `src/components/timer.tsx`).
- Las marcas personales (`personal_records`) son privadas: ninguna función ni pantalla del gimnasio las enseña.
- `SetupGuide` lleva a un box recién creado paso a paso hasta su primera reserva: si algo más pasa a ser imprescindible para reservar, añádelo ahí, en `stepsFor`. Cuando se completa, el dispositivo lo recuerda y deja de preguntar por ella. Un vacío que se arregla en otra pantalla lleva el botón que la abre.
- Una pantalla no se pinta a trozos que se empujan: lo que va encima de una lista se espera antes de pintarla (así lo hacen Clases y «Por atender»), porque si llega después mueve lo que se iba a pulsar.
- La hora y la batería del móvil: en el iPhone su color lo decide la pantalla del navegador que está encima, y el componente `StatusBar` solo cambia el de Android. Un fondo oscuro arriba que no sigue al tema lleva las dos cosas: `StatusBar` y `statusBar('light')` en las opciones de su pantalla, o `useStatusBarOver` si no es una pantalla (`src/lib/status-bar.ts`). `Screen` deja el hueco de la barra de estado fuera de lo que se desplaza, para que nada pase por debajo. «Móviles simulados» mira las dos cosas en cada captura (`e2e/mobile/barra-de-estado.mjs`).
- `public/index.html` sustituye a la plantilla de Expo para poder añadir la web a la pantalla de inicio (`manifest.json` y sus iconos, hechos a partir de `assets/images/icon.png`). El icono también está en las versiones de Android, arranque y avisos de `assets/images/`: si cambia uno, cambian todos.
- `Screen` y `AuthForm` ponen el nombre de la pestaña del navegador con su `title`; si una pantalla no lleva título, dale `page`.
- La web se publica en barzen.app con Cloudflare Workers (`wrangler.jsonc`), lanzando la acción «Publicar web», y barzen.expo.app solo redirige (`hosting/expo/`). No publiques ahí la app.
- Si la web tiene que llamar a otro servidor o cargar algo de fuera, añádelo a la política de `public/_headers`: `scripts/finish-web.mjs` la mete en las páginas y sin eso el navegador lo bloquea.
- El panel (`src/app/panel/`) es de quien lleva la plataforma y solo enseña cifras: `platform_status` y `platform_usage` no devuelven nunca datos de una persona. Una tarea nueva de `cron` lleva su nombre legible en `JOBS` (`src/lib/platform.ts`).
- La documentación interna no se sube al repositorio, que es público: va a `platform_docs` y `platform_roadmap` con `npm run docs:publish`.
- Copias de seguridad: la Edge Function `backup` (`dump.ts`) lee por trozos todas las tablas de `public` y `private` salvo las que excluye `private.backup_tables`. Una tabla nueva entra sola; si solo guarda datos de paso, exclúyela ahí. `npm run test:backup` comprueba que se restaura.
- Lo que el panel marca en rojo (`problems`, en `src/lib/platform.ts`) tiene un nombre en `private.health_problems`: si marcas algo nuevo, añádelo ahí, y su texto en `supabase/functions/health-alert/handler.ts`. De esa función salen los dos avisos. El correo lo manda el servidor cada 10 minutos (`private.watch_health`): cuándo, a quién y cuántos se decide en SQL, y la Edge Function `health-alert` solo entrega lo pendiente. `platform_ok` es lo que pregunta GitHub por si el servidor no contesta (`.github/workflows/watch.yml`), y contesta solo sí o no, porque es pública.
- Lo que pinta la pantalla de inicio se guarda en el dispositivo para abrir sin esperar al servidor (`src/lib/saved-queries.ts`). Una consulta solo entra en su lista si es de la propia persona o la ve cualquiera de su centro: nunca datos de otros socios ni marcas personales. Lo que se guarda lo cuenta `landing/pages/privacidad.html`: si cambia, cámbialo ahí.
- Lo de `/_expo/` y `/assets/` se guarda un año en el navegador. Por eso un archivo que falte ahí tiene que contestar 404 (`hosting/not-found.js`, y lo comprueba «Publicar web»): no lo cambies por la app.
- `npm run app:update` manda cambios a las apps instaladas. Si tocas algo nativo (dependencias, `app.json`, iconos), sube `version` en `app.json`: es la que separa las apps que pueden recibir cada actualización.
- «Móviles simulados» (`.github/workflows/mobile.yml`) prueba cada pull request que toca la app en un Android y un iPhone, con los recorridos de Maestro de `e2e/mobile/`. Si cambias un texto que buscan, cámbialo ahí. Es pública, con sus capturas y registros: solo datos inventados y ninguna clave.
