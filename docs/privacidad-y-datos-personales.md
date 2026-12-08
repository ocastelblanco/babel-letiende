# Privacidad y datos personales

Inventario de los datos personales que trata Babel, para cumplir con la Ley 1581 de 2012 (protección de datos personales en Colombia). Responde al chequeo BASE-24 de la verificación OWASP del 07/12/2026.

> Este documento describe lo que hace el sistema. No es asesoría jurídica: las decisiones legales (responsable del tratamiento, política de privacidad completa, registro ante la SIC si aplica) las toma Le Tiende.

## 1. Qué datos personales hay y dónde

| Dato | Quién | Dónde vive | Para qué | Retención |
|---|---|---|---|---|
| Correo, nombre, foto (URL) y fecha de alta | Personal con acceso (vendedores y administración) | `babel-usuarios`; la identidad también vive en Firebase Authentication (proyecto compartido con Comandante) | Autenticar y asignar rol | Mientras la persona tenga acceso |
| Correo de quien catalogó cada libro (`creadoPor`) | Personal | `babel-libros` | Saber quién registró el libro | Mientras exista el libro |
| Correo de quien vendió (`vendidoPor`) | Personal | `babel-ventas`; sale en el reporte de ventas (xlsx) | Reportes por vendedor | Indefinida: la venta es historial contable |
| Correo de quien inició una validación o cambió el interruptor | Administración | `babel-validaciones-libros`, eventos del interruptor en `babel-asistente-control` | Trazabilidad de operaciones | Los eventos del interruptor caducan al año; las validaciones, sin caducidad |
| Correo de quien revisó una respuesta (`revisadoPor`) | Administración | `babel-asistente-revisiones` | Trazabilidad de la revisión manual | Indefinida |
| Consulta del visitante a Melquíades | Público | `babel-asistente-registros`, enmascarada (correos, teléfonos y documentos se reemplazan) y recortada a 500 caracteres | Medir calidad y costo | 90 días, caduca sola (TTL) |
| Hash del visitante | Público | `babel-asistente-registros` y contadores de `babel-asistente-control` | Limitar abuso y permitir valorar una respuesta | 90 días el registro; los contadores y la sal caducan a los 3 días |

La tabla del asistente no guarda la IP en claro ni el texto de la respuesta. Los registros de acceso de API Gateway (`/aws/http-api/babel-letiende-<stage>`, **90 días**) sí guardan, por petición, el momento, la **IP**, la ruta con su plantilla (nunca el correo de la URL real), el código de estado y la latencia; no guardan cabeceras ni cuerpo. Se conserva la IP solo para investigar abusos y, si hace falta, bloquear el origen. Como las IP colombianas son dinámicas y compartidas, un bloqueo de una IP de Colombia debe ser **temporal** (horas o pocos días) y apoyarse en el volumen de peticiones: una IP bloqueada para siempre acabaría castigando a otras personas. En cambio, un bloqueo **permanente** sí es razonable cuando el origen está fuera de Colombia y de los países donde la librería tiene público (por ejemplo, tráfico de China o Corea del Norte): ahí no hay lectores legítimos que perjudicar, y conviene bloquear por país, no IP por IP. El hash del visitante usa una sal que cambia cada día, así que no sirve para seguirlo de un día a otro. Babel no guarda datos de los compradores.

El catálogo público no trata datos personales.

## 2. Con quién se comparte

| Tercero | Qué recibe | Condición |
|---|---|---|
| Google (Firebase Authentication) | Cuenta de Google del personal al iniciar sesión | Proyecto compartido con Comandante; deshabilitar a una persona de Le Tiende se hace en la consola de Firebase |
| Google (Gemini API, plan de pago) | El mensaje del visitante y el contexto del catálogo | Se envía con `store: false`; el plan gratuito no se usa porque Google puede usar ese contenido para mejorar sus productos (ADR-015) |
| Amazon Web Services | Todo lo anterior, como infraestructura | Región `us-east-1` (Estados Unidos): hay transferencia internacional de datos |
| Google Books y sitios de la lista `babel-sitios-scraping` | Solo ISBN, título y autor de libros; ningún dato de personas | No aplica |

## 3. Aviso a los visitantes

El chat de Melquíades muestra un aviso (`AVISO_MELQUIADES` en `chat-melquiades.component.ts`) que informa el proveedor (Gemini), que se guarda la IP y la consulta enmascarada 90 días, y que no se guarda el nombre. Texto reescrito el 08/12/2026 (antes decía que no se guardaba la IP) y aprobado por Le Tiende ese mismo día. Si cambia el tratamiento, hay que actualizar el aviso.

## 4. Cómo atender a una persona

- **Personal que sale de Le Tiende:** el administrador elimina su fila en `babel-usuarios` (pierde acceso a Babel) y deshabilita su cuenta en Firebase si debe perder el acceso a toda la organización. Los correos que quedan en libros y ventas son historial y se conservan.
- **Visitante que pide borrar su consulta:** la tabla del asistente no guarda IP ni correo, así que no se busca por persona. La IP de los registros de acceso tampoco sirve para identificar a alguien: en Colombia casi todas son dinámicas y compartidas (ETB, Claro, Tigo, redes celulares), así que la IP de hoy puede ser de otra persona mañana o de varias a la vez. Por eso no se usa para ubicar a una persona ni para atender solicitudes individuales. Todo caduca solo a los 90 días. Si da el texto exacto de su consulta y la fecha, un administrador puede localizar y borrar ese registro.
- **Fuga o acceso indebido:** se rotan las credenciales afectadas (`FIREBASE_SERVICE_ACCOUNT_BABEL`, llaves de AWS) y se avisa a Le Tiende.

## 5. Pendientes que decide Le Tiende

- Definir quién es el responsable del tratamiento y el canal para peticiones de las personas.
- Decidir si los correos de `creadoPor`, `vendidoPor`, `iniciadoPor` y `revisadoPor` se conservan indefinidamente o se anonimizan al salir una persona.
- Redactar la política de tratamiento de datos de todo el sistema (el aviso actual cubre solo a los visitantes de Melquíades) y evaluar el registro ante la Superintendencia de Industria y Comercio.
- Informar a los trabajadores, por escrito, qué datos suyos trata Babel.

Se revisa cada vez que se agregue un dato personal nuevo o un tercero nuevo.
