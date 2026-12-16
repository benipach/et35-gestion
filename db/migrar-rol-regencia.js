// Agrega el rol "Regencia" con los mismos permisos que Rectoría (en la tabla se ven juntos).
// Uso: node db/migrar-rol-regencia.js   (se puede correr más de una vez)
const pool = require('../api/db/pool');

const ROLES = "'rectoria', 'regencia', 'secretaria', 'docente', 'alumno', 'familia', 'personalizado'";
const ROLES_MATRIZ = "'rectoria', 'regencia', 'secretaria', 'docente', 'alumno', 'familia'";

(async () => {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    await c.query('ALTER TABLE usuarios DROP CONSTRAINT IF EXISTS usuarios_rol_check');
    await c.query('ALTER TABLE permisos_rol DROP CONSTRAINT IF EXISTS permisos_rol_rol_check');
    await c.query(`ALTER TABLE usuarios ADD CONSTRAINT usuarios_rol_check CHECK (rol IN (${ROLES}))`);
    await c.query(`ALTER TABLE permisos_rol ADD CONSTRAINT permisos_rol_rol_check CHECK (rol IN (${ROLES_MATRIZ}))`);
    await c.query(`INSERT INTO permisos_rol (rol, permiso)
                   SELECT 'regencia', permiso FROM permisos_rol WHERE rol = 'rectoria'
                   ON CONFLICT DO NOTHING`);
    await c.query('COMMIT');
    console.log('Listo. Rol Regencia agregado con los permisos de Rectoría.');
  } catch (err) {
    await c.query('ROLLBACK');
    console.error('Error:', err.message);
    process.exitCode = 1;
  } finally {
    c.release();
    await pool.end();
  }
})();
