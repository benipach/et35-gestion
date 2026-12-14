# Diseño de la API y permisos

Borrador de la semana 1. Base: `db/schema.sql`. Todas las rutas empiezan con `/api`.

## Rutas

| Método | Ruta | Quién puede | Qué hace |
|---|---|---|---|
| POST | `/api/auth/login` | cualquiera | Recibe usuario y clave; devuelve token que vence |
| POST | `/api/auth/logout` | sesión iniciada | Cierra la sesión |
| GET | `/api/auth/yo` | sesión iniciada | Devuelve usuario, nombre, rol y permisos actuales |
| GET | `/api/novedades` | público | Lista (más nuevas primero) |
| POST | `/api/novedades` | permiso `novedades` | Crea |
| PUT | `/api/novedades/:id` | permiso `novedades` | Edita |
| DELETE | `/api/novedades/:id` | permiso `novedades` | Elimina |
| GET | `/api/mesas` | público | Lista (por fecha y hora) |
| POST | `/api/mesas` | permiso `mesas` | Crea |
| PUT | `/api/mesas/:id` | permiso `mesas` | Edita |
| DELETE | `/api/mesas/:id` | permiso `mesas` | Elimina |
| GET | `/api/documentos` | público | Lista |
| POST | `/api/documentos` | permiso `documentos` | Crea (con link) |
| PUT | `/api/documentos/:id` | permiso `documentos` | Edita |
| DELETE | `/api/documentos/:id` | permiso `documentos` | Elimina |
| GET | `/api/usuarios` | permiso `usuarios` | Lista usuarios |
| POST | `/api/usuarios` | permiso `usuarios` | Crea usuario |
| PUT | `/api/usuarios/:id` | permiso `usuarios` | Edita nombre, rol o clave |
| PATCH | `/api/usuarios/:id/activo` | permiso `usuarios` | Activa o desactiva |
| GET | `/api/permisos` | permiso `usuarios` | Devuelve la matriz de permisos por rol |
| PUT | `/api/permisos` | permiso `usuarios` | Reemplaza la matriz (Dirección conserva `usuarios`) |

## Permisos por rol

| Permiso | Dirección | Preceptoría | Lector / sin sesión |
|---|---|---|---|
| Ver novedades, mesas y documentos | ✅ | ✅ | ✅ |
| Publicar, editar y borrar novedades | ✅ | ⬛ | ⬛ |
| Publicar, editar y borrar mesas de examen | ✅ | ✅ | ⬛ |
| Publicar, editar y borrar documentos | ✅ | ⬛ | ⬛ |
| Crear, editar y desactivar usuarios | ✅ | ⬛ | ⬛ |

Esta es la matriz **inicial**. Dirección la puede cambiar desde `usuarios.html` (sección *Permisos por rol*): tilda o destilda cada permiso para cada rol y los cambios valen al instante para todos los usuarios de ese rol. Se guarda en la tabla `permisos_rol`. Un único límite: Dirección no puede quitarse a sí misma el permiso de gestionar usuarios, para no quedar sin acceso al panel.

Los permisos se validan en el backend (middleware `requierePermiso`, que consulta `permisos_rol` en cada pedido), no solo ocultando botones en la página.

## Decisiones de diseño

- **Tres roles** (`direccion`, `preceptoria`, `lector`), como pide el PDF, pero **lo que cada uno puede hacer son permisos tildables** en una matriz (tabla `permisos_rol`), no algo fijo en el código. Reemplazan a `administrador` y `lector` del sitio actual.
- **Desactivar, no borrar** usuarios (objetivo 4). Un usuario desactivado no puede iniciar sesión.
- **`creado_por`** guarda quién publicó cada cosa; si se borra el usuario, queda en `NULL`.
- **Documentos solo como link** (Drive, boletín oficial, etc.). No se suben archivos.
- **Los valores permitidos** (categorías, tipos, cursos, turnos) están fijados con `CHECK` en la base, tal como los ofrecen hoy los formularios.
- Sin tabla de sesiones: el token (JWT) lleva su vencimiento. Si más adelante se necesita cerrar sesiones del lado del servidor, se agrega.
