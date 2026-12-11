import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();

// No anunciar el framework (OWASP NODE-01).
app.disable('x-powered-by');

/**
 * Cabeceras de seguridad en todas las respuestas del SSR (OWASP NODE-01),
 * sin agregar dependencias. Se descartan a propósito dos cabeceras:
 * - `Cross-Origin-Opener-Policy: same-origin`: rompe `signInWithPopup` de
 *   Firebase (el popup de Google pierde la referencia a la ventana).
 * - `Content-Security-Policy` (bloqueante desde el 11/12/2026, ver
 *   `construirPoliticaCsp`): estuvo en modo solo-reporte
 *   (`Content-Security-Policy-Report-Only`) hasta que staging y producción no
 *   mostraron violaciones. Si algo legítimo se bloquea, la consola del navegador
 *   lo indica; para diagnosticar sin bloquear, basta volver a ese nombre de cabecera.
 * `Permissions-Policy` deja la cámara disponible para el escáner de ISBN.
 */
const construirPoliticaCsp = (nonce?: string): string => [
  "default-src 'self'",
  // Sin 'unsafe-inline' a propósito: si Angular SSR necesita scripts en línea,
  // la consola lo mostrará y se resuelve con nonce, no abriendo la política.
  // `apis.google.com` lo carga el SDK de Firebase para el popup de Google.
  `script-src 'self' https://apis.google.com${nonce ? ` 'nonce-${nonce}'` : ''}`,
  // Angular inyecta estilos de componente en línea; las fuentes vienen de Google.
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  // Portadas: la lista de sitios de scraping es administrable (datos, no
  // código), así que no se pueden fijar hosts; se exige HTTPS. Los avatares
  // de Google (`lh3.googleusercontent.com`) caen bajo `https:`.
  "img-src 'self' data: blob: https:",
  // `/api/*` es del mismo origen; el resto es Firebase Authentication.
  "connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com",
  // Popup/iframe de inicio de sesión de Firebase (proyecto compartido con Comandante).
  "frame-src https://comandante-letiende.firebaseapp.com https://accounts.google.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

/** Marcador de `ngCspNonce` en `index.html`; se sustituye por el nonce de cada petición. */
const MARCADOR_NONCE = '__CSP_NONCE__';

app.use((_req, res, next) => {
  res.setHeader('Content-Security-Policy', construirPoliticaCsp());
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  res.setHeader('Strict-Transport-Security', 'max-age=15552000');
  next();
});

/**
 * Example Express Rest API endpoints can be defined here.
 * Uncomment and define endpoints as necessary.
 *
 * Example:
 * ```ts
 * app.get('/api/{*splat}', (req, res) => {
 *   // Handle API request
 * });
 * ```
 */

/**
 * `/robots.txt` — RFC 9309 exige que viva exactamente en la raíz del origen
 * consultado, sin redirecciones. Antes de esta ruta no existía ningún
 * archivo ni handler para `/robots.txt`: la petición caía en el middleware
 * de redirección de abajo (301 a `/libros/robots.txt`, sin `Disallow` ni
 * `User-agent` reales), que a su vez no coincidía con ningún archivo
 * estático (el build no tiene ninguna carpeta `libros/`) y terminaba
 * resuelta por el catch-all de Angular SSR — 302 a `/libros` y cuerpo
 * vacío. Lighthouse lo reportaba como "robots.txt is not valid".
 *
 * Se registra ANTES del middleware de redirección para que nunca entre en
 * esa cadena, y se sirve como `text/plain` sin pasar por Angular. Contenido
 * mínimo: `Allow: /` preserva el comportamiento implícito previo (sin
 * archivo, un crawler asume acceso permitido) sin inventar reglas de
 * `Disallow` que este repositorio no ha documentado todavía.
 */
app.get('/robots.txt', (_req, res) => {
  res.type('text/plain');
  res.send('User-agent: *\nAllow: /\n');
});

/**
 * `/llms.txt` — convención de la comunidad (no un estándar formal, ver
 * https://llmstxt.org/) para orientar a asistentes de IA sobre el sitio.
 * Mismo razonamiento que `/robots.txt` arriba: debe vivir en la raíz real
 * del origen consultado, sin redirecciones, así que se registra ANTES del
 * middleware de redirección de abajo y se sirve directo, sin pasar por
 * Angular. Lighthouse (auditoría `llms-txt`, agentic-browsing) exige un
 * encabezado H1, al menos un link en formato Markdown y contenido de más
 * de 50 caracteres — las tres condiciones las cumple el contenido real de
 * abajo, tomado de `README.es.md`/`docs/tech-specs.md`, no genérico.
 *
 * Solo se enlaza el catálogo público (`/`, `/libro/:bookId` — sin guard,
 * `docs/tech-specs.md` §4.2) y documentación pública del repositorio; el
 * área de administración/catalogación exige autenticación y no es
 * contenido indexable (mismo criterio que `/robots.txt`).
 */
app.get('/llms.txt', (_req, res) => {
  res.type('text/plain');
  res.send(`# Babel

> Babel es el sistema de catalogación, ubicación física y venta de la librería del centro cultural Le Tiende (Bogotá, Colombia). Resuelve el escaneo de códigos de barras ISBN con enriquecimiento automático de metadatos (título, autor, portada, editorial, precio de venta al público), la ubicación física en una jerarquía de tres niveles (espacio → mueble → ubicación), la venta en tienda, y un catálogo público sin autenticación, renderizado en servidor e indexable.

Construido con Angular 22 (SSR) sobre AWS Lambda y DynamoDB, como parte del ecosistema de Le Tiende junto a Ágora (cartelera de eventos) y Comandante (café bar del centro cultural). El área de administración (catalogación, ventas, reportes) exige autenticación y no es contenido público.

## Catálogo

- [Catálogo público de libros](https://letiende.co/libros/): inventario completo de la librería, con ficha propia por libro y filtro por ubicación física. Sin autenticación requerida.

## Docs

- [Especificación técnica](https://github.com/ocastelblanco/babel-letiende/blob/main/docs/tech-specs.md): arquitectura, rutas, infraestructura y endpoints.
- [Producto (PRD)](https://github.com/ocastelblanco/babel-letiende/blob/main/docs/PRD.md): visión, usuarios y objetivos del producto.

## Optional

- [Repositorio en GitHub](https://github.com/ocastelblanco/babel-letiende): código fuente completo del proyecto.
`);
});

/**
 * Redirección 301 desde el dominio antiguo (`babel.letiende.co`).
 *
 * El build usa `baseHref: /libros/` (para que el proxy de letiende.co
 * funcione), lo que significa que el Router de Angular del lado cliente
 * exige que la URL real del navegador ya empiece con `/libros`. Dos ramas,
 * según el valor SEO de la ruta — mismo patrón ya verificado en Ágora:
 *
 * 1. `/` y `/libro/:bookId` (rutas públicas con valor de SEO/contenido) →
 *    301 CROSS-DOMAIN a `letiende.co/libros/...`. Consolida el SEO.
 * 2. Cualquier otra ruta (login, catalogar, admin, etc.) que no venga ya
 *    con el prefijo `/libros` → 301 MISMO DOMINIO a
 *    `babel.letiende.co/libros/...`. El staff sigue entrando por el
 *    dominio de siempre; solo se le antepone el prefijo obligatorio.
 *
 * **Restaurada (04/09/2026) tras el cutover real de `letiende.co`
 * (T-14/T-15, repo `letiende.co`, `docs/runbook-cutover-t15.md`).** Esta
 * rama cross-domain había quedado colapsada a "mismo dominio siempre"
 * (03/09/2026) porque `letiende.co` en producción todavía servía el sitio
 * estático viejo — verificado en vivo antes de restaurar: `curl -I
 * https://letiende.co/libros/` responde 200 con el proxy real, confirmando
 * que el destino cross-domain ya existe.
 *
 * La condición `!req.path.startsWith('/libros')` evita el bucle: la
 * segunda petición (ya con el prefijo) cae al `next()` final.
 */
const HOST_ANTIGUO = 'babel.letiende.co';
const RUTA_DETALLE_LIBRO = /^\/libro\/[^/]+$/;
const PREFIJO_LIBROS = '/libros';

app.use((req, res, next) => {
  if (req.hostname !== HOST_ANTIGUO) {
    next();
    return;
  }
  const esRaiz = req.path === '/';
  const esDetalleLibro = RUTA_DETALLE_LIBRO.test(req.path);
  if (esRaiz || esDetalleLibro) {
    res.redirect(301, `https://letiende.co${PREFIJO_LIBROS}${req.originalUrl}`);
    return;
  }
  if (!req.path.startsWith(PREFIJO_LIBROS)) {
    res.redirect(301, `https://babel.letiende.co${PREFIJO_LIBROS}${req.originalUrl}`);
    return;
  }
  next();
});

/**
 * Serve static files from /browser.
 *
 * El build genera los archivos en una carpeta plana (sin subcarpeta
 * `libros/`), pero con `baseHref: /libros/` el HTML servido le pide al
 * navegador los assets bajo ese prefijo. Por eso se monta el estático dos
 * veces: bajo `/libros` (lo que el navegador realmente pide) y en la raíz
 * (compatibilidad, por si algo pide la ruta sin prefijo) — mismo patrón ya
 * verificado en Ágora.
 */
const opcionesEstatico = {
  maxAge: '1y',
  index: false,
  redirect: false,
};
app.use(PREFIJO_LIBROS, express.static(browserDistFolder, opcionesEstatico));
app.use(express.static(browserDistFolder, opcionesEstatico));

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then(async (response) => {
      if (!response) {
        next();
        return;
      }
      // Nonce por petición (CSP): Angular lo toma del atributo `ngCspNonce` del
      // HTML renderizado y lo pone en sus scripts y estilos en línea. Solo se
      // reescribe el HTML; el resto de respuestas pasa tal cual.
      if (response.headers.get('content-type')?.includes('text/html')) {
        const nonce = randomBytes(16).toString('base64');
        const html = (await response.text()).replaceAll(MARCADOR_NONCE, nonce);
        const cabeceras = new Headers(response.headers);
        cabeceras.delete('content-length');
        cabeceras.set('Content-Security-Policy', construirPoliticaCsp(nonce));
        await writeResponseToNodeResponse(
          new Response(html, { status: response.status, statusText: response.statusText, headers: cabeceras }),
          res,
        );
        return;
      }
      await writeResponseToNodeResponse(response, res);
    })
    .catch(next);
});

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);

/**
 * Instancia de Express expuesta para que el wrapper de AWS Lambda
 * (`server/ssr/handler.mjs`, vía `@codegenie/serverless-express`) pueda
 * envolverla sin duplicar el bootstrap del motor SSR de Angular.
 */
export { app };
