const pool = require('./db/pool');

// A qué cursos y años pertenece un usuario, para saber qué novedades dirigidas le corresponden:
//  - un alumno: su curso
//  - una familia: los cursos de sus hijos
// Devuelve { cursos: [ids] } (de ahí salen turno, especialidad y año).
async function alcanceDe(u) {
  let rows = [];
  if (u.rol === 'alumno' && u.curso_id) {
    ({ rows } = await pool.query('SELECT id, anio FROM cursos WHERE id = $1', [u.curso_id]));
  } else if (u.rol === 'familia') {
    ({ rows } = await pool.query(
      `SELECT DISTINCT c.id, c.anio
         FROM familia_alumnos f
         JOIN usuarios a ON a.id = f.alumno_id AND a.activo
         JOIN cursos c ON c.id = a.curso_id
        WHERE f.familia_id = $1 AND f.estado = 'aprobada'`, [u.id]));
  }
  return { cursos: rows.map(r => r.id) };
}

module.exports = { alcanceDe };
