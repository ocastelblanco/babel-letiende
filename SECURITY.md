# Política de seguridad

Babel es la aplicación de catalogación e inventario de la librería del centro cultural Le Tiende. Este repositorio es público.

## Cómo reportar una vulnerabilidad

Usa el reporte privado de GitHub: pestaña **Security** → **Report a vulnerability**. No abras un issue público ni publiques detalles hasta que esté corregida.

Incluye qué encontraste, cómo reproducirlo y qué impacto crees que tiene. No accedas a datos de otras personas ni modifiques información real al probar.

## Plazos

| Qué | Plazo |
|---|---|
| Acuse de recibo del reporte | 5 días hábiles |
| Corrección de una vulnerabilidad crítica o alta | 7 días |
| Corrección de una vulnerabilidad media | 30 días |
| Corrección de una vulnerabilidad baja | 90 días |

## Dependencias vulnerables

Las dependencias de npm se instalan siempre con `package-lock.json`. Cuando `npm audit` o GitHub reportan una vulnerabilidad de severidad crítica o alta en una dependencia que llega a producción, se actualiza en un máximo de 7 días; de severidad media, en 30 días; baja, en 90 días. Si no existe versión corregida, se documenta el riesgo en `docs/MEMORY.md` y se revisa cada 30 días.

## Qué cubre

La aplicación desplegada en `babel.letiende.co` y el código de este repositorio. No cubre Comandante ni otros servicios de Le Tiende, aunque compartan el proyecto Firebase de autenticación.
