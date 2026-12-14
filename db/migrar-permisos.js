// Agrega la tabla de permisos por rol a una base que ya existe.
// Uso: node db/migrar-permisos.js   (se puede correr más de una vez)
const pool = require('../api/db/pool');

(async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS permisos_rol (
      rol      VARCHAR(20) NOT NULL CHECK (rol IN ('direccion', 'preceptoria', 'lector')),
      permiso  VARCHAR(20) NOT NULL CHECK (permiso IN ('novedades', 'mesas', 'documentos', 'usuarios')),
      PRIMARY KEY (rol, permiso)
    )`);
  const r = await pool.query(`
    INSERT INTO permisos_rol (rol, permiso) VALUES
      ('direccion', 'novedades'), ('direccion', 'mesas'), ('direccion', 'documentos'), ('direccion', 'usuarios'),
      ('preceptoria', 'mesas')
    ON CONFLICT DO NOTHING`);
  console.log(r.rowCount ? `Permisos iniciales cargados (${r.rowCount}).` : 'Los permisos ya estaban cargados, sin cambios.');
  await pool.end();
})().catch((e) => { console.error('ERROR:', e.message); process.exit(1); });
