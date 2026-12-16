const express = require('express');
const pool = require('../db/pool');
const { requiereSesion, requierePermiso } = require('../middleware/auth');
const { limpiarSinFallar } = require('../vencimientos');

// Solicitudes de vínculo entre una familia y un alumno.
// La familia pide con el nombre de usuario del alumno; la escuela (permiso "usuarios") aprueba o rechaza.
// Si en 48 horas no se aprobó, se borra sola (api/vencimientos.js).
const router = express.Router();
router.use(requiereSesion);

const LIMITE_PENDIENTES = 10;
const SQL_CURSO = "c.anio::text || '° ' || c.division || ' · ' || c.especialidad";
const id2 = (req, res, nombre) => {
  const n = Number(req.params[nombre]);
  if (!Number.isInteger(n) || n < 1 || n > 2147483647) { res.status(400).json({ error: 'Id inválido' }); return null; }
  return n;
};

// Lo que ve la familia: sus pedidos y sus hijos aprobados
router.get('/mias', async (req, res, next) => {
  try {
    if (req.usuario.rol !== 'familia') return res.status(403).json({ error: 'Solo para cuentas de familia' });
    await limpiarSinFallar();
    const { rows } = await pool.query(
      `SELECT f.alumno_id, a.nombre, a.apellido, f.estado, f.solicitada_en,
              CASE WHEN f.estado = 'pendiente' THEN f.solicitada_en + INTERVAL '48 hours' END AS vence_en,
              ${SQL_CURSO} AS curso
         FROM familia_alumnos f
         JOIN usuarios a ON a.id = f.alumno_id
         LEFT JOIN cursos c ON c.id = a.curso_id
        WHERE f.familia_id = $1 ORDER BY f.solicitada_en`, [req.usuario.id]);
    res.json(rows);
  } catch (err) { next(err); }
});

// Lo que ve un alumno: qué familias pidieron vincularse con él (solo informa; aprueba la escuela).
// Se muestra nombre y apellido de la familia, nunca su email ni su usuario.
router.get('/para-mi', async (req, res, next) => {
  try {
    if (req.usuario.rol !== 'alumno') return res.status(403).json({ error: 'Solo para cuentas de alumno' });
    await limpiarSinFallar();
    const { rows } = await pool.query(
      `SELECT fa.nombre, fa.apellido, f.estado, f.solicitada_en,
              CASE WHEN f.estado = 'pendiente' THEN f.solicitada_en + INTERVAL '48 hours' END AS vence_en
         FROM familia_alumnos f JOIN usuarios fa ON fa.id = f.familia_id
        WHERE f.alumno_id = $1 ORDER BY f.solicitada_en`, [req.usuario.id]);
    res.json(rows);
  } catch (err) { next(err); }
});

// La familia pide vincularse con un alumno, por su nombre de usuario
router.post('/', async (req, res, next) => {
  try {
    if (req.usuario.rol !== 'familia') return res.status(403).json({ error: 'Solo las cuentas de familia pueden pedir un vínculo' });
    const alumno = String(req.body.alumno || '').trim().toLowerCase();
    if (!alumno) return res.status(400).json({ error: 'Escribí el nombre de usuario del alumno' });

    const a = await pool.query("SELECT id, nombre, apellido FROM usuarios WHERE usuario = $1 AND rol = 'alumno' AND activo", [alumno]);
    if (!a.rows[0]) return res.status(404).json({ error: 'No encontramos un alumno con ese usuario. Pedíselo al alumno o consultá en secretaría.' });

    const pend = await pool.query("SELECT COUNT(*)::int AS n FROM familia_alumnos WHERE familia_id = $1 AND estado = 'pendiente'", [req.usuario.id]);
    if (pend.rows[0].n >= LIMITE_PENDIENTES) return res.status(400).json({ error: 'Tenés demasiadas solicitudes pendientes' });

    const r = await pool.query(
      `INSERT INTO familia_alumnos (familia_id, alumno_id, estado) VALUES ($1, $2, 'pendiente')
       ON CONFLICT DO NOTHING RETURNING alumno_id`, [req.usuario.id, a.rows[0].id]);
    if (!r.rows[0]) return res.status(409).json({ error: 'Ya pediste (o ya tenés) el vínculo con ese alumno' });
    res.status(201).json({ alumno_id: a.rows[0].id, nombre: a.rows[0].nombre, apellido: a.rows[0].apellido, estado: 'pendiente' });
  } catch (err) { next(err); }
});

// La familia cancela un pedido que todavía no se aprobó
router.delete('/mias/:alumnoId', async (req, res, next) => {
  try {
    if (req.usuario.rol !== 'familia') return res.status(403).json({ error: 'Solo para cuentas de familia' });
    const alumnoId = id2(req, res, 'alumnoId'); if (!alumnoId) return;
    const { rows } = await pool.query(
      "DELETE FROM familia_alumnos WHERE familia_id = $1 AND alumno_id = $2 AND estado = 'pendiente' RETURNING alumno_id",
      [req.usuario.id, alumnoId]);
    if (!rows[0]) return res.status(404).json({ error: 'No hay una solicitud pendiente con ese alumno' });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// ---- Desde acá, solo quien gestiona usuarios ----

router.get('/', requierePermiso('usuarios'), async (req, res, next) => {
  try {
    await limpiarSinFallar();
    const { rows } = await pool.query(
      `SELECT f.familia_id, f.alumno_id, f.solicitada_en, f.solicitada_en + INTERVAL '48 hours' AS vence_en,
              fa.usuario AS familia_usuario, fa.nombre AS familia_nombre, fa.apellido AS familia_apellido, fa.email AS familia_email,
              al.usuario AS alumno_usuario, al.nombre AS alumno_nombre, al.apellido AS alumno_apellido,
              ${SQL_CURSO} AS alumno_curso
         FROM familia_alumnos f
         JOIN usuarios fa ON fa.id = f.familia_id
         JOIN usuarios al ON al.id = f.alumno_id
         LEFT JOIN cursos c ON c.id = al.curso_id
        WHERE f.estado = 'pendiente' ORDER BY f.solicitada_en`);
    res.json(rows);
  } catch (err) { next(err); }
});

router.post('/:familiaId/:alumnoId/aprobar', requierePermiso('usuarios'), async (req, res, next) => {
  try {
    const familiaId = id2(req, res, 'familiaId'); if (!familiaId) return;
    const alumnoId = id2(req, res, 'alumnoId'); if (!alumnoId) return;
    const { rows } = await pool.query(
      "UPDATE familia_alumnos SET estado = 'aprobada' WHERE familia_id = $1 AND alumno_id = $2 AND estado = 'pendiente' RETURNING familia_id",
      [familiaId, alumnoId]);
    if (!rows[0]) return res.status(404).json({ error: 'No hay una solicitud pendiente (puede que ya venciera)' });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.delete('/:familiaId/:alumnoId', requierePermiso('usuarios'), async (req, res, next) => {
  try {
    const familiaId = id2(req, res, 'familiaId'); if (!familiaId) return;
    const alumnoId = id2(req, res, 'alumnoId'); if (!alumnoId) return;
    const { rows } = await pool.query(
      "DELETE FROM familia_alumnos WHERE familia_id = $1 AND alumno_id = $2 AND estado = 'pendiente' RETURNING familia_id",
      [familiaId, alumnoId]);
    if (!rows[0]) return res.status(404).json({ error: 'No hay una solicitud pendiente' });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

module.exports = router;
