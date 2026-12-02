# Clasificación por edad: campo eliminado (02/12/2026)

**Estado:** decidido. El campo «Clasificación por edad» y el filtro `excluir_contenido_adulto` se eliminaron el 02/12/2026 (T-0051d, ADR-020). La clasificación por rango de edad queda **al final del backlog**.

## Qué había

- Un campo con dos valores, `NOT_MATURE` («Para todo público») y `MATURE` («Para adultos»), en el bloque plegable «Datos para el asistente de recomendación» de Catalogar y Editar. Se llenaba solo desde `maturityRating` de Google Books, vía `api.letiende.co`.
- Un único uso: el filtro `excluir_contenido_adulto` de `buscar_libros`, que descartaba los libros `MATURE` antes de comparar similitud.
- **Ningún libro tenía valor:** 0 de 2.519. El filtro no excluía nada, y el asistente podía dar a entender que había filtrado cuando no era así.

## Por qué se eliminó

- Casi no hay libros exclusivamente para adultos en el inventario (un par de libros eróticos) y no hay cómics ni novelas gráficas con contenido explícito. El riesgo que el filtro decía cubrir es muy pequeño.
- Mantenerlo costaba más de lo que daba: un campo vacío en la interfaz, una promesa falsa en el prompt y 27 archivos de código y pruebas que lo cargaban.
- Alimentarlo a mano sumaba trabajo de catalogación justo antes de la jornada navideña.

## Qué cambió (T-0051d)

- Se quitaron el campo del formulario (Catalogar y Editar), el campo `clasificacionEdad` del modelo, de la validación y de la tabla de conocimiento, y la lectura de `maturityRating`.
- Se quitó el filtro del índice, de las herramientas y del servidor (`excluirContenidoAdulto`).
- Prompt **v8** = v7 sin la mención del filtro (`prompts/CHANGELOG.md`). Las versiones v3 a v7 conservan el texto original; no se editan.
- No se perdió ningún dato: el campo estaba vacío. Las filas de DynamoDB que lo traían (`null`) no necesitan migración; el índice lo deja de escribir en la próxima reconstrucción.

## Lo que se averiguó para el rango de edad (02/12/2026)

Antes de decidir se midió si una clasificación por rango de edad era viable con las fuentes que ya consultamos. Se dejan las cifras por si se retoma:

| Fuente | Qué trae | Resultado |
|---|---|---|
| Casa del Libro | La ficha técnica sí tiene «Edad recomendada» (por ejemplo «3 a 4 años») y el breadcrumb «Infantil 3 a 4 años». | **No sirve de forma masiva:** la ficha solo se abre con un id interno; `/libro-x/<isbn>` responde «Página no encontrada» y su buscador está prohibido por `robots.txt`. En 41 ISBN probados no se resolvió ninguno. |
| Librería Lerner | Campo `Edades` (`4 A 6 AÑOS`, `7 A 9 AÑOS`, `10 A 13 AÑOS`, `17 AÑOS EN ADELANTE`, `VARIOS`) y categorías «LITERATURA INFANTIL» y «PREJUVENIL Y JUVENIL». | Resolvió 107 de 126 ISBN (85 %). Solo ~11 % de los resueltos trae una edad concreta (casi todos infantiles); ~20 % cae en una categoría infantil o juvenil. Muestra pequeña. |
| Librería Nacional | Categorías genéricas. | Resolvió 4 de 25. |
| Librería de la U | Categorías genéricas («Temas Varios»). | Sin dato de edad. |
| Google Books vía `api.letiende.co` | `categories` y `maturityRating`. | `categorias` también está vacía en los 2.519 libros; no se investigó por qué. |
| Buscalibre, Tornamesa, Casa Tomada | — | No se verificaron. |

Una tercera vía, clasificar con Gemini a partir de título y sinopsis, se descartó por decisión de Oliver: no confía en que un modelo deduzca el público del libro, y la revisión humana sumaría trabajo.

## Cuando se retome (final del backlog)

Idea de Oliver: tomar el rango de edad **directamente de la información de las editoriales**, no de librerías ni de un modelo. Condiciones para que valga la pena:

- Una fuente que dé el dato por ISBN o por catálogo de editorial, y que se pueda consultar sin violar su `robots.txt`.
- Que no agregue trabajo manual a la catalogación.
- Un campo nuevo (`publico`, `edadMin`, `edadMax`, con su fuente), no el viejo: el nombre «clasificación por edad» mezclaba «para adultos» con «rango de lectura».
- Un filtro nuevo en `buscar_libros`, con casos nuevos en la suite y su compuerta (prompt v9 o posterior).
