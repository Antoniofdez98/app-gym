# App Gym

App para gestionar un box o gimnasio: reservas de clases con lista de espera, socios y tarifas, y WOD con ranking. Un solo código para web, Android e iOS.

- **App:** [Expo](https://expo.dev) (React Native) con Expo Router, en `src/`.
- **Servidor:** [Supabase](https://supabase.com) (Postgres y cuentas de usuario), en `supabase/`.

## Qué hace

| Atletas | Entrenadores | Administración |
| --- | --- | --- |
| Reservar, cancelar y lista de espera | Pasar lista y apuntar o quitar gente | Aceptar altas, roles y bloqueos |
| Ver el WOD y apuntar su resultado | Publicar el WOD | Tarifas, contrataciones y pagos en mano |
| Ranking del día | Crear, cambiar o anular clases | Horario semanal y ajustes |

Reglas de reserva (los plazos se cambian en Gestión, Ajustes):

- Se puede reservar con 7 días de antelación.
- Con la clase llena se entra en lista de espera. Cuando alguien cancela, entra la primera persona.
- Cancelar con menos de 2 horas gasta la clase. Quien entró desde la lista de espera ya fuera de plazo puede salir sin gastarla.
- Las mensualidades pueden tener límite semanal, de lunes a domingo. Los bonos tienen un número de clases y caducan.

Todavía no hay cobros online ni avisos en el móvil: quien entra desde la lista de espera lo ve al abrir la app.

## Probarla en tu ordenador

Hacen falta Node 22.13 o posterior y Docker.

```bash
npm install
npx supabase start            # la primera vez descarga varias imágenes
cp .env.example .env.local    # copia la «Publishable key» que muestra `npx supabase status`
npm run web
```

Cuentas de demostración, todas con la contraseña `demo1234`: `admin@demo.test`, `coach@demo.test`, `atleta@demo.test` y `pendiente@demo.test`. Los correos que manda la app en local se ven en http://127.0.0.1:54324. Para volver a los datos iniciales: `npx supabase db reset`.

Para verla en un móvil de la misma wifi, pon en `.env.local` la IP de tu ordenador en vez de `127.0.0.1` y ejecuta `npm start`.

## Publicarla

1. **Servidor.** Crea un proyecto en Supabase y sube el esquema. Los datos de demostración no se suben.

   ```bash
   npx supabase link
   npx supabase db push
   ```

   En Authentication, pon la dirección de la web como *Site URL*, añade `https://tu-web/**` a las *Redirect URLs*, deja activada la confirmación por correo, exige 8 caracteres de contraseña y configura un SMTP propio (el de serie solo sirve para pruebas).

2. **Primera cuenta de administración.** Regístrate en la app y ejecuta esto en el editor SQL de Supabase. A partir de ahí, todo se gestiona desde la app.

   ```sql
   update public.profiles set role = 'admin', status = 'active' where email = 'tu@correo.com';
   ```

3. **Web.** `npm run build:web` genera `dist/`, que sirve cualquier alojamiento estático. Tiene que devolver `index.html` en las rutas que no existan. Necesita las variables de `.env.example`.

4. **Android e iOS.** Con una cuenta de Expo, más las de Google Play y Apple Developer. Las variables de `.env.example` se definen en EAS (`npx eas-cli env:create`).

   ```bash
   npx eas-cli build --platform all --profile production
   npx eas-cli submit --platform all
   ```

   El identificador `com.antoniofdez98.appgym` de `app.json` no se puede cambiar una vez publicada la app. Las tiendas piden también una política de privacidad.

## Comprobaciones

```bash
npm run typecheck && npm run lint && npm test
npm run test:db    # reglas de reserva y permisos, con `npx supabase start` en marcha
```

Tras cambiar el esquema, crea una migración nueva en `supabase/migrations/` y ejecuta `npm run db:types`.
