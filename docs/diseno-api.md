# Diseño de la API y permisos

Borrador de la semana 1. Base: `db/schema.sql`. Todas las rutas empiezan con `/api`.

## Rutas

| Método | Ruta | Quién puede | Qué hace |
|---|---|---|---|
| POST | `/api/auth/login` | cualquiera | Recibe usuario y clave; devuelve token que vence |
| POST | `/api/auth/logout` | sesión iniciada | Cierra la sesión |
| GET | `/api/auth/yo` | sesión iniciada | Devuelve usuario, nombre y rol del token |
| GET | `/api/novedades` | público | Lista (más nuevas primero) |
| POST | `/api/novedades` | direccion | Crea |
| PUT | `/api/novedades/:id` | direccion | Edita |
| DELETE | `/api/novedades/:id` | direccion | Elimina |
| GET | `/api/mesas` | público | Lista (por fecha y hora) |
| POST | `/api/mesas` | direccion, preceptoria | Crea |
| PUT | `/api/mesas/:id` | direccion, preceptoria | Edita |
| DELETE | `/api/mesas/:id` | direccion, preceptoria | Elimina |
| GET | `/api/documentos` | público | Lista |
| POST | `/api/documentos` | direccion | Crea (con link) |
| PUT | `/api/documentos/:id` | direccion | Edita |
| DELETE | `/api/documentos/:id` | direccion | Elimina |
| GET | `/api/usuarios` | direccion | Lista usuarios |
| POST | `/api/usuarios` | direccion | Crea usuario |
| PUT | `/api/usuarios/:id` | direccion | Edita nombre, rol o clave |
| PATCH | `/api/usuarios/:id/activo` | direccion | Activa o desactiva |

## Permisos por rol

| Acción | Dirección | Preceptoría | Lector / sin sesión |
|---|---|---|---|
| Ver novedades, mesas y documentos | sí | sí | sí |
| Gestionar novedades | sí | no | no |
| Gestionar mesas de examen | sí | sí | no |
| Gestionar documentos | sí | no | no |
| Gestionar usuarios | sí | no | no |

Los permisos se validan en el backend (middleware de rol), no solo ocultando botones en la página.

## Decisiones de diseño

- **Tres roles** (`direccion`, `preceptoria`, `lector`), como pide el PDF. Reemplazan a `administrador` y `lector` del sitio actual.
- **Desactivar, no borrar** usuarios (objetivo 4). Un usuario desactivado no puede iniciar sesión.
- **`creado_por`** guarda quién publicó cada cosa; si se borra el usuario, queda en `NULL`.
- **Documentos solo como link** (Drive, boletín oficial, etc.). No se suben archivos.
- **Los valores permitidos** (categorías, tipos, cursos, turnos) están fijados con `CHECK` en la base, tal como los ofrecen hoy los formularios.
- Sin tabla de sesiones: el token (JWT) lleva su vencimiento. Si más adelante se necesita cerrar sesiones del lado del servidor, se agrega.
