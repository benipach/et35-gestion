const express = require('express');
const pool = require('../db/pool');

const router = express.Router();

// Lista fija de cursos para elegir. Es pública: no tiene datos de personas.
router.get('/', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, anio, division, especialidad, turno, a_confirmar,
              anio::text || '° ' || division || ' · ' || especialidad AS etiqueta
         FROM cursos ORDER BY anio, especialidad, NULLIF(regexp_replace(division, '\\D', '', 'g'), '')::int, division`);
    res.json(rows);
  } catch (err) { next(err); }
});

module.exports = router;
