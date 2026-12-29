// Lo que contesta barzen.app cuando se pide algo que no es un archivo. Cloudflare solo pasa por aquí en ese caso
// (y no al abrir una página en un navegador actual, que recibe `index.html` sin más): lo que sí existe se sirve
// siempre, aunque se agoten las peticiones gratuitas de Workers.
//
// Los archivos de `/_expo/` y `/assets/` llevan la huella de su contenido en el nombre y el navegador los guarda
// un año (`public/_headers`). Si falta uno, porque es de una versión anterior o porque se está publicando otra,
// contestar con la app haría que el navegador guardase eso en su lugar: hay que decir que no existe.
const HASHED = ['/_expo/', '/assets/'];

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (HASHED.some((folder) => url.pathname.startsWith(folder))) {
      return new Response('No existe.', {
        status: 404,
        headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' },
      });
    }
    // Una ruta de la app pedida por algo que no dice que abre una página (un navegador antiguo, la vista previa
    // de un enlace): la app, como siempre.
    return env.ASSETS.fetch(new URL('/', url));
  },
};
