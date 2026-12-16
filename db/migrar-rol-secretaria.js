// Agrega el rol "secretaria" (novedades + mesas de examen).
// Uso: node db/migrar-rol-secretaria.js   (se puede correr más de una vez)
const pool = require('../api/db/pool');

(async () => {
  await pool.query(`
    ALTER TABLE usuarios DROP CONSTRAINT IF EXISTS usuarios_rol_check,
      ADD CONSTRAINT usuarios_rol_check
        CHECK (rol IN ('direccion', 'secretaria', 'preceptoria', 'lector', 'personalizado'))`);
  await pool.query(`
    ALTER TABLE permisos_rol DROP CONSTRAINT IF EXISTS permisos_rol_rol_check,
      ADD CONSTRAINT permisos_rol_rol_check
        CHECK (rol IN ('direccion', 'secretaria', 'preceptoria', 'lector'))`);
  const r = await pool.query(`
    INSERT INTO permisos_rol (rol, permiso) VALUES ('secretaria', 'novedades'), ('secretaria', 'mesas')
    ON CONFLICT DO NOTHING`);
  console.log(`Rol secretaria listo (${r.rowCount} permisos nuevos).`);
  await pool.end();
})().catch((e) => { console.error('ERROR:', e.message); process.exit(1); });
