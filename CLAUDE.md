# CLAUDE.md — Instrucciones del Proyecto Babel

Este archivo contiene las directrices permanentes de arquitectura, código, seguridad y flujo de desarrollo para agentes IA y desarrolladores en el proyecto **Babel**.

---

## 1. Descripción del Proyecto

**Babel** es la aplicación de catalogación e inventario de la librería del centro cultural **Le Tiende** (Bogotá, Colombia). Permite a vendedores catalogar libros escaneando su código de barras (ISBN) o buscando por título/autor, completar automáticamente sus datos (autor, portada, editorial, precio de venta al público) y ubicarlos físicamente en una jerarquía de espacio → mueble → ubicación. También permite editar libros ya catalogados, registrar su venta directamente desde la ficha del libro y, para el administrador, generar reportes financieros y de inventario, y configurar catálogo, usuarios, ubicación física y descuentos editoriales. Adicionalmente expone un catálogo público de consulta, sin necesidad de autenticación, con ficha propia por libro y filtrado por ubicación. Desde 16/11/2026: un **asistente de recomendación con IA («Melquíades»)** para ese catálogo público, en producción para el personal desde el 24/11, abierto al público desde el 02/12 y con el prompt v9 desde el 07/12/2026, documentado como subproyecto en `asistente-ia/` (completo desde el 12/12/2026, en mantenimiento) (leer `asistente-ia/README.md` y `asistente-ia/PLAN.md` antes de trabajar en él; ADR-013 a ADR-019 en `docs/MEMORY.md`).

El caso de uso fundacional es catalogar un inventario inicial de **más de 3.000 libros**, por lo que el flujo de catalogación es la ruta crítica de rendimiento de todo el sistema.

---

## 2. Stack Tecnológico y Versiones

- **Frontend Framework:** Angular 22.x (Standalone components, Signals, Router, SSR con `@angular/ssr`)
- **Tipo de aplicación:** PWA responsive (Mobile-First para catalogación/venta, Desktop para administración) — sin empaquetado nativo (Capacitor/Cordova) en el alcance actual
- **CSS Utility:** Tailwind CSS 4.x (mismo enfoque que Comandante)
- **Runtime backend:** Node.js 24.x
- **Despliegue/Infraestructura:** AWS Lambda + API Gateway, gestionados con Serverless Framework (IaC)
- **Base de datos:** AWS DynamoDB (on-demand/provisioned dentro de la capa gratuita)
- **Autenticación:** Google Firebase Authentication (SDK v10+, Google Sign-In) — únicamente autenticación, no se usa Firestore. **Proyecto Firebase compartido con Comandante** (misma identidad de Google para ambas apps); los roles (`administrador`/`vendedor`) son independientes por app y viven en la base de datos de cada una (DynamoDB en Babel, Firestore en Comandante) — ver `docs/tech-specs.md` §8.1
- **Metadatos de libros:** API externa ya existente y compartida en `https://api.letiende.co` (proxy sobre Google Books API)
- **Generación de reportes:** librería `xlsx` (mismo paquete que usa Comandante)
- **Lectura de código de barras:** librería web basada en `getUserMedia` (p. ej. `@zxing/browser` o `html5-qrcode`) — ver decisión final en `docs/tech-specs.md`
- **IA del asistente (en producción):** Gemini API en un proyecto de AI Studio propio de Babel, detrás de la interfaz `ProveedorLlm`; Azure solo para comparación (ADR-015). Verificar siempre en la documentación oficial nombres de modelo, límites y precios antes de usarlos
- **Objetivo de costo de infraestructura:** $0 (o lo más cercano posible dentro de la capa gratuita de AWS)

---

## 3. Comandos de Uso Común

> Se completarán/ajustarán una vez exista `package.json` (Tarea 1 de `docs/TODO.md`). Referencia esperada, análoga a Comandante:

- **Iniciar servidor de desarrollo local:** `npm run start` (o `ng serve`)
- **Ejecutar pruebas unitarias:** `npm run test`
- **Compilar producción (Build SSR):** `npm run build -- --configuration=production`
- **Ejecutar en modo servidor local (SSR):** `npm run serve:ssr`
- **Desplegar en Staging:** `npx serverless deploy --stage staging`
- **Desplegar en Producción:** `npx serverless deploy --stage production`

---

## 4. Convenciones de Código e Idioma

- **Idioma del código:** Variables, funciones, clases, tablas de base de datos, commits y comentarios **en español** (ej. `libro`, `ServicioCatalogacion`, `obtenerLibrosPendientes`).
- **Idioma de interfaz:** Español (Colombia) en toda la interfaz, documentación y comunicación con el usuario final.
- **Trato con el usuario:** todo agente IA le habla a Oliver **siempre de tú**, en español colombiano (nunca "usted", nunca voseo). Aplica al chat, a los resúmenes de cierre y a los textos dirigidos a él en los documentos.
- **Patrones reactivos:** Uso preferencial de **Angular Signals** para el manejo de estado en lugar de `BehaviorSubject`.
- **Estructura de componentes:** Componentes Standalone obligatorios. Estilos y plantillas en línea para componentes muy pequeños (< 100 líneas); archivos separados (`.html`, `.css`) para componentes grandes.
- **Tipado:** TypeScript estricto. Prohibido el uso de `any`.
- **Precios:** formato colombiano `$45.000` (punto como separador de miles, sin decimales para COP).
- **Identidad visual:** hereda la filosofía y el sistema de marca de **Comandante** (`ocastelblanco/comandante-letiende`) — paleta Le Tiende (`primary #230C00`, `secondary #E8630A`, `tertiary #00B7A3`, `neutral #FFE7B3`), tipografías Angellya (marca) + Poppins (interfaz). Ver `docs/DESIGN.md` para el detalle de componentes reutilizables (tarjetas, botones, inputs, mensajes, patrón de formulario único crear/editar) con las clases Tailwind exactas ya usadas en el código.

---

## 5. Seguridad (OWASP)

Esta sección define las reglas de seguridad obligatorias basadas en los riesgos específicos de la arquitectura de Babel (Angular SSR + Lambda + DynamoDB + Firebase Authentication + scraping/búsqueda externa). Ver `docs/tech-specs.md` para el detalle completo de la arquitectura.

### Riesgos identificados y reglas de código

#### A01:2021 — Control de acceso roto
*   **Riesgo:** un vendedor podría intentar llamar directamente a un endpoint de administrador (`/api/usuarios`, `/api/ventas/exportar`, etc.) o manipular su rol enviándolo desde el cliente. Riesgo adicional propio de Babel: al compartir el proyecto Firebase con Comandante, alguien podría asumir (incorrectamente) que tener cuenta/rol en Comandante otorga algún acceso en Babel.
*   **Regla:** los guardias de Angular (`AuthGuard`, `RoleGuard`) son solo experiencia de usuario. La autorización real ocurre SIEMPRE en la Lambda `api`: cada endpoint protegido verifica el Firebase ID Token y resuelve el rol consultando `babel-usuarios` por el email del token — nunca confiar en un rol enviado en el payload de la petición, y nunca asumir o heredar el rol/acceso que ese usuario tenga en Comandante. Estar autenticado en el proyecto Firebase compartido NO implica ninguna autorización en Babel; el correo debe existir explícitamente en `babel-usuarios`.

#### A02:2021 — Fallas criptográficas (fuga de secretos)
*   **Riesgo:** exponer la cuenta de servicio de Firebase (`firebase-admin`), las credenciales de AWS o las llaves de Google Custom Search en el repositorio.
*   **Regla:** ninguna credencial privada (`*.json` de cuenta de servicio, `.env`) se commitea. Todos los secretos de `docs/tech-specs.md` §9 se inyectan como variables de entorno vía GitHub Actions Secrets. La configuración pública del SDK cliente de Firebase (`environments/`) no es sensible y puede vivir en el repo.

#### A03:2021 — Inyección (XSS)
*   **Riesgo:** renderizar directamente títulos, autores o fragmentos de HTML obtenidos por scraping de sitios externos o de la API de metadatos, que podrían contener scripts maliciosos.
*   **Regla:** usar siempre interpolación estándar de Angular (`{{ value }}`). El módulo de scraping (`server/api/services/scraping.ts`) SOLO extrae texto/números planos (con `cheerio`, seleccionando nodos específicos) — nunca se reenvía ni se renderiza HTML crudo de un tercero. Prohibido `innerHTML` o `bypassSecurityTrustHtml` sin sanitización explícita con `DomSanitizer`.

#### A05:2021 — Configuración de seguridad incorrecta
*   **Riesgo:** endpoints de administrador expuestos sin protección por un error de ruteo, mensajes de error con stack traces en producción, o permisos IAM de la Lambda más amplios de lo necesario.
*   **Regla:** el rol IAM de ejecución de cada Lambda sigue el principio de mínimo privilegio (solo acceso a las tablas DynamoDB que usa). Las respuestas de error en producción nunca incluyen stack traces ni detalles internos — solo un mensaje genérico y un código HTTP apropiado.

#### A07:2021 — Fallas de identificación y autenticación
*   **Riesgo:** sesiones que no expiran, tokens revocados que se siguen aceptando, o cierre de sesión incompleto. Riesgo adicional propio de Babel: al ser un proyecto Firebase compartido con Comandante, revocar el rol de un usuario en `babel-usuarios` NO revoca su cuenta de Google ni su acceso a Comandante — son dos apagados distintos.
*   **Regla:** cada solicitud protegida a `/api/*` verifica el ID Token de Firebase con `verifyIdToken` (que valida expiración y revocación). Al cerrar sesión, se invoca `signOut(auth)` y se limpia todo el estado reactivo (Signals) del cliente antes de redirigir a `/login`. Si un usuario debe perder acceso a Le Tiende por completo (no solo a Babel), el administrador debe deshabilitar su cuenta en la consola de Firebase, no solo eliminar su fila en `babel-usuarios`.

#### A08:2021 — Fallas de integridad de software y datos
*   **Riesgo:** aceptar sin validación un precio (PVP) obtenido automáticamente por scraping o por la búsqueda de respaldo en Google, que podría ser incorrecto, manipulado o corresponder a un producto distinto.
*   **Regla:** todo dato obtenido automáticamente (metadatos, PVP) se PRE-carga como sugerencia editable — el vendedor siempre puede revisar y corregir antes de guardar. El backend valida que el PVP sugerido sea un número positivo dentro de un rango razonable antes de pre-cargarlo. Las dependencias de npm se instalan siempre con `package-lock.json` (`npm ci` en CI), nunca con rangos de versión sin bloquear en producción.

#### A10:2021 — Server-Side Request Forgery (SSRF)
*   **Riesgo:** el módulo de scraping/búsqueda de PVP construye y ejecuta peticiones HTTP salientes desde la Lambda hacia URLs derivadas de datos externos (resultados de búsqueda, nombre del libro); un actor malicioso podría intentar que el servidor haga peticiones a endpoints internos de AWS (ej. `169.254.169.254`, metadata service) o a otros destinos no previstos.
*   **Regla:** el scraping SOLO hace peticiones a sitios presentes en la lista administrable `babel-sitios-scraping` (ADR-010) y con el permiso correspondiente (`info`/`pvp`); y **además**, toda URL saliente pasa sin excepción por una guardia SSRF fija en `server/api/services/scraping.ts` (`esUrlSegura`, ADR-011) que exige esquema HTTPS y valida que el hostname resuelva a una IP pública —rechazando rangos privados/loopback/link-local y `169.254.169.254` (metadata service)— antes de cualquier `fetch`, revalidando cada redirección (`redirect: 'manual'`). Como la lista de sitios es editable por el administrador (datos, no código), la garantía anti-SSRF es la **guardia estática**, no la lista. Prohibido construir URLs de destino a partir de redirecciones no verificadas o de rangos de IP privados/link-local. (Ya no se usa Google Custom Search: el fallback de PVP es el scraping de esta lista — ADR-010.)

#### Controles añadidos por la verificación OWASP (7 al 11/12/2026, 0 fallas)
*   **CSP bloqueante:** el SSR envía `Content-Security-Policy` con un nonce por petición. Todo `<script>` o `<style>` en línea que se agregue al HTML del servidor lleva ese nonce; los manejadores en línea (`onload="…"`) están prohibidos. COOP no se envía porque rompe `signInWithPopup` de Firebase.
*   **Datos personales fuera de la URL (BASE-25):** el correo de una persona (y cualquier dato personal) viaja en el cuerpo de la petición, nunca en la ruta ni en la query string: los registros de acceso, los proxies y el `Referer` los copian. Inventario completo en `docs/privacidad-y-datos-personales.md`.
*   **Sin llaves estáticas de AWS:** el despliegue desde GitHub Actions asume el rol `babel-github-actions-deploy` por OIDC. No se crean ni se guardan `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` para CI.
*   **Dependencias:** Dependabot propone cada lunes, agrupado, y una persona fusiona. Un hallazgo crítico o alto de `npm audit --omit=dev` se corrige en 7 días (`SECURITY.md`). Los registros de la verificación (`.owasp/`) no se suben a git.

### Prohibiciones absolutas en el código

| Acción prohibida | Por qué |
|---|---|
| Confiar en un campo `rol` enviado desde el cliente | Permite escalar privilegios a administrador |
| Asumir/heredar el rol o acceso que un usuario tenga en Comandante | El proyecto Firebase es compartido, pero la autorización de cada app es independiente |
| Reutilizar la cuenta de servicio de Firebase de Comandante (`FIREBASE_SERVICE_ACCOUNT_COMANDANTE_LETIENDE`) en el backend de Babel | Impide rotar/revocar credenciales de una app sin afectar la otra |
| Hacer `fetch`/scraping a un dominio que no esté en la lista administrable `babel-sitios-scraping`, o sin pasar por la guardia SSRF fija (`esUrlSegura`: HTTPS + host público) | Abre la puerta a SSRF |
| Renderizar HTML crudo obtenido de un tercero (`innerHTML`, `bypassSecurityTrustHtml` sin sanitizar) | Vector de XSS |
| Commitear `firebase-service-account*.json`, `.env`, credenciales de AWS | Exposición de secretos |
| Guardar el rol del usuario en `localStorage` para validar permisos | Los datos del cliente son manipulables con herramientas de desarrollador |
| Usar `eval()` o `new Function()` | Vector de ejecución de código arbitrario |
| `npm install` sin `package-lock.json` en CI/CD | Rompe la integridad reproducible del build |

---

## 6. Git Flow para Agentes IA

Las siguientes reglas son **absolutamente obligatorias y no tienen excepción**, incluso si el usuario lo solicita explícitamente. Mismo esquema que usa Comandante (`ocastelblanco/comandante-letiende`).

> **⛔ PROHIBICIÓN CRÍTICA: Un agente IA NUNCA puede hacer commits ni push directamente a `main`. Toda modificación de código debe llegar únicamente a través de un Pull Request revisado y aprobado por un humano.**

### Mapa de ramas

| Rama | Propósito | Protegida |
|---|---|---|
| `main` | Código en producción (`babel.letiende.co`). Solo recibe merges aprobados vía PR. | ✅ Sí |
| `feature/*` | Nuevas funcionalidades. Se crea siempre desde `main`. | No |
| `fix/*` | Correcciones de bugs. Se crea desde `main`. | No |
| `docs/*` | Solo documentación. Se crea desde `main`. | No |
| `hotfix/*` | Correcciones urgentes en producción. Se crea desde `main`. | No |
| `refactor/*` | Refactorizaciones sin cambio funcional. Se crea desde `main`. | No |

### Protocolo obligatorio antes de cualquier cambio de código

**Paso 1 — Verificar en qué rama estoy:**
```bash
git branch --show-current
```
Si el resultado es `main`: **detener todo y ejecutar el Paso 2**.
Si ya hay una feature branch activa: continuar desde el Paso 3.

**Paso 2 — Crear feature branch (SIEMPRE desde `main`):**
```bash
git checkout main
git pull origin main
git checkout -b feature/descripcion-corta-en-kebab-case
```

**Paso 3 — Hacer los cambios y commitear:**
```bash
# Solo después de que el build pase sin errores
npm run build

# Agregar archivos específicos — NUNCA git add . o git add -A
git add src/app/features/catalogar/catalogar-libro.component.ts

# Commit con formato semántico (español colombiano)
git commit -m "feat(catalogar): agrega captura de ISBN por cámara"
```

**Paso 4 — Crear el Pull Request al finalizar:**
```bash
git push -u origin HEAD
gh pr create \
  --base main \
  --title "feat(catalogar): agrega captura de ISBN por cámara" \
  --body "## Cambios realizados
- [bullet con cada cambio]

## Cómo probar
- [pasos verificables]

## Checklist
- [ ] Build pasa sin errores
- [ ] No hay secretos hardcodeados
- [ ] Seguí las convenciones de código del proyecto

🤖 Generado con Claude Code"
```

### Prohibiciones absolutas de Git

| Acción prohibida | Por qué |
|---|---|
| `git push origin main` | Commit directo a producción — **terminantemente prohibido** |
| `git commit` estando en `main` | Genera historial sucio en la rama protegida |
| `git push --force` en cualquier rama | Destruye el historial del repositorio |
| `git merge` de cualquier PR | Solo humanos pueden aprobar y fusionar PRs |
| `gh pr merge` | Solo humanos pueden fusionar PRs |
| `git add .` o `git add -A` | Puede incluir secretos, `.env` o archivos temporales |
| `--no-verify` en commits o pushes | Omite hooks de seguridad configurados |

### El agente NUNCA debe
- Fusionar un PR (ni con `gh pr merge`, ni con `git merge`).
- Aprobar su propio PR.
- Hacer push a `main` bajo ninguna circunstancia, incluso si el usuario lo pide.
- Usar `--force`, `--no-verify`, ni `--no-gpg-sign`.
- Cerrar un PR sin fusionar cuando el trabajo está completo — dejarlo abierto para revisión humana.

---

## 7. Hallazgos Técnicos del Stack (Gotchas)

Esta sección documenta comportamientos no obvios descubiertos durante el desarrollo. Leer antes de tocar la configuración del build o del despliegue. Se irá completando durante la implementación; por ahora se listan riesgos ya conocidos por analogía con Comandante y con el stack elegido:

### Acceso a cámara para código de barras requiere HTTPS y gesto del usuario
`getUserMedia` solo funciona en contextos seguros (HTTPS o `localhost`) y requiere que el usuario conceda permiso explícito con una interacción directa (tap en un botón "Escanear"). En iOS Safari, además, el primer acceso a cámara dentro de una PWA puede fallar silenciosamente si se invoca automáticamente al cargar la página — siempre disparar la solicitud de cámara desde un manejador de click/tap.

### Avatar de Google (`lh3.googleusercontent.com`) — 429 Too Many Requests
Mismo hallazgo que en Comandante: añadir siempre `referrerpolicy="no-referrer"` en cualquier `<img>` que cargue una foto de perfil de Google.

### Un módulo nuevo del backend debe agregarse al `package.patterns` de cada función que lo importe
Cada función de `serverless.yml` empaqueta solo los archivos listados (`'!**'` + allowlist). Si un handler importa un módulo nuevo (p. ej. `server/api/lib/fechas.ts`) y no se agrega `dist-server/api/lib/<modulo>.js` a **todas** las funciones que cargan ese handler, el build y las pruebas pasan pero la Lambda revienta al iniciar con `Runtime.ImportModuleError` (500 en staging, PR #137). Antes de abrir el PR: `npm run build:api` y revisar que el módulo nuevo esté en los patterns de cada función afectada. Ojo: `libros.js` lo cargan 12 funciones y `ventas.js` 3.

### Ficha pública: lista blanca, nunca `{ ...libro }`
`GET /api/libros/:bookId` no requiere sesión. Durante meses devolvió el ítem completo de `babel-libros` (`costo`, `utilidadCatalogo`, `porcentajeDescuentoEditorial`, `cantidadTotal`, correo de quien catalogó) y nadie lo notó, porque el frontend solo pinta lo que necesita. Se encontró el 2026-11-17 al diseñar el asistente. Desde el hotfix devuelve solo la lista blanca de `aLibroPublico` (`libros.ts`), con una prueba que falla si aparece cualquier campo fuera de ella. Regla: **en un endpoint público nunca se esparce el ítem de la base de datos**; cada campo público se agrega a propósito. Para el personal existe `GET /api/libros/:bookId/completo`.

### Fechas: UTC en datos, hora de Bogotá en reportes
Las fechas se guardan siempre en ISO UTC. Al presentarlas en reportes se convierten a hora de Bogotá (UTC-5 fijo, sin horario de verano) con `formatearFechaBogota`; los filtros por día se calculan con `-05:00` y se convierten a ISO UTC (el backend compara `vendidoEn` como texto). Nunca escribir un ISO UTC crudo en un reporte.

### Portadas de VTEX (Lerner, Nacional, de la U): una URL puede morir sin avisar
En noviembre de 2026 Lerner re-subió masivamente sus imágenes: las URLs guardadas con los ids viejos (`/arquivos/ids/2479231/…?v=…`) devuelven `404` con cuerpo `{"statusCode":404,…}` (`application/json`), mientras que la API de producto ya entrega la URL nueva. Ocurre por lotes, sin aviso, y no hay forma de saberlo sin pedir cada imagen. Por eso existe «Validar solo portadas» en `/admin/validar-libros` (rápido, sin PVP) y por eso `portadaUrlResponde` exige un `content-type` de imagen y las portadas de reemplazo también se verifican por HTTP. Si pasa de nuevo con otro sitio: correr ese botón.

**Trampa del `Accept`:** el CDN de VTEX responde `404` si la petición pide `image/avif` o `image/webp` (lo que hace todo navegador) y `200` con el `Accept` genérico de `fetch`/`curl`. La primera versión del botón dio por buenas portadas que el navegador no podía ver. Por eso `portadaUrlResponde` verifica con el `Accept` de un navegador (`ACCEPT_NAVEGADOR`). Para diagnosticar a mano, probar siempre con `-H "Accept: image/avif,image/webp,*/*"`.

### Una ruta nueva con límite de tasa necesita `DependsOn` en `HttpApiStage`
`HttpApiStage.RouteSettings` (límites de tasa por ruta, en `extensions` de `serverless.yml`) se aplica al stage, y CloudFormation puede configurarlo **antes** de crear la ruta: el despliegue falla con `Unable to find Route by key POST …` y, peor, el rollback intenta deshacer la configuración de una ruta que ya no existe y deja la pila en `UPDATE_ROLLBACK_FAILED` (`staging`, 24/11/2026, PR #176): ningún despliegue pasa hasta recuperarla con `ContinueUpdateRollback` saltando `HttpApiStage`. Regla: al agregar una ruta con `RouteSettings`, sumar su recurso (`HttpApiRoute<Metodo><Ruta>`) al `DependsOn` de `HttpApiStage`.

### `xlsx` (SheetJS) no se instala desde npm
La última versión de `xlsx` en npm es la 0.18.5, con vulnerabilidades conocidas (contaminación de prototipo y ReDoS) corregidas solo en la build oficial de `cdn.sheetjs.com`. Por eso `package.json` apunta al tarball (`https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`), fijado con hash en `package-lock.json`. Nunca correr `npm install xlsx` ni `npm update xlsx` a secas: volvería a la 0.18.5. Dependabot no vigila esa URL; el workflow `vigilar-sheetjs.yml` abre un issue semanal cuando hay una versión nueva. Solo usamos `XLSX.write` (nunca se leen archivos subidos); si algún día se parsea un archivo de un usuario, revisar de nuevo el riesgo.

### CSP bloqueante: si algo legítimo deja de cargar, la consola lo dice
Desde el 11/12/2026 la CSP bloquea (antes solo reportaba). Un script o estilo en línea sin nonce, un `onload` en línea o un dominio nuevo (imágenes, fuentes, scripts) se rechaza y aparece en la consola del navegador como «Refused to …». En `staging` y producción los únicos mensajes esperados son el de COOP de `signInWithPopup` y `MultiFormatReader: non-ReaderException`. Para diagnosticar sin bloquear, cambiar temporalmente el nombre de la cabecera a `Content-Security-Policy-Report-Only` en `src/server.ts` (revertir en el mismo PR que arregle la causa).

### El registro de acceso de API Gateway guarda la plantilla de la ruta, no la ruta real
`$context.routeKey` registra `GET /api/libros/{bookId}`, no el `bookId` ni el correo. Es lo que mantiene los datos personales fuera de los logs; por eso el correo de una persona va en el cuerpo (BASE-25). Un `DELETE` con cuerpo sí llega a la Lambda en API Gateway HTTP API (verificado en staging); el cliente Angular lo envía con `http.delete(url, { body })`.

### Cold starts de Lambda en SSR
El primer request tras inactividad a una función Lambda que sirve SSR de Angular puede tardar significativamente más (cold start incluye bootstrap de Node + Angular Universal). Evaluar `provisioned concurrency` solo si el costo lo justifica (rompe el objetivo de $0); por defecto, aceptar la latencia en frío y optimizar el bundle del servidor.

---

## 8. Seguimiento de Tiempos de Desarrollo

**Obligatorio, sin excepción:** todo agente IA que trabaje en este repo debe registrar **cada tarea** — de planeación (definir specs, responder preguntas, documentar) o de ejecución (código, infra, fixes) — como una fila nueva en `Hitos desarrollo - detail.csv` (raíz del repo). No es un reporte opcional en el chat: es una fila en ese archivo.

**Columnas exactas:** `stage,start,finish,time,role,model,milestone,tool,device,effort`

| Columna | Valores/formato |
|---|---|
| `stage` | Categoría de la tarea: `Specs definition`, `Workspace settting`, `Scaffold`, `Cloud infraestructure`, `Auth connection`, `Backend`, `Frontend` (agregar una nueva categoría solo si ninguna aplica) |
| `start` / `finish` | `DD/MM/YYYY HH:MM`, hora de Bogotá (`America/Bogota`) |
| `time` | Duración `H:MM:SS` |
| `role` | `human` o `AI` |
| `model` | Si `role=AI`: nombre del modelo (`Sonnet 5`, `Opus 4.8`, `Fable 5`, etc.). Si `role=human`: `OCM` |
| `milestone` | Resumen breve en español de qué se hizo, una línea |
| `tool` | Herramienta usada (`Claude Code`, `Github`, `GCP`, etc.) |
| `device` | `cli`, `mobile`, `web`, `desktop` |
| `effort` | `high`, `medium`, `low` |

**Protocolo obligatorio en cada tarea:**
1. Al **iniciar**, capturar la hora exacta con `TZ=America/Bogota date`.
2. Al **finalizar**, capturar la hora de nuevo con el mismo comando y agregar la fila al CSV (append, nunca sobreescribir ni reordenar filas existentes).
3. Esto es independiente del reporte verbal de inicio/fin que ya se le da al usuario en el chat — ambos deben ocurrir siempre.

---

## 9. Registro de esfuerzo del asistente IA (`ai-effort-tracking`)

Aplica a toda tarea del subproyecto `asistente-ia/` (ADR-016), **además** de la fila en `tracking-detail.csv` de §8.

El registro de esfuerzo y costo vive en `asistente-ia/metrics/events/`, un archivo JSONL por sesión, versionado en git (`project_id: babel-asistente-ia`). La configuración y los precios están en `metrics/` (raíz) y los hooks en `.claude/settings.json` del repositorio.

**Al cerrar cualquier unidad de trabajo del asistente**, invoca `/ai-effort-tracking capture` y escribe con `ledger.mjs append --dir asistente-ia/metrics/events`.

Reglas no negociables:
- Nunca escribas tokens, costo, duraciones ni nivel de esfuerzo de memoria.
  Ejecuta siempre el adaptador de la superficie activa.
- Si un dato no se puede medir, escribe `null` y baja `capture_level`. No lo estimes.
- Los precios salen de `metrics/pricing.json`, jamás de tu conocimiento previo.
  Si el proveedor está `unverified`, deja `cost.usd` en `null`.
- `input_uncached` y `cache_read` son disjuntos; `thinking` va dentro de `output`.
- El registro es append-only y cada sesión escribe solo su archivo.
  Para corregir, emite un evento nuevo con `corrects`.
- Referencia siempre el `trace_id` de la fase (`T-NNNN`, ver `asistente-ia/PLAN.md` §3).
- Las etapas propias del subproyecto son `x-data-ingestion`, `x-prompt-engineering` y `x-evaluation`, además del enum estándar.
