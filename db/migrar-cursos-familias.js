// Cursos fijos, roles Docente / Alumno / Familia, hijos de cada familia y
// destinatario de las novedades.
// Uso: node db/migrar-cursos-familias.js   (se puede correr más de una vez)
const pool = require('../api/db/pool');

// LISTA DE EJEMPLO: hay que reemplazarla por los cursos y divisiones reales
// de la escuela (se pueden agregar o sacar filas de la tabla "cursos").
const DIVISIONES = ['A', 'B'];
const CURSOS = [];
for (const anio of [1, 2, 3]) for (const d of DIVISIONES) CURSOS.push([anio, d, 'Ciclo Básico']);
for (const esp of ['Automotores', 'Computación'])
  for (const anio of [4, 5, 6]) for (const d of DIVISIONES) CURSOS.push([anio, d, esp]);

const ROLES = "'rectoria', 'secretaria', 'preceptoria', 'docente', 'alumno', 'familia', 'lector', 'personalizado'";
const ROLES_MATRIZ = "'rectoria', 'secretaria', 'preceptoria', 'docente', 'alumno', 'familia', 'lector'";

(async () => {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');

    await c.query(`
      CREATE TABLE IF NOT EXISTS cursos (
        id           SERIAL PRIMARY KEY,
        anio         SMALLINT    NOT NULL CHECK (anio BETWEEN 1 AND 6),
        division     VARCHAR(10) NOT NULL,
        especialidad VARCHAR(20) NOT NULL CHECK (especialidad IN ('Ciclo Básico', 'Automotores', 'Computación')),
        UNIQUE (anio, division, especialidad)
      )`);
    const hay = (await c.query('SELECT COUNT(*) FROM cursos')).rows[0].count > 0;
    for (const [anio, division, esp] of hay ? [] : CURSOS) {
      await c.query('INSERT INTO cursos (anio, division, especialidad) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [anio, division, esp]);
    }

    await c.query('ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS curso_id INTEGER REFERENCES cursos(id) ON DELETE SET NULL');
    await c.query('ALTER TABLE usuarios DROP COLUMN IF EXISTS curso'); // era texto libre
    await c.query('ALTER TABLE usuarios DROP CONSTRAINT IF EXISTS usuarios_rol_check');
    await c.query('ALTER TABLE usuarios DROP CONSTRAINT IF EXISTS usuarios_curso_solo_alumnos');
    await c.query(`ALTER TABLE usuarios ADD CONSTRAINT usuarios_rol_check CHECK (rol IN (${ROLES}))`);
    await c.query(`ALTER TABLE usuarios ADD CONSTRAINT usuarios_curso_solo_alumnos CHECK (curso_id IS NULL OR rol = 'alumno')`);
    await c.query('ALTER TABLE permisos_rol DROP CONSTRAINT IF EXISTS permisos_rol_rol_check');
    await c.query(`ALTER TABLE permisos_rol ADD CONSTRAINT permisos_rol_rol_check CHECK (rol IN (${ROLES_MATRIZ}))`);

    await c.query(`
      CREATE TABLE IF NOT EXISTS familia_alumnos (
        familia_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        alumno_id  INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        PRIMARY KEY (familia_id, alumno_id),
        CHECK (familia_id <> alumno_id)
      )`);

    await c.query('ALTER TABLE novedades ADD COLUMN IF NOT EXISTS destino_anio SMALLINT');
    await c.query('ALTER TABLE novedades ADD COLUMN IF NOT EXISTS destino_curso INTEGER REFERENCES cursos(id)');
    await c.query('ALTER TABLE novedades DROP CONSTRAINT IF EXISTS novedades_destino_anio_valido');
    await c.query('ALTER TABLE novedades DROP CONSTRAINT IF EXISTS novedades_destino_unico');
    await c.query('ALTER TABLE novedades ADD CONSTRAINT novedades_destino_anio_valido CHECK (destino_anio IS NULL OR destino_anio BETWEEN 1 AND 6)');
    await c.query('ALTER TABLE novedades ADD CONSTRAINT novedades_destino_unico CHECK (destino_anio IS NULL OR destino_curso IS NULL)');

    await c.query('COMMIT');
    const n = (await c.query('SELECT COUNT(*) FROM cursos')).rows[0].count;
    console.log(`Listo. Cursos cargados: ${n}.`);
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
    await pool.end();
  }
})().catch((e) => { console.error('ERROR:', e.message); process.exit(1); });
