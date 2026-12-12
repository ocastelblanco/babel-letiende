# Especificaciones Técnicas (tech-specs.md) — Babel

Este documento define la arquitectura técnica, las herramientas y los patrones de desarrollo para la implementación del sistema **Babel**. Nivel: referencia — suficiente para retomar el proyecto sin contexto previo.

> Ver PRD §5 para el detalle funcional de cada flujo; este documento explica el "cómo" técnico.

---

## 1. Visión general de la arquitectura

Arquitectura serverless en AWS para el cómputo y almacenamiento (objetivo de costo $0), con Firebase exclusivamente para autenticación, y una API externa ya existente (`api.letiende.co`) como fuente de metadatos de libros.

```
+---------------------------------------------------------------------------------+
|                                  CAPA CLIENTE                                    |
|                                                                                    |
|   +----------------------------+   +----------------------------+                |
|   |  PWA Angular 22 (navegador)|   |  Visitante público (sin     |                |
|   |  Vendedor / Administrador  |   |  autenticación)             |                |
|   |  - Escaneo de código barras|   |  - Búsqueda en catálogo     |                |
|   |  - Catalogación / venta    |   |  - Ficha de libro           |                |
|   |  - Reportes (admin)        |   |                              |                |
|   +--------------+-------------+   +--------------+---------------+               |
|                  |                                |                               |
+------------------|--------------------------------|-------------------------------+
                    |  HTTPS (fetch / SSR)           |  HTTPS (SSR)
+------------------|--------------------------------|-------------------------------+
|                                CAPA SERVICIO (AWS)                                |
|                    v                                v                            |
|   +--------------------------------------------------------------------------+   |
|   |          API Gateway — dominio personalizado babel.letiende.co           |   |
|   +---------------------------------+----------------------------------------+   |
|                                     |                                             |
|          +--------------------------+-------------------------+                  |
|          v                                                     v                  |
|  +------------------------+                        +--------------------------+  |
|  | Lambda "ssr"            |                        | Lambda "api"             |  |
|  | Angular Universal (SSR) |                        | Endpoints /api/*         |  |
|  | Node.js 24.x             |                        | Node.js 24.x              |  |
|  | - Catálogo público SSR  |                        | - CRUD libros/ventas     |  |
|  | - App shell autenticada |                        | - CRUD estantes/usuarios |  |
|  +------------------------+                        | - Orquesta metadatos/PVP |  |
|                                                       +----------+---------------+  |
|                                                                  |                  |
|                                        +-------------------------+-----------+      |
|                                        v                         v           v      |
|                              +----------------+       +----------------+ +-------+ |
|                              | AWS DynamoDB   |       | api.letiende.co| |Scraping| |
|                              | libros/ventas/ |       | (externa,      | |whitelist/| |
|                              | estantes/      |       | ya existente)  | |Google  | |
|                              | usuarios/      |       | Google Books   | |Search  | |
|                              | descuentos     |       | API (proxy)    | |fallback| |
|                              +----------------+       +----------------+ +-------+ |
+------------------------------------------------------------------------------------+
                    |
                    | Google Sign-In (SDK cliente)
                    v
+------------------------------------------------------------------------------------+
|      Google Firebase Authentication (proyecto compartido con Comandante; solo Auth) |
+------------------------------------------------------------------------------------+
```

Decisiones clave derivadas de esta visión (detalladas más abajo):
- Dos funciones Lambda dentro de un mismo servicio Serverless: `ssr` (renderizado) y `api` (lógica de negocio/datos), compartiendo dominio y evitando CORS.
- El scraping de PVP se implementa con peticiones HTTP simples + parseo de HTML (sin navegador headless) para mantenerse dentro de la capa gratuita de Lambda (memoria/tiempo de ejecución bajos).
- `api.letiende.co` se consume solo para resolver metadatos de libro por ISBN; el almacenamiento (DynamoDB) y la lógica de negocio de Babel son responsabilidad de este repositorio.

---

## 2. Stack tecnológico completo

| Componente | Tecnología | Versión | Propósito / Justificación | Enlace a documentación |
|---|---|---|---|---|
| **Framework base** | Angular | 22.x | Core del frontend: Signals, Standalone components, SSR con `@angular/ssr`. | [angular.dev](https://angular.dev) |
| **Estilos CSS** | Tailwind CSS | 4.x | Mismo enfoque que Comandante; estilos utilitarios sin CSS custom masivo. | [tailwindcss.com](https://tailwindcss.com) |
| **Runtime** | Node.js | 24.x | Runtime de las funciones Lambda (SSR y API), fijado por requerimiento del proyecto. | [nodejs.org](https://nodejs.org) |
| **IaC / Despliegue** | Serverless Framework | 4.x | Define, empaqueta y despliega las funciones Lambda, API Gateway y permisos IAM. | [serverless.com/framework/docs](https://www.serverless.com/framework/docs) |
| **Cómputo** | AWS Lambda | Node.js 24.x runtime | Ejecuta tanto el SSR de Angular como los endpoints de la API, dentro de la capa siempre gratuita (1M solicitudes/mes). | [AWS Lambda](https://aws.amazon.com/lambda) |
| **Base de datos** | AWS DynamoDB | — | Almacenamiento NoSQL de libros, ventas, estantes, usuarios y descuentos; modo **on-demand (`PAY_PER_REQUEST`)** — nunca aprovisionado, ver §7.3. | [DynamoDB](https://aws.amazon.com/dynamodb) |
| **Gateway HTTP** | Amazon API Gateway (HTTP API) | — | Expone los Lambdas bajo el dominio `babel.letiende.co`. | [API Gateway](https://aws.amazon.com/api-gateway) |
| **Autenticación** | Firebase Authentication | SDK v10+ | Login con Google (Sign-In) en el cliente, sobre el **mismo proyecto Firebase que usa Comandante** (identidad compartida); verificación de ID token en el backend con `firebase-admin`, con una cuenta de servicio propia de Babel sobre ese mismo proyecto. Los roles no se comparten — ver §8. | [Firebase Auth](https://firebase.google.com/docs/auth) |
| **Metadatos de libros** | API externa `api.letiende.co` | — | Servicio ya existente y compartido de Le Tiende; resuelve ISBN → título/autor/portada/editorial vía Google Books API. | (interno Le Tiende) |
| **Scraping de datos y PVP** | `fetch` nativo + `cheerio` | — | Consulta, por ISBN, los sitios autorizados de la lista única administrable (`babel-sitios-scraping`, ADR-010) según sus permisos `info`/`pvp`, sin navegador headless. Toda URL saliente pasa por una guardia SSRF fija (ADR-011). | [cheerio](https://cheerio.js.org) |
| **~~Búsqueda de respaldo de precio (Google Custom Search)~~** | — | Descartado | Se descartó como fallback de PVP en favor del scraping de la lista administrable (ADR-010). No se usa Google Custom Search. | — |
| **Reportes** | `xlsx` | ^0.18.x | Generación de reportes descargables, mismo paquete usado en Comandante. | [SheetJS](https://docs.sheetjs.com) |
| **Lectura de código de barras** | `@zxing/browser` (o `html5-qrcode`) | — | Lectura de ISBN vía cámara del navegador (`getUserMedia`), sin empaquetado nativo. | [zxing-js](https://github.com/zxing-js/browser) |
| **Formato/Lint** | Prettier | ^3.x | Igual que Comandante, formato consistente. | [prettier.io](https://prettier.io) |

---

## 3. Estructura del repositorio comentada

Monorepo: el frontend Angular SSR y las funciones Lambda de la API viven en el mismo repositorio, desplegadas como un único servicio Serverless.

```
babel-letiende/
├── docs/                          # Documentación adicional (si aplica)
├── src/
│   ├── app/
│   │   ├── core/                  # Guardias, interceptores, servicios globales
│   │   │   ├── auth/              # Login, AuthGuard, RoleGuard, resolución de rol
│   │   │   ├── api/               # Cliente HTTP hacia /api/* (servicios Angular)
│   │   │   └── models/            # Interfaces TypeScript (Libro, Estante, Venta, Usuario...)
│   │   ├── features/              # Módulos por flujo funcional
│   │   │   ├── catalogo-publico/  # Búsqueda y ficha de libro (SSR, sin auth)
│   │   │   ├── catalogar/         # Flujo de catalogación (escaneo, metadatos, precio, estante)
│   │   │   ├── venta/             # Registro de venta
│   │   │   ├── libros/            # Lista de catalogados + cambio de estante
│   │   │   └── admin/             # Reportes, usuarios, editoriales, estantes
│   │   ├── shared/                # Componentes, pipes y directivas reutilizables
│   │   ├── app.config.ts
│   │   ├── app.routes.ts
│   │   └── app.component.ts
│   ├── server.ts                  # Entrypoint SSR de Angular (Express)
│   ├── theme/                     # Tokens de estilo (heredados de Comandante/Le Tiende)
│   └── main.ts
├── server/
│   └── api/                       # Código de la Lambda "api" (Node.js 24.x)
│       ├── handlers/              # Un archivo por grupo de endpoints (libros, ventas, estantes, usuarios, editoriales, metadatos)
│       ├── services/              # Cliente DynamoDB, cliente api.letiende.co, scraping (con guardia SSRF)
│       └── lib/                   # Verificación de Firebase ID token, utilidades comunes
├── serverless.yml                 # Definición de funciones, recursos DynamoDB, dominio personalizado
├── CLAUDE.md
├── PRD.md
├── tech-specs.md
├── MEMORY.md
├── TODO.md
├── angular.json
├── package.json
└── tsconfig.json
```

### Tabla de alias de rutas (path aliases)

Configurados en `tsconfig.json`:
- `@core/*` → `src/app/core/*`
- `@shared/*` → `src/app/shared/*`
- `@features/*` → `src/app/features/*`
- `@theme/*` → `src/theme/*`

---

## 4. Frontend / Cliente

### 4.1 Patrones arquitectónicos

- **Estado reactivo con Angular Signals:** todo el estado de UI (libro en proceso de catalogación, carrito de venta en curso, filtros del catálogo) usa `Signal`/`WritableSignal`.
- **Servicios unidireccionales de datos:** los componentes no llaman `fetch` directamente; usan servicios en `@core/api/` que exponen Signals de solo lectura sobre el estado sincronizado con la API.
- **Componentes contenedores (Smart) y de presentación (Dumb):** las vistas de `features/` manejan lógica y estado; los subcomponentes en `shared/` (tarjeta de libro, chip de estante, badge de estado) solo renderizan.
- **SSR selectivo:** `/`, `/libro/:bookId` y `/login` se renderizan en servidor (`RenderMode.Server`); las rutas autenticadas (`/catalogar`, `/admin*`) son `RenderMode.Client` — el CSR completo es necesario porque la sesión de Firebase solo vive en el navegador (ver `app.routes.server.ts`, `MEMORY.md` §7).

### 4.2 Rutas y navegación

| Ruta | Componente | Guard (seguridad) | Modo de carga | Notas |
|---|---|---|---|---|
| `/` | `CatalogoPublicoComponent` | — (pública) | SSR / Eager | Búsqueda y listado del catálogo completo. |
| `/libro/:bookId` | `LibroDetalleComponent` | — (pública) | SSR / Eager | Detalle de un libro: PVP, ubicación, disponibilidad, venta desde la ficha. |
| `/login` | `LoginComponent` | `NoAuthGuard` | SSR / Eager | Ingreso con Google. |
| `/catalogar` | `GestionarComponent` | `RoleGuard(['vendedor', 'administrador'])` | Client / Eager | Área de gestión: pestaña Catalogar (flujo de catalogación de un libro) y pestaña Editar (edición de libros ya catalogados). |
| `/admin` | `AdminInicioComponent` | `RoleGuard('administrador')` | Client / Eager | Punto de entrada a la sección de administración. |
| `/admin/ubicaciones` | `GestionUbicacionFisicaComponent` | `RoleGuard('administrador')` | Client / Eager | CRUD jerárquico Espacio → Mueble → Ubicación. |
| `/admin/sitios` | `GestionSitiosScrapingComponent` | `RoleGuard('administrador')` | Client / Eager | CRUD de la lista de sitios de scraping (permisos `info`/`pvp`). |
| `/admin/usuarios` | `GestionUsuariosComponent` | `RoleGuard('administrador')` | Client / Eager | CRUD de vendedores/administradores. |
| `/admin/editoriales` | `GestionDescuentosEditorialesComponent` | `RoleGuard('administrador')` | Client / Eager | CRUD de porcentajes de descuento por editorial. |
| `/admin/reportes` | `ReportesVentasComponent` | `RoleGuard('administrador')` | Client / Eager | Filtros y exportación XLSX de ventas e inventario. |
| `**` | Redirección a `/` | — | Server | Fallback global. |

Nota: todas las rutas usan `component:` (no `loadComponent:`) — no hay code-splitting por ruta todavía, de ahí el warning de presupuesto de bundle inicial en `npm run build`.

### 4.3 Modelos de datos principales (interfaces TypeScript)

```typescript
interface Libro {
  isbn: string | null;         // null si el libro no tiene ISBN
  bookId: string;              // identificador interno (uuid) — clave primaria si no hay ISBN
  titulo: string;
  autor: string;
  editorial: string | null;
  portadaUrl: string | null;
  pvp: number;                        // en pesos colombianos
  porcentajeDescuentoEditorial: number; // % que Le Tiende retiene como margen (típico 35%; 100% si no está en consignación)
  costo: number;                      // pvp * (1 - porcentajeDescuentoEditorial / 100)
  utilidadCatalogo: number;           // pvp * (porcentajeDescuentoEditorial / 100) — utilidad de referencia sin descuento de venta
  cantidadTotal: number;
  cantidadDisponible: number;
  estanteId: string;
  creadoPor: string;           // email del vendedor/admin que catalogó
  creadoEn: string;            // ISO date
  actualizadoEn: string;
}

interface Venta {
  ventaId: string;
  bookId: string;
  isbn: string | null;
  pvp: number;                         // snapshot del PVP al momento de la venta
  porcentajeDescuentoVenta: number;    // descuento discrecional del vendedor (0% por defecto) — independiente del descuento editorial
  precioFinal: number;                 // pvp * (1 - porcentajeDescuentoVenta / 100)
  costoLibro: number;                  // snapshot de Libro.costo al momento de la venta (no cambia si luego se edita el % de la editorial)
  utilidad: number;                    // precioFinal - costoLibro
  formaDePago: 'efectivo' | 'tarjeta' | 'transferencia' | 'nequi' | 'daviplata';
  vendidoPor: string;           // email del vendedor
  vendidoEn: string;            // ISO date
}

interface Estante {
  estanteId: string;
  espacio: string;    // ej. "Espacio principal", "Exhibidor terraza", "Salón VIP"
  mueble: string;     // ej. "Biblioteca 1", "Mesa de descuentos"
  ubicacion: string;  // ej. "Estante 1"
}

interface DescuentoEditorial {
  editorial: string;
  porcentajePorDefecto: number;     // ej. 35 para la mayoría de editoriales en consignación
  porcentajesDisponibles: number[]; // alternativas propias de esa editorial (ej. editoriales independientes)
}

// Nota: el 100% (libro propio de Le Tiende, sin consignación) es siempre una opción
// seleccionable al catalogar, para cualquier libro, independientemente de su editorial
// y de si esa editorial tiene o no una fila en babel-editoriales-descuentos.

interface Usuario {
  email: string;
  nombre: string;
  fotoUrl: string | null;
  rol: 'administrador' | 'vendedor';
  creadoEn: string;
}
```

### 4.4 Estilos y sistema de diseño

Se hereda la paleta y tipografía de marca de Le Tiende usada en Comandante (`primary #230C00`, `secondary #E8630A`, `tertiary #00B7A3`, `neutral #FFE7B3`; tipografías Angellya + Poppins). Se recomienda crear un `DESIGN.md` propio de Babel que adapte estos tokens a los componentes específicos del dominio de catalogación (tarjeta de libro, indicador de escaneo, badge de disponibilidad) — ver roadmap técnico §11.

### 4.5 SEO / SSR

- `/` y `/libro/:isbn` se renderizan en servidor (función Lambda `ssr`) para indexabilidad.
- Meta tags dinámicos por libro (título, descripción, imagen de portada) en `/libro/:isbn` para compartición social.
- Sitemap generado a partir del listado de libros disponibles (tarea de roadmap técnico).

---

## 5. Backend / APIs

Todos los endpoints los sirve la función Lambda `api`, bajo el prefijo `/api`. Los endpoints marcados como "Pública" no requieren `Authorization`; el resto exige un `Bearer <Firebase ID Token>` válido, y los marcados "Admin" además exigen `rol = administrador` en la tabla `babel-usuarios`.

| Método | Ruta | Caller | Descripción | Payload / Query |
|---|---|---|---|---|
| GET | `/api/libros` | Pública | Busca/filtra el catálogo (nombre, autor, tema, ISBN). | Query: `q`, `tema`, `pvpMin`, `pvpMax` |
| GET | `/api/libros/:bookId` | Pública | Ficha de un libro. Devuelve SOLO una lista blanca: `bookId`, `isbn`, `titulo`, `autor`, `editorial`, `portadaUrl`, `pvp`, `cantidadDisponible`, `ubicacionId`, `ubicacion` y `ejemplares`. Nunca `costo`, `utilidadCatalogo`, `porcentajeDescuentoEditorial`, `cantidadTotal` ni `creadoPor` (hotfix A01/A02, 2026-11-17; `aLibroPublico` en `libros.ts`). | — |
| GET | `/api/libros/:bookId/completo` | Vendedor/Admin | El libro con todos sus campos internos más su ubicación. Lo usa Catalogar al sumar ejemplares a un libro existente. Lambda `libroCompleto`, solo lectura. | — |
| GET | `/api/metadatos/:isbn` | Vendedor/Admin | Orquesta la cadena de fuentes por ISBN: `api.letiende.co` (proxy de Google Books, con un reintento) → scraping de los sitios de `babel-sitios-scraping` para la info faltante y el PVP, según sus permisos `info`/`pvp` (ADR-010). Devuelve `{ titulo, autor, editorial, portadaUrl, pvp }` (todos nullables); siempre `200`. La búsqueda por título/autor es trabajo futuro. | — |
| GET | `/api/metadatos/:isbn/portadas` | Vendedor/Admin | Selector manual de portada (`TODO.md`): lista TODAS las portadas candidatas encontradas en vivo en los sitios `info: true` para el ISBN (no solo la primera por prioridad, a diferencia de `GET /api/metadatos/:isbn`), excluyendo las que coinciden con `palabrasClaveInvalidas` de su sitio de origen. Devuelve `{ portadas: [{ dominio, nombre, portadaUrl }] }`, ordenado por `prioridad`; siempre `200`. | — |
| GET | `/api/libros/:bookId/conocimiento` | Vendedor/Admin | Sinopsis, categorías, idioma y páginas de un libro (ADR-018, `asistente-ia/PLAN.md` Fase 1). **No es público**: la sinopsis es texto de terceros de uso interno. Un libro sin conocimiento responde `200` con todo vacío; un `bookId` inexistente, `404`. Lambda `conocimientoLibro`, solo lectura. | — |
| POST | `/api/libros` | Vendedor/Admin | Crea un libro catalogado. Antes de guardar, consulta el GSI `ubicacion-index` y, si en la misma ubicación hay un libro con el mismo título normalizado y alguno de los dos no tiene ISBN, responde `409 { error, posiblesDuplicados: [{ bookId, titulo, autor, isbn, pvp, cantidadTotal, cantidadDisponible }] }` (máx. 10) sin escribir (`docs/plan-duplicados-sin-isbn.md` §5). Un fallo de esa consulta no bloquea: se cataloga igual. | `Libro` (sin `bookId`/`creadoEn`) + `confirmarLibroDistinto?: boolean` (omite la comprobación; no se persiste) |
| PATCH | `/api/libros/:bookId/estante` | Vendedor/Admin | Cambia el estante de un libro (`bookId` es la clave primaria real de `babel-libros`, ver §5.1 — `isbn` puede ser `null`). | `{ estanteId }` |
| POST | `/api/libros/trasladar` | Vendedor/Admin | Traslada en bloque libros a una ubicación destino (`docs/plan-trasladar-libros.md` §4, Lambda `trasladarLibros`). Un libro sin duplicado se mueve con `UpdateItem` de `ubicacionId`; si el destino ya tiene el mismo ISBN (o hay ISBN repetidos en el lote) se fusiona en una `TransactWriteItems` (el destino conserva sus datos y suma los ejemplares disponibles; el origen se elimina o queda agotado si tiene ventas). Responde `{ trasladados, fusionados: [{ bookId, bookIdDestino, pvpDestino, pvpTrasladado }], sinCambios, fallidos: [{ bookId, motivo }] }`. Tope de 500 libros por petición; un fallo por libro no aborta el lote. | `{ bookIds: string[], ubicacionIdDestino }` |
| POST | `/api/ventas` | Vendedor/Admin | Registra una venta; decrementa `cantidadDisponible`; calcula `precioFinal`/`utilidad` con snapshot de `costoLibro`. | `{ bookId, formaDePago, porcentajeDescuentoVenta }` |
| GET | `/api/ventas` | Admin | Lista/filtra ventas para reportes. | Query: `desde`, `hasta`, `editorial`, `formaDePago` |
| GET | `/api/ventas/exportar` | Admin | Genera y descarga el reporte en XLSX. Las fechas del archivo se escriben en hora de Bogotá (UTC-5, `DD/MM/YYYY HH:MM:SS`, helper `server/api/lib/fechas.ts`); `desde`/`hasta` siguen siendo ISO UTC, y el frontend los calcula a partir del día bogotano. | Mismos filtros que arriba |
| GET | `/api/estantes` | Vendedor/Admin | Lista estantes (solo lectura) — un vendedor la necesita para elegir dónde ubicar un libro al catalogarlo. | — |
| POST / PUT / DELETE | `/api/estantes` | Admin | Alta/edición/baja de estantes. | `Estante` |
| GET / POST / PUT / DELETE | `/api/editoriales-descuentos` | Admin | CRUD de descuentos por editorial (porcentaje por defecto y alternativas para libros en consignación). | `DescuentoEditorial` |
| GET / POST / PUT / DELETE | `/api/usuarios` | Admin | CRUD de usuarios (vendedores/administradores). El correo de la persona viaja siempre en el **cuerpo** de `POST`, `PUT` y `DELETE`, nunca en la URL (OWASP BASE-25, ADR-009). | `Usuario` |
| GET / POST / PUT / DELETE | `/api/sitios-scraping` | Admin | CRUD de la lista única de sitios de scraping (banderas `info`/`pvp`, `prioridad` — ADR-010). PUT/DELETE por `{dominio}`. | `SitioScraping` |
| POST | `/api/validaciones-libros` | Admin | Inicia una corrida asíncrona de validación de PVP/portada sobre todo el inventario (ADR-012, `plan-validar-libros-async.md`). Responde `202` de inmediato; el trabajo real lo hace la Lambda interna `validarLibrosWorker`, auto-invocada por lotes de 20 libros. `409` si ya hay una corrida `en_progreso` reciente. | — |
| POST | `/api/carga-conocimiento` | Admin | Inicia la carga retroactiva de sinopsis y datos del asistente (T-0013, mismo patrón que `validaciones-libros`). `202`; el trabajo lo hace la Lambda interna `cargaConocimientoWorker` (lotes de 9 libros, de a 3 con pausa). `409` con el `cargaId` si ya hay una en curso. | — |
| GET | `/api/carga-conocimiento/:cargaId` | Admin | Progreso y cobertura (≥ 200 caracteres = sinopsis útil) por idioma y por fuente; solo cifras, sin sinopsis. | — |
| GET | `/api/validaciones-libros/:validacionId` | Admin | Polling del progreso de una corrida (`ValidacionLibros`: contadores, mueble actual, portadas pendientes de revisión manual, errores puntuales). | — |

### 5.1 Tablas DynamoDB

| Tabla | Clave primaria | Notas |
|---|---|---|
| `babel-libros` | `bookId` (PK) | GSI `isbn-index` (por `isbn`, disperso) para búsquedas directas por código de barras; GSI `disponible-index` (por `disponibleParaCatalogo`, disperso) para el catálogo público; GSI `ubicacion-index` (por `ubicacionId`, proyección `INCLUDE`: `titulo`, `autor`, `isbn`, `pvp`, `cantidadTotal`, `cantidadDisponible`) para avisar de posibles duplicados sin ISBN al catalogar. |
| `babel-ventas` | `ventaId` (PK) | Sin GSI: los reportes (`GET /api/ventas`) filtran por rango de `vendidoEn` con `Scan` + filtrado en memoria — aceptable para el volumen esperado (miles de ventas). Si el volumen algún día lo exige, diseñar un GSI real con partición fija + `vendidoEn` como clave de rango (ver `MEMORY.md` §7). |
| `babel-estantes` | `estanteId` (PK) | — |
| `babel-editoriales-descuentos` | `editorial` (PK) | — |
| `babel-usuarios` | `email` (PK) | Fuente de verdad del rol (`administrador`/`vendedor`). |
| `babel-sitios-scraping` | `dominio` (PK) | Lista única administrable de sitios de scraping; cada fila con `nombre`, `url`, banderas `info`/`pvp`, `prioridad` (ADR-010) y `palabrasClaveInvalidas: string[]` — palabras (sin distinguir mayúsculas) que, si aparecen en una portada extraída de ese sitio, la marcan como placeholder inválido (`portadaEsInvalida`, `server/api/services/scraping.ts`, `TODO.md`). Sustituye el par lista blanca/lista negra. |
| `babel-validaciones-libros` | `validacionId` (PK) | Un ítem por corrida completa del proceso asíncrono "Validar libros" (ADR-012): cola ordenada de `bookId` agrupada por mueble, cursor de progreso, contadores de PVP/portada y listas de pendientes/errores. Ver `plan-validar-libros-async.md` para el modelo completo y el contrato de las 3 Lambdas involucradas (`POST /api/validaciones-libros`, `validarLibrosWorker` interna, `GET /api/validaciones-libros/:id`). |
| `babel-libros-conocimiento` | `bookId` (PK) | Sinopsis, `categorias`, `idioma`, `paginas`, `fuenteSinopsis` (`google-books` \| `sitio:<dominio>` \| `manual`) y `actualizadoEn` de cada libro, para el asistente de recomendación (ADR-018). Tabla aparte de `babel-libros` a propósito: la sinopsis es texto de terceros de uso interno, así que no puede filtrarse por un `{ ...libro }` de ningún endpoint público, no engorda los `Scan` del inventario (límite de 6 MB de respuesta de Lambda) y se purga por fuente sin tocar el inventario. `PAY_PER_REQUEST`, sin GSIs. `POST`/`PUT /api/libros` aceptan un campo opcional `conocimiento` (ausente = no tocar lo guardado); `DELETE /api/libros/:bookId` también borra su fila. Escribir este dato nunca tumba la catalogación. |
| `babel-asistente-control` | `clave` (PK) | Control de operación del asistente (T-0060): `interruptor` (`activo`), `gasto#AAAA-MM-DD` (`microUsd`, suma atómica del costo estimado), `visitante#AAAA-MM-DD#<hash>` (`mensajes`, suma atómica con tope) y `sal#AAAA-MM-DD` (sal aleatoria que anonimiza la IP). Los ítems con fecha caducan por TTL (`expiraEn`, 3 días). La IP nunca se guarda. `PAY_PER_REQUEST`, sin GSIs. La Lambda `asistente` solo tiene `GetItem`/`PutItem`/`UpdateItem` sobre ella. |
| `babel-asistente-revisiones` | `registroId` (PK) | Veredictos de la revisión manual de respuestas de Melquíades (T-0080c): `dia`, `veredicto` (`bien`/`mal`/`inventado`), `nota` corta, `revisadoPor`, `revisadoEn`. No guarda el texto de la consulta. Sin TTL, `PAY_PER_REQUEST`, sin GSIs. |
| `babel-asistente-registros` | `registroId` (PK) | Registro de cada turno del asistente (T-0060): consulta del último mensaje **enmascarada** (correos, teléfonos, documentos) y recortada a 500 caracteres, `bookIdsPropuestos`, herramientas, modelo, versión del prompt, latencia, tokens, costo estimado, banderas (incluidas `sospechaInyeccion` y `datosNoVerificados`, las frases que quitó el validador de fidelidad) y hash del visitante. **No** guarda el texto de la respuesta, ni IP ni correo. Caduca por TTL (`expiraEn`, 90 días). `PAY_PER_REQUEST`, sin GSIs. La Lambda `asistente` solo tiene `PutItem` sobre ella (y `GET /api/asistente` responde si Melquíades está disponible para el público); la Lambda `asistenteValoracion` (`POST /api/asistente/valoracion`) solo lee y fija el campo `valoracion`. |
| `babel-carga-conocimiento` | `cargaId` (PK) | Un ítem por corrida de la carga retroactiva del asistente (T-0013): cola de `bookId`, cursor, contadores y cobertura agregada por idioma y fuente (sin texto de sinopsis). `PAY_PER_REQUEST`, sin GSIs. |

**Decisión de diseño:** se usa una tabla `babel-ventas` separada (en vez de sobrescribir el estado del libro) porque los reportes requieren historial por transacción (fecha, forma de pago, utilidad) y un libro catalogado puede tener múltiples ejemplares vendidos en momentos distintos. `babel-libros.cantidadDisponible` se decrementa en cada venta; cuando llega a 0 el libro deja de aparecer como disponible en el catálogo público.

**Decisión de diseño — dos descuentos distintos, no confundir:**
- **Descuento editorial** (`Libro.porcentajeDescuentoEditorial`): margen que Le Tiende retiene sobre el PVP en libros en consignación (típico 35%; 100% si el libro es propiedad de Le Tiende, sin consignación). Se fija al catalogar y determina `Libro.costo`.
- **Descuento de venta** (`Venta.porcentajeDescuentoVenta`): descuento discrecional del vendedor sobre el PVP al momento de vender (0% por defecto), independiente del anterior. Determina `Venta.precioFinal`.
- `POST /api/ventas` debe copiar (snapshot) `Libro.costo` hacia `Venta.costoLibro` en el momento de la venta — si el administrador cambia después el % de una editorial, las ventas ya registradas no deben recalcularse, para que los reportes históricos de costo/utilidad sean correctos.

---

## 6. Servicios externos

| Servicio | Estado | Uso actual/futuro |
|---|---|---|
| `api.letiende.co` | Ya existente, compartido | Resolver metadatos de libro (título, autor, portada, editorial) a partir de ISBN u otros datos, vía Google Books API. |
| Firebase Authentication | Ya existente, compartido con Comandante — `projectId` confirmado: **`comandante-letiende`** | Login con Google; Babel no crea un proyecto Firebase propio, reutiliza el de Comandante solo para autenticación. Los roles (administrador/vendedor) son independientes por app — ver §8. |
| Sitios de scraping (datos + PVP) | Semilla inicial: 4 sitios; 6 con adaptador de código a 2026-08-20 (+ Casa Tomada, Librería de la U); 7 a 2026-11-20 (+ Casa del Libro, que solo aporta la portada: URL derivada del ISBN y comprobada con `HEAD`, sin fichas ni buscador) | Fuente de datos bibliográficos y de PVP por ISBN. **Lista única administrable desde la UI de administración**, almacenada en `babel-sitios-scraping` (ADR-010) — supersede la decisión previa de mantenerla como configuración estática en el repo. Cada sitio declara permisos `info`/`pvp`. La mecánica de extracción por sitio (URL de búsqueda + selectores) vive en código (`scraping.ts`); toda petición saliente pasa por la guardia SSRF fija (ADR-011). **Agregar un sitio en la UI solo declara política — sin un adaptador de código para su dominio en `ADAPTADORES_POR_DOMINIO`, el sitio se registra y se omite en silencio (sin error visible), ver ADR-010.** |
| ~~Google Custom Search JSON API~~ | Descartado | Se descartó como fallback de PVP en favor del scraping de la lista administrable (ADR-010). No se habilita ni se consume. |
| Gemini API (Google AI Studio) | **En producción** desde el 24/11/2026 (`asistente-ia/PLAN.md`) — proyecto de AI Studio **propio de Babel**, no el de `flujo-n8n` (ADR-015) | Embeddings del inventario y modelo del asistente con llamado de herramientas. Nivel gratuito para desarrollo y evaluación; nivel de pago con prepago y tope para el chat público en producción. Clave como secreto de GitHub Actions. |
| Azure AI Foundry / Azure OpenAI | **Implementado, solo para comparación** (Fase 9, 12/12/2026) | `ProveedorAzure` (`server/api/lib/azure-openai.ts`) detrás de `ProveedorLlm`, sobre `/openai/v1/chat/completions` con la llave en la cabecera `api-key` y solo hacia dominios de Azure. Ninguna Lambda lo importa; sirve para correr la suite contra otro modelo (`--proveedor azure`). Variables locales `AZURE_OPENAI_API_KEY` y `AZURE_OPENAI_ENDPOINT` en `.env` (nunca en el repo). La comparación no justificó el cambio: producción sigue en Gemini. Ver `asistente-ia/bitacora/11-comparacion-azure.md`. |

---

## 7. Infraestructura

### 7.1 Diagrama de despliegue

Ver diagrama de §1. Componentes gestionados por Serverless Framework: 2 funciones Lambda, API Gateway HTTP API, dominio personalizado, y las 5 tablas DynamoDB de §5.1.

### 7.2 Entornos

| Stage | URL | Variables clave | Comando de despliegue |
|---|---|---|---|
| `dev` (local) | `http://localhost:4200` (Angular) + `http://localhost:3000` (API local, `serverless-offline`) | `.env.local` | `npm run start` |
| `staging` | URL generada por API Gateway (`*.execute-api.*.amazonaws.com/staging`) o `staging.babel.letiende.co` | Secrets de GitHub Actions, stage `staging` | `npx serverless deploy --stage staging` |
| `production` | `https://babel.letiende.co` | Secrets de GitHub Actions, stage `production` | `npx serverless deploy --stage production` |

### 7.3 Costo — decisiones para mantenerlo en $0

- **Lambda:** dentro de la capa siempre gratuita de AWS (1M solicitudes/mes, 400.000 GB-segundos de cómputo).
- **DynamoDB:** modo **on-demand (`PAY_PER_REQUEST`)** en todas las tablas. **Nunca capacidad aprovisionada.**
  > ⚠️ **Corregido el 01/08/2026 tras un sobrecosto real de US$90 en julio.** La versión anterior de esta línea indicaba "capacidad aprovisionada 25 RCU/25 WCU por tabla (capa siempre gratuita), evitando el modo on-demand". Era **falso** y costó dinero: el límite gratuito de 25 RCU + 25 WCU es **por cuenta, no por tabla**. Con 8 tablas × 2 stages + 2 GSIs se aprovisionaron 450 RCU + 450 WCU (18× el límite), facturados 24/7 a US$8,42/día ≈ US$256/mes aunque nadie usara la aplicación. A esto se suma que AWS retiró el "always free" de DynamoDB en 2025 para cuentas nuevas. Ver `docs/advertencia-urgente-costos-aws.md`.
- **Scraping sin navegador headless:** reduce tiempo de ejecución y memoria de Lambda frente a Puppeteer/Playwright.
- **Route53/API Gateway/ACM:** se asume una hosted zone ya existente para `letiende.co` (reutilizada de Comandante/api.letiende.co); certificados ACM son gratuitos.
- **Riesgo de costo no cero:** API Gateway HTTP API más allá de los primeros 12 meses de capa gratuita (después: ~US$1 por millón de solicitudes). Dado el volumen esperado (uso interno + catálogo público de una sola librería), el costo estimado más allá del free tier es marginal, pero no está garantizado en $0 absoluto de forma indefinida — validar precios vigentes de AWS antes de lanzar a producción.

---

## 8. Autenticación y seguridad

- El cliente Angular inicia sesión con `signInWithPopup`/`signInWithRedirect` de Firebase Authentication (proveedor Google).
- El ID Token de Firebase se envía como `Authorization: Bearer <token>` en cada llamada a `/api/*` que no sea pública.
- La Lambda `api` verifica el token con `firebase-admin` (`verifyIdToken`) en cada solicitud protegida — nunca se confía en un rol enviado desde el cliente.
- El rol (`administrador`/`vendedor`) se resuelve consultando `babel-usuarios` por el email del token verificado; si el correo no existe en la tabla, la solicitud se rechaza con 403.
- Los guards de Angular (`AuthGuard`, `RoleGuard`) son solo experiencia de usuario — la autorización real ocurre siempre en la Lambda `api`.

### 8.1 Identidad compartida con Comandante — modelo y riesgos

Babel **no crea un proyecto Firebase propio**: reutiliza el mismo proyecto Firebase que ya usa Comandante para Google Sign-In — `projectId` **`comandante-letiende`** (mismo `apiKey`/`authDomain`/`projectId` en `src/environments/`, copiados de la configuración pública de `comandante-letiende`). Esto es identidad compartida (equivalente a un SSO entre ambas apps de Le Tiende); la autorización sigue siendo exclusiva de cada una.

- **`firebase-admin` de Babel debe inicializarse con `projectId: 'comandante-letiende'`** (el mismo que usa Comandante) — `verifyIdToken()` valida el claim `aud` del token contra ese `projectId`; si se apuntara a un proyecto distinto, la verificación simplemente fallaría (modo seguro por defecto, nunca "abierto" por error de configuración).
- **Cuenta de servicio propia:** aunque el proyecto Firebase es el mismo, Babel usa su propia cuenta de servicio (`FIREBASE_SERVICE_ACCOUNT_BABEL`, distinta de `FIREBASE_SERVICE_ACCOUNT_COMANDANTE_LETIENDE`) para poder rotar o revocar credenciales de un backend sin afectar al otro.
- **Estar autenticado no implica autorización en ninguna app:** cualquier cuenta de Google puede obtener un ID Token válido del proyecto compartido (Firebase Auth no restringe el inicio de sesión por sí solo); el control de acceso real sigue siendo exclusivamente la existencia del correo en `babel-usuarios` (Babel) o en `users` de Firestore (Comandante). Esto no cambia respecto a tener proyectos separados.
- **Blast radius:** si la cuenta de servicio o la configuración del proyecto Firebase compartido se ven comprometidas, el riesgo potencial cubre ambas apps a la vez, no una sola. Mitigación: cuentas de servicio separadas por app (punto anterior) y restringir el proveedor de Firebase Auth solo a Google Sign-In (sin email/password ni proveedores adicionales).
- **Revocación en dos pasos, documentar para el administrador:** quitar/desactivar a un usuario en `babel-usuarios` le revoca el acceso **solo a Babel**; deshabilitar la cuenta en la consola de Firebase le revoca el acceso a **ambas** apps de una vez. Si una persona deja de trabajar con Le Tiende por completo, debe deshabilitarse su cuenta en Firebase, no solo quitarle el rol en una app.
- **Cuota de usuarios activos mensuales (MAU)** de Firebase Authentication se comparte entre Comandante y Babel — sin impacto esperado dado el volumen (equipo pequeño), pero relevante para el objetivo de costo $0.

### 8.2 Controles de plataforma (OWASP, 07 al 11/12/2026)

- **CSP bloqueante** en el SSR (`src/server.ts`): cabecera `Content-Security-Policy` con un nonce distinto por petición y sin manejadores `onload` en línea. Para diagnosticar un bloqueo legítimo sin apagar la política, se cambia temporalmente el nombre de la cabecera a `Content-Security-Policy-Report-Only`. **COOP no se envía**: rompe `signInWithPopup` de Firebase.
- **Otras cabeceras** del SSR: `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (cámara solo propia, para el escáner de ISBN), `Strict-Transport-Security` y sin `X-Powered-By`.
- **CORS** limitado a los dominios propios; los logs de Lambda se retienen 30 días.
- **Registros de acceso de API Gateway:** sin correos (por eso el correo no va en la URL, BASE-25) y con la IP por 90 días; ver `docs/privacidad-y-datos-personales.md`. El registro guarda la plantilla de la ruta (`routeKey`), no la ruta real.
- **Dependencias:** `package-lock.json` siempre; Dependabot semanal agrupado, con fusión manual y sin despliegue de sus PR a staging; `xlsx` desde la build oficial de SheetJS (vigilada por `vigilar-sheetjs.yml`). Política de plazos en `SECURITY.md`.

---

## 9. Gestión de secretos

| Variable | Propósito | Contexto |
|---|---|---|
| `FIREBASE_PROJECT_ID` / config cliente Firebase | Inicializar el SDK cliente de Firebase Authentication — **mismo proyecto que Comandante**, copiado de su configuración pública | Frontend (`src/environments/`), no sensible (config pública de Firebase) |
| `FIREBASE_SERVICE_ACCOUNT_BABEL` | Credenciales de una cuenta de servicio **propia de Babel** (distinta de `FIREBASE_SERVICE_ACCOUNT_COMANDANTE_LETIENDE`) sobre el proyecto Firebase compartido, para `firebase-admin` (verificar ID tokens) — ver §8.1 | Backend Lambda `api` — GitHub Secret, nunca en el repo |
| Rol `babel-github-actions-deploy` (OIDC) | Despliegue con Serverless Framework desde GitHub Actions: GitHub asume el rol con un token OIDC de corta vida, sin llaves estáticas (dos políticas administradas de mínimo privilegio) | AWS IAM + GitHub Actions (desde el 07/12/2026, #218) |
| ~~`GOOGLE_CUSTOM_SEARCH_API_KEY` / `GOOGLE_CUSTOM_SEARCH_CX`~~ | Descartados (ADR-010) — el fallback de PVP ya no usa Google Custom Search sino el scraping de la lista administrable. No se requiere ninguna API key propia de Google (ni de Custom Search ni de Google Books: los metadatos siguen resolviéndose vía el proxy `api.letiende.co`, ADR-001). | — |
| `API_LETIENDE_BASE_URL` | URL base de la API externa de metadatos | Variable de entorno por stage (no secreta) |

**Regla:** ningún secreto se hardcodea en el repositorio ni en `serverless.yml`; todos se inyectan como variables de entorno de la Lambda a través de GitHub Actions Secrets.

---

## 10. Convenciones de código y git flow

Ver `CLAUDE.md` §4 (convenciones de código) y §6 (Git Flow para Agentes IA) — este último se agrega a `CLAUDE.md` inmediatamente después de este documento, siguiendo el mismo patrón que usa Comandante (rama `main` protegida, ramas `feature/*`, `fix/*`, `docs/*`, `hotfix/*`, `refactor/*`, PRs obligatorios).

---

## 11. Roadmap técnico

| Feature | Archivos a crear | Dependencias |
|---|---|---|
| Scaffold del proyecto (Angular 22 + SSR + Serverless Framework) | `angular.json`, `package.json`, `serverless.yml`, `src/server.ts` | — |
| Autenticación Firebase + resolución de rol | `src/app/core/auth/*`, `server/api/lib/verificar-token.ts`, tabla `babel-usuarios` | Scaffold del proyecto |
| Flujo de catalogación | `src/app/features/catalogar/*`, `server/api/handlers/libros.ts`, `server/api/handlers/metadatos.ts`, `server/api/services/scraping.ts` | Autenticación, tabla `babel-libros`, integración `api.letiende.co` |
| Registro de venta | `src/app/features/venta/*`, `server/api/handlers/ventas.ts`, tabla `babel-ventas` | Flujo de catalogación |
| Catálogo público SSR | `src/app/features/catalogo-publico/*`, meta tags dinámicos | Tabla `babel-libros` con datos |
| Cambio de estante | `src/app/features/libros/*`, `server/api/handlers/libros.ts` (PATCH) | Flujo de catalogación, tabla `babel-estantes` |
| Configuración (estantes, editoriales, usuarios) | `src/app/features/admin/*`, `server/api/handlers/estantes.ts`, `editoriales.ts`, `usuarios.ts` | Autenticación con rol admin |
| Reportes de ventas + XLSX | `src/app/features/admin/reportes/*`, `server/api/handlers/ventas.ts` (GET/exportar) | Registro de venta |
| `DESIGN.md` propio de Babel | `DESIGN.md` | Definición de componentes del dominio de catalogación |
| Proceso asíncrono "Validar libros" (PVP + portada, por mueble) | `server/api/handlers/validaciones-libros.ts` (3 funciones), tabla `babel-validaciones-libros`, `src/app/features/admin/validar-libros/*` | Tabla `babel-sitios-scraping` con `palabrasClaveInvalidas` (Tarea 2, `TODO.md`), ADR-012 — ver `plan-validar-libros-async.md` |
| Asistente de recomendación con IA «Melquíades» (en producción y abierto al público desde el 02/12/2026, `asistente-ia/PLAN.md`) | `server/api/handlers/asistente.ts`, `server/api/services/asistente/*` (proveedor LLM, índice, herramientas, validador), funciones `asistente` y `reconstruirIndiceAsistente`, tablas `babel-asistente-registros` y `babel-asistente-control` (`PAY_PER_REQUEST`), bucket S3 privado del índice, `src/app/features/catalogo-publico/chat-asistente/*`, `src/app/features/admin/asistente/*`, `asistente-ia/prompts/*`, `asistente-ia/evals/*` | Campos `sinopsis`/`categorias`/`idioma`/`paginas`/`clasificacionEdad`/`fuenteSinopsis` en `babel-libros` (Fase 1), clave de Gemini (ADR-015) |
