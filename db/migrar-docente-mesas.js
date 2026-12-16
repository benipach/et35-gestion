// El rol Docente puede publicar, editar y borrar mesas de examen.
// Uso: node db/migrar-docente-mesas.js   (se puede correr más de una vez)
const pool = require('../api/db/pool');

(async () => {
  try {
    await pool.query("INSERT INTO permisos_rol (rol, permiso) VALUES ('docente', 'mesas') ON CONFLICT DO NOTHING");
    console.log('Listo. El rol Docente tiene el permiso de mesas.');
  } catch (err) {
    console.error('Error:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
