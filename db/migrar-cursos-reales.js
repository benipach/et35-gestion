// Carga la estructura real de cursos de la escuela (60 cursos) con su turno.
// Ciclo Básico: 1° y 2° (12 divisiones c/u, 1ª a 6ª mañana y 7ª a 12ª tarde).
// Computación: 3° y 4° con 7 divisiones (5 mañana, 2 tarde); 5° y 6° con 3 (2 mañana, 1 noche).
// Automotores: 3° a 6° con 4 divisiones, todas tarde.
// La numeración de las divisiones de Computación y Automotores y cuáles van a cada turno
// están marcadas "a_confirmar": hay que revisarlas con la escuela.
// Uso: node db/migrar-cursos-reales.js   (se puede correr más de una vez)
const pool = require('../api/db/pool');

const CURSOS = []; // [anio, division, especialidad, turno, a_confirmar]
for (const anio of [1, 2]) for (let d = 1; d <= 12; d++) CURSOS.push([anio, d + 'ª', 'Ciclo Básico', d <= 6 ? 'Mañana' : 'Tarde', false]);
for (const anio of [3, 4]) for (let d = 1; d <= 7; d++) CURSOS.push([anio, d + 'ª', 'Computación', d <= 5 ? 'Mañana' : 'Tarde', true]);
for (const anio of [5, 6]) for (let d = 1; d <= 3; d++) CURSOS.push([anio, d + 'ª', 'Computación', d <= 2 ? 'Mañana' : 'Noche', true]);
for (const anio of [3, 4, 5, 6]) for (let d = 1; d <= 4; d++) CURSOS.push([anio, d + 'ª', 'Automotores', 'Tarde', true]);

(async () => {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    await c.query("ALTER TABLE cursos ADD COLUMN IF NOT EXISTS turno VARCHAR(10)");
    await c.query("ALTER TABLE cursos ADD COLUMN IF NOT EXISTS a_confirmar BOOLEAN NOT NULL DEFAULT FALSE");
    // Sacar la lista de ejemplo (A, B...). Lo que apuntaba a esos cursos queda sin curso.
    await c.query("UPDATE novedades SET destino_curso = NULL WHERE destino_curso IN (SELECT id FROM cursos WHERE turno IS NULL)");
    await c.query("DELETE FROM cursos WHERE turno IS NULL");
    for (const [anio, division, esp, turno, conf] of CURSOS) {
      await c.query(
        `INSERT INTO cursos (anio, division, especialidad, turno, a_confirmar) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (anio, division, especialidad) DO UPDATE SET turno = EXCLUDED.turno, a_confirmar = EXCLUDED.a_confirmar`,
        [anio, division, esp, turno, conf]);
    }
    await c.query('ALTER TABLE cursos ALTER COLUMN turno SET NOT NULL');
    await c.query('ALTER TABLE cursos DROP CONSTRAINT IF EXISTS cursos_turno_check');
    await c.query("ALTER TABLE cursos ADD CONSTRAINT cursos_turno_check CHECK (turno IN ('Mañana', 'Tarde', 'Noche'))");
    await c.query('COMMIT');
    const n = (await pool.query('SELECT COUNT(*) FROM cursos')).rows[0].count;
    console.log(`Listo. Cursos cargados: ${n}.`);
  } catch (err) {
    await c.query('ROLLBACK');
    console.error('Error:', err.message);
    process.exitCode = 1;
  } finally {
    c.release();
    await pool.end();
  }
})();
