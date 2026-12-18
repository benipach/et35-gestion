# Manual técnico — ET35 Gestión

Sitio web administrable de la E.T. N° 35 D.E. 18 “Ing. Eduardo Latzina”.
Este manual explica cómo está armado el sistema, cómo correrlo en una computadora y cómo mantenerlo. Está pensado para quien tenga que continuar el proyecto.

## 1. Qué es y cómo está armado

El sitio tiene tres piezas:

| Pieza | Tecnología | Dónde está |
|---|---|---|
| Páginas del sitio | HTML, CSS y JavaScript sin frameworks | `public/` |
| Servidor (API REST) | Node.js + Express | `api/` |
| Base de datos | PostgreSQL en Neon (plan Free) | se crea con `db/schema.sql` |

El navegador carga las páginas de `public/`. Cuando una página necesita datos (novedades, mesas, documentos) o el usuario inicia sesión, le pide la información al servidor por la ruta `/api/...`. El servidor valida el permiso y consulta la base.

```
Navegador  ──►  /api/...  ──►  Servidor Express  ──►  PostgreSQL (Neon)
(public/)       (JSON)         (api/)
```

La publicación se hace en Render (plan Free) como un único servicio web: Express sirve `public/` y la API.

## 2. Estructura de carpetas

```
et35-gestion/
├─ public/                 Páginas del sitio (HTML, CSS, JS, imágenes)
│  ├─ assets/js/cliente-api.js   Habla con la API: sesión y listas
│  ├─ assets/js/main.js          Comportamiento de las páginas y paneles
│  ├─ assets/js/ingresar.js      Pantalla de inicio de sesión
│  ├─ assets/js/usuarios.js      Panel de gestión de usuarios
│  └─ usuarios.html              Panel de usuarios (solo Rectoría)
├─ api/
│  ├─ index.js             Arranque del servidor
│  ├─ app.js               Configura Express y monta las rutas
│  ├─ db/pool.js           Conexión a PostgreSQL
│  ├─ middleware/auth.js   Token (JWT), sesión y control de roles
│  └─ routes/
│     ├─ auth.js           Login, logout y /yo
│     ├─ recurso.js        CRUD genérico con validación de datos
│     ├─ contenido.js      Define novedades, mesas y documentos
│     └─ usuarios.js       Gestión de usuarios
├─ db/
│  ├─ schema.sql           Crea las tablas
│  ├─ migrar-permisos.js   Agrega la tabla de permisos a una base ya creada
│  ├─ migrar-datos-usuario.js    Agrega apellido, email y curso a los usuarios
│  ├─ migrar-rol-personalizado.js  Agrega el rol personalizado
│  ├─ seed.js              Crea usuarios de prueba
│  └─ seed-contenido.js    Carga las novedades y documentos iniciales
├─ tests/api.test.js       Pruebas automáticas
├─ docs/                   Documentación y carpeta de campo
├─ .env.example            Modelo de variables de entorno (sin datos reales)
└─ package.json
```

## 3. Requisitos

- Node.js 18 o superior (se desarrolló con la 24).
- Git.
- Una base PostgreSQL. El proyecto usa Neon (neon.com), plan Free.

## 4. Instalación en una computadora nueva

```
git clone https://github.com/benipach/et35-gestion.git
cd et35-gestion
npm install
```

1. Copiar `.env.example` como `.env` y completar las variables (sección 5).
2. Crear las tablas: ejecutar el contenido de `db/schema.sql` en el *SQL Editor* de Neon (se hace una sola vez, sobre una base vacía).
3. Crear los usuarios de prueba: `node db/seed.js`. Muestra las claves **una sola vez**; hay que anotarlas.
4. Cargar el contenido inicial: `node db/seed-contenido.js`. Se puede repetir sin duplicar datos.
5. Levantar el sitio: `npm run dev` y abrir `http://localhost:3000`.

> Importante: hay que entrar por `http://localhost:3000`. Si se abre `index.html` como archivo suelto, no hay servidor y las novedades no cargan.

## 5. Variables de entorno

Se guardan en `.env` (que **no** se sube a GitHub). En Render se cargan en *Environment*.

| Variable | Qué es |
|---|---|
| `DATABASE_URL` | Cadena de conexión de Neon (usar la que tiene *connection pooling*) |
| `JWT_SECRET` | Texto largo y aleatorio con el que se firman los tokens. Mínimo 32 caracteres |
| `JWT_EXPIRES_IN` | Cuánto dura una sesión. Por defecto `8h` |
| `PORT` | Puerto local. Por defecto `3000` |

Para generar un `JWT_SECRET`:
```
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```
Si se cambia el `JWT_SECRET`, todas las sesiones abiertas se invalidan y hay que volver a ingresar.

## 6. Base de datos

Cinco tablas (ver `db/schema.sql`):

| Tabla | Contenido |
|---|---|
| `usuarios` | usuario (único, en minúsculas), nombre, apellido, email, curso (opcional), `clave_hash` (bcrypt), rol, nombre y permisos propios si el rol es personalizado, activo |
| `permisos_rol` | rol y permiso: cada fila es un check de la matriz fija de permisos (ver sección 7) |
| `novedades` | fecha, categoría, título (120), texto (1500), link opcional |
| `mesas` | materia, curso, especialidad, turno, fecha, hora, aula |
| `documentos` | título, tipo, fecha, url, descripción |

Decisiones de diseño:
- Los valores permitidos (categorías, cursos, turnos, tipos, roles) están fijados con `CHECK` en la base, además de validarse en el servidor.
- `novedades`, `mesas` y `documentos` guardan `creado_por` (quién lo publicó). Si se borra ese usuario queda en `NULL`.
- Los usuarios **no se borran**: se desactivan (`activo = false`).
- Las fechas (`DATE`) se devuelven como texto `AAAA-MM-DD` para que no se corran por zona horaria.

## 7. Roles y permisos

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

Los permisos se validan **en el servidor** (`api/middleware/auth.js`, función `requierePermiso`), que los lee de la base en cada pedido. Lo que la página oculta o muestra es solo comodidad visual: aunque alguien modifique la página, el servidor responde `403`.

### Alumnos, familias, cursos y novedades dirigidas

- **Roles de solo lectura:** `alumno` y `familia` no tienen permisos de gestión, y `docente` solo puede gestionar mesas de examen. Se unificó el viejo rol Lector con Docencia porque hacían exactamente lo mismo; los tres que quedan se diferencian por lo que ven (Docencia: novedades generales, y publica mesas; Alumnos: además las de su año y curso; Familia: además las de los cursos de sus hijos).
- **Cursos fijos:** tabla `cursos` con los 60 cursos reales (año, división, especialidad y **turno**; un curso se identifica por año + división + especialidad, porque un "3° 1ª" puede ser de Computación y otro de Automotores). La numeración de divisiones de Computación y Automotores está marcada `a_confirmar` (hay que confirmarla con la escuela). Se elige de una lista (`GET /api/cursos`, pública), no se escribe. Solo los **alumnos** tienen curso (`usuarios.curso_id`); el servidor lo rechaza para los demás roles. La lista real se carga con `db/migrar-cursos-reales.js`, que reemplaza la lista de ejemplo (A y B) que traía el esquema original.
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

## 8. API

Todas las rutas empiezan con `/api`. Las respuestas son JSON. Los errores tienen la forma `{ "error": "mensaje" }`.
Las rutas protegidas piden el encabezado `Authorization: Bearer <token>`.

| Método | Ruta | Quién | Qué hace |
|---|---|---|---|
| POST | `/api/auth/login` | todos | Recibe `usuario` y `clave`; devuelve `token` y datos del usuario |
| POST | `/api/auth/logout` | con sesión | Cierra la sesión |
| GET | `/api/auth/yo` | con sesión | Devuelve los datos de la persona, el rol y los permisos (alimenta la página Mi cuenta) |
| GET | `/api/novedades` | todos (sin sesión, solo las públicas) | Lista, de la más nueva a la más vieja |
| POST / PUT `/:id` / DELETE `/:id` | `/api/novedades` | permiso `novedades` | Crear / editar / borrar |
| GET | `/api/mesas` | todos | Lista, por fecha y hora |
| POST / PUT `/:id` / DELETE `/:id` | `/api/mesas` | permiso `mesas` | Crear / editar / borrar |
| GET | `/api/documentos` | todos | Lista |
| POST / PUT `/:id` / DELETE `/:id` | `/api/documentos` | permiso `documentos` | Crear / editar / borrar |
| GET | `/api/usuarios` | Rectoría | Lista (nunca incluye la clave) |
| POST | `/api/usuarios` | Rectoría | Crea usuario (`usuario`, `nombre`, `apellido`, `email`, `curso_id` solo para alumnos, `hijos` solo para familias, `rol`, `clave`; si el rol es `personalizado`, también `rol_nombre` y `permisos`) |
| PUT | `/api/usuarios/:id` | Rectoría | Edita los datos de la persona y el rol; cambia la clave si se envía |
| PATCH | `/api/usuarios/:id/activo` | Rectoría | Activa o desactiva (`{ "activo": true/false }`) |
| DELETE | `/api/usuarios/:id` | Rectoría | Elimina la cuenta para siempre (no se puede eliminar a uno mismo; lo que publicó queda en el sitio) |
| POST | `/api/auth/registro-familia` | todos | Crea una cuenta de familia (nombre, apellido, email, usuario, clave); devuelve token |
| GET / POST / DELETE | `/api/solicitudes/mias` y `/api/solicitudes` | familia | Ver, pedir (`{ alumno }`) y cancelar solicitudes de vínculo |
| GET / POST `/:familiaId/:alumnoId/aprobar` / DELETE | `/api/solicitudes` | permiso `usuarios` | Ver pendientes, aprobar y rechazar |
| GET | `/api/cursos` | pública | Lista fija de cursos (año, división, especialidad, etiqueta) |
| GET | `/api/alumnos` | cualquier usuario con sesión | Listado de alumnos activos (solo nombre, apellido, curso y turno); la página filtra por turno, especialidad, año y división; sin sesión devuelve 401 |
| GET | `/api/permisos` | permiso `usuarios` | Matriz fija de permisos por rol (solo lectura) |

Códigos de respuesta: `200` y `201` correcto · `400` datos inválidos · `401` sin sesión o sesión vencida · `403` sin permiso · `404` no existe · `409` usuario repetido · `500` error interno.

### Reglas de validación
- Fechas con formato `AAAA-MM-DD` y que existan realmente (no `2026-02-30`).
- Horas `HH:MM`.
- Categorías, cursos, especialidades, turnos y tipos: solo los valores de la lista.
- Links: solo `https://`, `http://` o un archivo del propio sitio (ej.: `oferta.html`). Se rechazan `javascript:`, `data:` y similares.
- Usuario: 3 a 40 caracteres (letras, números, punto, guion y guion bajo). Clave: 8 a 72 caracteres.

## 9. Seguridad

- **Claves**: se guardan con bcrypt (`bcryptjs`, costo 10). Nunca en texto plano ni en el listado de usuarios.
- **Sesión**: token JWT firmado con `JWT_SECRET`, con vencimiento (`JWT_EXPIRES_IN`).
- **Rol siempre desde la base**: en cada pedido protegido el servidor consulta el usuario. Si se lo desactiva, pierde el acceso al instante aunque su token no haya vencido. Un token que diga otro rol no sirve.
- **Login**: ante usuario inexistente o clave incorrecta se responde lo mismo y se tarda lo mismo, para no revelar qué usuarios existen.
- **SQL**: todas las consultas usan parámetros (`$1`, `$2`…), por lo que no hay inyección SQL.
- **XSS**: los textos se guardan tal cual y se escapan al dibujarlos en la página. Los links se validan.
- **Rectoría** no puede desactivarse ni quitarse el rol a sí misma.
- **Secretos**: `.env` está en `.gitignore`. Solo se sube `.env.example`.

Limitaciones conocidas (para una próxima etapa):
- El token se guarda en `localStorage` del navegador. Si alguna vez se encontrara una falla XSS, podría robarse; por eso es importante seguir escapando todo texto.
- No hay límite de intentos de login. Un siguiente paso razonable es agregar uno.
- Cerrar sesión borra el token del navegador, pero un token ya emitido sigue válido hasta que venza (salvo que se desactive al usuario).

## 10. Pruebas automáticas

```
npm test
```

Son 134 pruebas (`tests/api.test.js`) que cubren inicio de sesión, tokens falsos o vencidos, la matriz completa de permisos, validación de datos, CRUD y gestión de usuarios, cursos, familias, solicitudes con vencimiento y novedades dirigidas o públicas. Usan la base definida en `.env`: crean usuarios con prefijo `zz_test_` y contenido titulado `ZZ_TEST`, y lo borran al terminar.

## 11. Publicación (Render + Neon)

**Dirección pública:** https://et35-gestion.onrender.com

Procedimiento:
1. Subir el repositorio a GitHub.
2. En Render: *New → Web Service*, conectar el repositorio `et35-gestion`.
3. Configuración: Runtime *Node*, región *Ohio (US East)*, rama `main`, *Build Command* `npm install`, *Start Command* `npm start`, instancia *Free*.
4. En *Environment* cargar `DATABASE_URL`, `JWT_SECRET` y `JWT_EXPIRES_IN` (`8h`).
5. Desplegar. Cada `git push` a `main` publica una versión nueva automáticamente.

Notas:
- En el plan gratuito el servicio se duerme tras unos 15 minutos sin visitas; la primera carga después puede tardar cerca de un minuto.
- Express sirve `public/` y `/api` desde el mismo servidor, por lo que no hace falta configuración extra de rutas.
- Se evaluó Vercel (plan Hobby), pero la cuenta exigía crear un equipo de pago; por eso se eligió Render.

## 12. Tareas de mantenimiento

| Tarea | Cómo |
|---|---|
| Crear, editar, desactivar o eliminar usuarios | Panel `usuarios.html` (solo Rectoría). Desactivar quita el acceso y se puede revertir; eliminar borra la cuenta para siempre |
| Cambiar la clave de alguien | Panel de usuarios → Editar → escribir la clave nueva |
| Agregar una categoría, un tipo o un turno | Cambiar el `CHECK` en `db/schema.sql` y en la base, la lista de `api/routes/contenido.js` y el `<select>` en `public/novedades.html` |
| Cambiar textos del colegio (teléfonos, mail, horarios) | `public/assets/js/config.js` |
| Rotar el `JWT_SECRET` | Cambiarlo en `.env` y en Render; cierra todas las sesiones |
| Ver o editar datos directamente | *SQL Editor* o *Tables* en la consola de Neon |

## 13. Problemas frecuentes

| Síntoma | Causa probable |
|---|---|
| “Falta DATABASE_URL en el archivo .env” | No existe `.env` o está vacío |
| “JWT_SECRET falta o es muy corto” | Poner un secreto de al menos 32 caracteres |
| Las novedades no cargan | Se abrió el HTML como archivo; entrar por `http://localhost:3000` |
| “Tu sesión venció” | Pasaron las horas de `JWT_EXPIRES_IN` o se desactivó el usuario; volver a ingresar |
| Error de conexión con la base | Neon pausa la base si no se usa; la primera consulta puede tardar unos segundos |
