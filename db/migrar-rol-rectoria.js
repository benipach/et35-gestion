// Renombra el rol "direccion" a "rectoria" (valor guardado en la base).
// Uso: node db/migrar-rol-rectoria.js   (se puede correr más de una vez)
const pool = require('../api/db/pool');

(async () => {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    await c.query('ALTER TABLE usuarios DROP CONSTRAINT IF EXISTS usuarios_rol_check');
    await c.query('ALTER TABLE permisos_rol DROP CONSTRAINT IF EXISTS permisos_rol_rol_check');
    const u = await c.query("UPDATE usuarios SET rol = 'rectoria' WHERE rol = 'direccion'");
    const p = await c.query("UPDATE permisos_rol SET rol = 'rectoria' WHERE rol = 'direccion'");
    const n = await c.query("UPDATE usuarios SET nombre = 'Rectoría' WHERE usuario = 'rectoria' AND nombre = 'Dirección'");
    await c.query(`ALTER TABLE usuarios ADD CONSTRAINT usuarios_rol_check
      CHECK (rol IN ('rectoria', 'secretaria', 'preceptoria', 'lector', 'personalizado'))`);
    await c.query(`ALTER TABLE permisos_rol ADD CONSTRAINT permisos_rol_rol_check
      CHECK (rol IN ('rectoria', 'secretaria', 'preceptoria', 'lector'))`);
    await c.query('COMMIT');
    console.log(`Rol renombrado: ${u.rowCount} usuarios, ${p.rowCount} permisos, ${n.rowCount} nombres de prueba.`);
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
    await pool.end();
  }
})().catch((e) => { console.error('ERROR:', e.message); process.exit(1); });
