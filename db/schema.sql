-- =========================================================================
-- ET35 Gestión: esquema de la base de datos (PostgreSQL / Neon)
-- Se ejecuta una sola vez sobre una base vacía.
-- Los valores permitidos (categorías, tipos, etc.) salen de los formularios
-- de public/novedades.html.
-- =========================================================================

-- ---------- Cursos (lista fija para elegir) ----------
-- Estructura real: 60 cursos. Un curso se identifica por año + división + especialidad
-- (un "3° 1ª" puede ser de Computación y otro de Automotores) y tiene su turno.
-- La numeración de divisiones de Computación y Automotores está "a_confirmar".
CREATE TABLE cursos (
  id           SERIAL PRIMARY KEY,
  anio         SMALLINT    NOT NULL CHECK (anio BETWEEN 1 AND 6),
  division     VARCHAR(10) NOT NULL,
  especialidad VARCHAR(20) NOT NULL CHECK (especialidad IN ('Ciclo Básico', 'Automotores', 'Computación')),
  turno        VARCHAR(10) NOT NULL CHECK (turno IN ('Mañana', 'Tarde', 'Noche')),
  a_confirmar  BOOLEAN     NOT NULL DEFAULT FALSE,
  UNIQUE (anio, division, especialidad)
);
INSERT INTO cursos (anio, division, especialidad, turno, a_confirmar)
SELECT a, d || 'ª', 'Ciclo Básico', CASE WHEN d <= 6 THEN 'Mañana' ELSE 'Tarde' END, FALSE
  FROM generate_series(1, 2) a, generate_series(1, 12) d
UNION ALL
SELECT a, d || 'ª', 'Computación', CASE WHEN d <= 5 THEN 'Mañana' ELSE 'Tarde' END, TRUE
  FROM generate_series(3, 4) a, generate_series(1, 7) d
UNION ALL
SELECT a, d || 'ª', 'Computación', CASE WHEN d <= 2 THEN 'Mañana' ELSE 'Noche' END, TRUE
  FROM generate_series(5, 6) a, generate_series(1, 3) d
UNION ALL
SELECT a, d || 'ª', 'Automotores', 'Tarde', TRUE
  FROM generate_series(3, 6) a, generate_series(1, 4) d;

-- ---------- Usuarios ----------
-- Roles: rectoria, secretaria, docente, alumno y familia siguen la matriz de permisos_rol.
-- 'personalizado' tiene permisos propios (permisos_propios) y un nombre a elección (rol_nombre).
-- Sin sesión no se ven las novedades: docentes, alumnos y familias necesitan cuenta.
CREATE TABLE usuarios (
  id            SERIAL PRIMARY KEY,
  usuario       VARCHAR(40)  NOT NULL UNIQUE,          -- se guarda en minúsculas
  nombre        VARCHAR(100) NOT NULL,                 -- nombre de pila
  apellido      VARCHAR(100),                          -- obligatorio al crear desde el panel
  email         VARCHAR(120),                          -- obligatorio al crear desde el panel
  curso_id      INTEGER REFERENCES cursos(id) ON DELETE SET NULL,  -- solo para rol alumno
  permisos_propios TEXT[],                             -- solo si rol = 'personalizado'
  rol_nombre    VARCHAR(40),                           -- nombre del rol personalizado
  clave_hash    TEXT         NOT NULL,                 -- bcrypt, nunca la clave
  rol           VARCHAR(20)  NOT NULL
                CHECK (rol IN ('rectoria', 'regencia', 'secretaria', 'docente', 'alumno', 'familia', 'personalizado')),
  registro_propio BOOLEAN    NOT NULL DEFAULT FALSE,   -- familia que creó su cuenta sola: vence a las 48 h sin hijo aprobado
  activo        BOOLEAN      NOT NULL DEFAULT TRUE,    -- desactivar en vez de borrar
  creado_en     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CHECK (usuario = LOWER(usuario)),
  CONSTRAINT usuarios_curso_solo_alumnos CHECK (curso_id IS NULL OR rol = 'alumno'),
  CONSTRAINT usuarios_permisos_validos
    CHECK (permisos_propios IS NULL OR permisos_propios <@ ARRAY['novedades', 'mesas', 'documentos', 'usuarios']::text[]),
  CONSTRAINT usuarios_personalizado_completo
    CHECK (rol <> 'personalizado' OR (permisos_propios IS NOT NULL AND rol_nombre IS NOT NULL AND rol_nombre <> ''))
);

-- ---------- Novedades / avisos ----------
CREATE TABLE novedades (
  id            SERIAL PRIMARY KEY,
  fecha         DATE         NOT NULL,
  categoria     VARCHAR(20)  NOT NULL
                CHECK (categoria IN ('Institucional', 'Inscripción', 'Académico', 'Eventos', 'Suyai')),
  titulo        VARCHAR(120) NOT NULL,
  texto         VARCHAR(1500) NOT NULL,
  link          TEXT,                                   -- opcional
  -- Destinatarios: listas (NULL = cualquiera). Dentro de una lista se suman las opciones;
  -- entre listas se combinan. Todas NULL = para todos.
  destino_turnos         TEXT[],
  destino_especialidades TEXT[],
  destino_anios          INTEGER[],
  destino_divisiones     TEXT[],
  publica       BOOLEAN NOT NULL DEFAULT FALSE,         -- visible sin iniciar sesión
  creado_por    INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  creado_en     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
ALTER TABLE novedades ADD CONSTRAINT novedades_destino_listas_validas CHECK (
  (destino_turnos IS NULL OR destino_turnos <@ ARRAY['Mañana', 'Tarde', 'Noche']::text[]) AND
  (destino_especialidades IS NULL OR destino_especialidades <@ ARRAY['Ciclo Básico', 'Automotores', 'Computación']::text[]) AND
  (destino_anios IS NULL OR destino_anios <@ ARRAY[1, 2, 3, 4, 5, 6]::int[]));
CREATE INDEX novedades_fecha_idx ON novedades (fecha DESC);

-- ---------- Mesas de examen ----------
CREATE TABLE mesas (
  id            SERIAL PRIMARY KEY,
  materia       VARCHAR(100) NOT NULL,
  curso         VARCHAR(2)   NOT NULL
                CHECK (curso IN ('1°', '2°', '3°', '4°', '5°', '6°')),
  especialidad  VARCHAR(20)  NOT NULL
                CHECK (especialidad IN ('Ciclo Básico', 'Automotores', 'Computación')),
  turno         VARCHAR(20)  NOT NULL
                CHECK (turno IN ('Diciembre', 'Febrero', 'Julio', 'Otro')),
  fecha         DATE         NOT NULL,
  hora          TIME         NOT NULL,
  aula          VARCHAR(30)  NOT NULL,
  creado_por    INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  creado_en     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX mesas_fecha_idx ON mesas (fecha, hora);

-- ---------- Documentos (links, por ejemplo a Google Drive) ----------
CREATE TABLE documentos (
  id            SERIAL PRIMARY KEY,
  titulo        VARCHAR(150) NOT NULL,
  tipo          VARCHAR(20)  NOT NULL
                CHECK (tipo IN ('Plan de estudios', 'Calendario', 'Formulario', 'Reglamento', 'Otro')),
  fecha         DATE         NOT NULL,
  url           TEXT         NOT NULL,
  descripcion   VARCHAR(400) NOT NULL,
  creado_por    INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  creado_en     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ---------- Permisos por rol ----------
-- Cada fila es un "check": el rol tiene ese permiso. La matriz es fija
-- (usuarios.html la muestra solo como referencia). Si no hay fila, el rol no lo tiene.
CREATE TABLE permisos_rol (
  rol      VARCHAR(20) NOT NULL CHECK (rol IN ('rectoria', 'regencia', 'secretaria', 'docente', 'alumno', 'familia')),
  permiso  VARCHAR(20) NOT NULL CHECK (permiso IN ('novedades', 'mesas', 'documentos', 'usuarios')),
  PRIMARY KEY (rol, permiso)
);
INSERT INTO permisos_rol (rol, permiso) VALUES
  ('rectoria', 'novedades'), ('rectoria', 'mesas'), ('rectoria', 'documentos'), ('rectoria', 'usuarios'),
  ('regencia', 'novedades'), ('regencia', 'mesas'), ('regencia', 'documentos'), ('regencia', 'usuarios'),
  ('secretaria', 'novedades'), ('secretaria', 'mesas'),
  ('docente', 'mesas');

-- ---------- Hijos de cada familia ----------
-- Una cuenta de rol "familia" se vincula a uno o más usuarios de rol "alumno".
CREATE TABLE familia_alumnos (
  familia_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  alumno_id  INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  estado     VARCHAR(10) NOT NULL DEFAULT 'aprobada' CHECK (estado IN ('pendiente', 'aprobada')), -- pendiente: la familia lo pidió; vence a las 48 h
  solicitada_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (familia_id, alumno_id),
  CHECK (familia_id <> alumno_id)
);
