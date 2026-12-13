# Guía para la librería: Melquíades en una página

Para el librero de Le Tiende. No hace falta saber de tecnología.

## Qué es y qué hace

Melquíades es el asistente del catálogo público. El visitante escribe lo que busca («un libro para mi hijo de 14 años que ama el manga») y recibe de 3 a 5 libros **que están en el estante**, con precio y ubicación. Si no hay nada adecuado, dice «no tengo nada así».

## Qué no hace

- No vende, no reserva ni cambia el inventario: solo lee.
- No inventa libros: un revisor automático descarta cualquiera que no exista o esté agotado antes de mostrarlo.
- No afirma nada sobre un autor del que no tiene dato (género, región, país).
- No guarda nombres ni datos personales de quien escribe.
- Puede equivocarse de criterio: recomendar algo que no encaja del todo con lo pedido. En la revisión de 46 respuestas, 3 fallaron así y ninguna inventó un libro.

## Cómo apagarlo (cualquier momento, sin avisar)

1. Entra a Babel con tu cuenta y ve a `/admin/melquiades` (necesita rol de administrador; si no lo tienes, pídeselo al responsable técnico).
2. En el panel, pulsa **Apagar Melquíades** y confirma. Deja de responder a todos los visitantes de inmediato.
3. Para volver, pulsa **Encender Melquíades**.

Apágalo sin dudar si recomienda algo ofensivo, muestra datos personales de alguien o se comporta de forma rara. Es reversible y no borra nada.

## Si recomienda algo mal

1. Anota la pregunta y el libro recomendado (una captura sirve).
2. Si lo ves en el chat, marca el pulgar hacia abajo.
3. Avisa al responsable técnico. Si el error es grave, apaga primero y avisa después.

No hace falta corregir al cliente: dile que el asistente es una ayuda y que tú puedes recomendarle con gusto.

## A quién escalar

El responsable de cualquier problema técnico con Melquíades, Babel o el sitio web de Le Tiende es **Oliver Castelblanco**. El medio de contacto lo conoce el librero y no se escribe aquí porque este repositorio es público.

## Revisión mensual (20 a 30 minutos)

1. En `/admin/melquiades`, mira el panel: cuántas respuestas hubo, cuántos pulgares hacia abajo y cuánto se gastó. Los topes son 30 mensajes por visitante al día y US$3 de gasto diario del asistente.
2. En la pestaña **Revisión**, califica las respuestas pendientes como **bien**, **mal recomendado** o **inventado**. Cada calificación ayuda a decidir si hay que ajustar el asistente.
3. Pasa al responsable técnico cualquier «inventado» y cualquier patrón que se repita.
