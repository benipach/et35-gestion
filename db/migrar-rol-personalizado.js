// Permite usuarios con rol "personalizado": permisos propios y un nombre de rol a elección.
// Uso: node db/migrar-rol-personalizado.js   (se puede correr más de una vez)
const pool = require('../api/db/pool');

(async () => {
  await pool.query(`
    ALTER TABLE usuarios
      ADD COLUMN IF NOT EXISTS permisos_propios TEXT[],
      ADD COLUMN IF NOT EXISTS rol_nombre VARCHAR(40)`);
  await pool.query(`
    ALTER TABLE usuarios
      DROP CONSTRAINT IF EXISTS usuarios_rol_check,
      DROP CONSTRAINT IF EXISTS usuarios_permisos_validos,
      DROP CONSTRAINT IF EXISTS usuarios_personalizado_completo`);
  await pool.query(`
    ALTER TABLE usuarios
      ADD CONSTRAINT usuarios_rol_check
        CHECK (rol IN ('direccion', 'preceptoria', 'lector', 'personalizado')),
      ADD CONSTRAINT usuarios_permisos_validos
        CHECK (permisos_propios IS NULL OR permisos_propios <@ ARRAY['novedades', 'mesas', 'documentos', 'usuarios']::text[]),
      ADD CONSTRAINT usuarios_personalizado_completo
        CHECK (rol <> 'personalizado' OR (permisos_propios IS NOT NULL AND rol_nombre IS NOT NULL AND rol_nombre <> ''))`);
  console.log('Rol personalizado listo.');
  await pool.end();
})().catch((e) => { console.error('ERROR:', e.message); process.exit(1); });
