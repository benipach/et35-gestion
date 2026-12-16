// Novedades dirigidas por turno, especialidad, año o curso (se pueden combinar).
// Uso: node db/migrar-novedades-por-turno.js   (se puede correr más de una vez)
const pool = require('../api/db/pool');

(async () => {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    await c.query('ALTER TABLE novedades ADD COLUMN IF NOT EXISTS destino_turno VARCHAR(10)');
    await c.query('ALTER TABLE novedades ADD COLUMN IF NOT EXISTS destino_especialidad VARCHAR(20)');
    await c.query('ALTER TABLE novedades DROP CONSTRAINT IF EXISTS novedades_destino_turno_valido');
    await c.query("ALTER TABLE novedades ADD CONSTRAINT novedades_destino_turno_valido CHECK (destino_turno IS NULL OR destino_turno IN ('Mañana', 'Tarde', 'Noche'))");
    await c.query('ALTER TABLE novedades DROP CONSTRAINT IF EXISTS novedades_destino_esp_valida');
    await c.query("ALTER TABLE novedades ADD CONSTRAINT novedades_destino_esp_valida CHECK (destino_especialidad IS NULL OR destino_especialidad IN ('Ciclo Básico', 'Automotores', 'Computación'))");
    await c.query('ALTER TABLE novedades DROP CONSTRAINT IF EXISTS novedades_destino_unico');
    await c.query(`ALTER TABLE novedades ADD CONSTRAINT novedades_destino_unico CHECK (
      destino_curso IS NULL OR (destino_anio IS NULL AND destino_turno IS NULL AND destino_especialidad IS NULL))`);
    await c.query('COMMIT');
    console.log('Listo. Las novedades se pueden dirigir por turno, especialidad, año o curso.');
  } catch (err) {
    await c.query('ROLLBACK');
    console.error('Error:', err.message);
    process.exitCode = 1;
  } finally {
    c.release();
    await pool.end();
  }
})();
