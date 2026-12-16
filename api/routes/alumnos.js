const express = require('express');
const pool = require('../db/pool');
const { requiereSesion } = require('../middleware/auth');

const router = express.Router();

// Listado general de alumnos (mismos datos que la tabla de usuarios, solo los
// campos que no son sensibles: nombre, apellido y curso). Pide sesión iniciada.
router.get('/', requiereSesion, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT u.nombre, u.apellido, c.id AS curso_id, c.anio, c.division, c.especialidad, c.turno,
              c.anio::text || '° ' || c.division || ' · ' || c.especialidad AS curso
         FROM usuarios u
         LEFT JOIN cursos c ON c.id = u.curso_id
        WHERE u.rol = 'alumno' AND u.activo
        ORDER BY c.anio NULLS LAST, c.especialidad, NULLIF(regexp_replace(c.division, '\\D', '', 'g'), '')::int, u.apellido, u.nombre`);
    res.json(rows);
  } catch (err) { next(err); }
});

module.exports = router;
