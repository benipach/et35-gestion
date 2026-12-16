# Diseño de la API y permisos

Borrador de la semana 1. Base: `db/schema.sql`. Todas las rutas empiezan con `/api`.

## Rutas

| Método | Ruta | Quién puede | Qué hace |
|---|---|---|---|
| POST | `/api/auth/login` | cualquiera | Recibe usuario y clave; devuelve token que vence |
| POST | `/api/auth/logout` | sesión iniciada | Cierra la sesión |
| GET | `/api/auth/yo` | sesión iniciada | Devuelve usuario, nombre, rol y permisos actuales |
| GET | `/api/novedades` | público (sin sesión, solo las públicas) | Lista (más nuevas primero) |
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
| POST | `/api/usuarios` | permiso `usuarios` | Crea usuario (con apellido, email y rol; el rol personalizado trae sus permisos) |
| PUT | `/api/usuarios/:id` | permiso `usuarios` | Edita nombre, rol o clave |
| PATCH | `/api/usuarios/:id/activo` | permiso `usuarios` | Activa o desactiva |
| DELETE | `/api/usuarios/:id` | permiso `usuarios` | Elimina la cuenta (no a uno mismo) |
| POST | `/api/auth/registro-familia` | cualquiera | Crea una cuenta de familia |
| GET / POST / DELETE | `/api/solicitudes/mias` y `/api/solicitudes` | familia | Ver, pedir y cancelar vínculos con alumnos |
| GET / POST `/:familiaId/:alumnoId/aprobar` / DELETE | `/api/solicitudes` | permiso `usuarios` | Ver pendientes, aprobar y rechazar |
| GET | `/api/cursos` | pública | Lista fija de cursos |
| GET | `/api/alumnos` | cualquier usuario con sesión | Listado de alumnos activos (solo nombre, apellido, curso y turno); la página filtra por turno, especialidad, año y división; sin sesión devuelve 401 |
| GET | `/api/permisos` | permiso `usuarios` | Devuelve la matriz fija de permisos por rol (solo lectura) |

## Permisos por rol

| Permiso | Rectoría / Regencia | Secretaría / Preceptoría | Docencia | Alumnos / Familia |
|---|---|---|---|---|
| Ver novedades generales, mesas y documentos | ✅ | ✅ | ✅ | ✅ |
| Publicar, editar y borrar mesas de examen | ✅ | ✅ | ✅ | ⬛ |
| Publicar, editar y borrar novedades | ✅ | ✅ | ⬛ | ⬛ |
| Publicar, editar y borrar documentos | ✅ | ⬛ | ⬛ | ⬛ |
| Crear, editar y desactivar usuarios | ✅ | ⬛ | ⬛ | ⬛ |

En la tabla se agrupan los roles que tienen los mismos permisos (Rectoría y Regencia; Alumnos y Familia), pero en el sistema son roles separados. Esta matriz es **fija**: se carga al crear la base (tabla `permisos_rol`) y en el panel `usuarios.html` se muestra solo como referencia. Para dar permisos distintos a una persona se usa el rol **Personalizado**:

- Al crear o editar un usuario, el formulario muestra los 4 permisos con un check. Al elegir un rol se tildan solos los que le corresponden.
- Si se cambia algún check y la combinación no coincide con ningún rol, el rol pasa a **Personalizado** y se le puede poner el nombre que se quiera (por ejemplo "Secretaría"). Si la combinación vuelve a coincidir con un rol, vuelve a ese rol.
- Un usuario personalizado guarda sus propios permisos (columnas `permisos_propios` y `rol_nombre`). Los usuarios con un rol estándar siguen la matriz.
- Nadie puede quitarse a sí mismo el permiso de gestionar usuarios, para no quedar sin acceso al panel.

Los permisos se validan en el backend (middleware `requierePermiso`, que consulta `permisos_rol` en cada pedido), no solo ocultando botones en la página.

### Alumnos, familias, cursos y novedades dirigidas

- **Roles de solo lectura:** `alumno` y `familia` no tienen permisos de gestión, y `docente` solo puede gestionar mesas de examen. Se unificó el viejo rol Lector con Docencia porque hacían exactamente lo mismo; los tres que quedan se diferencian por lo que ven (Docencia: novedades generales, y publica mesas; Alumnos: además las de su año y curso; Familia: además las de los cursos de sus hijos).
- **Cursos fijos:** tabla `cursos` con los 60 cursos reales (año, división, especialidad y **turno**; un curso se identifica por año + división + especialidad, porque un "3° 1ª" puede ser de Computación y otro de Automotores). La numeración de divisiones de Computación y Automotores está marcada `a_confirmar`. Se elige de una lista (`GET /api/cursos`, pública), no se escribe. Solo los **alumnos** tienen curso (`usuarios.curso_id`); el servidor lo rechaza para los demás roles. La lista cargada es de **ejemplo** (A y B por año) y hay que reemplazarla por la real de la escuela.
- **Familias:** una cuenta de familia se vincula a uno o más alumnos (tabla `familia_alumnos`). Solo el rol `familia` acepta `hijos`. Si se elimina al alumno, el vínculo se borra solo.
- **Novedades con destinatario:** al publicar se elige "Para quién" con cuatro listas de casillas (turno, especialidad, año y división) donde se marcan una o varias opciones: dentro de cada lista se suman y entre listas se combinan (columnas `destino_turnos`, `destino_especialidades`, `destino_anios`, `destino_divisiones`; sin marcar = para todos). Por ejemplo turno Tarde y Noche + Computación llega a esos cursos. El servidor rechaza combinaciones que no existen (por ejemplo Noche + Automotores). Las mesas de examen se pueden filtrar con el mismo filtro de cursos. **Privacidad "solo quien corresponde":** **sin sesión solo se leen las novedades marcadas como públicas**; a quien tiene el permiso `novedades` todas; y a alumnos y familias las generales más las de su año o su curso (en familia, las de todos sus hijos). Docencia y las familias sin hijos ven solo las generales. El filtro se aplica en el servidor (`api/routes/contenido.js` y `api/alcance.js`), no en la página.
- **Mesas de examen:** siguen siendo públicas. Alumnos y familias tienen un selector "Ver para" que filtra por el curso del alumno (por ejemplo, de cada hijo).
- **Mi cuenta** muestra el curso del alumno o los alumnos a cargo de la familia.
- **Base de datos:** el script `db/migrar-cursos-familias.js` (idempotente) crea todo lo anterior en una base ya existente; `db/schema.sql` ya lo trae para instalaciones nuevas.
- **Panel de usuarios:** cada fila tiene un solo botón **Editar**, que abre una ventana con todos los datos y, dentro, Activar/Desactivar y Eliminar cuenta.

### Registro de familias y solicitudes de vínculo

- **Estudiantes:** no crean su cuenta; la crea la escuela con el alta de la inscripción. En "Ingresar", el botón **Soy estudiante** lo explica y manda a Novedades.
- **Familias:** el botón **Soy familiar** permite crear la propia cuenta (`POST /api/auth/registro-familia`, siempre con rol `familia`, sin permisos). Después, en **Mi cuenta**, la familia pide el vínculo con cada hijo escribiendo el **nombre de usuario del alumno** (`POST /api/solicitudes`).
- **Aprobación:** la solicitud queda *pendiente* hasta que alguien con el permiso `usuarios` (Rectoría) la aprueba o rechaza desde el panel de usuarios. Mientras está pendiente la familia no ve nada dirigido al curso del alumno.
- **Lo que ve el alumno:** en Mi cuenta, qué familias pidieron vincularse con él y en qué estado (`GET /api/solicitudes/para-mi`). Es solo informativo: no muestra email ni usuario de la familia y no puede aprobar ni rechazar.
- **Buscar y filtrar usuarios:** en `usuarios.html` hay un buscador por nombre o apellido (busca entre todos los roles) y los mismos filtros de curso que en la lista de alumnos (turno → especialidad → año → división, en cascada). Al elegir un filtro de curso se muestran solo alumnos de ese curso.
- **Vencimiento a las 48 horas:** una solicitud que no se aprobó se borra; y una cuenta de familia creada por la propia familia (`usuarios.registro_propio`) que no tiene ningún hijo aprobado a las 48 horas de crearse se elimina. Las cuentas de familia que crea la escuela no vencen. Como el hosting gratuito no tiene tareas programadas, la limpieza (`api/vencimientos.js`) corre al iniciar sesión, al registrarse, al mirar solicitudes y cada 15 minutos mientras el servidor esté activo.
- **Novedades públicas:** una novedad puede marcarse como *visible sin iniciar sesión* (`novedades.publica`, solo si es para todos). Es lo único que se lee sin cuenta; por defecto hay un aviso sobre cómo recibir el usuario y la contraseña, que la escuela puede editar.
- **Base de datos:** `db/migrar-solicitudes-familia.js` (idempotente) agrega `familia_alumnos.estado` y `solicitada_en`, `usuarios.registro_propio` y `novedades.publica`, y carga el aviso.

## Decisiones de diseño

- **Seis roles** (`rectoria`, `regencia`, `secretaria`, `docente`, `alumno`, `familia`) más el **personalizado**, como pide el PDF, pero **lo que cada uno puede hacer son permisos** guardados en una matriz (tabla `permisos_rol`), no escritos en el código, y existe un rol **Personalizado** con permisos propios. Reemplazan a `administrador` y `lector` del sitio actual. No hay un rol "Lector" aparte: sería idéntico a Docencia.
- **Desactivar, no borrar** usuarios (objetivo 4). Un usuario desactivado no puede iniciar sesión.
- **`creado_por`** guarda quién publicó cada cosa; si se borra el usuario, queda en `NULL`.
- **Documentos solo como link** (Drive, boletín oficial, etc.). No se suben archivos.
- **Los valores permitidos** (categorías, tipos, cursos, turnos) están fijados con `CHECK` en la base, tal como los ofrecen hoy los formularios.
- Sin tabla de sesiones: el token (JWT) lleva su vencimiento. Si más adelante se necesita cerrar sesiones del lado del servidor, se agrega.
