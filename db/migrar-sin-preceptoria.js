// Unifica "Preceptoría" con "Secretaría": las dos publican novedades (generales
// o avisos como "falta tal profesor") y cargan mesas, así que queda un solo rol.
// Uso: node db/migrar-sin-preceptoria.js   (se puede correr más de una vez)
const pool = require('../api/db/pool');

const ROLES = "'rectoria', 'secretaria', 'docente', 'alumno', 'familia', 'personalizado'";
const ROLES_MATRIZ = "'rectoria', 'secretaria', 'docente', 'alumno', 'familia'";

(async () => {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    await c.query('ALTER TABLE usuarios DROP CONSTRAINT IF EXISTS usuarios_rol_check');
    await c.query('ALTER TABLE permisos_rol DROP CONSTRAINT IF EXISTS permisos_rol_rol_check');
    const r = await c.query("UPDATE usuarios SET rol = 'secretaria' WHERE rol = 'preceptoria'");
    await c.query("DELETE FROM permisos_rol WHERE rol = 'preceptoria'");
    await c.query(`ALTER TABLE usuarios ADD CONSTRAINT usuarios_rol_check CHECK (rol IN (${ROLES}))`);
    await c.query(`ALTER TABLE permisos_rol ADD CONSTRAINT permisos_rol_rol_check CHECK (rol IN (${ROLES_MATRIZ}))`);
    await c.query('COMMIT');
    console.log(`Listo. Usuarios que pasaron de Preceptoría a Secretaría: ${r.rowCount}.`);
  } catch (err) {
    await c.query('ROLLBACK');
    console.error('Error:', err.message);
    process.exitCode = 1;
  } finally {
    c.release();
    await pool.end();
  }
})();
