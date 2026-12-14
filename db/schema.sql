-- =========================================================================
-- ET35 Gestión: esquema de la base de datos (PostgreSQL / Neon)
-- Se ejecuta una sola vez sobre una base vacía.
-- Los valores permitidos (categorías, tipos, etc.) salen de los formularios
-- de public/novedades.html.
-- =========================================================================

-- ---------- Usuarios ----------
-- Roles: direccion (publica todo), preceptoria (solo mesas), lector (solo ve).
-- El lector no necesita cuenta para ver el sitio; el rol existe para
-- alumnos/familias/docentes que quieran iniciar sesión.
CREATE TABLE usuarios (
  id            SERIAL PRIMARY KEY,
  usuario       VARCHAR(40)  NOT NULL UNIQUE,          -- se guarda en minúsculas
  nombre        VARCHAR(100) NOT NULL,                 -- el que se ve en pantalla
  clave_hash    TEXT         NOT NULL,                 -- bcrypt, nunca la clave
  rol           VARCHAR(20)  NOT NULL
                CHECK (rol IN ('direccion', 'preceptoria', 'lector')),
  activo        BOOLEAN      NOT NULL DEFAULT TRUE,    -- desactivar en vez de borrar
  creado_en     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CHECK (usuario = LOWER(usuario))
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
  creado_por    INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  creado_en     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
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
-- Cada fila es un "check": el rol tiene ese permiso. Dirección edita esta
-- matriz desde usuarios.html. Si no hay fila, el rol no tiene el permiso.
CREATE TABLE permisos_rol (
  rol      VARCHAR(20) NOT NULL CHECK (rol IN ('direccion', 'preceptoria', 'lector')),
  permiso  VARCHAR(20) NOT NULL CHECK (permiso IN ('novedades', 'mesas', 'documentos', 'usuarios')),
  PRIMARY KEY (rol, permiso)
);
INSERT INTO permisos_rol (rol, permiso) VALUES
  ('direccion', 'novedades'), ('direccion', 'mesas'), ('direccion', 'documentos'), ('direccion', 'usuarios'),
  ('preceptoria', 'mesas');
