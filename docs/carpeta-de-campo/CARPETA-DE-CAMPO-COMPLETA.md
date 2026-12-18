# Carpeta de campo — ET35 Gestión

**Proyecto:** Continuación del sitio web de la ET N° 35 (ET35 Gestión)  
**Escuela:** E.T. N° 35 D.E. 18 "Ing. Eduardo Latzina" · Prácticas Profesionalizantes, 6° año, Comisión B  
**Alumno:** Benicio Pacheco  
**Docentes:** Juan Manuel Moya, Aaron Serrano  
**Período:** 1 al 18 de diciembre de 2026

## Índice

1. 1 de diciembre de 2026
2. 11 de diciembre de 2026
3. 14 de diciembre de 2026
4. 16 de diciembre de 2026
5. 18 de diciembre de 2026


---

## 1 de diciembre de 2026

**Semana del cronograma:** S1  
**Objetivo específico:** 1 (base de datos y backend)  
**Horas trabajadas:** 3 horas cátedra (3 × 40 min = 2 h reloj)  
**Lugar:** escuela (presencial)

### Qué hice

- Armé la estructura del repositorio (`public/`, `api/`, `db/`, `tests/`, `docs/`) y le importé el sitio estático que ya existía.
- Diseñé las cuatro tablas de la base de datos (usuarios, novedades, mesas de examen y documentos) y las escribí en `db/schema.sql`.
- Documenté el diseño de la API: rutas y permisos de cada rol, en `docs/diseno-api.md`.
- Instalé las dependencias del backend: Express, pg, bcryptjs, jsonwebtoken y dotenv.
- Creé la base de datos en Neon y la conecté al proyecto mediante la variable `DATABASE_URL` del archivo `.env`. La conexión funciona.

### Qué decidí y por qué

- **Tres roles** (Dirección, Preceptoría y lector), como pide el proyecto. Reemplazan a los dos del sitio anterior (administrador y lector).
- **Desactivar usuarios en vez de borrarlos** (objetivo 4): conserva el historial de quién publicó cada cosa.
- **Documentos solo como link** (por ejemplo a Google Drive): no se suben archivos.
- **Valores permitidos fijados con `CHECK` en la base** (categorías, tipos, cursos, turnos), para que no entren datos inválidos aunque falle una validación del sitio.
- **Sin tabla de sesiones:** el token (JWT) lleva su vencimiento.
- **Credenciales fuera del código:** la cadena de conexión y el secreto del token van en `.env`, que está ignorado por git (indicador: 0 contraseñas visibles en el código).

### Problemas y cómo los resolví

- Ninguno por ahora.

### Pruebas realizadas

- Conexión a Neon desde Node: correcta. La base `neondb` está vacía, todavía sin tablas.

### Qué sigue

- Generar un `JWT_SECRET` propio en `.env`.
- Ejecutar `db/schema.sql` en Neon para crear las tablas.
- Programar el servidor Express: conexión a la base, login, middleware de roles y rutas.

### Commits del día

- Agregar dependencias del backend (express, pg, bcryptjs, jsonwebtoken, dotenv)
- Agregar esquema de base de datos: usuarios, novedades, mesas y documentos
- Documentar diseño de la API y permisos por rol

---

## 11 de diciembre de 2026

**Semana del cronograma:** S2  
**Objetivo específico:** 1 (base y backend), 2 (login seguro), 3 (permisos por rol), 4 (panel de administración), 5 (pruebas)  
**Horas trabajadas:** 3 horas cátedra (3 × 40 min = 2 h reloj)  
**Lugar:** escuela (presencial)

### Qué hice

- Creé las 4 tablas en Neon ejecutando `db/schema.sql` y generé el `JWT_SECRET` en `.env`.
- Programé el servidor Express: conexión a la base, login con bcrypt y token JWT con vencimiento, y middleware que controla el rol en cada pedido.
- Programé las rutas de novedades, mesas de examen, documentos y usuarios, con validación de los datos.
- Creé los usuarios de prueba (Dirección, Preceptoría y lector) y cargué en la base las novedades y documentos que traía el sitio.
- Reemplacé el sistema viejo del navegador (`roles.js`, con claves a la vista) por un cliente de la API (`cliente-api.js`). Las páginas ahora leen y guardan en la base.
- Armé el panel de usuarios (`usuarios.html`): crear, editar y desactivar cuentas.
- Escribí 69 pruebas automáticas (`npm test`) y las corrí: pasan todas.
- Preparé la publicación en Vercel (`vercel.json`).
- Escribí el manual técnico (`docs/manual-tecnico.md`).

### Qué decidí y por qué

- **El rol se lee de la base en cada pedido**, no del token: si Dirección desactiva a alguien, pierde el acceso al instante.
- **Mismo mensaje y mismo tiempo ante usuario inexistente o clave incorrecta**, para no revelar qué usuarios existen.
- **Los links aceptan `https://` y archivos del sitio**, pero se rechazan `javascript:` y similares.
- **Se sacó el botón “Volver a los originales”** porque ya no hay datos guardados en el navegador.
- **Dirección no puede desactivarse ni sacarse el rol a sí misma**, para no quedar sin nadie que administre.

### Problemas y cómo los resolví

- Al cargar el contenido inicial, la consulta SQL daba error de tipos de parámetros; lo resolví indicando el tipo (`::date`, `::text`).
- Mi validación de links rechazaba los links internos del sitio (`oferta.html`); la corregí para aceptarlos.
- Una prueba automática detectó que un id enorme en la URL daba error 500; ahora responde 400.

### Pruebas realizadas

- 69 pruebas automáticas, 69 correctas: login, tokens falsos o vencidos, permisos de cada rol, validación de datos y gestión de usuarios.
- Comprobé que los datos de prueba se borran solos de la base.

### Qué sigue

- Probar todo en el navegador.
- Cambiar las claves de los usuarios de prueba.
- Publicar en Vercel y completar la sección 11 del manual técnico.
- Manual de usuario con capturas.

### Commits del día

- Agregar plantilla y primera entrada de la carpeta de campo
- Agregar backend: login con bcrypt y JWT, roles y CRUD de novedades, mesas, documentos y usuarios
- Conectar el sitio a la API: login real, novedades, mesas y documentos desde la base, y panel de usuarios
- Agregar 69 tests automáticos de la API, corregir ids fuera de rango y preparar publicación en Vercel

---

## 14 de diciembre de 2026

**Semana del cronograma:** S2  
**Objetivo específico:** 6 (publicación y documentación)  
**Horas trabajadas:** 3 horas cátedra (3 × 40 min = 2 h reloj)  
**Lugar:** escuela (presencial)

### Qué hice

- Intenté publicar el sitio en Vercel (plan Hobby, el previsto en el plan del proyecto) y no pude: la cuenta me redirigía siempre a crear un equipo y las únicas opciones eran planes de pago.
- Pasé la publicación a Render (plan Free) y conecté el repositorio de GitHub.
- Configuré el servicio web: Node, `npm install`, `npm start`, región Ohio (la misma que la base de Neon) y las variables de entorno `DATABASE_URL`, `JWT_SECRET` y `JWT_EXPIRES_IN`.
- Quité `vercel.json` y los comentarios que mencionaban Vercel, y actualicé el manual técnico (sección 11) con el procedimiento de Render.
- El sitio quedó publicado en https://et35-gestion.onrender.com.
- Verifiqué el sitio publicado: las páginas cargan, la API responde, sin sesión devuelve 401 y un login incorrecto devuelve el mensaje de error.
- A pedido del docente, pasé los permisos de "3 roles fijos" a una **matriz de permisos por rol**: una tabla `permisos_rol` en la base, con un check por cada permiso (novedades, mesas, documentos, usuarios). La matriz se muestra en `usuarios.html` como referencia y es fija. El servidor consulta esa tabla en cada pedido.
- Agregué el **rol Personalizado**: al crear o editar un usuario, el formulario muestra los permisos con checks; si la combinación no coincide con ningún rol, pasa a Personalizado y se le puede poner nombre.
- Agregué el botón **Eliminar** usuario (con confirmación) y rediseñé la tabla de usuarios con botones reales y alineados, con el mismo estilo que la tabla de permisos.
- Agregué el rol **Secretaría** (novedades y mesas). Después lo junté con Preceptoría: Secretaría publica novedades generales y Preceptoría avisos como "falta tal profesor", así que es un solo rol, "Secretaría / Preceptoría".
- Renombré el rol **Dirección** a **Rectoría** en todo el sistema (base de datos, código, tests y manuales); la dirección postal del colegio no se tocó.
- Agregué los datos de cada persona (nombre, apellido, email obligatorio, curso opcional) y la página **Mi cuenta**.
- Rediseñé el menú: hamburguesa con panel lateral animado, fondo oscurecido y desenfocado, y la tarjeta de usuario al final.
- Agregué pruebas automáticas de la matriz, de los datos de persona y del rol personalizado (ahora son 134, todas correctas) y actualicé el diseño de la API y el manual técnico.
- Agregué los roles Docencia, Alumnos y Familia, una lista fija de cursos (solo para alumnos), familias vinculadas a uno o más alumnos y novedades dirigidas a todos, a un año o a un curso. Cada persona ve solo lo que le corresponde, y esto lo decide el servidor. La lista de cursos cargada es de ejemplo hasta tener la real de la escuela.
- A pedido del docente ("¿por qué tantos roles?") unifiqué el rol Lector con Docencia, porque no tenían ninguna diferencia, y pasé esas cuentas a Docencia. Además, sin iniciar sesión solo se leen las novedades marcadas como públicas (por ejemplo, el aviso de cómo recibir el usuario). Quedan 6 roles con función distinta. El rol Docencia puede publicar mesas de examen.
- En "Ingresar" agregué los botones "Soy estudiante" (explica que el usuario lo crea la escuela) y "Soy familiar" (la familia crea su cuenta y pide el vínculo con sus hijos). La escuela aprueba las solicitudes desde el panel de usuarios; si pasan 48 horas sin aprobarse se borran, y la cuenta de una familia sin ningún hijo aprobado en 48 horas se elimina. Agregué pruebas de todo esto.
- Rehice la edición de usuarios: un solo botón Editar abre una ventana con todos los datos y, adentro, Activar/Desactivar y Eliminar.

### Qué decidí y por qué

- **Render en lugar de Vercel**: Vercel no me dejó usar el plan gratuito; Render es gratuito, no pide tarjeta y sirve el frontend y la API desde el mismo servidor, sin cambiar el código.
- **Región Ohio**: la base de Neon está en Ohio; así cada consulta tarda menos.
- **No cargué la variable `PORT`**: Render asigna su propio puerto.
- Las claves secretas se cargaron solo en el panel de Render y en el `.env` local (que no se sube a GitHub).
- **Permisos en una matriz en vez de roles fijos en el código**: así lo pidió el docente. La matriz de los 3 roles es fija y de solo lectura en el panel; para permisos distintos está el rol Personalizado. Nadie puede quitarse a sí mismo el permiso de usuarios, para no bloquearse.

### Problemas y cómo los resolví

- **Vercel**: `/dashboard` redirigía a `/account/no-team`, el CLI preguntaba "Which team?" sin mostrar opciones y `--scope` daba error. Lo resolví cambiando de plataforma a Render.
- En Render, la lista de repositorios solo mostraba otro proyecto mío; tuve que darle permiso a la app de Render sobre el repositorio `et35-gestion` desde la configuración de GitHub.

### Pruebas realizadas

- Páginas públicas, API sin sesión (401) y login incorrecto en el sitio publicado.
- Todavía falta probar a mano el sitio publicado con los tres roles y cambiar las claves de prueba.

### Observaciones

- En el plan gratuito de Render el sitio se duerme tras unos 15 minutos sin visitas; la primera carga puede tardar cerca de un minuto.
- Corresponde avisar a los docentes del cambio de Vercel a Render, porque el plan del proyecto nombra a Vercel.

### Qué sigue

- Cambiar las claves de los usuarios de prueba.
- Manual de usuario con capturas del sitio publicado.
- Completar los datos del colegio que faltan en el sitio.
- Demostración a los docentes.

### Commits del día

- Pasar la publicación de Vercel a Render y actualizar el manual técnico
- Agregar la dirección pública del sitio al manual técnico

---

## 16 de diciembre de 2026

**Semana del cronograma:** S2  
**Objetivo específico:** 4 (panel de administración) y 5 (pruebas y publicación)  
**Horas trabajadas:** a completar con las horas reales  
**Lugar:** casa

### Qué hice

- Agregué la página **Lista de alumnos** (`alumnos.html`), visible para cualquier usuario con sesión: muestra nombre, apellido, curso y turno, y se filtra en cascada por turno, especialidad, año y división.
- Cargué la estructura **real de cursos de la escuela** (60 cursos con su turno) con `db/migrar-cursos-reales.js`, que reemplaza la lista de ejemplo. Las divisiones de Computación y Automotores quedaron marcadas `a_confirmar`.
- Agregué el **registro de familias** y las **solicitudes de vínculo**: la familia crea su cuenta, pide el vínculo con cada hijo por el usuario del alumno y la escuela lo aprueba o rechaza desde el panel de usuarios. El alumno ve en Mi cuenta quién pidió vincularse con él (solo informativo).
- Agregué el **vencimiento a las 48 horas** de solicitudes no aprobadas y de cuentas de familia sin ningún hijo aprobado (`api/vencimientos.js`).
- Agregué el buscador de usuarios por nombre o apellido y los filtros de curso en el panel.
- Agregué la opción de marcar una novedad como **pública** (visible sin iniciar sesión) y el aviso de cómo recibir usuario y contraseña.
- Escribí las migraciones idempotentes (`db/migrar-*.js`) para actualizar una base ya creada y actualicé el manual técnico (secciones 7 y 8).

### Qué decidí y por qué

- **Los estudiantes no crean su cuenta**: la crea la escuela al completarse la inscripción. Así no hay cuentas de alumnos falsas.
- **La familia necesita aprobación de la escuela** para ver novedades de un curso: evita que cualquiera se vincule con un alumno que no es su hijo.
- **Vencimiento a las 48 horas**: evita acumular solicitudes y cuentas abandonadas. Como el hosting gratuito no tiene tareas programadas, la limpieza corre al iniciar sesión, al registrarse, al mirar solicitudes y cada 15 minutos.
- **Solo se lee sin sesión lo marcado como público**, para no exponer avisos dirigidos a cursos.

### Problemas y cómo los resolví

- Un curso se repetía entre especialidades ("3° 1ª" existe en Computación y en Automotores): el curso se identifica por año + división + especialidad.
- El hosting gratuito no tiene tareas programadas: resolví los vencimientos con una limpieza que corre cuando hay actividad.

### Pruebas realizadas

- Pruebas automáticas de cursos, familias, solicitudes con vencimiento y novedades dirigidas o públicas (ver entrada del 18/12 con el resultado final).

### Qué sigue

- Manual de usuario actualizado.
- Cerrar la documentación y entregar.

### Commits del día

- Agregar alumnos, cursos, solicitudes, vencimientos y migraciones

---

## 18 de diciembre de 2026

**Semana del cronograma:** S3  
**Objetivo específico:** 5 (pruebas, publicación y documentación)  
**Horas trabajadas:** a completar con las horas reales  
**Lugar:** casa

### Qué hice

- Revisé que estuvieran todos los documentos que pide la Guía de Proyectos Institucionales (planificación, manual de procedimientos, manual de usuario y carpeta de campo) y detecté que faltaba el **manual de usuario actualizado**, porque el que tenía era el de la maqueta anterior.
- Escribí el **manual de usuario** nuevo (`docs/manual-usuario.pdf`): cómo entrar, iniciar sesión, registro de familias y solicitudes, roles y permisos, publicar novedades, mesas y documentos, Mi cuenta, lista de alumnos, panel de usuarios y problemas comunes. Incluye capturas del sitio.
- Escribí `docs/cambios-respecto-del-plan.md`, porque el plan del proyecto quedó desactualizado: Vercel pasó a Render y los 3 roles fijos pasaron a una matriz de permisos con 6 roles y el rol Personalizado.
- Corregí el manual técnico: decía que la lista de cursos era de ejemplo y ya es la real.
- Cerré las entradas anteriores de la carpeta de campo (saqué los avisos de borrador) y agregué la del 16/12.
- Corrí las pruebas automáticas completas (ver abajo).

### Qué decidí y por qué

- **Documentar los cambios del plan en un anexo** en lugar de reescribir el PDF original, para que se vea qué se planificó y qué se hizo (evaluación post de la guía).

### Problemas y cómo los resolví

- Las pruebas automáticas tardan más de 5 minutos porque la base de datos está en la nube (Neon) y cada prueba hace varias consultas; las corrí sin límite de tiempo.

### Pruebas realizadas

- `npm test`: **134 pruebas, 134 correctas, 0 fallidas** (100 %). En un primer intento una corrida cortada por tiempo dejó usuarios de prueba en la base y la siguiente falló por usuario duplicado; al repetirla pasaron todas.
- Se abrió el sitio local y se verificó que las páginas cargan (inicio, novedades e ingresar) para sacar las capturas del manual.

### Qué sigue

- Demostración a los docentes.
- Confirmar con la escuela la numeración de divisiones de Computación y Automotores.
- Cambiar las claves de los usuarios de prueba.
