# Plan — Pestaña "Reubicar" (Reubicación masiva) en Catalogar

**Fecha:** 12/12/2026 · **Estado:** implementada en el PR `feature/reubicacion-masiva` (solo frontend), pendiente de probar en `staging`.

## 1. Pedido del usuario

Una cuarta pestaña de `/catalogar` para reubicar libros ya catalogados a una ubicación destino capturando su ISBN, con pistola lectora (computador) o con la cámara (celular), alternando ambos métodos. Tres paneles: **1. Ubicación destino** (Espacio › Mueble › Ubicación), **2. Captura de ISBN** (subpestañas **Cámara**, por defecto, y **Pistola de captura**) y **3. Libros a reubicar** (portada, título, autor, ISBN y botón «Reubicar libros», visible solo con la lista no vacía). El destino no se puede cambiar mientras haya libros en la lista.

## 2. Decisiones

| # | Tema | Decisión |
|---|---|---|
| 1 | ISBN con varios registros (uno por ubicación) | Pop-up para elegir cuál mover, con su ubicación y ejemplares disponibles |
| 2 | Varios ejemplares en un registro | Se mueve el registro completo (igual que Trasladar); sin backend nuevo |
| 3 | Pestaña | Cuatro pestañas; etiqueta «Reubicar», título de la página «Reubicación masiva - Le Tiende» (mismo formato que las demás pestañas) |
| 4 | Libro ya en la lista / ya en el destino | Toast breve, no se agrega |
| 5 | Libro no encontrado | Toast «🚫 Libro no encontrado» (en vez del pop-up de la primera versión: todos los avisos son toasts) |
| 6 | Captura con cámara | Cámara continua; cada libro agregado muestra el toast «✅ Libro capturado correctamente». Con pistola no hay toast de éxito: la lista ya lo muestra |

Decididas sin preguntar (el usuario aprobó el plan): botón ✕ para quitar un libro de la lista; los agotados se pueden agregar; la lista no se guarda al recargar; los libros sin ISBN no se pueden reubicar aquí (usar Trasladar).

## 3. Diseño

- **Sin backend nuevo:** mover reutiliza `POST /api/libros/trasladar` (rol, destino válido y fusión por ISBN en el servidor, CLAUDE.md A01). No cambian `serverless.yml` ni IAM.
- **Búsqueda en memoria:** el ISBN se normaliza (sin guiones ni espacios) y se busca en `LibrosService.inventario`, sin llamadas por escaneo.
- **`EscanerCodigoBarrasComponent`:** nuevo `input continuo` (por defecto `false`, Catalogar y el catálogo público no cambian). En continuo la cámara no se detiene y el mismo código se ignora 2,5 s; el video pasa de 2:1 a 3:1.
- **Pistola:** el campo «ISBN» toma el foco al abrir la subpestaña y al cerrarse el pop-up; se procesa al llegar a 13 dígitos o con Enter; después se vacía sin perder el foco.
- **Reubicar:** los fallidos (p. ej. una venta concurrente) se quedan en la lista para reintentar; el resto se limpia y se recarga el inventario.
- **Toast:** señal local del componente (`role="status"`, texto plano, se borra a los 2,5 s); no existía un servicio de toasts en el proyecto.

## 4. Verificación

Pruebas nuevas del escáner continuo (sin detener, anti-repetición, 3:1), de la pestaña/título y de `ReubicacionMasivaComponent` (cámara, pistola, toasts, repetidos, pop-up de varios registros, bloqueo del destino, reubicar y fallidos). Pendiente: probarlo en `staging` con cámara en celular y con pistola.
