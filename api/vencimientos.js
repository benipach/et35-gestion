const pool = require('./db/pool');

// Limpieza de lo que venció a las 48 horas:
//  - una solicitud de vínculo que la escuela no aprobó
//  - una cuenta de familia creada por la propia familia que sigue sin ningún hijo aprobado
// No hay tareas programadas en el hosting gratuito, así que esto se llama al iniciar sesión,
// al registrarse, al mirar solicitudes y cada tanto desde el servidor (api/index.js).
async function limpiarVencidos() {
  await pool.query("DELETE FROM familia_alumnos WHERE estado = 'pendiente' AND solicitada_en < NOW() - INTERVAL '48 hours'");
  await pool.query(
    `DELETE FROM usuarios u
      WHERE u.rol = 'familia' AND u.registro_propio AND u.creado_en < NOW() - INTERVAL '48 hours'
        AND NOT EXISTS (SELECT 1 FROM familia_alumnos f WHERE f.familia_id = u.id AND f.estado = 'aprobada')`);
}

// Versión que nunca rompe el pedido que la llama
const limpiarSinFallar = () => limpiarVencidos().catch(err => console.error('No se pudo limpiar lo vencido:', err.message));

module.exports = { limpiarVencidos, limpiarSinFallar };
