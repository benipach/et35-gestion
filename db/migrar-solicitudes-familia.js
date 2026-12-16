// Registro de familias con solicitud de vínculo (vence a las 48 h) y novedades visibles sin sesión.
// Uso: node db/migrar-solicitudes-familia.js   (se puede correr más de una vez)
const pool = require('../api/db/pool');

(async () => {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');

    // Cada vínculo familia-alumno puede estar pendiente (la familia lo pidió) o aprobado (lo confirmó la escuela)
    await c.query("ALTER TABLE familia_alumnos ADD COLUMN IF NOT EXISTS estado VARCHAR(10) NOT NULL DEFAULT 'aprobada'");
    await c.query('ALTER TABLE familia_alumnos ADD COLUMN IF NOT EXISTS solicitada_en TIMESTAMPTZ NOT NULL DEFAULT NOW()');
    await c.query('ALTER TABLE familia_alumnos DROP CONSTRAINT IF EXISTS familia_alumnos_estado_check');
    await c.query("ALTER TABLE familia_alumnos ADD CONSTRAINT familia_alumnos_estado_check CHECK (estado IN ('pendiente', 'aprobada'))");

    // Las cuentas que crea la propia familia vencen a las 48 h si no tienen un hijo aprobado
    await c.query('ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS registro_propio BOOLEAN NOT NULL DEFAULT FALSE');

    // Una novedad "publica" se puede leer sin iniciar sesión
    await c.query('ALTER TABLE novedades ADD COLUMN IF NOT EXISTS publica BOOLEAN NOT NULL DEFAULT FALSE');

    // Aviso para quienes todavía no tienen usuario (texto genérico: la escuela lo puede editar desde Novedades)
    const titulo = '¿Cómo recibo mi usuario y contraseña?';
    const ya = await c.query('SELECT 1 FROM novedades WHERE titulo = $1 AND publica', [titulo]);
    if (!ya.rowCount) {
      await c.query(
        `INSERT INTO novedades (fecha, categoria, titulo, texto, publica)
         VALUES (CURRENT_DATE, 'Institucional', $1, $2, TRUE)`,
        [titulo, 'Los usuarios de los alumnos los crea la escuela una vez que la inscripción está completa. Si te inscribiste, la escuela te tiene que entregar tu nombre de usuario y tu contraseña. Si todavía no los recibiste, consultá en secretaría. Las familias pueden crear su propia cuenta desde "Ingresar" y pedir el vínculo con sus hijos.']
      );
    }

    await c.query('COMMIT');
    console.log('Listo.');
  } catch (err) {
    await c.query('ROLLBACK');
    console.error('Error:', err.message);
    process.exitCode = 1;
  } finally {
    c.release();
    await pool.end();
  }
})();
