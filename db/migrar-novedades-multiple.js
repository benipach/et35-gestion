// Novedades dirigidas con listas: se pueden marcar varios turnos, especialidades, años y divisiones.
// Dentro de cada lista se suman las opciones; entre listas se combinan (turno Y especialidad Y año Y división).
// Una lista vacía (NULL) significa "cualquiera". Reemplaza las columnas de un solo valor.
// Uso: node db/migrar-novedades-multiple.js   (se puede correr más de una vez)
const pool = require('../api/db/pool');

(async () => {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    await c.query('ALTER TABLE novedades ADD COLUMN IF NOT EXISTS destino_turnos TEXT[]');
    await c.query('ALTER TABLE novedades ADD COLUMN IF NOT EXISTS destino_especialidades TEXT[]');
    await c.query('ALTER TABLE novedades ADD COLUMN IF NOT EXISTS destino_anios INTEGER[]');
    await c.query('ALTER TABLE novedades ADD COLUMN IF NOT EXISTS destino_divisiones TEXT[]');

    const viejas = (await c.query(
      "SELECT column_name FROM information_schema.columns WHERE table_name = 'novedades' AND column_name IN ('destino_turno','destino_especialidad','destino_anio','destino_curso')")).rows.map(r => r.column_name);
    if (viejas.includes('destino_curso')) {
      // pasar lo que ya había a las listas
      await c.query(`UPDATE novedades n SET destino_turnos = ARRAY[k.turno], destino_especialidades = ARRAY[k.especialidad],
                       destino_anios = ARRAY[k.anio::int], destino_divisiones = ARRAY[k.division]
                     FROM cursos k WHERE n.destino_curso = k.id`);
    }
    if (viejas.includes('destino_turno')) await c.query('UPDATE novedades SET destino_turnos = ARRAY[destino_turno] WHERE destino_turno IS NOT NULL AND destino_curso IS NULL');
    if (viejas.includes('destino_especialidad')) await c.query('UPDATE novedades SET destino_especialidades = ARRAY[destino_especialidad] WHERE destino_especialidad IS NOT NULL AND destino_curso IS NULL');
    if (viejas.includes('destino_anio')) await c.query('UPDATE novedades SET destino_anios = ARRAY[destino_anio::int] WHERE destino_anio IS NOT NULL AND destino_curso IS NULL');
    for (const col of viejas) await c.query(`ALTER TABLE novedades DROP COLUMN ${col} CASCADE`);

    await c.query('ALTER TABLE novedades DROP CONSTRAINT IF EXISTS novedades_destino_listas_validas');
    await c.query(`ALTER TABLE novedades ADD CONSTRAINT novedades_destino_listas_validas CHECK (
      (destino_turnos IS NULL OR destino_turnos <@ ARRAY['Mañana', 'Tarde', 'Noche']::text[]) AND
      (destino_especialidades IS NULL OR destino_especialidades <@ ARRAY['Ciclo Básico', 'Automotores', 'Computación']::text[]) AND
      (destino_anios IS NULL OR destino_anios <@ ARRAY[1, 2, 3, 4, 5, 6]::int[]))`);
    await c.query('COMMIT');
    console.log('Listo. Las novedades se pueden dirigir a varios turnos, especialidades, años y divisiones.');
  } catch (err) {
    await c.query('ROLLBACK');
    console.error('Error:', err.message);
    process.exitCode = 1;
  } finally {
    c.release();
    await pool.end();
  }
})();
