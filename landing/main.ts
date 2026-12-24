import type { Modality } from '../src/lib/planner/exercises.ts';
import type { Focus } from '../src/lib/planner/generate.ts';
import { boardHtml } from './board.ts';

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// --- Generador ---------------------------------------------------------------
const generator = get<HTMLFormElement>('generator');
const draw = () => {
  const chosen = new FormData(generator);
  get('board').innerHTML = boardHtml(chosen.get('modality') as Modality, chosen.get('focus') as Focus, Number(chosen.get('minutes')), Math.floor(Math.random() * 2 ** 32));
};
/** Enseña las clases del centro elegido y marca la primera. */
const showCenter = (center: string) => generator.querySelectorAll<HTMLElement>('[data-center]').forEach((group) => {
  group.hidden = group.dataset.center !== center;
  if (!group.hidden) group.querySelector('input')!.checked = true;
});
generator.addEventListener('change', (event) => {
  const input = event.target as HTMLInputElement;
  if (input.name === 'center') showCenter(input.value);
  draw();
});
generator.addEventListener('submit', (event) => {
  event.preventDefault();
  draw();
});

// --- Contacto ----------------------------------------------------------------
const form = get<HTMLFormElement>('contact');
const status = get('status');
const say = (text: string, kind: 'good' | 'bad' | '' = '') => {
  status.textContent = text;
  status.className = `wide ${kind}`;
};
const errors: Record<string, string> = {
  'c-name': 'Escribe tu nombre.', 'c-gym': 'Escribe el nombre de tu centro.', 'c-email': 'Revisa el correo: no parece correcto.',
};

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const fields = [...form.querySelectorAll<HTMLInputElement>('input[required]')];
  const wrong = fields.filter((field) => !field.value.trim() || !field.checkValidity()
    // Lo mismo que exige la base de datos.
    || (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(field.value.trim())));
  for (const field of fields) field.setAttribute('aria-invalid', String(wrong.includes(field)));
  if (wrong.length) {
    say(wrong.map((field) => errors[field.id]).join(' '), 'bad');
    wrong[0].focus();
    return;
  }
  if (form.dataset.preview !== undefined) {
    say('Vista previa: el formulario está bien relleno, pero no se ha enviado nada.');
    return;
  }

  const button = form.querySelector('button')!;
  button.disabled = true;
  say('Enviando…');
  try {
    // Solo lo rellenan los programas de correo basura.
    if (!get<HTMLInputElement>('c-extra').value) {
      const response = await fetch(`${form.dataset.url}/rest/v1/rpc/request_contact`, {
        method: 'POST',
        headers: { apikey: form.dataset.key!, 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).message);
    }
    form.reset();
    say('Recibido. Te responderemos por correo.', 'good');
  } catch (error) {
    say((error as Error).message === 'too_many_requests'
      ? 'Se han enviado demasiadas solicitudes. Prueba dentro de una hora o escríbenos al correo de esta página.'
      : 'No se ha podido enviar. Comprueba tu conexión y vuelve a intentarlo, o escríbenos al correo de esta página.', 'bad');
  }
  button.disabled = false;
});
