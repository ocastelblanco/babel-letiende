# TODO.md — Babel

Motor JIT: este documento mantiene **siempre exactamente 2 tareas atómicas** activas. Al completar cualquiera, se elimina, se mueve el resumen a `MEMORY.md` §2, y se calcula la siguiente tarea más prioritaria comparando `PRD.md` (roadmap) contra `MEMORY.md` (estado actual).

**Hotfix ad-hoc (01/10/2026) — precio a cobrar en el diálogo de venta — COMPLETO:** pedido puntual del usuario, fuera del roadmap y sin ocupar slots del motor JIT. `LibroDetalleComponent` muestra ahora "Precio a cobrar" en vivo (misma fórmula que `ventas.ts`, reacciona a cantidad y % de descuento). PR #139, probado por el usuario en `staging`. Detalle en `MEMORY.md` §2.

**Motor JIT activo (11/12/2026):** lote «Asistente de recomendación con IA «Melquíades»». Hecho y fusionado: Fases 0 a 8, la compuerta de evaluación (4c) y los datos de los autores (`T-0051a` a `T-0051d`). Melquíades está en producción desde el 24/11, **abierto al público desde el 02/12**, y corre con el prompt **v9** desde el 07/12 (sentido de lo que piden: el libro de un género frente al libro sobre el género; compuerta 95,9 %, caso S06 de 2/8 con v8 a 8/8 con v9). La Fase 8 quedó completa: panel `/admin/melquiades` (T-0080a), interruptor desde el panel (T-0080b), cola de revisión manual (T-0080c) y análisis de las 46 respuestas reales (43 bien, 3 mal, 0 inventadas; bitácora 10). **Fase 9 (`T-0090`, cambio de modelo y Azure) hecha el 12/12/2026 (PR #235, desplegado; backlog de la fase: costo por conversación y embeddings de Azure).** Fase 10 (empaque, `T-0100`) planeada el 12/12/2026 en cinco PRs, uno a la vez. `T-0100a` hecha el 12/12 (v9 es la línea base de la compuerta, 95,9 %, 67 casos). `T-0100b` hecha el 12/12 (8 eventos del 27/11 al 07/12; el registro queda en 57 eventos válidos). `T-0100c` hecha el 12/12 (bitácora 12 y reporte final; Gemini COP$25.200, Azure US$3,77, construcción US$355,83 precio sombra). `T-0100d` hecha el 12/12 (README final con tabla de cifras y `README.en.md`; Oliver revisa el tono). `T-0100e` hecha el 12/12 (guía para la librería): **el lote del asistente queda cerrado, sin tareas activas del lote**; el próximo lote se decide con Oliver (candidato: simplificar la gestión de ubicaciones, backlog del 09/12). El video, la página de caso y las publicaciones son de Oliver. Observación abierta, sin ocupar slot: la primera semana pública (registro, tope diario, valoraciones); repetir el análisis de respuestas cuando haya unas 100, con peso del público. En espera: la regla opcional de forzar `buscar_libros` en peticiones de país, género o región. **Backlog, al final:** clasificación por rango de edad a partir de la información de las editoriales. Plan completo, fases y pendientes en **`asistente-ia/PLAN.md`** (§3.2).

**Ajuste ad-hoc (12/12/2026) — pestaña «Reubicar» (Reubicación masiva) en Catalogar — implementada, pendiente de probar en `staging`:** cuarta pestaña de `/catalogar` para reubicar libros escaneando su ISBN (cámara continua o pistola). Solo frontend (reutiliza `POST /api/libros/trasladar`); no ocupa slots del motor JIT. Diseño en **`docs/plan-reubicacion-masiva.md`**. Falta: probar en `staging` con cámara en celular y con pistola.

**Lote «Gestión de ubicaciones» (iniciado el 13/12/2026; pedido el 09/12) — simplificar `/admin/ubicaciones`:** cambiar los muebles de lugar no es frecuente, pero está pasando y la logística dentro de la app se volvió un problema (hoy 24 muebles y 121 estantes sin forma de acotar la lista). Decisiones de Oliver del 13/12: el botón «Mover» se había descartado y **se retomó el mismo día** (PR 3: panel junto a cada mueble con el espacio de destino y «Confirmar»; Editar se queda como está; el backend ya permitía cambiar el `espacioId`); estantes en lote con **prefijo + rango** («Estante» 1 a N, vista previa, omite los nombres ya existentes en ese mueble); filtros por espacio, por mueble (solo en Ubicaciones) y búsqueda por nombre; un PR por función. **PR 1 — filtros en Muebles y Ubicaciones: hecho y fusionado (#244, 13/12).** **PR 2 — crear estantes en lote: hecho el 13/12, pendiente de probar en `staging`** (botón «Crear en lote» en Ubicaciones: espacio, mueble, prefijo, desde y hasta, con vista previa; omite los nombres que ya existen en el mueble, tope de 50 por tanda, solo frontend con un `POST /api/ubicaciones` por estante). **PR 3 — botón «Mover» en Muebles: hecho el 13/12, pendiente de probar en `staging`** (solo frontend, reutiliza `PUT /api/muebles`). **El lote queda cerrado** cuando Oliver lo pruebe. Datos: `babel-espacios`, `babel-muebles` (`espacioId`), `babel-ubicaciones` (`muebleId`), sin índices secundarios.

**Seguridad — verificación OWASP (07 al 11/12/2026): 0 fallas.** Se aplicó la skill `owasp-security-verification` (perfil ASVS L2) a todo el proyecto: **72 chequeos cumplen, 13 no aplican, 0 fallan y 0 quedan pendientes**. Los hallazgos se cerraron en una serie de PRs, uno por vez, cada uno probado en staging y producción por Oliver: cabeceras de seguridad del SSR y sin `x-powered-by` (#217); CORS limitado a los dominios propios, retención de 30 días en los logs de Lambda (#212), permisos mínimos del `GITHUB_TOKEN` de `operaciones-staging` (#213), `.gitignore` de credenciales y `SECURITY.md` con plazos (#214); inventario de datos personales para la Ley 1581, en `docs/privacidad-y-datos-personales.md` (#216); credenciales de AWS por **OIDC** en lugar de llaves estáticas (#218, rol `babel-github-actions-deploy` con dos políticas de mínimo privilegio); registros de acceso de API Gateway sin correos y con la IP por 90 días (#219); caracteres de ruta prohibidos en el correo (#220); dependencias vulnerables y `xlsx` desde la build oficial de SheetJS 0.20.3 (#224, #225); Dependabot semanal con grupos y fusión manual (#226, #230); Firebase 13.5.0, que cierra las vulnerabilidades altas de `@grpc/grpc-js` (#233; `npm audit --omit=dev`: 0 críticas, 0 altas, 4 moderadas de `css-what` vía `cheerio`, que exigen un cambio mayor y quedan fuera). **CSP bloqueante** en el SSR (nonce por petición, sin manejadores `onload`; #221 en solo-reporte, #222 y #231): estuvo en solo-reporte del 08 al 11/12 sin violaciones; los únicos mensajes de consola en staging y producción son los de siempre (COOP de `signInWithPopup` y `MultiFormatReader`). Si algo legítimo se bloquea, la consola lo indica; para diagnosticar sin bloquear, volver temporalmente a `Content-Security-Policy-Report-Only` en `src/server.ts`. **COOP queda fuera** porque rompe `signInWithPopup` de Firebase. **BASE-25 (#232):** el correo de una persona ya no viaja en la URL: `PUT` y `DELETE /api/usuarios` lo reciben en el cuerpo (sin retrocompatibilidad; enmienda en ADR-009). Los registros de la verificación viven en `.owasp/` (ignorado por git a propósito). Backlog de seguridad: las 4 moderadas de `css-what`; decidir si algunos PR de Dependabot se fusionan solos; revisar la autoactualización de Serverless en CI (está fijo en 4.48.0 pero se actualiza solo); migrar a OIDC los otros repositorios.

**Lote anterior "Duplicados sin ISBN" (15/10/2026):** las 3 tareas fusionadas (PRs #146, #147 y #148). Queda solo la verificación final del usuario en `staging` de la Tarea 3.

**Coordinación externa (08/09/2026) — lazy-load de las 11 rutas del router:** pedido **externo** al
roadmap de este repositorio, coordinado desde el proyecto contenedor `letiende.co` (T-0033, en
`docs/TODO.md`; OPT-15 en `docs/optimizacion-aplicaciones.md` §4). No ocupa ninguno de los 2 slots del
motor JIT. Lighthouse (`unused-javascript`, `/libros/`) marcaba **695 KiB de 1,18 MB sin usar** en el
`main.js` — con diferencia el número más grande de las cuatro apps del ecosistema. Investigado antes de
tocar nada: `app.routes.ts` tenía las 11 rutas con `component:` (importación estática), a diferencia de
Ágora y Comandante (ya 100% `loadComponent`) — todo el árbol de administración (catalogar, 7 vistas de
`/admin/*`) se descargaba en el bundle inicial incluso para un visitante anónimo del catálogo público.
Corregido convirtiendo las 11 a `loadComponent`, mismo patrón ya usado en Ágora. Verificado con SSR
real, no solo con el tamaño del bundle: `curl` contra `/libros/`, `/libros/login`, `/libros/catalogar` y
`/libros/admin` locales responde `200` en las cuatro (las últimas dos son `RenderMode.Client`, per
`app.routes.server.ts` — igual siguen resolviendo bien el chunk lazy en el navegador). El `main.js`
inicial pasó de 1,18 MB a **15,49 kB** — el resto queda repartido en chunks lazy que solo se descargan
al navegar a cada ruta. Build + 427/427 pruebas en verde. PR abierto en `babel-letiende`, sin fusionar
todavía.

**Incidente real de producción (08/09/2026) — revertido el mismo día en que se fusionó:** activar
`sourceMap` (abajo) se desplegó a producción y, minutos después, `curl` real contra
`https://letiende.co/libros/main-*.js.map` confirmó **500** — no un hallazgo teórico. Causa raíz en
CloudWatch (`/aws/lambda/babel-letiende-production-ssr`, filtro `ERROR`):
`RequestEntityTooLarge — Exceeded maximum allowed payload size (6291556 bytes)`. El mapa del bundle
principal pesa **5,9 MB** (`main-*.js.map`, el resto de mapas son de pocos KB) — por debajo del límite
de 6 MB de Lambda en bytes crudos, pero la función `ssr` sirve estáticos con `express.static` **desde
dentro del propio Lambda** (`server.ts:150-151`), y la respuesta de invocación síncrona de Lambda tiene
un límite duro de 6 MB **después** de la codificación que aplica API Gateway — el archivo lo cruza.
Nunca se había topado este límite porque nunca había existido un archivo estático de este tamaño en el
paquete de despliegue.

**Decisión, revertida en el mismo PR original antes de que este documento llegara a marcar la tarea
como cerrada:** `sourceMap` se apaga de nuevo en `production` de `angular.json`. Habilitarlo de verdad
en este repositorio exige mover el estático fuera del Lambda (S3 + CloudFront, mismo patrón que
`letiende-assets` de `letiende.co`) — eso es una tarea de infraestructura aparte (**L**, no **S**), no
una línea de configuración. Comandante **no tiene este problema** (Firebase Hosting, sin Lambda de por
medio, verificado en producción real que sirve sus `.map` sin error) — el flag ahí se queda activo.

**Lección para sesiones futuras:** el DoD original de T-0026 pedía "evaluar el impacto en el tamaño del
paquete de despliegue" — se evaluó el tamaño del **zip** (1,4 MB → 5,8 MB, muy por debajo de 50 MB) pero
no el tamaño de la **respuesta HTTP individual** de servir ese archivo a través del Lambda, que es un
límite completamente distinto y mucho más estricto. Verificar el tamaño del paquete de despliegue no
basta cuando el mismo Lambda también sirve los archivos que empaqueta.

**Coordinación externa (07/09/2026) — activar `sourceMap` en producción:** pedido **externo** al
roadmap de este repositorio, coordinado desde el proyecto contenedor `letiende.co` (T-0026, en
`docs/TODO.md`; OPT-8 en `docs/optimizacion-aplicaciones.md` §4). No ocupa ninguno de los 2 slots del
motor JIT. Lighthouse (`valid-source-maps`, `/libros/`) marcaba el bundle principal sin mapa de
fuentes. Se agregó `"sourceMap": true` a la configuración `production` de `angular.json` (ya existía
en `development`). **Evaluado antes de fusionar**, como pedía el DoD: este repositorio empaqueta
`dist/babel-letiende/**` completo (browser + server) dentro del Lambda `ssr`
(`serverless.yml:1993-1996`), así que los mapas viajan con el paquete — medido con `serverless package
--stage staging`: el zip de `ssr` pasó de 1.4 MB a 5.8 MB (16 MB de `.map` nuevos en `dist/`), muy por
debajo del límite de 50 MB de carga directa de Lambda. Build + 427/427 pruebas en verde. PR abierto en
`babel-letiende`, sin fusionar todavía.

**Coordinación externa (07/09/2026) — logo sin `width`/`height` explícitos:** pedido **externo** al
roadmap de este repositorio, coordinado desde el proyecto contenedor `letiende.co` (T-0025, en
`docs/TODO.md`; OPT-7 en `docs/optimizacion-aplicaciones.md` §4). No ocupa ninguno de los 2 slots del
motor JIT. Lighthouse (`unsized-images`, `/libros/`) marcaba dos elementos: el logo de la barra
(embebida y standalone) y el logo de la portada del catálogo — ninguno con dimensiones explícitas,
causa real de *layout shift*. Se agregó `width="73" height="32"` (barra), `width="128" height="56"`
(portada del catálogo) y `width="144" height="63"` (login, no auditado por Lighthouse pero con el
mismo defecto) — proporción real del viewBox del SVG (525.26×230.56), el tamaño visible lo sigue
controlando Tailwind. Las portadas de libro (`aspect-[2/3]`, `h-32 w-24`, etc.) ya tienen ambas
dimensiones fijas o `aspect-ratio` explícito, verificado antes de tocar nada — no las marca el mismo
audit. Build + 427/427 pruebas en verde. PR abierto en `babel-letiende`, sin fusionar todavía.

**Coordinación externa (07/09/2026) — contraste de color (WCAG):** pedido **externo** al roadmap de
este repositorio, coordinado desde el proyecto contenedor `letiende.co` (T-0024, en `docs/TODO.md`;
OPT-6 en `docs/optimizacion-aplicaciones.md` §4). No ocupa ninguno de los 2 slots del motor JIT.
Lighthouse (`color-contrast`, `/libros/`, 07/09/2026) marcaba 1678 elementos reprobados — el precio de
cada tarjeta del catálogo público, `text-secondary` (`#E8630A`) sobre blanco, da 3.37:1 (reprueba el
4.5:1 exigido a texto normal, incluido negrita de 14px, por debajo del umbral de "texto grande").
Verificado con la fórmula real de contraste relativo de WCAG (no aproximado): se agregó el token
`--color-secondary-accesible: #B84D08` en `src/styles.css` (5.12:1 sobre blanco), aplicado con
`text-secondary-accesible` donde `secondary` coloreaba texto pequeño real — precio del catálogo
(grid y lista), precio de detalle de libro y enlace activo "Librería" de la barra embebida.
`secondary` puro se conserva para bordes, fondos y anillos de foco, sin cambio. `docs/DESIGN.md` §1.1
y §1.1-bis documentan la regla nueva (no existía ninguna sección de accesibilidad de contraste antes
de este cambio). Build de producción, 427/427 pruebas y CSS compilado verificados. PR abierto en
`babel-letiende`, sin fusionar todavía.

**Coordinación externa (07/09/2026) — crear llms.txt:** pedido **externo** al roadmap de este
repositorio, coordinado desde el proyecto contenedor `letiende.co` (T-0023, en `docs/TODO.md`; OPT-3
en `docs/optimizacion-aplicaciones.md` §4). No ocupa ninguno de los 2 slots del motor JIT. Lighthouse
(auditoría `agentic-browsing`/`llms-txt`) marcaba "llms-txt does not follow recommendations" — no
existía ningún archivo ni ruta para `/llms.txt`. Se agregó `app.get('/llms.txt', ...)` en
`src/server.ts`, mismo patrón que `/robots.txt` (registrado antes del middleware de redirección, para
vivir en la raíz real del origen). Contenido basado en la convención real de `llmstxt.org` (H1 +
blockquote + secciones H2 con links Markdown) y en `README.es.md`/`docs/tech-specs.md`: enlaza el
catálogo público (`https://letiende.co/libros/`, la única superficie sin autenticación) y la
documentación técnica del repositorio; no enlaza el área de administración, que exige sesión.
Verificado con el build de producción real + servidor SSR local: `/llms.txt` responde `200 text/plain`
con el contenido esperado, cumple las 3 condiciones que audita Lighthouse (H1, al menos un link
Markdown, más de 50 caracteres). 427 tests frontend + 388 tests backend en verde. PR abierto en
`babel-letiende`, sin fusionar todavía.

**Coordinación externa (07/09/2026) — robots.txt inválido:** pedido **externo** al roadmap de este
repositorio, coordinado desde el proyecto contenedor `letiende.co` (T-0021, en `docs/TODO.md`; OPT-2
en `docs/optimizacion-aplicaciones.md` §4). No ocupa ninguno de los 2 slots del motor JIT. Lighthouse
marcaba "robots.txt is not valid" en `https://babel.letiende.co/robots.txt`; verificado con curl que
no existía ningún archivo ni ruta para `/robots.txt` — la petición caía en el middleware de
redirección del dominio antiguo, terminaba en el catch-all de Angular SSR sin servir nunca contenido
válido. Se agregó `app.get('/robots.txt', ...)` en `src/server.ts`, registrado antes de ese
middleware para que la ruta nunca entre en la cadena de redirecciones (RFC 9309 exige que viva
exactamente en la raíz del origen). Contenido mínimo `User-agent: *` / `Allow: /`, sin inventar reglas
de `Disallow` no documentadas. PR abierto en `babel-letiende`, sin fusionar todavía.

**Coordinación externa (07/09/2026) — meta description faltante en el catálogo público:** pedido
**externo** al roadmap de este repositorio, coordinado desde el proyecto contenedor `letiende.co`
(T-0019, en `docs/TODO.md`; OPT-1 en `docs/optimizacion-aplicaciones.md` §4). No ocupa ninguno de los
2 slots del motor JIT. Lighthouse marcaba "Document does not have a meta description" en
`https://babel.letiende.co/libros/`; se agregó `meta.updateTag()` en `CatalogoPublicoComponent`,
mismo patrón `Meta`/`Title` de `@angular/platform-browser` que ya usaba `LibroDetalleComponent`. PR
abierto en `babel-letiende`, sin fusionar todavía.

**Prioridad de selección aplicada (2026-07-27):** el usuario cerró su ronda de pruebas manuales en `staging` (pausa iniciada 2026-07-25 tras `ajustes-finales.md` Tareas A-G) y entregó un nuevo lote de ajustes en `ajustes-2026-07-27.md`. El motor JIT se retoma con las 3 tareas que ese documento describe para Babel, en el orden en que aparecen en el documento, **antes** de las 2 últimas piezas del roadmap (modo offline, producción) que quedaron en pausa — instrucción explícita del usuario. La cuarta pieza de `ajustes-2026-07-27.md` — el generador de QR para imprimir — es una herramienta fuera de Babel (no vive en la app, no consume su API) y el usuario la excluyó deliberadamente de este orden: se rastrea aparte, en su propia pista independiente (ver sección al final), sin ocupar ninguno de los 2 slots activos.

**Tarea 1 completada (2026-07-27):** vista Lista/Tarjetas + orden Título/Autor/Precio en `CatalogoPublicoComponent` (PR #67, fusionado por el usuario). Se promueve el siguiente ítem del backlog (Reporte de ventas — Descuento de venta) al segundo slot activo.

**Tarea 1 (Gestionar > Editar) completada (2026-07-27):** todos los campos del libro editables + paneles como Catalogar (PR #69, probado por el usuario). Con esto se cierra el backlog completo de `ajustes-2026-07-27.md` salvo la pista independiente del generador de QR (ver más abajo). Queda un solo ajuste pendiente de esta ronda (Reporte de ventas) — se promueve **Modo offline** al segundo slot activo como siguiente pieza del roadmap, pero no debe iniciarse hasta cerrar también el Reporte de ventas y confirmar con el usuario que no hay más ajustes de esta ronda.

**Reporte de ventas completado (2026-07-27):** columna "Descuento de venta" en `handlerExportar` (PR #70, probado por el usuario en `staging`). Con esto se cierra el backlog completo de `ajustes-2026-07-27.md` — solo queda pendiente la pista independiente del generador de QR (ver más abajo), que el usuario confirmó dejar para después. El roadmap principal retoma sus últimas 2 piezas (`PRD.md` §6): el usuario eligió explícitamente **Modo offline primero**, luego Producción — se llenan los 2 slots activos en ese orden.

**Modo offline CANCELADO (2026-07-27, decisión explícita del usuario):** antes de planear la implementación (se llegó a producir un plan completo, descartado sin código), el usuario decidió cancelarlo por completo — los cortes de wifi en la librería son muy infrecuentes (menos de 1 al mes) y ya se resuelven compartiendo datos móviles del celular con el que se cataloga; no se justifica el costo de mantener una cola de sincronización. Ver `PRD.md` §6/§9 para el detalle. En su lugar, el usuario trajo 2 ajustes nuevos a los reportes, que ocupan los 2 slots activos antes de retomar Producción.

**Reportes de ventas e inventario completados (2026-07-27):** las 2 tareas de arriba se fusionaron (PR #72, PR #73) y el usuario las probó en `staging` — funcionan bien. Con esto se cierra por completo `ajustes-2026-07-27.md`, salvo la pista independiente del generador de QR (el usuario confirmó dejarla para después). Ya no queda ningún otro ajuste pendiente antes de producción.

**Solo 1 tarea activa (sin item para el segundo slot):** el único ítem que le queda al roadmap principal (`PRD.md` §6) es "Primer despliegue a producción" — no hay un segundo ítem que promover (mismo caso ya documentado el 2026-07-25 al cerrar `ajustes-finales.md`). La pista del generador de QR sigue deliberadamente fuera de los slots del motor JIT por decisión del usuario.

**Pista independiente del generador de QR — COMPLETA (2026-07-29):** `tools/qr-muebles/` implementado, revisado (2 rondas de `architect`) y fusionado (PR #76) — detalle completo movido a `MEMORY.md` §2. Sin pendientes salvo que el usuario confirme el escaneo físico con celular real antes de imprimir el lote completo (no bloquea nada de este documento).

**Prioridad de selección aplicada (2026-07-29):** el usuario trajo un nuevo lote de 4 ajustes a Babel (3 fixes + 1 pregunta/fix, ninguno documentado antes en `PRD.md`/`ajustes-*.md`). Se investigó el código real (desplegables de ubicación física, componente Catalogar, librería de escaneo `@zxing/browser`, modelo de datos `Libro`) antes de escribir las tareas — hallazgo clave: `bookId` es la clave primaria real, `isbn` es un índice secundario nullable SIN validación de unicidad hoy (el mismo ISBN puede tener N registros). Se resolvieron 2 preguntas de producto con el usuario antes de detallar el alcance.

**Tarea 1 (orden alfabético) y Tarea 2 (mejoras a Catalogar) — COMPLETAS (2026-07-30/31, PR #78 y PR #79 fusionados):** detalle completo movido a `MEMORY.md` §2. La Tarea 2 incluyó una revisión de `architect` que encontró y corrigió una condición de carrera real (pérdida de inventario al fusionar el mismo duplicado desde 2 sesiones casi simultáneas) y un hotfix de deploy (descripción de función Lambda excedía 256 caracteres, reincidencia del gotcha ya documentado — ver `MEMORY.md` §7 reforzado). El usuario ajustó manualmente el aspect ratio de la cámara de 3:1 a 2:1 tras probarlo.

**Prioridad de selección aplicada (2026-07-31):** con las 4 tareas de este lote cerradas y sin más ajustes pendientes, el único ítem que le queda al roadmap principal (`PRD.md` §6) es "Primer despliegue a producción" — se promueve al único slot activo (sin segundo ítem que promover, mismo caso ya documentado el 2026-07-25 y el 2026-07-29). **El usuario pidió explícitamente dejar todo listo (repo sincronizado, documentación al día) pero NO iniciar la implementación/despliegue hasta que él lo indique** — respeta la regla ya vigente de no arrancar esta pieza sin confirmación explícita.

**Reforma del header superior — TAREA NUEVA (2026-08-18):** el usuario trajo un ajuste ad-hoc nuevo no documentado previamente en `PRD.md`. Se trata de reemplazar el header actual (texto plano, sin logo) por un nuevo componente `BarraNavegacionComponent` (mismo patrón que usa el proyecto hermano Ágora): logo + nombre "Babel" como link a home, menú reposicionado, botón de ícono para "Ingresar", avatar de Google + botón "Cerrar sesión" alineados a la derecha, responsive con drawer mobile, y renombre de la ruta/link "Gestionar" a "Catalogar" (solo texto/ruta, sin renombrar el componente). Este ajuste toma el único slot activo del motor JIT por delante de "Primer despliegue a producción" (aplicando el mismo criterio de priorización de ajustes ad-hoc ya documentado en 2026-07-27, 2026-07-29 y 2026-07-31). La tarea se entrega en una sola rama/PR (`feature/reforma-header-superior`) para desplegar a producción la misma noche tras validar en staging.

**Reforma del header — validada en `staging` (2026-08-18):** el usuario confirmó que todo funciona bien (PR #88). Se cierra la tarea abajo. En la misma revisión, el usuario recordó que **"Primer despliegue a producción" ya se había realizado** — este documento nunca lo registró porque el proyecto se congeló (pausa por catalogación de 3.000+ libros, ver `MEMORY.md`) justo después de completarlo. Se cierra también retroactivamente esa pieza y se revisó `PRD.md` §6 completo: con ambas cerradas (y "Modo offline" ya cancelado antes), **el roadmap principal queda completo** — no hay siguiente ítem que promover a ninguno de los 2 slots.

**Estado al cierre de sesión (03/09/2026, actualizado) — Integración con el proxy de `letiende.co`,
COMPLETA, todos los PRs fusionados y verificados en producción real:** pedido **externo** al roadmap de
este repositorio, coordinado desde el proyecto contenedor `letiende.co` (T-0014 en su `TODO.md`),
mismas decisiones de diseño que Ágora (T-0013). No ocupó ninguno de los 2 slots del motor JIT — el
roadmap principal sigue completo (ver arriba). Implementado en la rama `feature/proxy-letiende-co`,
**PR #111 fusionado (8 commits)**: `baseHref: /libros/`, barra de navegación común solo en el estado
sin sesión, sitemap apuntando a `letiende.co/libros`, y redirección 301 desde `babel.letiende.co` a
`babel.letiende.co/libros`.

Tras el primer despliegue real a staging, verificado con curl y con navegador real
(`claude-in-chrome`), aparecieron dos hallazgos más, ninguno anticipado por la planeación original,
**ya incorporados al PR #111**:

- El sitemap no respondía a través del proxy (`staging.letiende.co/libros/sitemap.xml`) — CloudFront
  reenvía la ruta completa con el prefijo (sin `OriginPath`), pero el API Gateway de esta app solo
  tenía registrada `/sitemap.xml` sin prefijo. Se agregó un segundo evento `httpApi`
  (`/libros/sitemap.xml`) a la nueva función `librosSitemap`.
- Las llamadas a la API propia (`/api/libros`, `/api/espacios`, `/api/muebles`, `/api/ubicaciones`) no
  llegaban a esta app cuando la página estaba embebida — son rutas **absolutas**, y el navegador las
  resuelve contra el ORIGEN de la página, ignorando el `<base href>` por completo. Se extendió el
  `absoluteUrlInterceptor` (ya existía para el caso SSR) para anteponer `/libros` a las llamadas
  `/api/*` en el navegador cuando `EmbebidoService.embebido` es `true`. Verificado con navegador real:
  las 4 llamadas de API responden 200 con el prefijo correcto, catálogo carga libros reales, sin
  errores de consola.

**Un tercer hallazgo más, real incidente de producción, PR #112 (`fix/redirige-mismo-dominio-hasta-cutover`),
fusionado (03/09/2026), reportado en vivo por el humano — mismo hallazgo y mismo fix ya aplicados
primero en Ágora (PR #63 de `agora-letiende`):** la redirección de `/`/`libro/:bookId`, diseñada
CROSS-DOMAIN a `letiende.co/libros/...` para consolidar SEO, se desplegó a producción antes de que el
cutover real de `letiende.co` (T-14/T-15, todavía pendiente) hiciera que ese destino existiera —
`letiende.co` en producción sigue sirviendo el sitio estático viejo, sin ninguna ruta `/libros`. Como
`babel.letiende.co` es hoy el único acceso público real, quedó roto. Corregido colapsando las dos ramas
en una sola: toda ruta redirige mismo dominio con el prefijo mientras el cutover no ocurra. Verificado
con `aws lambda invoke` directo contra `babel-letiende-staging-ssr` con un evento simulado (`Host:
babel.letiende.co`) y, tras la fusión, con `curl` real en producción: `https://babel.letiende.co/` →
301 → `https://babel.letiende.co/libros/` → 200.

Detalle técnico completo de los 3 hallazgos en `docs/MEMORY.md` §2 de este repositorio, y en
`docs/MEMORY.md`/`docs/TODO.md` de `letiende.co` y de `agora-letiende`. **Sin pendientes** — la
integración está completa y en producción. Lo único que falta para que la redirección cross-domain de
`/`/`libro/:bookId` pueda restaurarse es el cutover real de `letiende.co` (T-14/T-15), que no es una
tarea de este repositorio.

---

## Tarea 1 — Reforma del header (menú superior) — COMPLETA (2026-08-18)

Implementación del nuevo componente `BarraNavegacionComponent` en `src/app/shared/navegacion/` siguiendo el patrón de Ágora — PR #88, validado por el usuario en `staging`:

- [x] Logo + nombre "Babel" como link a home (`<a routerLink="/"> <img src="/logo_negro_sin_fondo.svg"> <span>Babel</span> </a>`), reemplaza el link "Catálogo" del header actual.
- [x] Elimina el link "Volver al catálogo" de la card de login y de la ficha de libro (`/libro/:bookId`, agregado en un ajuste posterior dentro del mismo PR).
- [x] Nuevo componente `BarraNavegacionComponent` (`src/app/shared/navegacion/`) con soporte responsive completo (menú hamburguesa/drawer mobile).
- [x] Botón de ícono reemplaza al link de texto "Ingresar" (`h-10 w-10 rounded-xl bg-primary text-neutral`, `aria-label="Ingresar"`).
- [x] Avatar de Google + botón "Cerrar sesión" reemplazan al link de texto "Cerrar sesión" (`<img referrerpolicy="no-referrer" class="h-8 w-8 rounded-full object-cover">`, botón `h-10 rounded-xl border border-primary/20 px-3 text-sm font-semibold text-primary`), alineados a la derecha.
- [x] Renombra el link/ruta "Gestionar" (`/gestionar`) a "Catalogar" (`/catalogar`) — solo texto/ruta, sin renombrar `GestionarComponent`.

---

## Tarea 2 — Primer despliegue a producción — COMPLETA (cierre retroactivo, 2026-08-18)

Se ejecutó realmente entre el 31/07/2026 y el 03/08/2026, sin haber sido marcada como cerrada en este documento en su momento (el proyecto pasó directo a la pausa de catalogación tras terminarla):

- Dominio personalizado `babel.letiende.co` (PR #81, 2026-07-31).
- Fix de `NG_ALLOWED_HOSTS` en el Lambda `ssr` para aceptar el dominio personalizado (PR #82, 2026-07-31).
- Datos reales de ubicación física (espacios/muebles/ubicaciones) poblados directamente en DynamoDB de producción (2026-08-01).
- Lanzamiento público confirmado en `README.es.md` (producción: 03/08/2026).

---

## Roadmap principal completo (histórico, 2026-08-18)

Con las 2 tareas de arriba cerradas, y "Modo offline" ya cancelado (2026-07-27, ver bitácora arriba), **`PRD.md` §6 no tenía más ítems pendientes** — todo lo "Alta"/"Media" implementado, y de las "Baja" solo quedaba "Empaquetado nativo (Capacitor)", deliberadamente fuera de alcance (`CLAUDE.md` §2). El motor JIT se quedó sin tareas activas por primera vez desde el inicio del proyecto — hasta el mismo día, cuando el usuario trajo un lote nuevo de 3 ajustes (ver abajo).

---

**Lote nuevo (2026-08-18):** el usuario detectó 3 problemas reales en producción — (1) portadas placeholder de scraping aceptadas como válidas, (2) PVPs sospechosos en libros ya catalogados sin forma de re-verificarlos en bloque, (3) catalogar un libro sin ISBN falla (bug real: el GSI `isbn-index` de `babel-libros` rechaza el atributo `isbn` presente-con-valor-`null`, debe estar ausente). Se investigó el código real (scraping.ts, metadatos.ts, libros.ts, serverless.yml, admin UI) antes de escribir las tareas y se resolvieron 4 preguntas de diseño con el usuario (regla de consenso de PVP simplificada a "el más alto como referencia"; chequeo de portada inválida global, no por sitio de origen; arquitectura async = Lambda auto-invocada por lotes + tabla de progreso, sin Step Functions/SQS; libros sin ISBN se saltan solo la validación de PVP). Se ordenan 3 tareas atómicas, cada una en su propia rama/PR: la Tarea 3 (proceso de "Validar libros" asíncrono) depende de que la Tarea 2 exista primero (necesita el campo `palabrasClaveInvalidas` en `SitioScraping`), y la Tarea 1 (bugfix aislado, bajo riesgo) se saca primero por ser independiente.

---

## Tarea 1 — Permitir catalogar libros sin ISBN — COMPLETA (2026-08-18)

`server/api/services/dynamodb.ts` + `server/api/handlers/libros.ts` — el atributo `isbn` debe omitirse del ítem (no guardarse como `null`) antes de `PutCommand`/`UpdateCommand`, porque el GSI `isbn-index` lo tipa `S` y un índice disperso exige que el atributo esté ausente, no `null`, para quedar fuera del índice. PR #89, validado por el usuario en `staging` ("Funciona bien").

- [x] Nueva función `omitirCamposNulos` en `dynamodb.ts`.
- [x] Aplicada en `handlerCrear`/`handlerEditar` antes de `guardar()`. `fusionarLibroDuplicado` (`UpdateCommand`, no `PutCommand`) tenía el mismo bug por una ruta distinta — corregido con `REMOVE #isbn` condicional en vez de `SET #isbn = :isbn`, hallazgo del agente durante la implementación, no anticipado en el plan original.
- [x] Tests nuevos en `libros.spec.ts` (objeto guardado sin la clave `isbn`, respuesta HTTP con `isbn: null` intacto).
- [x] Validado por el usuario en `staging`.

Sin cambios de documentación de fondo (bugfix, no cambio de comportamiento visible) — solo esta entrada de bitácora.

---

## Tarea 2 — Palabras clave que invalidan una portada de scraping — COMPLETA (2026-08-19)

Nuevo campo `palabrasClaveInvalidas: string[]` en `SitioScraping` (propagado a las 3 copias del tipo), helper `portadaEsInvalida()` en `scraping.ts`, wiring en `metadatos.ts` (el llenado de `portadaUrl` por prioridad descarta candidatos inválidos y pasa al siguiente sitio), y control nuevo en `GestionSitiosScrapingComponent` (input de palabras separadas por coma). PR #90, validado por el usuario en `staging` ("Funciona bien").

- [x] Modelo + validación backend (3 copias del tipo, default `[]`).
- [x] `portadaEsInvalida()` + wiring en `resolverMetadatosCompletos`.
- [x] Control nuevo en el formulario de `GestionSitiosScrapingComponent`.
- [x] Tests (`portadaEsInvalida`, `metadatos.spec.ts`, `sitios-scraping.spec.ts`, `gestion-sitios-scraping.component.spec.ts`).
- [x] `docs/tech-specs.md` (modelo `SitioScraping`), `docs/PRD.md` §5.2 (mención breve).

**Bug real encontrado por el usuario durante la validación en `staging` (mismo PR, commit adicional):** `/admin/sitios` aparecía incompleta (sin botones "Eliminar", solo el primer sitio con info visible) — las filas de `babel-sitios-scraping` guardadas antes de esta tarea no tienen el atributo `palabrasClaveInvalidas` (el `Scan` de DynamoDB devuelve el ítem tal cual quedó guardado, sin aplicar el default `[]`, que solo se aplicaba en el path de escritura). `GestionSitiosScrapingComponent` leía `.length`/`.join()` sobre `undefined` y lanzaba al renderizar esa fila. El mismo hueco rompía, más grave, `GET /api/metadatos/:isbn` (ruta crítica de catalogación) con `500` en cuanto un sitio viejo con `info`/`pvp` en `true` lograba scrapear una portada. Corregido normalizando `palabrasClaveInvalidas ?? []` en los 2 puntos de lectura (`sitios-scraping.ts` GET, `metadatos.ts`), más guardas `?? []` en el componente (no depender solo de la normalización del backend). Tests de regresión en los 3 archivos — ver `MEMORY.md` §7 (gotcha nuevo) y §2.

Con esto se cierra el lote de 3 ajustes de catalogación traído el 2026-08-18 (Tarea 1 isbn nulo, Tarea 2 palabras clave de portada) — solo queda la Tarea 3 (backlog), que se promueve abajo.

**Tarea 3 completa (2026-08-19, ver detalle abajo):** con el diseño (PR #91), el backend (PR #92) y el frontend fusionados y validados, se cierra por completo el lote de 3 ajustes de catalogación del 2026-08-18. Se revisó `PRD.md` §6 completo: con "Validar libros" marcado completado, el roadmap principal no tiene más ítems pendientes salvo "Empaquetado nativo (Capacitor)", deliberadamente fuera de alcance (`CLAUDE.md` §2) — mismo caso ya documentado el 2026-07-25/07-29/07-31/08-18. El motor JIT queda sin tareas activas hasta que el usuario traiga un nuevo lote de ajustes.

---

## Tarea 3 — Proceso asíncrono "Validar libros" (PVP + portada, por mueble) — COMPLETA (2026-08-19)

La más grande de las 3 del lote — primer patrón asíncrono del proyecto (Lambda `validarLibrosWorker` auto-invocada por lotes + tabla `babel-validaciones-libros` de progreso + polling desde el frontend), 3 funciones Lambda nuevas, componente admin nuevo `ValidarLibrosComponent` en `/admin/validar-libros`. La Tarea 2 (`palabrasClaveInvalidas`/`portadaEsInvalida`) de la que dependía está cerrada y validada.

**Decisiones de diseño ya resueltas con el usuario (2026-08-18, ver bitácora arriba):** regla de consenso de PVP simplificada a "el más alto como referencia"; chequeo de portada inválida global, no por sitio de origen; arquitectura async = Lambda auto-invocada por lotes + tabla de progreso, sin Step Functions/SQS; libros sin ISBN se saltan solo la validación de PVP.

**Diseño detallado — COMPLETO (2026-08-19, PR #91):** el detalle fino que no estaba persistido en ningún documento (modelo exacto de `babel-validaciones-libros`, contrato de las 3 Lambdas, permisos IAM incluida la auto-invocación, tamaño de lote, forma del polling desde el frontend) quedó resuelto en `docs/plan-validar-libros-async.md`, con ADR-012 nuevo en `docs/MEMORY.md` §3 justificando la arquitectura (sin Step Functions/SQS) y referencias agregadas en `docs/tech-specs.md` (§5, §5.1, §11) y `docs/PRD.md` (§5.6, §6).

- [x] Backend — COMPLETO (2026-08-19, PR #92, validado por el usuario en `staging`: "Funciona bien"): tabla `babel-validaciones-libros`, 3 funciones Lambda (`handlerIniciar`, `handlerWorker`, `handlerConsultar` en `server/api/handlers/validaciones-libros.ts`) + roles IAM (incluida la auto-invocación con ARN por convención) + tests unitarios (28 nuevos: consenso de PVP, agrupación por mueble, portada pendiente vs. corregida, auto-invocación, corridas colgadas). Nueva dependencia `@aws-sdk/client-lambda`. De paso corrigió un gotcha desactualizado en `MEMORY.md` §7 (`npx serverless print` sí detecta hoy descripciones de Lambda >256 caracteres).
- [x] Frontend — COMPLETO (2026-08-19, PR pendiente de abrir): `ValidacionesLibrosService` (`core/api/`) + `ValidarLibrosComponent` en `/admin/validar-libros` (`RoleGuard('administrador')`), según el contrato de `docs/plan-validar-libros-async.md` §7 — botón "Iniciar validación", barra de progreso, mueble actual, contadores de PVP/portada en vivo, lista final de `portadasPendientes`/`erroresLibro`. Manejo explícito del `409` (retoma la corrida en curso en vez de bloquear). 17 tests nuevos (345 frontend en total). **Bug real encontrado y corregido en la propia tarea:** si se perdía la conexión durante el polling, el resumen `en_progreso` quedaba congelado en el Signal y el botón nunca se reactivaba — corregido limpiando el resumen al detectar la corrida perdida. Pendiente de validación del usuario en `staging`.

Con esto se cierra por completo la Tarea 3 y el lote de 3 ajustes de catalogación traído el 2026-08-18 (Tarea 1 isbn nulo, Tarea 2 palabras clave de portada, Tarea 3 validar libros).

**Bug real encontrado por el usuario en `staging` (2026-08-19, mismo PR del frontend, commit adicional):** el botón "Iniciar validación" respondía `500`. Causa raíz: `IniciarValidacionLambdaRole` solo tenía `dynamodb:Scan` sobre `babel-usuarios`, pero el código resuelve el rol del administrador con `GetItem` — desajuste invisible para tests (mockean `obtenerPorClave`) y para `serverless print`/`package`. Corregido en `serverless.yml`. Ver `MEMORY.md` §2/§7 para el detalle completo.

---

**Selector manual de portada — TAREA NUEVA (2026-08-19):** el usuario trajo un ajuste ad-hoc nuevo, no documentado previamente en `PRD.md`. Algunas portadas placeholder de scraping usan URLs con un ID individual, sin ninguna palabra clave detectable por `portadaEsInvalida` (Tarea 2) — para esos casos, un vendedor/administrador que nota una portada genérica o incorrecta (al catalogar o al editar) puede pedir, con un botón, todas las portadas candidatas encontradas en vivo en los sitios de scraping autorizados y elegir la correcta a ojo. Se planeó en sesión con `Plan` mode (3 preguntas de producto resueltas con el usuario: alcance solo por ISBN v1, sitios `info: true`, excluir del listado las portadas ya conocidas como inválidas) antes de escribir código — plan completo disponible en el historial de la conversación, no se persistió como documento separado por ser de escala comparable a la Tarea 2 (sin tabla ni infraestructura nueva).

## Tarea — Selector manual de portada por ISBN (Catalogar/Editar) — COMPLETA (2026-08-19)

- [x] Backend: `GET /api/metadatos/:isbn/portadas` (`handlerBuscarPortadas` en `server/api/handlers/metadatos.ts`) — `resolverPortadasCandidatas` reutiliza `scrapearSitio`/`portadaEsInvalida` (`scraping.ts`) tal cual existen, devuelve TODAS las portadas válidas de los sitios `info: true` (no solo la primera por prioridad, a diferencia de `resolverMetadatosCompletos`), ordenadas por `prioridad`. Nueva función Lambda `metadatosPortadas` + rol IAM `MetadatosPortadasLambdaRole` (verificado acción por acción contra `dynamodb.ts`, lección del incidente de IAM del mismo día). 9 tests nuevos (343 backend en verde).
- [x] Frontend: `MetadatosService.buscarPortadas()` + `SelectorPortadaComponent` nuevo en `src/app/shared/` (primer componente compartido con lógica/estado real del proyecto, `input()`/`output()` signal-based de Angular 22) — diálogo con grid de portadas candidatas, selección en 2 pasos (elegir tarjeta, confirmar con "Cambiar"). Wiring en `CatalogarLibroComponent` y `EditarLibroComponent`: botón de ícono (refrescar) junto al thumbnail de portada, deshabilitado sin ISBN. `EditarLibroComponent` no tenía thumbnail de portada — se agregó igual que ya existía en Catalogar (pedido explícito del usuario). 21 tests nuevos (363 frontend en total).
- [x] **Hallazgo real de Angular durante las pruebas (no relacionado con el feature en sí):** `formulario.controls.X.setValue(valor)` seguido de `fixture.detectChanges()` NO actualiza un `@if` del template que lee `formulario.controls.X.value` directamente — confirmado en un repro aislado, reproducible también contra el código YA EXISTENTE antes de esta tarea (no es un bug introducido). Sí funciona disparando un evento DOM `input` real (`campo.dispatchEvent(new Event('input'))`), el mismo patrón que ya usaban todos los tests de este archivo que sí verifican DOM. Ver gotcha nuevo en `MEMORY.md` §7.
- [x] `npm run build:api`, `npm run build`, `npx serverless print --stage dev` y `npx serverless package --stage dev` verificados sin errores. Smoke test con `ng serve` + `curl /catalogar` (200, sin crash).
- [x] Verificación visual interactiva del usuario en `staging` con login real — exitosa.

Con esto queda cerrada la tarea completa (diseño, backend, frontend y verificación en vivo); sin tareas activas hasta el próximo lote de ajustes del usuario.

---

**Adaptadores de scraping nuevos — TAREA AD-HOC (2026-08-20):** el usuario agregó dos sitios en `/admin/sitios` (`production`): Casa Tomada y Librería de la U. No traían portada/datos al catalogar. Diagnosticado antes de tocar código: `babel-sitios-scraping-production` (verificado con `aws dynamodb scan`) tenía ambos dominios bien capturados — no fue un error de la interfaz de administración. La política (tabla) y el mecanismo (adaptador de código, `ADAPTADORES_POR_DOMINIO` en `scraping.ts`) son cosas separadas por diseño (ADR-010); un sitio en la lista sin adaptador se omite en silencio, sin ningún error visible.

## Tarea — Adaptadores de scraping para Casa Tomada y Librería de la U — COMPLETA (2026-08-20)

- [x] Investigado en vivo contra ambos sitios reales antes de escribir código: Librería de la U corre la misma API pública VTEX que Lerner/Nacional (mismos campos `Autor`/`Editorial` que Lerner); Casa Tomada corre exactamente la misma plataforma que Tornamesa (misma ruta de búsqueda, mismo JSON-LD `Book` de producto).
- [x] `scrapearLibreriaDeLaU` reusa `consultarApiVtex` sin cambios. `consultarTornamesa` generalizada a `consultarPlataformaListaLibros(urlBase, query)`, compartida por Tornamesa y la nueva `scrapearCasaTomada`.
- [x] Ambos dominios agregados a `ADAPTADORES_POR_DOMINIO`.
- [x] 4 tests nuevos con fixtures basados en respuestas reales (347 tests backend en verde, antes 343).
- [x] `docs/tech-specs.md` (conteo de sitios con adaptador + nota sobre política vs. mecanismo), `docs/MEMORY.md` §2.

Fuera de alcance a propósito: `handlerBuscar`/`buscarPvpPorTexto` (búsqueda por título/autor sin ISBN, `metadatos.ts`) no se tocaron — ya excluían deliberadamente sitios sin datos completos en la misma respuesta (costo N+1, decisión de PR #48). Verificado por el usuario en `production` ("Todo funciona bien"). Con esto queda cerrada la tarea; sin tareas activas hasta el próximo lote de ajustes del usuario.

---

**Bug real reportado por el usuario en `production` (2026-08-29):** el buscador de "Catalogar > Editar" se bloqueaba y no filtraba nada al escribir un título o autor. Dos correcciones previas no lo resolvieron por atacar la hipótesis equivocada — CloudWatch nunca mostró ningún error porque el fallo nunca llegó al Lambda.

## Tarea — Fix del buscador de "Catalogar > Editar" — COMPLETA (2026-08-29)

- [x] **Intento 1 (PR #101):** `escanearTodo`/`escanearMayorQue`/`escanearProyeccion` no seguían `LastEvaluatedKey` de un `Scan` de DynamoDB (límite ~1MB por página) — con `babel-libros` ya sobre 2.000+ libros, solo se traía la primera página. Corregido con `escanearPaginado()` compartido. Necesario y correcto, pero no era la causa de este bug puntual.
- [x] **Intento 2 (PR #102):** consecuencia del intento 1 — varios `Scan` secuenciales podían superar el timeout por defecto (10s), sobre todo en cold start. Subido a 25s. Tampoco era la causa de este bug.
- [x] **Causa raíz real, encontrada con el stack de DevTools que aportó el usuario (PR #103):** un libro sin ISBN se persiste con el atributo `isbn` AUSENTE en `babel-libros` (`omitirCamposNulos`, PR #89 — el GSI `isbn-index` tipa `isbn` estrictamente `S`), así que `GET /api/libros/inventario` devolvía esos libros con `isbn` `undefined`, no `null`. El guard `libro.isbn !== null` de `editar-libro.component.ts` dejaba pasar el `undefined`, y `undefined.includes(...)` reventaba el `computed` `librosFiltrados`, tumbando el render de TODA la lista. Misma clase de bug que el gotcha de `palabrasClaveInvalidas` del 2026-08-19 (`MEMORY.md` §7) — un campo no-`undefined` en el tipo TS puede seguir ausente en datos ya persistidos.
- [x] Fix en dos capas: filtro del componente con `?? ''` en vez de comparar contra `null`; nuevo helper `normalizarLibro()` en `server/api/handlers/libros.ts` que restituye `isbn: null` en los 4 endpoints que devuelven libros crudos de DynamoDB.
- [x] 2 tests de regresión (el del componente reproduce el `TypeError` exacto sin el fix). 365 tests frontend / 354 backend en verde, build limpio.
- [x] `docs/MEMORY.md` §2 (bitácora completa de los 3 PRs) y §7 (gotcha nuevo).

Verificado por el usuario en `production` ("Funciona bien, ya fusioné el PR"). Con esto queda cerrada la tarea; sin tareas activas hasta el próximo lote de ajustes del usuario.

---

**Lote de 3 funcionalidades nuevas — TRAÍDO POR EL USUARIO (2026-08-29):** el usuario detectó que un mismo libro se catalogó **dos veces en la misma ubicación**, pese a la advertencia de duplicados que ya existe (Tarea 2.3, PR #79). El lote ataca el problema en tres frentes: prevenirlo al catalogar, detectar los casos ya existentes con un reporte, y dejar de mostrarlos como libros distintos en el catálogo público.

Diseño completo, decisiones de producto y desglose de tareas en **`docs/plan-duplicados-catalogacion.md`** (PR #105, docs-only). Las 4 ambigüedades reales se resolvieron con el usuario antes de escribir el plan: semántica del campo Cantidad (precargar el total y enviar la **diferencia** al endpoint atómico ya existente, conservando la protección contra la condición de carrera del PR #79); criterio de apilamiento (**solo por ISBN**, los libros sin ISBN no se apilan); cómo consultar Babel primero al buscar por título/autor (**índice ligero cacheado en el cliente** — `babel-libros` no tiene índice por título, así que un `Scan` por búsqueda caería sobre la ruta crítica de catalogación); y el PVP en la ficha apilada (**por panel**, con rango en la cabecera si difieren). 7 supuestos adicionales (§2 del plan) quedaron **confirmados por el usuario tal cual** el 2026-08-29, sin ajustes.

**Hallazgo de la revisión del código actual, que explica el incidente:** `seleccionarDuplicado` (`catalogar-libro.component.ts`) **sobrescribe silenciosamente el panel "Ubicación del libro"** con la ubicación del duplicado — el vendedor elige la ubicación B, escanea un ISBN que ya existe en A, y el formulario salta a A sin avisar. Además la advertencia actual no distingue "misma ubicación" de "otra ubicación", que es justo la diferencia que importa. Se corrige en la Tarea 1.

## Tarea 1 — Duplicados en catalogación: los dos flujos de advertencia — COMPLETA (2026-08-29)

- [x] `CatalogarLibroComponent`: nuevo `computed` `duplicadoEnMismaUbicacion` clasifica cada coincidencia contra `panelUbicacionId()` — reactivo, se reclasifica solo si el vendedor cambia el panel después de detectar el duplicado, sin volver a golpear el backend.
- [x] **Caso MISMA ubicación (bloqueante):** advertencia con el texto exacto pedido; `effect()` en el constructor deshabilita todo el formulario salvo `cantidadTotal` (que pasa a representar el TOTAL existente, no ejemplares nuevos) y cambia el botón a "Editar libro"; sin enlace de ignorar. Al guardar, se calcula el DELTA (`cantidadNueva - total existente`) y solo si es positivo se envía a `fusionar-duplicado` — un delta ≤ 0 muestra un mensaje que remite a la pestaña Editar, sin enviar nada.
- [x] **Caso OTRA ubicación (informativo):** el panel de ubicación **YA NO se sobrescribe** con la ubicación del duplicado — corregida la causa real del incidente reportado por el usuario. El botón sigue diciendo "Catalogar libro" y, al guardar, crea un `bookId` nuevo e independiente (`POST /api/libros`, nunca `fusionar-duplicado`) en la ubicación que el vendedor ya había elegido.
- [x] Invertido el orden de `dispararBusquedaPorIsbn`: Babel se consulta primero (`GET /api/libros/por-isbn/:isbn`); si el ISBN ya está catalogado, la búsqueda de metadatos externos **no se llama en absoluto**.
- [x] Sin backend nuevo — reutiliza `GET /api/libros/por-isbn/:isbn` y `POST /api/libros/:bookId/fusionar-duplicado` tal cual existían.
- [x] 9 tests nuevos/reescritos en `catalogar-libro.component.spec.ts` (369 tests frontend en verde, antes 365) cubriendo ambos casos, el cálculo del delta, el delta no positivo, la reclasificación al cambiar el panel, y que el panel ya no se sobrescribe. `npm run build` limpio. Smoke test `ng serve` + `curl /catalogar` (200, sin crash) — verificación visual interactiva con login real queda pendiente del usuario en `staging`.

Se promueve la Tarea 3 al segundo slot activo (con la Tarea 2, que sigue activa y sin empezar).

## Tarea 2 — Reporte de libros repetidos — COMPLETA (2026-08-29)

- [x] Backend: `GET /api/libros/exportar-repetidos` (`handlerExportarRepetidos`, Lambda propia, ADR-008, solo `administrador`), calcado del patrón de `handlerExportarInventario`. Agrupación por **componentes conexos** (`agruparPorIsbnOTitulo`, union-find sobre buckets `Map` por ISBN/título normalizado — evita el `O(n²)` de comparar cada par) — dos libros se unen si comparten ISBN o título normalizado; la relación encadena. `Motivo` (`ISBN`/`Título`/`ISBN y título`) se calcula por grupo, funciona también en grupos de 3+ formados por encadenamiento. Columnas: `Grupo`, `Motivo`, `libroId`, `ISBN`, `Título`, `Autor`, `Editorial`, `PVP`, `Espacio`, `Mueble`, `Ubicación`.
- [x] Frontend: `LibrosService.exportarRepetidos()` (mismo patrón de descarga de blob que `exportarInventario`, `descargarArchivo` parametrizado para el nombre de archivo) + tercer bloque "Reporte de libros repetidos" en `/admin/reportes` (`ReportesVentasComponent`), calcado del bloque de inventario.
- [x] 7 tests backend (`normalizarParaComparacion` + agrupación/encadenamiento/exclusión de grupos de 1) + 7 frontend nuevos (361 backend / 376 frontend en total). `npm run build`/`build:api`/`serverless print --stage dev`/`serverless package --stage dev` verificados sin errores (zip empaquetado con `libros.js`/`verificar-token.js`/`dynamodb.js`). Smoke test `ng serve` + `curl /admin/reportes` (200, sin crash) — verificación visual interactiva con login real queda pendiente del usuario en `staging`.

Se promueve la Tarea 4 al segundo slot activo (con la Tarea 3, que sigue activa y sin empezar).

## Tarea 3 — Babel como primera fuente al buscar por título/autor — COMPLETA (2026-08-29)

- [x] Backend: `GET /api/libros/indice` (`handlerIndice`, `escanearProyeccion` con los 8 campos mínimos). Rol IAM de solo lectura calcado de `LibrosInventarioLambdaRole`.
- [x] **Tamaño real medido contra `production`** (`aws dynamodb scan` con la misma proyección, 2026-08-29): 1.534 libros hoy, ~360 B/libro sin comprimir, ~100 B/libro con gzip. A 3.000 libros (volumen fundacional) el índice pesa ~300 KB comprimido — se decidió mantener `portadaUrl` pese a ser el campo más pesado, para conservar la miniatura de los candidatos de Babel.
- [x] Frontend: `LibrosService.cargarIndice()` cacheado una sola vez por sesión (`indiceSolicitado`); `buscarCandidatos()` filtra primero el índice en memoria (`filtrarIndice`, exige que título Y autor coincidan si ambos se escribieron) y solo cae a la búsqueda externa sin coincidencias. Los candidatos de Babel se marcan con la etiqueta "Ya en el catálogo".
- [x] Al elegir un candidato de Babel, se resuelve la ficha completa por `bookId` (`LibrosService.obtenerDetalle`) y entra por el mismo camino de duplicados de la Tarea 1 (`seleccionarDuplicado`, misma/otra ubicación) — reutilizado sin duplicar lógica. Ajuste retroactivo menor a `seleccionarDuplicado`: también precarga `isbn`.
- [x] 15 tests nuevos (5 backend + 4 `LibrosService` + 6 `CatalogarLibroComponent`) — 366 backend / 386 frontend en total. `build`/`build:api`/`serverless print`/`serverless package --stage dev` verificados. Smoke test `ng serve` + `curl /catalogar` (200) — verificación visual con login real pendiente del usuario en `staging`.

## Tarea 4 — Apilamiento en el catálogo público — COMPLETA (2026-08-29)

- [x] Backend: `GET /api/libros/:bookId` extendido de forma aditiva con `ejemplares: EjemplarConUbicacion[]` (`resolverEjemplares`, `Query` al GSI `isbn-index`, sin ISBN solo el propio libro — D2). Filtra a `cantidadDisponible > 0` (S6). Rol IAM `LibrosDetalleLambdaRole` actualizado con `dynamodb:Query` sobre `isbn-index` (antes solo tenía `GetItem` — gotcha recurrente del proyecto de verificar IAM acción por acción, `MEMORY.md` §7).
- [x] Frontend, listado (`CatalogoPublicoComponent`): `librosAgrupados` agrupa por ISBN en memoria (sin tocar `GET /api/libros`), una tarjeta/fila por grupo, PVP mínimo/máximo y `cantidadDisponible` sumada.
- [x] Frontend, ficha (`LibroDetalleComponent`): un panel "Ubicación en la librería" por ejemplar disponible, cada uno con su PVP y su propio botón VENDER — el diálogo actúa sobre el `bookId` del panel que lo abrió, nunca el del libro de nivel superior. `ejemplares: []` muestra la nota de agotado sin ningún botón.
- [x] Cabecera con PVP único o rango (D4); `<title>`/`<meta>` de SSR y la URL `/libro/:bookId` sin cambios (S7).
- [x] 4 tests backend + 11 frontend nuevos (370 backend / 397 frontend en total). `build`/`build:api`/`serverless print`/`serverless package --stage dev` verificados. Smoke test parcial: `/catalogar` (guardada) responde 200; `/` y `/libro/:bookId` (públicas, sin guard) cuelgan en este sandbox por falta de backend real alcanzable durante el SSR — limitación preexistente del entorno, no de esta tarea. Verificación visual con datos reales pendiente del usuario en `staging`.

**Con esto se cierra por completo el lote de duplicados/apilamiento/reporte traído por el usuario el 2026-08-29** (`docs/plan-duplicados-catalogacion.md`, Tareas 1-4, PRs #106, #107, #108 y #109 — los 4 fusionados). Sin tareas activas hasta el próximo lote de ajustes del usuario.

---

**Lote nuevo (2026-09-04):** el usuario trajo 3 ajustes no documentados antes en `PRD.md` — (1) portadas rotas del proveedor de scraping sin fallback visual ni corrección automática real, (2) el proceso "Validar libros" corre siempre sobre TODO el inventario en un solo bloque, sin poder parcelizarlo, (3) el catálogo público no tiene forma rápida de abrir la ficha de un libro escaneando su código de barras. Se investigó el código real antes de escribir las tareas (renderizado de `portadaUrl` en 6 componentes/9 sitios, `portadaEsInvalida`/`procesarLibro` en `scraping.ts`/`validaciones-libros.ts`, `construirColaPorMueble`, el escáner `@zxing/browser` de Catalogar, y la integración con `letiende.co`) y se resolvieron 4 preguntas de producto con el usuario (detalle completo en `docs/MEMORY.md` §2): **(1)** portadas rotas se corrigen en 2 capas — fallback visual en frontend + verificación HTTP real (no solo palabras clave) en el validador; **(2)** el conteo de libros por Mueble se calcula en el cliente, sin endpoint nuevo; **(3)** se agrega un atajo "Seleccionar todo el Espacio" junto al multi-select de Muebles; **(4)** ISBN escaneado sin match en el catálogo público → mensaje de error simple. Se ordenan 3 tareas atómicas, cada una en su propia rama/PR — la Tarea 1 (bugfix + endurecimiento del validador, independiente y de bajo riesgo) se saca primero, igual que en lotes anteriores. Plan completo (con las 4 decisiones y su razonamiento) en el historial de la conversación, no se persistió como documento separado — misma decisión de escala que el "Selector manual de portada" (2026-08-19).

## Tarea 1 — Fallback de portadas rotas (frontend + backend) — COMPLETA (2026-09-04)

- [x] Frontend: `public/portada-generica.svg` (placeholder "Sin portada", mismo estilo que el `@else` de texto existente) + directiva compartida standalone `SinPortadaFallbackDirective` (`src/app/shared/directivas/sin-portada-fallback.directive.ts`) que, en `(error)` del `<img>`, cambia `src` al SVG genérico — con guard anti-loop (no repite el cambio si `src` ya es el genérico). Aplicada en los 9 sitios donde se renderiza `[src]="...portadaUrl"`: `catalogar-libro.component.html` (3), `editar-libro.component.html` (2), `catalogo-publico.component.html` (2), `libro-detalle.component.html` (1), `selector-portada.component.html` (1) — no reemplaza la rama `@if/@else` existente (portada ausente/vacía), la complementa para el caso "hay URL pero el archivo ya no existe".
- [x] Backend: `fetchSeguro()` (`server/api/services/scraping.ts`) ampliada para aceptar un método HTTP opcional (default `GET`, sin cambiar los 5 call-sites existentes). Nueva función exportada `portadaUrlResponde()` — intenta `HEAD`, cae a `GET` si falla, `false` solo si ambos fallan, pasando siempre por la guardia SSRF `esUrlSegura` ya existente, timeout propio más corto (`TIMEOUT_MS_PORTADA = 5000`, pensado para miles de libros por lote en vez del `TIMEOUT_MS = 8000` de scraping de páginas). `procesarLibro()` (`validaciones-libros.ts`) ahora entra al mismo bloque de re-scraping/`portadasPendientes` si `portadaEsInvalida()` **o** `portadaUrlResponde()` detectan un problema — con corto-circuito para no gastar una petición HTTP si la palabra clave ya la marcó inválida. Comportamiento existente sin cambios (nunca borra la portada, solo la reemplaza o la marca pendiente).
- [x] Tests nuevos: directiva (2), `portadaUrlResponde` en `scraping.spec.ts` (4: HEAD 200, HEAD 404→GET 200, ambos fallan, SSRF rechazada sin fetch real), `procesarLibro` en `validaciones-libros.spec.ts` (3: HTTP roto sin palabra clave, ambas válidas sin tocar nada, corto-circuito de la palabra clave). 408 tests frontend (antes 406) / 382 backend (antes 375).
- [x] `npm run build`, `npm run build:api`, `npm test -- --watch=false` y `npm run test:api` verificados en verde tras integrar ambos cambios juntos.

Se promueve la Tarea 2 al segundo slot activo (con la Tarea 3 en backlog, ver abajo).

## Tarea 2 — Validación por lotes: seleccionar Espacio y Mueble(s) — COMPLETA (2026-09-04)

- [x] Backend: `handlerIniciar` (`validaciones-libros.ts`) acepta body opcional `{ muebleIds?: string[] }` (`extraerMuebleIdsFiltro`, trata `undefined`/`null`/`[]`/no-array/elementos no-string como "sin filtro" — 100% retrocompatible). Con 1+ ids, filtra `libros[]` por `ubicacionId → muebleId` (mismo `Map` que usa `construirColaPorMueble`) antes de armar la cola. El filtro aplicado se persiste como `muebleIdsFiltro?: string[]` en el ítem de `babel-validaciones-libros` (ausente, nunca `null`, cuando no se filtró) — trazable en `GET /api/validaciones-libros/:id`, aunque el frontend no lo muestra todavía (no se pidió en esta tarea).
- [x] Frontend: `ValidacionesLibrosService.iniciarValidacion(muebleIds?: string[])` envía `{ muebleIds }` solo si trae elementos. `ValidarLibrosComponent` gana una tarjeta "Validar por lotes (opcional)" (visible solo sin corrida en curso/terminada): `<select>` de Espacio → checkboxes de Mueble con conteo en vivo (`conteoPorMueble`, cruzando el índice ligero ya cacheado por `LibrosService.cargarIndice()` con `ubicacionId → muebleId → espacioId` en memoria, mismo patrón que `catalogo-publico.component.ts` — sin endpoint nuevo) → checkbox "Seleccionar todo el Espacio" (`todoElEspacioSeleccionado`/`alternarTodoElEspacio`) → texto explicativo (todo el inventario vs. N libros de M muebles). Sin selección, `iniciar()` sigue validando todo el inventario (comportamiento actual sin cambios).
- [x] Tests nuevos: 6 backend (`construirColaPorMueble` con libros pre-filtrados; `handlerIniciar` sin filtro, 1 mueble, 2+ muebles, `muebleIds: []`, mueble inexistente) + 4 frontend (conteo por mueble, 2 muebles seleccionados, atajo de espacio completo, limpieza al cambiar de espacio) — 388 tests backend (antes 382) / 412 frontend (antes 408).
- [x] `npm run build`, `build:api`, `npm test -- --watch=false` y `test:api` verificados en verde tras integrar backend y frontend juntos.

Con esto se cierra el lote de 3 tareas salvo la Tarea 3, que se promueve al único slot activo.

## Tarea 3 — Botón de escaneo en el Catálogo público — COMPLETA (2026-09-04)

- [x] Nuevo componente compartido standalone `EscanerCodigoBarrasComponent` (`src/app/shared/escaner-codigo-barras/`) — encapsula toda la lógica de cámara `@zxing/browser` (EAN-13, `facingMode: 'environment', aspectRatio: { ideal: 3 }`) antes duplicada en `CatalogarLibroComponent`, con su propio botón/`<video>`/mensajes de error, y expone `output()` (`codigoDetectado: string`, Angular 22 signal-based) en vez de tocar un formulario directamente. **Decisión tomada durante la implementación:** `CatalogarLibroComponent` se dejó sin tocar (no se migró a usar el componente nuevo) — su spec ejercita `escaneando()`/`iniciarEscaneo()`/`detenerEscaneo()` directamente sobre el propio componente, y migrarlo habría exigido reescribir esas pruebas en un componente ya complejo (duplicados, condición de carrera documentada) por un beneficio marginal; la duplicación con `EditarLibroComponent` queda igual que antes de esta tarea, sin empeorar.
- [x] Botón "Escanear" en `CatalogoPublicoComponent`, junto a la búsqueda, abre `EscanerCodigoBarrasComponent` en un modal (mismo patrón `fixed inset-0` que `SelectorPortadaComponent`/el diálogo "Vender" de `libro-detalle.component.ts`).
- [x] Al detectar ISBN, busca coincidencia exacta en el signal `libros()` ya cargado (sin llamada nueva al backend) y navega a `/libro/:bookId`; sin match, mensaje de error simple sin caer a la búsqueda de texto (decisión ya tomada con el usuario, ver `MEMORY.md` §2).
- [x] Sin cambios de rutas ni de backend.
- [x] 10 tests nuevos (5 `EscanerCodigoBarrasComponent`, 5 `CatalogoPublicoComponent`: modal oculto por defecto, se abre con "Escanear", ISBN con match navega y cierra el modal, ISBN sin match muestra error sin navegar, botón "Cerrar") — 422 tests frontend (antes 412). `npm run build` y `npm test -- --watch=false` verificados en verde.

**Con esto se cierra por completo el lote de 3 tareas traído por el usuario el 2026-09-04** (fallback de portadas — PR #114 — validación por lotes por Mueble — PR #115, aclaración de alcance en PR #116 — y escáner en catálogo público — PR #117, todos fusionados). Sin tareas activas hasta el próximo lote de ajustes del usuario.

---

**Hotfix — botón flotante "Volver arriba" en el Catálogo público (2026-09-04):** el usuario pidió un botón flotante (ícono `^`) que aparezca al hacer scroll más de una pantalla de alto en el catálogo público y lleve de vuelta al inicio del listado. Toma el único slot activo del motor JIT.

## Tarea — Botón flotante "Volver arriba" en el Catálogo público — COMPLETA (2026-09-04)

- [x] Botón flotante fijo (`fixed bottom-6 right-6`, `z-40` — bajo el modal del escáner que usa `z-50`) en `CatalogoPublicoComponent`, visible solo cuando `window.scrollY > window.innerHeight` (signal `mostrarBotonArriba`, listener `scroll` en `window` con `{ passive: true }`), oculto en el resto. Ícono chevron arriba (mismo estilo Heroicons outline ya usado en `BarraNavegacionComponent`), estilo `bg-primary`/`text-neutral`/`rounded-full`/sombra coherente con el resto de la app. Al hacer click (`volverArriba()`), `window.scrollTo({ top: 0, behavior: 'smooth' })`.
- [x] SSR-safe: listener y acceso a `window` guardados con `isPlatformBrowser(inject(PLATFORM_ID))` (mismo patrón de `AuthService`/`EmbebidoService`) — se agrega en `ngOnInit`, se remueve en `ngOnDestroy` (nuevo en este componente).
- [x] 5 tests nuevos (oculto por defecto, aparece tras scroll profundo, se oculta al subir, `scrollTo` con los argumentos correctos al hacer click, listener removido en `ngOnDestroy`) — 427 tests frontend (antes 422).
- [x] `npm run build -- --configuration=production` (build SSR + navegador) y `npm test -- --watch=false` verificados en verde — sin ninguna referencia a `window` fuera de los guards `isPlatformBrowser`.

Sin tareas activas hasta el próximo lote/hotfix del usuario.

---

**Hotfix — ícono en el botón "Escanear" del Catálogo público (2026-09-04):** el usuario pidió reemplazar el texto "Escanear" del botón que abre el modal de escaneo (Tarea 3 del lote anterior, PR #117) por un ícono, específicamente el de Google Symbols `barcode_scanner`. Toma el único slot activo del motor JIT.

## Tarea — Ícono en el botón "Escanear" del Catálogo público — COMPLETA (2026-09-04)

- [x] Fuente de íconos Material Symbols Outlined cargada en `src/index.html` (mismo patrón/dominio de Google Fonts que ya usa Poppins, reutilizando el `preconnect` existente) + clase reutilizable `.material-symbols-outlined` en `src/styles.css` (snippet estándar documentado por Google). Botón "Escanear" (`catalogo-publico.component.html`) ahora es un botón de ícono cuadrado (`h-10 w-10`, mismo criterio visual que el botón "Ingresar" de `BarraNavegacionComponent`) con `<span class="material-symbols-outlined" aria-hidden="true">barcode_scanner</span>` en vez del texto, y `aria-label="Escanear código de barras"` para accesibilidad.
- [x] Tests ajustados: el helper que ubicaba el botón por el texto "Escanear" pasa a ubicarlo por su `aria-label`; **hallazgo durante la implementación** — otro test (`botonDireccion`) usaba un selector genérico `[aria-label]` que, al aparecer el nuevo `aria-label` del botón de escaneo antes en el DOM, empezó a apuntar al botón equivocado; se corrigió acotando ese selector a los `aria-label` reales del botón de dirección de orden.
- [x] `npm run build -- --configuration=production` y `npm test -- --watch=false` verificados en verde — 427 tests (mismo conteo, sin tests nuevos, solo ajustados).

Sin tareas activas hasta el próximo lote/hotfix del usuario.

---

**Insignias de licencia, autoría IA y SLIM — TAREA EXTERNA (2026-09-07):** pedido **externo** al roadmap de este repositorio, coordinado desde el proyecto contenedor `letiende.co` (T-0018 en su `TODO.md`, tarea OPT-4 de `docs/optimizacion-aplicaciones.md`), mismo tratamiento que la integración con el proxy (ver bitácora arriba, T-0014). No ocupa ninguno de los 2 slots del motor JIT.

## Tarea — Insignias de licencia, autoría IA y SLIM en README/README.es — COMPLETA (2026-09-07)

- [x] Verificado `LICENSE` real del repo (MIT, confirmado contra el archivo, coincide con lo que ya declaraba la sección "License" del README) — se agregó el badge `[![License](...)](LICENSE)` que antes no existía en el bloque de insignias.
- [x] Reparto humano/agente verificado contra `tracking-detail.csv` (149 filas, medido, no estimado): 20.8% humano / 79.2% agente al cierre de producción — mayoría del esfuerzo la hizo el agente, por lo que corresponde el badge **AI-generated** (taxonomía SLIM: "primarily produced by an AI model"), no "AI-assisted" como en `letiende.co` (cuyo propio reparto medido es mayoritariamente humano, 73.4%/26.6%).
- [x] Badge SLIM (`Best Practices from SLIM`) agregado.
- [x] Las tres insignias agregadas a `README.md` y `README.es.md`, mismo orden/estilo (`flat-square`) que `letiende.co`, sin tocar nada más del documento.
- [x] Confirmado que `README.md`/`README.es.md` no forman parte de ningún `assets`/`fileReplacements` de `angular.json` — cambio sin impacto en el build.

Sin tareas activas hasta el próximo lote/hotfix del usuario.

---

**Lote nuevo (2026-09-17) — Rendimiento de la carga del catálogo:** el usuario reportó que el catálogo (pantalla inicial y Catalogar > Editar) tarda demasiado en cargar. Se investigó el código real con un agente de exploración antes de escribir las tareas — causa **estructural**, no coyuntural: `GET /api/libros` y `GET /api/libros/inventario` hacen `Scan` completo de `babel-libros` (3.000+ libros) sin paginación hacia el cliente, sin índice que calce con "disponibles"/"por ubicación", y el frontend renderiza el arreglo completo sin virtual scrolling. Detalle completo, hallazgos y las 5 tareas atómicas ordenadas por impacto en **`docs/plan-rendimiento-catalogo.md`** (nuevo). Se saca primero la Tarea 1 (virtual scrolling, puramente frontend, sin riesgo de backend) — las Tareas 2-5 quedan en backlog, con una pregunta abierta de diseño sobre paginación vs. búsqueda en memoria documentada en el plan antes de detallarlas.

## Tarea 1 — Virtual scrolling en Catálogo público y Catalogar > Editar — COMPLETA (2026-09-17)

**Decisión técnica tomada antes de implementar:** la vista "Tarjetas" del catálogo público es una grilla responsive (2/3/4 columnas según breakpoint de Tailwind) — `cdk-virtual-scroll-viewport` (`@angular/cdk/scrolling`) asume una sola columna y no calza bien ahí sin trabajo extra de chunking manual por fila. Se optó por **renderizado incremental (windowing) con `IntersectionObserver`**, uniforme para las 3 listas (grilla de tarjetas, lista del catálogo público, lista de Catalogar > Editar): un signal `limiteRenderizado` (inicial 60) que solo crece cuando un elemento centinela al final de la lista/grilla entra en el viewport, hasta cubrir el total. Mantiene el scroll nativo de `window` (sin contenedor de scroll propio), sin conflicto con el botón flotante "Volver arriba" (tarea del 2026-09-04). Se descartó `@angular/cdk/scrolling` para esta tarea (sí sigue en uso para `DragDropModule`, sin relación).

- [x] Nueva directiva compartida standalone `ScrollInfinitoDirective` (`src/app/shared/directivas/scroll-infinito.directive.ts`, selector `appScrollInfinito`) — `output()` `alcanzarFinal` que dispara cuando el elemento host intersecta el viewport (`IntersectionObserver`, SSR-safe con `isPlatformBrowser`), mismo patrón que `SinPortadaFallbackDirective`. 5 tests nuevos con mock de `IntersectionObserver`.
- [x] `EditarLibroComponent`: signal `limiteRenderizado` (tanda de 60, `effect()` resetea al cambiar `librosFiltrados()`), computed `librosVisibles`, `@for` de `editar-libro.component.html:54` sobre `librosVisibles()`, centinela `<li appScrollInfinito>` al final del `<ul>` (visible solo mientras queden libros por renderizar) que llama `cargarMasLibros()`. 3 tests nuevos.
- [x] `CatalogoPublicoComponent`: mismo patrón sobre `librosOrdenados()` → `librosVisibles`, aplicado a la vista Tarjetas y a la vista Lista (el reset al cambiar `librosOrdenados()` ya cubre búsqueda/filtro de espacio-mueble/orden, que recalculan ese mismo computed). 7 tests nuevos, incluida una prueba de regresión de que "Volver arriba" sigue funcionando.
- [x] 442 tests frontend en verde (427 + 15 nuevos), verificado de forma independiente. `npm run build -- --configuration=production` limpio (SSR + navegador), verificado de forma independiente.
- [x] Smoke test: `/catalogar` responde `200`. `/` cuelga con `ng serve` local sin backend real alcanzable — confirmado que es una limitación preexistente del entorno (reproducida también en `main`, sin estos cambios), no una regresión; mismo caso ya documentado para otras tareas (ej. Tarea 4 del lote de duplicados, 2026-08-29).

Verificación visual interactiva en `staging` pendiente del usuario. **Confirmado por el usuario en `staging`: "Todo funciona", PR #131 fusionado.**

**Prioridad de selección aplicada (2026-09-17):** pregunta abierta de la Tarea 2 (paginación de `/api/libros`/`/api/libros/inventario`) resuelta con el usuario — de las 3 opciones planteadas (paginación progresiva en segundo plano / paginación real + búsqueda en backend / aplazar y medir con la Tarea 3 primero), eligió **aplazar la Tarea 2** y promover la Tarea 3 (reducir campos de `GET /api/libros`) al único slot activo, por ser más pequeña y de menor riesgo.

## Tarea 3 — Reducir campos de `GET /api/libros` (catálogo público) — COMPLETA (2026-09-17)

Reutiliza exactamente el mismo patrón que `GET /api/libros/indice` (`escanearProyeccion`-style, `LibroIndice`, 8 campos) — confirmado leyendo `CatalogoPublicoComponent` completo que no usa ningún otro campo de `Libro` (ni `editorial`, `porcentajeDescuentoEditorial`, `costo`, `cantidadTotal`, etc.). Alcance acotado a `GET /api/libros` (catálogo público) — `GET /api/libros/inventario` (Catalogar > Editar) queda fuera: esa pantalla sí necesita el libro completo al abrir "Editar".

- [x] Backend: `escanearMayorQue` (`server/api/services/dynamodb.ts`) ganó un 4º parámetro opcional `atributos?: (keyof T & string)[]` que agrega `ProjectionExpression` (placeholders `#atributo0`, `#atributo1`... para no chocar con el `#atributo` del `FilterExpression`) — retrocompatible, `handlerSitemap` (único otro call-site) sigue igual sin pasarlo.
- [x] `handler` (`GET /api/libros`, `libros.ts:151-162`): usa la proyección de 8 campos (mismo array que `handlerIndice`, reutiliza la interfaz `LibroIndice` ya declarada en el archivo) en vez de `Libro` completo; restituye `isbn ?? null` igual que `handlerIndice` (ya no usa `normalizarLibro`, tipado para `Libro` completo).
- [x] Frontend: `LibrosService.cargarCatalogo()`/`librosSignal`/`libros` pasan de `Libro[]` a `LibroIndice[]`. `CatalogoPublicoComponent`: `agruparLibros`, el cast y `Map<string, LibroIndice[]>` actualizados (3 usos) — import de `Libro` eliminado del archivo (ya no se usa como tipo).
- [x] Tests nuevos: 3 en `libros.spec.ts` (no existían tests previos de `handler`, solo de `handlerSitemap` — proyección de 8 campos, `isbn: null` restituido, 500 si falla) + 2 en `dynamodb.spec.ts` (`escanearMayorQue` con y sin el 4º parámetro). 393 tests backend (antes 388) / 442 frontend (sin cambios, no requirió tocar `catalogo-publico.component.spec.ts` — el mock de `LibrosService` usa `useValue: any`).
- [x] `npm run build -- --configuration=production`, `npm run build:api`, `npm test -- --watch=false`, `npm run test:api`, `npx serverless print --stage dev` y `npx serverless package --stage dev` verificados en verde, de forma independiente (no solo el reporte del agente).

Con esto se cierra la Tarea 3. La Tarea 2 (paginación real) sigue en backlog, a la espera de que el usuario mida en `staging` si el payload liviano ya es suficiente. **Confirmado por el usuario en `staging`: "Todo funciona bien", PR #132 fusionado.**

**Prioridad de selección aplicada (2026-09-18):** el usuario pidió continuar con la Tarea 5 (GSI disperso por `cantidadDisponible`), saltándose la Tarea 4 (N+1 de `resolverEjemplares`, que queda en backlog). Diseño completo en `docs/plan-rendimiento-catalogo.md` §3 — **2 PRs separados + un backfill real en medio**, no una sola tarea, porque los 3.000+ libros ya existentes no tienen el atributo nuevo hasta que se les haga backfill (cambiar `Scan`→`Query` antes de eso vaciaría el catálogo público en producción). El usuario decidió que el agente corre el backfill directamente con el MCP de AWS, con confirmación explícita antes de tocar `production`.

## Tarea 5 (PR A) — Atributo disperso `disponibleParaCatalogo` + GSI nuevo, sin cambiar `GET /api/libros` todavía — COMPLETA (2026-09-18)

Ver `docs/plan-rendimiento-catalogo.md` §3 para el diseño completo. Este PR NO cambia el comportamiento de `GET /api/libros` (sigue en `Scan`) — solo prepara el atributo/índice y lo mantiene en escritura, para poder hacer el backfill después con seguridad.

- [x] `serverless.yml`: nuevo `AttributeDefinition` (`disponibleParaCatalogo`, `S`) + nuevo GSI `disponible-index` (`KeySchema` HASH sobre ese atributo, `ProjectionType: ALL`) en `TablaLibros`. Sin `ProvisionedThroughput` (hereda `PAY_PER_REQUEST` de la tabla, mismo criterio que `isbn-index`). Confirmado en el CloudFormation real (`serverless print --stage dev`).
- [x] `handlerCrear`/`handlerEditar` (`libros.ts`): el ítem a persistir incluye `disponibleParaCatalogo: 'SI'` solo si `cantidadDisponible > 0` — construido aparte del objeto `Libro` de la respuesta HTTP, que nunca lo incluye.
- [x] `fusionarLibroDuplicado` (`dynamodb.ts`): `SET #disponibleParaCatalogo = :disponibleParaCatalogo` incondicional en el `UpdateExpression` existente (el resultado de la fusión siempre queda `cantidadDisponible > 0`). **Hallazgo real durante la revisión (no anticipado en el diseño):** esta función devuelve el ítem `ALL_NEW` tal cual queda en DynamoDB, así que el campo nuevo se filtraba a la respuesta HTTP de `POST /api/libros/:bookId/fusionar-duplicado` — corregido en `handlerFusionarDuplicado` descartándolo explícitamente antes de responder (mismo criterio que `handlerCrear`/`handlerEditar`), con un test de regresión dedicado que lo prueba con el campo presente en el mock.
- [x] `decrementarPorCantidadSiSuficiente` (`dynamodb.ts`, venta): `ReturnValues: 'UPDATED_NEW'` para conocer el valor real post-decremento (nunca calculado localmente); nuevo tipo `ResultadoDecremento` (`{ exito: true; nuevoValor } | { exito: false }`). Si `nuevoValor === 0`, `ventas.ts` llama a la nueva función `removerAtributo` (`REMOVE` puntual) sobre ese `bookId`.
- [x] Tests nuevos: 12 en total (`dynamodb.spec.ts`: decremento con/sin agotar stock, `removerAtributo`, `fusionarLibroDuplicado`; `libros.spec.ts`: crear/editar con y sin el atributo, y el test de regresión de la fuga en fusionar-duplicado; `ventas.spec.ts`: venta que agota vs. no agota stock). 405 tests backend (antes 393).
- [x] `npm run build:api`, `npm run test:api`, `npx serverless print --stage dev` y `npx serverless package --stage dev` verificados en verde, de forma independiente (no solo el reporte del agente — la fuga de `fusionarLibroDuplicado` se encontró precisamente en esta revisión).
- [x] `GET /api/libros` sin tocar, confirmado — sigue en `Scan`, sin cambio de comportamiento.

Con esto se cierra el PR A. **PR #133 fusionado, desplegado a `production` sin novedad (confirmado por el usuario, 2026-09-18).**

**Backfill — COMPLETO (2026-09-18):** corrido por el agente con el MCP de AWS. `staging` (`babel-libros-staging`, 22 libros): 1 sola pasada, 22/22 correctos, 0 errores. `production` (`babel-libros-production`, **1.000 libros exactos**, confirmado con `Scan` sin `LastEvaluatedKey`), con confirmación explícita del usuario antes de tocar datos reales: 900 candidatos, procesados en 10 lotes de hasta 99 escrituras (el sandbox de ejecución de scripts limita a 100 llamadas a AWS por ejecución — 1 `Scan` + hasta 99 `UpdateItem`, repetido de forma idempotente hasta agotar los pendientes), verificado al final con un escaneo de solo lectura: 1.000/1.000 correctos, 0 inconsistencias. Detalle completo de la técnica de backfill por lotes documentado en `docs/MEMORY.md` §7 (gotcha nuevo) para reutilizar en tareas futuras similares.

Con el backfill confirmado en ambos entornos, sigue la **Tarea 5 (PR B)**: cambiar `GET /api/libros` de `Scan` a `Query` sobre `disponible-index`.

## Tarea 5 (PR B) — `GET /api/libros` de `Scan` a `Query` sobre `disponible-index` — COMPLETA (2026-09-18)

- [x] `server/api/handlers/libros.ts`, `handler` (`GET /api/libros`): reemplaza `escanearMayorQue<LibroIndice>(...)` por `consultarPorIndice<LibroIndice>(nombreTablaLibros(), 'disponible-index', 'disponibleParaCatalogo', 'SI', [...8 campos...])`, manteniendo la misma proyección (Tarea 3) y la misma restitución de `isbn ?? null`.
- [x] `consultarPorIndice` (`dynamodb.ts`) generalizada: ahora pagina todas las páginas de un `Query` (mismo límite de ~1 MB por página que un `Scan`, mismo criterio que `escanearPaginado` — evita reintroducir el bug de producción del 2026-08-19 documentado en `MEMORY.md` §7) y acepta proyección opcional (mismo mecanismo que `escanearMayorQue`), sin cambiar el comportamiento de sus 2 llamadores existentes (`isbn-index`).
- [x] IAM: **hallazgo real durante la implementación** — `LibrosLambdaRole` es compartido por `libros` (este handler) y `librosSitemap` (que SIGUE haciendo `Scan` completo, fuera de alcance de esta tarea). Se agregó `dynamodb:Query` sobre `${TablaLibros.Arn}/index/disponible-index` **manteniendo** el `dynamodb:Scan` existente (no reemplazándolo, como decía la redacción original de esta tarea) — quitarlo habría roto `librosSitemap` con `AccessDeniedException` en producción. Verificado en el CloudFormation real (`serverless print --stage dev`).
- [x] Tests actualizados: los 3 tests de `handler` (Tarea 3) ahora mockean `consultarPorIndice` en vez de `escanearMayorQue`, verificando la llamada exacta a `disponible-index`. 7 tests nuevos de `consultarPorIndice` (paginación, proyección, regresión sin proyección). 412 tests backend (antes 405).
- [x] `npm run build:api`, `npm run test:api`, `npx serverless print --stage dev` (confirma `Query` sobre `disponible-index` + `Scan` para el sitemap) y `npx serverless package --stage dev` verificados en verde, de forma independiente.
- [ ] Verificar en `staging`/`production` que el catálogo público sigue mostrando los mismos libros que antes del cambio (mismo contenido, ruta de acceso distinta) — pendiente del usuario tras desplegar.

**Con esto se cierra por completo el lote de rendimiento del catálogo traído por el usuario el 2026-09-17** (Tarea 1 — PR #131, Tarea 3 — PR #132, Tarea 5 PR A — PR #133, Tarea 5 PR B — PR #134, todos fusionados y confirmados por el usuario en `production`). Quedan en backlog, sin fecha: Tarea 2 (paginación real, aplazada por decisión del usuario a favor de la Tarea 3) y Tarea 4 (N+1 de `resolverEjemplares`, saltada a favor de la Tarea 5).

**Pausa deliberada (2026-09-18):** el usuario decidió dejar aquí la ronda de optimización del catálogo — "por ahora funciona bien, veremos si luego necesitamos otra cosa". Sin tareas activas hasta el próximo lote/hotfix del usuario. Si se retoma más adelante, `docs/plan-rendimiento-catalogo.md` §2/§3 ya tiene el detalle y el orden sugerido de las Tareas 2 y 4 pendientes.

Se promueve la Tarea 2 (paginación de `/api/libros`/`/api/libros/inventario`) al segundo slot activo una vez resuelta la pregunta abierta de diseño del plan — mientras tanto, solo la Tarea 1 ocupa un slot.

## Hotfix — Portadas de Lerner rotas (2026-11-23) — IMPLEMENTADO, PR pendiente

Pedido del usuario, fuera del roadmap y sin ocupar slots del motor JIT. Lerner re-subió masivamente sus imágenes: las URLs guardadas con ids viejos devuelven `404` en JSON. Medido el 23/11 sobre 40 portadas de Lerner guardadas en producción: 3 (7,5 %) devolvían 404 (por ejemplo los ids `2479231`, `2438546` y `2442397`), y la API de Lerner ya entrega para esos mismos libros una URL nueva que sí responde 200.

- [x] **Causa de que «Validar libros» no bastara.** (1) Aceptaba cualquier 2xx como portada viva, aunque no fuera una imagen. (2) La portada de reemplazo no se verificaba: se tomaba la primera no inválida por palabra clave y el libro quedaba «corregido» con otra URL posiblemente muerta. (3) Para revisar portadas había que correr también el PVP de todos los libros en 1 a 6 sitios.
- [x] `portadaUrlResponde` exige `content-type` de imagen; la candidata de reemplazo se verifica por HTTP, en orden de prioridad.
- [x] Corrida de solo portadas: campo `modo` (`'completo'` por defecto, `'portadas'`) en `POST /api/validaciones-libros`; el worker no scrapea PVP y usa lotes de 50. Botón «Validar solo portadas» en `/admin/validar-libros`, que oculta los PVP en esa corrida.
- [x] 917 pruebas de backend y 542 de frontend en verde (nuevas: tipo de contenido, candidata rota, orden de prioridad, modo portadas, tamaño del lote, el body y los botones).
- [ ] **Del usuario**, tras el despliegue: en `/admin/validar-libros` pulsar «Validar solo portadas» (primero en `staging`, luego en producción) y revisar el resumen: portadas corregidas y pendientes.

## Hotfix — Fechas de los reportes en hora de Bogotá (UTC-5) — COMPLETA (2026-09-30)

- [x] `server/api/lib/fechas.ts` (`formatearFechaBogota`) + pruebas; aplicado a `Fecha de venta` (`ventas.ts`) y `Fecha de catalogación` (`libros.ts`).
- [x] Filtros desde/hasta de `ReportesVentasComponent` calculados con el día bogotano (`-05:00`) y convertidos a ISO UTC.
- [x] `serverless.yml`: `dist-server/api/lib/fechas.js` agregado al `package.patterns` de las 15 funciones de `libros.js` y `ventas.js` (corrige el 500 de `staging` causado por el primer push del PR).
- [x] Documentación actualizada (`PRD.md` §5.5, `tech-specs.md` §5, `CLAUDE.md` §7, `MEMORY.md` §1/§2/§7).
- [x] Probado por el usuario en `staging`: todo funciona. PR #137 fusionado.

Sin tareas activas hasta el próximo lote/hotfix del usuario. El backlog pausado (Tareas 2 y 4 de `docs/plan-rendimiento-catalogo.md`) sigue sin fecha.

---

**Lote nuevo (2026-10-05) — Pestaña "Trasladar" en Catalogar:** el usuario pidió una tercera pestaña en `/catalogar` para trasladar en bloque los libros de un Mueble (una, varias o todas sus Ubicaciones) a otra Ubicación. Plan aprobado por el usuario el 05/10/2026, con 5 decisiones de producto (fusión automática de duplicados por ISBN en el destino, agotados ocultos por defecto, vendedor y administrador, resumen dentro del diálogo, un solo destino). Diseño completo en **`docs/plan-trasladar-libros.md`**. Dos tareas atómicas en secuencia (regla del staging compartido): la Tarea 2 solo se abre cuando la Tarea 1 esté fusionada y desplegada.

## Tarea 1 — Endpoint `POST /api/libros/trasladar` (backend) — COMPLETA (2026-10-05, PR #141 fusionado)

Rama `feature/endpoint-trasladar-libros`. Detalle en `docs/plan-trasladar-libros.md` §4.

- [x] `handlerTrasladar` en `server/api/handlers/libros.ts`: token + rol `vendedor`/`administrador` desde `babel-usuarios`; body `{ bookIds, ubicacionIdDestino }` (no vacío, sin repetidos, tope 500); destino existe en `babel-ubicaciones`.
- [x] Por libro: `sinCambios` (ya en destino) / `trasladados` (`UpdateItem` con `attribute_exists`) / `fusionados` (duplicado por ISBN en el destino vía `isbn-index`) / `fallidos`. Duplicados dentro del mismo lote agrupados en memoria antes de escribir.
- [x] Fusión en `TransactWriteItems`: `ADD` de los ejemplares disponibles del trasladado sobre el destino (+ `disponibleParaCatalogo = 'SI'` si `n > 0`); origen eliminado si no tiene historial, o conservado agotado en su ubicación si tiene ventas; condición sobre las cantidades leídas del origen. El destino conserva sus datos; se reportan PVP distintos.
- [x] `serverless.yml`: función `trasladarLibros` con rol IAM propio de mínimo privilegio y `package.patterns` completos (gotcha PR #137); descripción < 256 caracteres.
- [x] Pruebas: traslado simple, ya en destino, sin ISBN, fusión con y sin historial, duplicados en el lote, condición fallida, 400/401/403, tope de 500.
- [x] `npm run build:api`, `npm run test:api`, `npx serverless print --stage dev`, `npx serverless package --stage dev` en verde; docs (`tech-specs.md` §5, `MEMORY.md` §2) actualizadas.

Hallazgos: ninguno que cambie el diseño. Decisión menor al implementar: un libro **agotado con ventas** no se fusiona (no tiene ejemplares que sumar) — solo se mueve, aunque haya duplicado en el destino. Verificado de forma independiente: `build:api`, 439 pruebas backend en verde (antes 412+), `serverless print`/`package --stage dev` (el zip de `trasladarLibros` incluye `libros.js`, `fechas.js`, `verificar-token.js` y `dynamodb.js`; descripción de 143 caracteres). Verificado por el usuario en `staging` junto con la Tarea 2.

## Tarea 2 — Pestaña "Trasladar" (`TrasladarLibrosComponent`, frontend) — COMPLETA (2026-10-05, PR #142 fusionado)

Rama `feature/pestana-trasladar`. Detalle en `docs/plan-trasladar-libros.md` §5.

- [x] Tercera pestaña en `GestionarComponent` (`'trasladar'`, título `Trasladar - Le Tiende`).
- [x] Origen: Espacio → Mueble → casillas de Ubicaciones (atajo "Todas"); lista filtrada del inventario ya cargado, todos preseleccionados, interruptor "Mostrar agotados", seleccionar todos/ninguno, contador, `appScrollInfinito`.
- [x] Botón flotante `moving` (deshabilitado sin selección) → diálogo con cascada de destino + resumen + botón **Trasladar**.
- [x] `LibrosService.trasladarLibros`; mensaje de resultado (incluye fusiones y PVP distintos); recarga del inventario y limpieza de la selección.
- [x] Pruebas del componente y del servicio; `npm run build -- --configuration=production` y `npm test -- --watch=false` en verde; docs (`PRD.md` §5.3, `MEMORY.md` §2) actualizadas.

Notas de implementación: la selección se guarda al revés (`excluidos`, los DESELECCIONADOS) para que todo libro visible quede seleccionado por defecto aunque el inventario llegue tarde o se active "Mostrar agotados" después. Cambiar Espacio/Mueble/Ubicaciones de origen reinicia la selección. El resumen del resultado lista los fusionados con PVP distinto (el destino conserva el suyo → revisar en Editar) y los fallidos con su motivo. Verificado de forma independiente: 461 pruebas frontend en verde (442 + 19 nuevas), `tsc -p tsconfig.spec.json` limpio, `npm run build -- --configuration=production` limpio, `/catalogar` responde `200` con `ng serve`. **Confirmado por el usuario en `staging`: "el flujo funciona completamente"** (origen → selección → diálogo → traslado, incluida la primera prueba real de la transacción de fusión contra DynamoDB).

**Con esto se cierra el lote "Trasladar" (2026-10-05):** Tarea 1 — PR #141 (fusionado), Tarea 2 — este PR. Sin tareas activas hasta el próximo lote/hotfix del usuario; el backlog pausado (Tareas 2 y 4 de `docs/plan-rendimiento-catalogo.md`) sigue sin fecha.

---

## Hotfix — 500 en la ficha de libros sin ISBN — COMPLETO (2026-10-14, PR #144 fusionado y verificado en producción)

`handlerDetalle` le pasaba a `resolverEjemplares` el ítem crudo de DynamoDB. En los libros sin ISBN, `isbn` llega ausente (`undefined`), así que se hacía un `Query` a `isbn-index` con clave `undefined` → 500 en 11 fichas. Regresión introducida en `468e5a2` (apilamiento por ISBN, 29/08/2026). Ahora se normaliza el libro antes de resolver los ejemplares, con una prueba de regresión que usa el ítem tal como lo devuelve DynamoDB. Después, con autorización del usuario, se borraron directamente en DynamoDB los 7 duplicados sin ISBN (verificados contra su gemelo con ISBN y sin ventas). Los 4 libros sin ISBN restantes son ediciones artesanales legítimas: no se tocan.

---

**Lote nuevo (2026-10-15) — Duplicados sin ISBN al catalogar:** el incidente de arriba mostró que los 7 duplicados no fueron errores de captura. Los causó una **condición de carrera en `CatalogarLibroComponent`**: una búsqueda por ISBN que responde después de guardar vuelve a llenar el formulario recién vaciado, sin ISBN, y el vendedor guarda otra vez. Está confirmada con los registros de CloudWatch de tres casos. Además, la detección de duplicados existente es solo por ISBN, así que el segundo guardado pasó sin aviso. Diseño completo, línea de tiempo del incidente y decisiones propuestas D1-D5 en **`docs/plan-duplicados-sin-isbn.md`**. Las decisiones quedan aprobadas al fusionar el PR del plan. Una rama y un PR por tarea, en secuencia (staging compartido).

## Tarea 1 — Condición de carrera de la búsqueda por ISBN en Catalogar (frontend) — FUSIONADA (PR #146, 2026-10-15)

Rama `fix/carrera-busqueda-isbn-catalogar`. Detalle en el plan, §4. Falta solo la verificación del usuario en `staging`.

- [x] `buscandoIsbn`: indicador de búsqueda activo desde antes del primer `await` de `dispararBusquedaPorIsbn` (cierra la ventana blur + click); deshabilita "Catalogar libro" junto con los indicadores existentes.
- [x] Contador `generacionBusquedaIsbn`: aumenta en cada búsqueda, en `seleccionarCandidato` y en `reiniciarFormulario`. Una respuesta (token, duplicados, metadatos, ficha de Babel, PVP de candidato) solo se aplica si su generación sigue vigente y, en las búsquedas por ISBN, si el campo ISBN todavía muestra el ISBN buscado. Los `finally` solo apagan indicadores de la generación vigente; `reiniciarFormulario` los apaga todos.
- [x] El blur no relanza la búsqueda si el ISBN no cambió (`ultimoIsbnBuscado`); `guardar()` no envía nada con `buscandoIsbn()`.
- [x] 8 pruebas nuevas con promesas controladas que reproducen las líneas de tiempo del incidente (variante A, variante B, respuesta posterior al reinicio, ISBN editado, respuesta de duplicados obsoleta, candidato de Babel y PVP de candidato tras reiniciar); las 8 fallan sin el arreglo. El helper `flushBusquedaDuplicados` ahora deja terminar la cadena de búsqueda antes de seguir.
- [x] Verificado: 469 pruebas frontend (461 + 8) y 440 backend en verde, `npm run build` y `npm run build:api` limpios, `/catalogar` responde `200` con `ng serve`.
- [ ] Verificación del usuario en `staging`: escanear un libro, pulsar "Catalogar libro" de inmediato y comprobar que el formulario queda vacío y no aparece ningún registro duplicado. Al tocar el botón con un ISBN recién escrito y sin buscar, la búsqueda arranca y el botón queda bloqueado un instante: hay que volver a pulsarlo cuando se habilite.

## Tarea 2 — Comprobación de posibles duplicados en `POST /api/libros` (backend) — FUSIONADA (PR #147, 2026-10-15)

Rama `feature/aviso-duplicado-sin-isbn-backend`. Detalle en el plan, §5.

- [x] GSI `ubicacion-index` (`ubicacionId`, proyección `INCLUDE`) en `serverless.yml`, único GSI nuevo en ese despliegue.
- [x] `handlerCrear` → `buscarPosiblesDuplicados`: `Query` al índice por la ubicación del libro nuevo; coincide si el título normalizado (`normalizarParaComparacion`) es igual y alguno de los dos no tiene ISBN (D1). Responde `409 { error, posiblesDuplicados }` (máx. 10) sin escribir; `confirmarLibroDistinto: true` omite la comprobación y no se persiste; si el `Query` falla, cataloga igual y lo registra (D5). Un título vacío al normalizarse nunca coincide.
- [x] `dynamodb:Query` solo sobre `ubicacion-index` en el rol de `catalogarLibro`; sin módulos nuevos (`package.patterns` sin cambios); `npm run build:api`, `serverless print` y `serverless package --stage dev` verificados.
- [x] 14 pruebas nuevas (12 del handler, 2 del validador): los 3 casos de coincidencia, los dos con ISBN, otro título, sin libros en la ubicación, título vacío, confirmación, fallo del `Query`, flag no booleano, tope de 10; 7 fallan sin el cambio. 453 pruebas backend en verde.
- [x] `tech-specs.md` (endpoint e índices de `babel-libros`) y `PRD.md` §5.2 actualizados.
- [ ] Tras el despliegue a `staging`: comprobar que `ubicacion-index` quedó `ACTIVE`. **Ojo:** hasta que la Tarea 3 esté desplegada, el frontend actual muestra el mensaje del `409` como un error y no ofrece cómo continuar; un libro legítimo sin ISBN con título repetido en la misma ubicación no se puede catalogar desde la app.

## Tarea 3 — Aviso de posible duplicado en Catalogar (frontend) — FUSIONADA (PR #148, 2026-10-15)

Rama `feature/aviso-duplicado-sin-isbn-frontend`. Detalle en el plan, §6. Solo frontend: el `409` ya está desplegado (Tarea 2, PR #147).

- [x] `guardar(confirmarLibroDistinto = false)` atiende el `409` con `posiblesDuplicados` como aviso (no como error): conserva el formulario y lista cada candidato (título, autor, ISBN o "Sin ISBN", PVP, disponibles) con las tres salidas. Un `409` sin la lista, o cualquier otro error, sigue mostrando el mensaje de siempre.
- [x] "Es el mismo libro: sumar N ejemplares" (un botón por candidato): lee la ficha del existente (`LibrosService.obtenerDetalle`, que trae editorial, portada y descuento) y llama a `fusionar-duplicado` con SUS datos, para no borrarle nada; si no tenía ISBN y el formulario sí, le asigna el nuevo (D4).
- [x] "Es otro libro: catalogar igual" reenvía con `confirmarLibroDistinto: true`; "Cancelar" cierra el aviso sin enviar. Tras guardar, el `reiniciarFormulario()` de siempre.
- [x] 6 pruebas nuevas (aviso con candidatos, catalogar igual, sumar con datos del existente, ISBN nuevo al existente sin ISBN, cancelar, `409` sin lista). 475 pruebas frontend en verde y `npm run build` limpio.
- [ ] Verificación del usuario en `staging`: catalogar dos veces, en la misma ubicación, un libro sin ISBN de prueba y comprobar las tres salidas del aviso. Con eso se cierra el lote.

---

**Lote nuevo (2026-11-16) — Asistente de recomendación con IA:** chat en el catálogo público que recomienda libros **disponibles** a partir de sus sinopsis, con llamado de herramientas, suite de evaluación, prompts versionados, registro sin datos personales, topes, tablero y comparación con Azure. Subproyecto con documentación y registro de esfuerzo propios en `asistente-ia/` (README, `PLAN.md`, fichas, bitácora; ADR-013 a ADR-017). Plan aprobado por el usuario el 16/11/2026. Una rama y un PR por fase, en secuencia (staging compartido). Al cerrar cada fase: entrada de bitácora, fila en `tracking-detail.csv`, evento de `ai-effort-tracking` (con su `trace_id`), `MEMORY.md` §2 y la siguiente fase de `asistente-ia/PLAN.md` §3 entra aquí.

## Fase 1, parte 1: backend de sinopsis y datos del libro (`T-0011`) — COMPLETA (PR #152 fusionado; verificado en `staging` el 2026-11-17)

Detalle en `asistente-ia/PLAN.md` §3 y ADR-018. Tabla `babel-libros-conocimiento` (`PAY_PER_REQUEST`, sin GSIs) `ACTIVE`; las 5 funciones tocadas con su variable y permisos mínimos (verificados con el simulador de IAM); sin errores en los logs. Pendiente solo la prueba autenticada de `GET /api/metadatos/:isbn`, que se hace desde Catalogar con la T-0012.

## Tarea 14 — Fase 6, parte 2: registros de turnos con enmascarado (`T-0060`) — IMPLEMENTADA, PR #172 abierto (2026-11-23)

- [x] Tabla `babel-asistente-registros` (PK `registroId`, TTL `expiraEn` a 90 días, bajo demanda). Rol IAM: solo `PutItem` sobre esa tabla.
- [x] `lib/registro-asistente.ts`: `enmascararDatosPersonales` (correos, teléfonos, documentos; conserva precios con `$`, años, cantidades y ISBN-13), `sospechaInyeccion` (bandera, nunca bloquea) y `construirRegistro` (sin texto de respuesta, IP ni correo de la cuenta).
- [x] Handler: guarda el registro tras responder, dentro de `try/catch` (un fallo no impide responder) y devuelve `registroId` (o `null`) para que la Fase 7 valore la respuesta.
- [x] 937 pruebas en verde (29 nuevas); `serverless package` y carga del handler desde `asistente.zip`.
- [x] Verificado en `staging` (23/11): una pregunta con correo y celular dejó su ítem con `[correo]` y `[teléfono]`, `expiraEn` a 90 días y sin texto de respuesta. La regla de la cédula quedó solo en pruebas automáticas, porque Gemini devolvió 503 de forma intermitente esa tarde (la misma clave respondía 200 a una llamada mínima: saturación del modelo, no un fallo propio).
- [ ] **Del usuario:** fusionar #172; opcionalmente repetir «Mi cédula es 1020304050…» cuando Gemini responda y avisar para revisar el ítem.

## Tarea 15 — Fase 6, parte 3: fidelidad, resiliencia y revisión de seguridad (`T-0060`) — IMPLEMENTADA (24/11/2026, PR pendiente)

Rama `feature/asistente-resiliencia-seguridad`. Detalle en `asistente-ia/bitacora/08-operacion-segura.md` §7.

- [x] **Reintentos ante Gemini saturado.** Hasta 4 reintentos con espera creciente dentro de un presupuesto de 25 s por petición; el cliente de Gemini no empieza un intento que no alcance a terminar. 503 con cita literaria (`motivo: saturado`) o 502 (`motivo: error-modelo`).
- [x] Validador de fidelidad: quita la frase con un precio, porcentaje, hora, teléfono o dirección que no esté en las fuentes del turno; se cuenta en `datosNoVerificados`.
- [x] Limitación de tasa en API Gateway para la ruta del asistente (2/s, ráfaga 10).
- [x] Casos de seguridad ID05–ID08 en la suite (36/36 y suite completa CUMPLE), ficha de riesgos 1.0 y revisión con `owasp-security-verification`. `meta` deja de salir al cliente. Abierto: aviso de la Ley 1581 (Fase 7).
- [x] Ledger de esfuerzo de Melquíades completado del 20/11 (noche) al 24/11, medido con el adaptador.

## Tarea 16 — Fase 7: chat de Melquíades en el catálogo público (`T-0070`) — 7a fusionada (PR #176); 7b implementada, PR pendiente

Rama `feature/babelbot-chat-catalogo`. Partida en 7a y 7b (`asistente-ia/PLAN.md`).

- [x] **7a** — `ASISTENTE_ACCESO` (`personal`/`publico`) y `POST /api/asistente/valoracion` con Lambda y rol propios (bitácora 08 §8).
- [x] **7b** — `ChatMelquiadesComponent` (solo cliente), aviso «Hablas con una IA» y qué se registra (Ley 1581), tarjetas con datos de Babel, valoración, manejo amable del 429 de API Gateway y del 503 de saturación. Ver `asistente-ia/PLAN.md` Fase 7.

## Tarea 17 — Activar Melquíades en producción para el personal (`T-0070`) — FUSIONADA (PR #179, 24/11/2026)

Rama `feature/babelbot-activar-produccion`. Bitácora 08 §10.

- [x] `asistenteActivo.production: 'true'`, `asistenteAcceso.production: 'personal'` e `indiceProgramado.production: true` (clave y 2.520 sinopsis ya en producción; el bucket del índice estaba vacío).
- [x] Corrección: con acceso `personal` el botón del chat no aparecía (el `GET` solo decía `true` con acceso `publico` y el cliente no enviaba la sesión). `estaDisponibleParaElPersonal` y `Authorization` en `AsistenteService`.
- [x] Tras el despliegue: invocar una vez `indiceAsistenteReconstruir` en producción y verificar el índice en S3 (24/11: 2.541 libros, 2,3 MB, 50 s).
- [x] Los socios prueban el asistente con su sesión y ayudan a decidir el nombre (índice de usos: `asistente-ia/fichas/indice-nombre-babelbot.md`). Decidido el 25/11: **Melquíades** (Tarea 18).
- [x] Aviso (Ley 1581) aprobado y `asistenteAcceso.production: 'publico'`: abierto al público el 02/12/2026 (T-0070b).

## Tarea 18 — El asistente se llama Melquíades (`T-0070`) — FUSIONADA (PR #181, 27/11/2026)

Rama `feature/melquiades-nombre`. Hecho con el índice `asistente-ia/fichas/indice-nombre-babelbot.md` (sección «Decisión»).

- [x] Texto visible del chat: título, saludo, aviso de IA, «está buscando…» y los `aria-label`.
- [x] El botón flotante es el logo de Oliver (`public/logo-melquiades.svg`, copia de `https://letiende.co/assets/logos/logo-melquiades.svg`, 1756×365); su `alt` es el nombre accesible.
- [x] Identificadores con `git mv`: `chat-melquiades/`, `ChatMelquiadesComponent`, `AVISO_MELQUIADES`, `RecomendacionMelquiades`, `RespuestaMelquiades` y los `data-testid`.
- [x] Comentarios del backend, `serverless.yml` y documentación viva. Los registros históricos (CSV, ledger, git) no se reescriben.
- [ ] Verificar en `staging` el botón con el logo (celular y escritorio) y el chat.

## Tarea 19 — Fase 4c, parte 1: compuerta de la suite (`T-0043`) — FUSIONADA (PR #184, 2026-11-27)

Rama `feature/evals-compuerta`. Bitácora 06 §7.

- [x] `server/api/lib/compuerta-evals.ts` (función pura, 24 pruebas): comparabilidad, criterios de salida sin tolerancia y regresión por categoría y del conjunto.
- [x] `ejecutar-evals.mjs` escribe además el resumen en JSON (agregado, sin respuestas); `comparar-evals.mjs` y `npm run evals:comparar` (salida 0 pasa, 1 falla, 2 uso inválido).
- [x] `asistente-ia/evals/linea-base.json`: v5, corrida del 24/11 (52 casos, cumple). Se fija con `--fijar` y una nota.
- [x] Workflow manual `asistente-evals-compuerta.yml`: compara dos archivos en git, sin secretos ni cuota.
- [ ] Tras el despliegue: correr el workflow con `asistente-ia/evals/resumenes/20261124-1020-v5.json` (la línea base contra sí misma debe pasar).

## Tarea 20 — Fase 4c, parte 2: políticas como herramienta o como contexto (`T-0043`) — FUSIONADA (PR #185, 2026-11-28; compuerta verificada después del despliegue)

Rama `feature/evals-politicas-herramienta`. Detalle en `asistente-ia/bitacora/06-evaluacion.md` §8.

- [x] `consultar_politicas` vuelve al código detrás del encabezado del prompt `politicas: herramienta` (por defecto `contexto`; v2 y v3 la llevan, sus instrucciones no cambian). Sin la opción, la herramienta «no existe» para el modelo y producción no cambia.
- [x] 15 preguntas de políticas (`asistente-ia/evals/comparaciones/politicas-herramienta.json`, fuera de la suite para no mover la línea base), ejecutor con `--casos-archivo` y `resumir-politicas.mjs` (acierto, alucinación, omisión, latencia, tokens).
- [x] Corrida con la clave de pago: v3, v4 y v5, 15 casos × 5 repeticiones. v3 (herramienta) 48 % de acierto y omitió la herramienta en el 49 %; v4 96 %; v5 100 %. Se confirma `contexto`.
- [x] El workflow de la compuerta acepta el nombre del resumen sin la ruta.
- [x] Verificación del usuario: fusionado y desplegado; la compuerta con `20261124-1020-v5.json` pasó.

## Tarea 21 — Datos de los autores, parte 1: datos (`T-0051a`) — IMPLEMENTADA, PR abierto (2026-11-28)

Rama `feature/autores-datos`. Plan en `asistente-ia/fichas/datos-de-autores.md`, ADR-019, bitácora `09-datos-de-autores.md`.

- [x] Tabla `babel-autores` (`PAY_PER_REQUEST`, sin GSIs, clave `autorClave`). Ninguna función la lee todavía: el módulo de lectura, su permiso IAM y su `package.patterns` llegan con el primer consumidor (Tarea 22).
- [x] `asistente-ia/conocimiento/regiones.json`: 249 países (ISO alfa-3) en 22 regiones M49, y `historicos` para los que ya no existen.
- [x] `proponer-autores.mjs` (SPARQL por lotes, caché reanudable), `importar-autores.mjs` (simulacro por defecto; lo manual no se pisa) y `reporte-autores.mjs`; lógica pura en `server/api/lib/autores.ts` y `autores-propuesta.ts`, con 61 pruebas.
- [ ] Después de fusionar y desplegar: correr `proponer-autores.mjs` sobre producción, **revisar `revision.csv` (Oliver)**, importar y anotar la cobertura real en la bitácora 09 (procedimiento en §4 de esa bitácora).

## Tarea 22 — Datos de los autores, parte 2: edición (`T-0051b`) — pendiente

- [ ] Bloque «Autor o autora» en Editar, solo para el personal: lo que hay, con el enlace a Wikidata, y la corrección o la carga a mano (`fuente: manual`).

## Tarea 23 — Datos de los autores, parte 3: asistente (`T-0051c`) — pendiente

- [ ] Índice con `autoria` y `regiones` (fuera de la huella, filtrados antes de la similitud), bloque `autor` en `LibroParaModelo`, filtros `genero_autoria` y `region_autor` en `buscar_libros` y validación del servidor.
- [ ] Prompt v7: usar solo el bloque `autor`, nunca deducir del nombre, decir lo que dicen los datos.
- [ ] Casos nuevos en la suite y línea base nueva en un PR aparte; después, v7 contra la compuerta.

## Hotfix — Ficha pública sin datos internos — COMPLETO (PR #153 fusionado; verificado en `staging` y en producción el 2026-11-17)

`GET /api/libros/:bookId` devuelve solo la lista blanca `aLibroPublico`; `GET /api/libros/:bookId/completo` (personal) la reemplaza para Catalogar. Detalle al final de este documento y gotcha en `CLAUDE.md` §7.

## Tarea 1 — Fase 1, parte 2: sinopsis en Catalogar y Editar (`T-0012`) — COMPLETA (fusionada y verificada en `staging`, 2026-11-17)

Rama `feature/asistente-sinopsis-catalogar`. Solo frontend: el backend ya está desplegado (T-0011). Detalle en `asistente-ia/PLAN.md` §3.

- [x] Componente compartido `ConocimientoLibroComponent` (bloque plegable «Datos para el asistente de recomendación (opcional)»: sinopsis, categorías, idioma, páginas; la clasificación por edad se retiró el 02/12/2026, T-0051d) y helpers puros `conocimiento-libro.formulario.ts` (formulario ↔ payload, mismos topes que el backend).
- [x] Catalogar: pre-carga la sugerencia de `GET /api/metadatos/:isbn` solo en campos vacíos (salvo al elegir otro candidato), muestra la fuente, pasa a «escrita a mano» si la persona edita la sinopsis, la envía en `conocimiento` solo al crear un libro nuevo y solo si hay algo escrito; se limpia tras guardar; se deshabilita cuando el flujo es sumar ejemplares a un duplicado.
- [x] Editar: carga el conocimiento con `GET /api/libros/:bookId/conocimiento`; **solo lo envía al guardar si la lectura tuvo éxito** (guardar sin haber leído nunca borra la sinopsis); descarta la respuesta de una edición ya cerrada.
- [x] Un campo inválido (idioma, páginas, sinopsis larga) bloquea el guardado, avisa y abre el bloque plegado. El texto se muestra con interpolación de Angular, nunca como HTML (A03).
- [x] 528 pruebas frontend (antes 485); las dos de Editar que protegen contra el borrado accidental fallan si se quita la condición (verificado). `npm run build -- --configuration=production` limpio.
- [ ] Verificación del usuario en `staging`: escanear un ISBN real y comprobar que el bloque trae sinopsis con su fuente; catalogar el libro; abrirlo en Editar y ver que la sinopsis se conservó; corregirla y guardar.

## Tarea 2 — Fase 1, parte 3: carga retroactiva y reporte de cobertura (`T-0013`) — IMPLEMENTADA, PR abierto (2026-11-17)

Rama `feature/asistente-carga-retroactiva`. Detalle en `asistente-ia/PLAN.md` §3.

- [x] Tres funciones nuevas con el patrón de ADR-012 (`server/api/handlers/carga-conocimiento.ts`): `POST /api/carga-conocimiento` (solo administrador, 202), Lambda interna `cargaConocimientoWorker` (sin ruta HTTP, se auto-invoca) y `GET /api/carga-conocimiento/:cargaId` (progreso y cobertura). Tabla nueva `babel-carga-conocimiento` (`PAY_PER_REQUEST`, sin GSIs), 3 roles de mínimo privilegio (ninguno escribe en `babel-libros`) y `RecursiveLoop: Allow` para el worker.
- [x] Respeta las fuentes: lotes de 9 libros, de a 3 a la vez, con 500 ms de pausa entre rondas. **No pisa nada:** un libro con sinopsis (incluida la escrita a mano) no se toca ni se consulta; solo se llenan campos vacíos; los libros sin ISBN se omiten. Pide los metadatos sin PVP (`resolverMetadatosCompletos(isbn, { conPvp: false })`, ahora exportada).
- [x] Reporte de cobertura (≥ 200 caracteres = sinopsis útil) por idioma y por fuente, solo cifras agregadas (el ítem de progreso nunca lleva texto de sinopsis). Pantalla `/admin/carga-conocimiento` («Datos del asistente» en el inicio del administrador): botón, barra de avance, contadores y las dos tablas.
- [x] 24 pruebas backend nuevas (529 en total) y 10 de frontend (538); la que protege «no pisar una sinopsis existente» falla si se quita la condición (verificado). `build:api`, `serverless print`, `serverless package --stage dev` y la carga real de los 3 paquetes (`require` del handler) verificados; build de producción limpio.
- [ ] Tras el despliegue a `staging`: abrir `/admin/carga-conocimiento` con tu sesión de administrador, iniciar la carga y esperar a que termine; comprobar que las cifras tienen sentido y pasarme el reporte para anotarlo en la bitácora.

- [x] Verificado por el usuario en `staging`: 23 libros, 23 con sinopsis útil, todos con idioma «desconocido» (origen de `T-0014`).

## Tarea 3 — Fase 1, parte 4: idioma de los libros (`T-0014`) — IMPLEMENTADA, PR abierto (2026-11-17)

Rama `feature/asistente-idioma-libros`. Detalle en `asistente-ia/PLAN.md` §3.

- [x] `server/api/lib/idioma.ts`: el idioma se infiere primero del grupo de registro del ISBN (978/979) y, si no es concluyente, de las palabras funcionales de la sinopsis; ante la duda queda vacío. `resolverMetadatosCompletos` lo aplica solo si ninguna fuente trajo idioma (Catalogar y Editar lo reciben como sugerencia editable).
- [x] La carga retroactiva completa el idioma de los libros que ya tenían sinopsis, sin consultar fuentes y sin cambiar un idioma existente. Módulo agregado al `package.patterns` de las 7 funciones que cargan `metadatos.js`; verificado desempaquetando los zips de `serverless package`.
- [x] 27 pruebas backend nuevas (556 en total).
- [ ] Tras el despliegue a `staging`: pulsar «Iniciar carga» otra vez en `/admin/carga-conocimiento` y comprobar que la tabla por idioma ya no dice «desconocido».

- [x] Verificado por el usuario en `staging` (libros nuevos en inglés y portugués reconocidos; la carga completó los idiomas de los demás). PR #156 fusionado y desplegado.

## Tarea 4 — Fase 2, parte 1: cliente de Gemini (`T-0021`) — IMPLEMENTADA, PR abierto (2026-11-17)

Rama `feature/asistente-cliente-gemini`. Detalle en `asistente-ia/PLAN.md` §3 y `asistente-ia/bitacora/02-cliente-gemini.md`.

- [x] Contrato de Gemini verificado con la API real (workflow `asistente-verificar-gemini.yml`, solo textos sintéticos).
- [x] `ProveedorLlm` + `ProveedorGemini` (embeddings de 768 dimensiones, `generateContent` con salida JSON, reintentos acotados); 31 pruebas nuevas (570 en total).
- [x] Fusionado (PR #157) y desplegado.

## Tarea 5 — Fase 2, parte 2: índice de embeddings (`T-0022`) — IMPLEMENTADA, PR abierto (2026-11-17)

Rama `feature/asistente-indice-embeddings`. Detalle en `asistente-ia/PLAN.md` §3 y `asistente-ia/bitacora/03-indice-embeddings.md`.

- [x] Módulo `indice-vectorial` (texto, huella, cuantización, formato binario, búsqueda con filtro), Lambda `indiceAsistenteReconstruir` (incremental, reanudable), bucket S3 privado, rol de solo lectura sobre tablas, regla de 6 horas (apagada en producción). 31 pruebas nuevas (601).
- [x] `GEMINI_API_KEY` agregado al despliegue de ambos entornos (vacío si el secreto no existe). `@aws-sdk/client-s3` agregado a las dependencias.
- [x] Verificado en `staging`: 25 de 25 libros indexados (1,7 s, 6.096 tokens); la segunda corrida no pidió nada ni escribió; archivo de 22.676 bytes en el bucket privado.
- [x] Fusionado (PR #158) y desplegado; verificado en `staging` (25 de 25 libros indexados).

## Tarea 6 — Fase 2, parte 3: generación con la Interactions API (`T-0024`) — FUSIONADA (2026-11-17)

Rama `feature/asistente-interactions-api`. Decidido por el usuario tras actualizar las skills de Gemini. Detalle en `asistente-ia/bitacora/02-cliente-gemini.md`.

- [x] `ProveedorGemini.generarJson` usa `POST /v1/interactions` (sin estado, salida JSON con esquema, `thinking_level` configurable). 604 pruebas backend.
- [x] Contrato verificado con la clave real (versión y cabecera, multi-turno, truncado, niveles de pensamiento) y la clase real ejercitada de punta a punta en el workflow de verificación (12 comprobaciones).
- [x] Fusionado (PR #159) y desplegado.

## Tarea 7 — Fase 2, parte 4: Lambda `asistente`, prompt v1 y validador (`T-0023`) — FUSIONADA y VERIFICADA (2026-11-18)

Rama `feature/asistente-endpoint-chat`. Detalle en `asistente-ia/PLAN.md` §3 y `asistente-ia/bitacora/04-asistente-minimo.md`.

- [x] `POST /api/asistente`: solo personal (vendedor/administrador) y con interruptor `ASISTENTE_ACTIVO` (encendido en `staging`, apagado en producción). Búsqueda híbrida, salida con esquema, validador de `bookId`, prompt v1 versionado. 691 pruebas backend.
- [x] Verificado por el usuario en `staging` con su sesión (PR #160): recomendaciones reales, filtros de idioma y precio correctos. Producción verificada con el interruptor apagado (`503`).
- [ ] Pendientes para encender el asistente en producción (no en este PR): secreto `GEMINI_API_KEY` del entorno `production` (prepago, proyecto de AI Studio propio de Babel), correr la carga de conocimiento en producción, encender `custom.indiceProgramado.production` y `custom.asistenteActivo.production`.

## Tarea 8 — Fase 3: herramientas del asistente (`T-0030`) — FUSIONADA (PR #161, 2026-11-18)

Rama `feature/asistente-herramientas`. Detalle en `asistente-ia/PLAN.md` §3 y `asistente-ia/bitacora/05-herramientas.md`.

- [x] Contrato del llamado de herramientas verificado contra la API real; `ProveedorLlm`/`ProveedorGemini` con herramientas; módulo `herramientas-asistente`; bucle acotado en `responder`; prompt v2 con `herramientas: true`. 752 pruebas backend.
- [x] **Tuyo (Oliver):** `asistente-ia/conocimiento/politicas-libreria.md` completado (18/11/2026).
- [x] Verificación en `staging` con tu sesión (prompt v2): 3 fallos hallados (día de «mañana» inventado, no buscó con filtros, no consultó precio/ubicación) + voseo.
- [x] Corrección en el mismo PR: fecha y hora de Bogotá calculadas en el servidor (`FECHA_Y_HORA_ACTUAL`) y prompt v3. 759 pruebas backend.
- [x] Segunda prueba (v3): 3 de 4 bien; un horario inventado y un 502. Corregido con v4: políticas siempre en el contexto (herramienta `consultar_politicas` eliminada), un reintento de la respuesta final, error con nombre y motivo en el registro. 761 pruebas backend; prueba del prompt contra el modelo real en el workflow de Gemini.
- [x] v4 verificada en `staging` por Oliver (varias pruebas, incluidas de políticas) y en el CI contra el modelo real. Políticas: tema «Parqueadero» agregado.
- [x] El CI halló que, ante un tema ausente de las políticas (wifi), el modelo respondió «no contamos con wifi» (1 de 3): prompt **v5** (la ausencia en las políticas no se afirma como inexistencia). Prueba del prompt contra el modelo real: 15 de 15.
- [x] PR #161 fusionado por Oliver y desplegado a producción (19/11/2026); el interruptor del asistente sigue apagado allí.
- [x] Anotado en `asistente-ia/PLAN.md`: comparación herramienta/contexto para las políticas (Fase 4) y validador de fidelidad de datos (Fase 6).

**Hallazgo de seguridad previo, detectado de paso (2026-11-16) — CORREGIDO en el hotfix `fix/ficha-publica-sin-datos-internos` (2026-11-17, ver abajo):** `GET /api/libros/:bookId` (ficha pública, sin autenticación) devuelve el ítem completo de `babel-libros`: además de lo que ve el visitante, expone `costo`, `utilidadCatalogo`, `porcentajeDescuentoEditorial` y `creadoPor` (correo de quien catalogó). Verificado contra `staging` con una consulta real. Es un caso de A01/A02 de `CLAUDE.md` §5 que ya existía; no tiene relación con el asistente, pero el asistente no puede heredarlo (sus herramientas usarán una lista blanca de campos, ADR-014). Pendiente de decisión del usuario: hotfix aparte (`fix/ficha-publica-sin-datos-internos`) que devuelva solo campos públicos, con una prueba que falle si reaparece alguno.

## Tarea 9 — Fase 4a: base de la suite sin LLM (`T-0041`) — FUSIONADA (PR #165, 2026-11-19)

Detalle en `asistente-ia/PLAN.md` (Fase 4). Una rama y un PR; no se abre hasta que termine el despliegue anterior.

- [x] Carga de sinopsis en producción corrida por Oliver (19/11/2026): 2.541 libros, 2.201 con sinopsis útil.
- [x] Límites del nivel gratuito: la documentación no los publica; **tuyo:** leer en AI Studio RPM, TPM y RPD de `gemini-3.5-flash-lite` y `gemini-embedding-2`.
- [x] Copia congelada de producción fuera de git (solo lectura, paginada, lista blanca de campos).
- [x] **Tuyo (Oliver):** `GEMINI_API_KEY` de `staging` y de `production` (de pago) en `.env` (ignorado por git). Índice local completo (2.541 libros) con la de pago.
- [x] Formato de caso, 46 casos, puntuador determinista con Vitest, Recall@k, `--dry-run` y nueva puntuación sin API.
- [x] Archivo de candidatos (22 preguntas, 351 candidatos) validado por Oliver el 20/11/2026, más un complemento de 23 libros: 216 aceptables.
- [x] Bitácora 06 (evaluación, primera parte) y cifras de cobertura de producción en la bitácora 01.

## Tarea 10 — Fase 4b: ejecutor y línea base (`T-0042`) — IMPLEMENTADA, PR abierto (2026-11-20)

- [x] Ejecutor sobre `responder()` en el mismo proceso, con la copia congelada, control de cuota y `--limit`.
- [x] Recuperador con la validación completa: Recall@8 0,59, Recall@40 0,78, Hit@8 0,95.
- [x] Corrida de v4 y v5 (3 repeticiones, 276 ejecuciones, 0 errores); tabla en la bitácora 06.
- [x] Criterios manuales: v5 **no cumple** (restricciones 86 %; los demás en 0); v4, 90 %. Entra la Fase 5 antes de la Fase 6.

## Tarea 11 — Casa del Libro como fuente de portadas (fuera del asistente) — FUSIONADA (#167, 2026-11-20)

Decidido por Oliver el 20/11/2026, después de evaluar el sitio (Planeta de Libros se descartó: su `robots.txt` prohíbe el buscador).

- [x] Adaptador `www.casadellibro.com.co` en `server/api/services/scraping.ts`, **solo portada**: URL derivada del ISBN (`imagessl{último dígito}.casadellibro.com/a/l/t5/{últimos 2}/{isbn}.jpg`), comprobada con una petición que debe dar 200 (404 = sin portada). Sin fichas ni búsqueda: el `robots.txt` del sitio prohíbe la búsqueda, y las fichas no hacen falta para la portada.
- [x] Toda petición por `fetchSeguro` (guardia SSRF, ADR-011); pruebas con respuestas simuladas. Es un solo `HEAD` por libro y exige `content-type` de imagen; un ISBN-10 se convierte a ISBN-13 antes de armar la ruta. Verificado contra el CDN real: portada existente → 200 `image/jpeg`; ISBN sin portada → 404 HTML. El `robots.txt` del CDN de imágenes no prohíbe esas rutas. 6 pruebas nuevas (801 en verde).
- [ ] Fila en `babel-sitios-scraping` de `staging` y `production`: `info` activo, `pvp` apagado y la prioridad más baja (la última fuente). **Pendiente de Oliver desde `/admin/sitios`**: el agente no tiene permiso de escritura en DynamoDB. Valores: dominio `www.casadellibro.com.co`, nombre `Casa del Libro`, URL `https://www.casadellibro.com.co`, prioridad `7` (hoy las dos tablas usan 1 a 6), sin palabras clave inválidas. Si la fila llega antes que el código, el sitio se registra y se omite sin error (ADR-010).
- [ ] Tras el despliegue a `staging`: catalogar o validar un libro sin portada en los demás sitios y comprobar que trae la de Casa del Libro.

## Tarea 12 — Fase 5: corrección guiada por la suite (`T-0050`) — IMPLEMENTADA Y CERRADA, PR #168 abierto (2026-11-20)

- [x] Guarda contra «anuncia y no actúa» (R01: «Permíteme revisar…» sin recomendar ni buscar), ampliada a «no hay» sin haber buscado.
- [x] Precio antes del top-40: el precio vive en el índice (R07: Recall@8 de 0 a 1).
- [x] Casos redefinidos: libros cercanos con aviso honesto en «sin respuesta»; S06 → A16; bilingües válidos en R03 si el motivo lo dice.
- [x] v6 medida y no adoptada; corridas contra la línea base: v5 cumple (95 % en la principal). Bitácora 07.
- [x] Oliver validó el complemento (16 aceptables nuevos) y decidió R03 (*Caldo de ojo* cuenta como inglés). Recalificado sin API: v5 cumple con 21/21 = 100 %.
- [ ] Tras el despliegue a `staging`: la próxima reconstrucción del índice (cada 6 h) agrega el precio a todas las entradas sin pedir embeddings; una pregunta como «una novela por menos de $30.000» debe recomendar libros de ese precio.

## Tarea 13 — Fase 6, parte 1: control de gasto y de tasa (`T-0060`) — COMPLETA (PR #171 fusionado; verificado en `staging` y desplegado en producción el 2026-11-21)

Preparada antes de lo previsto (sábado 21/11, a pedido del usuario). La Fase 6 se parte en tres PRs: **(1) este: control**, (2) registros con enmascarado de datos personales, (3) validador de fidelidad, límite en API Gateway, casos de seguridad y revisión OWASP.

- [x] Tabla `babel-asistente-control` (PK `clave`, TTL `expiraEn`): interruptor, gasto del día, mensajes por visitante y sal diaria. Rol IAM: solo `GetItem`/`PutItem`/`UpdateItem` sobre esa tabla.
- [x] `lib/control-asistente.ts`: tarifa verificada de Gemini, costo estimado por respuesta, tope diario en USD (1 en `staging`, 3 en producción) y 30 mensajes por visitante y día. El visitante es un hash de la IP con una sal aleatoria del día: la IP no se guarda y no se cruza entre días.
- [x] Handler: 503 con el interruptor apagado o el tope del día alcanzado, 429 con el tope del visitante; si la tabla falla, 503 (sin poder verificar el tope no se gasta). El costo estimado queda en el registro de la Lambda y no sale al cliente.
- [x] 908 pruebas de backend en verde (40 nuevas); `serverless package` y carga del handler desde `asistente.zip`.
- [x] Verificado en `staging` con dos preguntas reales: se crearon `gasto#` (9.485 µUSD), `visitante#` (`mensajes` = 2) y `sal#`, con TTL a 3 días. El 429 y el 503 por tope o interruptor quedan cubiertos solo por pruebas automáticas.
- [x] **Del usuario:** topes confirmados el 21/11/2026 (1 y 3 USD al día; 30 mensajes por visitante). El esfuerzo de la API de Gemini no va en `tracking-detail.csv` ni en `metrics/`: tendrá un tracker aparte del asistente (por discutir).

## Hotfix — Ficha pública sin datos internos (2026-11-17) — detalle

Rama `fix/ficha-publica-sin-datos-internos`. Fuera del roadmap del asistente: decidido por el usuario ("antes de continuar con la siguiente tarea").

- [x] `handlerDetalle` devuelve solo la lista blanca `aLibroPublico` (+ `ubicacion` y `ejemplares`); ya no `{ ...libro }`. Verificado contra `staging` que los demás endpoints públicos (`GET /api/libros`) no filtraban nada y que `indice`, `inventario` y `exportar` exigen sesión (401).
- [x] Endpoint nuevo `GET /api/libros/:bookId/completo` (vendedor/administrador, función `libroCompleto`, solo lectura): Catalogar lo necesita al sumar ejemplares (lee `porcentajeDescuentoEditorial` y `ubicacionId` del libro existente). `LibrosService.obtenerLibroCompleto` lo llama con el ID Token.
- [x] Pruebas: la de lista blanca falla si reaparece cualquier campo interno (verificado quitando el arreglo: falla); 6 del endpoint nuevo; 3 del servicio. 505 pruebas backend y 484 frontend en verde; `npm run build` de producción, `serverless print` y `serverless package --stage dev` limpios.
- [ ] Tras el despliegue a `staging`: `curl` a `GET /api/libros/<bookId>` solo debe traer las claves públicas; en Catalogar, escanear un libro ya catalogado y usar "Es el mismo libro: sumar ejemplares" debe seguir funcionando.
- [ ] Quien tenga una ficha abierta de antes del despliegue puede ver un error al sumar ejemplares hasta recargar la página (la función nueva no existía).

