const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../db/pool');
const { firmarToken, requiereSesion, permisosDelUsuario } = require('../middleware/auth');
const { limpiarSinFallar } = require('../vencimientos');

const router = express.Router();

// Hash falso para que tardar lo mismo cuando el usuario no existe
// (así no se puede adivinar qué usuarios existen midiendo el tiempo).
const HASH_FALSO = bcrypt.hashSync('no-es-una-clave-real', 10);

router.post('/login', async (req, res, next) => {
  try {
    const usuario = String(req.body.usuario || '').trim().toLowerCase();
    const clave = String(req.body.clave || '');
    if (!usuario || !clave) return res.status(400).json({ error: 'Completá usuario y clave' });

    await limpiarSinFallar(); // por si la cuenta es de una familia que venció
    const { rows } = await pool.query('SELECT * FROM usuarios WHERE usuario = $1', [usuario]);
    const u = rows[0];
    const ok = await bcrypt.compare(clave, u ? u.clave_hash : HASH_FALSO);

    if (!u || !ok) return res.status(401).json({ error: 'Usuario o clave incorrectos' });
    if (!u.activo) return res.status(403).json({ error: 'Tu usuario está desactivado' });

    res.json({
      token: firmarToken(u),
      usuario: { id: u.id, usuario: u.usuario, nombre: u.nombre, apellido: u.apellido, rol: u.rol, rol_nombre: u.rol_nombre, permisos: await permisosDelUsuario(u) },
    });
  } catch (err) {
    next(err);
  }
});

// Las familias crean su propia cuenta. Después tienen que pedir el vínculo con sus hijos
// (POST /api/solicitudes) y, si en 48 horas no hay ninguno aprobado, la cuenta se elimina.
router.post('/registro-familia', async (req, res, next) => {
  try {
    await limpiarSinFallar();
    const usuario = String(req.body.usuario || '').trim().toLowerCase();
    const nombre = String(req.body.nombre || '').trim();
    const apellido = String(req.body.apellido || '').trim();
    const email = String(req.body.email || '').trim();
    const clave = req.body.clave;
    if (!/^[a-z0-9._-]{3,40}$/.test(usuario)) return res.status(400).json({ error: 'El usuario debe tener 3 a 40 caracteres: letras, números, punto, guion' });
    if (!nombre || nombre.length > 100) return res.status(400).json({ error: 'El nombre es obligatorio (hasta 100 caracteres)' });
    if (!apellido || apellido.length > 100) return res.status(400).json({ error: 'El apellido es obligatorio (hasta 100 caracteres)' });
    if (!email || email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Ingresá un email válido' });
    if (typeof clave !== 'string' || clave.length < 8) return res.status(400).json({ error: 'La clave debe tener al menos 8 caracteres' });
    if (clave.length > 72) return res.status(400).json({ error: 'La clave admite hasta 72 caracteres' });

    const hash = await bcrypt.hash(clave, 10);
    let u;
    try {
      ({ rows: [u] } = await pool.query(
        `INSERT INTO usuarios (usuario, nombre, apellido, email, clave_hash, rol, registro_propio)
         VALUES ($1, $2, $3, $4, $5, 'familia', TRUE) RETURNING *`, [usuario, nombre, apellido, email, hash]));
    } catch (err) {
      if (err.code === '23505') return res.status(409).json({ error: 'Ese usuario ya existe. Elegí otro.' });
      throw err;
    }
    res.status(201).json({
      token: firmarToken(u),
      usuario: { id: u.id, usuario: u.usuario, nombre: u.nombre, apellido: u.apellido, rol: u.rol, rol_nombre: u.rol_nombre, permisos: await permisosDelUsuario(u) },
    });
  } catch (err) { next(err); }
});

// El token vive en el navegador; cerrar sesión es descartarlo.
// La ruta existe para que el frontend tenga un punto único de salida.
router.post('/logout', requiereSesion, (req, res) => {
  res.json({ ok: true });
});

const SQL_CURSO = `c.id AS curso_id, c.anio, c.division, c.especialidad, c.turno,
  c.anio::text || '° ' || c.division || ' · ' || c.especialidad AS etiqueta`;
const armarCurso = f => (f.curso_id ? { id: f.curso_id, anio: f.anio, division: f.division, especialidad: f.especialidad, turno: f.turno, etiqueta: f.etiqueta } : null);

// Datos del usuario que inició sesión: persona, rol, permisos y, según el rol,
// su curso (alumno) o sus hijos con el curso de cada uno (familia).
router.get('/yo', requiereSesion, async (req, res, next) => {
  try {
    const { id, usuario, nombre, apellido, email, curso_id, rol, rol_nombre, permisos, creado_en } = req.usuario;
    const datos = { id, usuario, nombre, apellido, email, rol, rol_nombre, permisos, creado_en };

    if (rol === 'alumno' && curso_id) {
      const { rows } = await pool.query(`SELECT ${SQL_CURSO} FROM cursos c WHERE c.id = $1`, [curso_id]);
      datos.curso = rows[0] ? armarCurso(rows[0]) : null;
    }
    if (rol === 'familia') {
      const { rows } = await pool.query(
        `SELECT a.id, a.nombre, a.apellido, ${SQL_CURSO}
           FROM familia_alumnos f
           JOIN usuarios a ON a.id = f.alumno_id
           LEFT JOIN cursos c ON c.id = a.curso_id
          WHERE f.familia_id = $1 AND f.estado = 'aprobada' ORDER BY a.apellido, a.nombre`, [id]);
      datos.hijos = rows.map(h => ({ id: h.id, nombre: h.nombre, apellido: h.apellido, curso: armarCurso(h) }));
      // Una cuenta que creó la propia familia se elimina a las 48 h si no tiene ningún hijo aprobado
      if (req.usuario.registro_propio && !datos.hijos.length) {
        datos.vence_en = new Date(new Date(creado_en).getTime() + 48 * 3600 * 1000).toISOString();
      }
    }
    res.json(datos);
  } catch (err) { next(err); }
});

module.exports = router;
