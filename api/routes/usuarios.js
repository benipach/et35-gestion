const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../db/pool');
const { requierePermiso } = require('../middleware/auth');
const { idValido } = require('./recurso');

const router = express.Router();
const ROLES = ['direccion', 'preceptoria', 'lector'];
const PUBLICO = 'id, usuario, nombre, rol, activo, creado_en'; // nunca clave_hash

router.use(requierePermiso('usuarios'));

function validarClave(clave) {
  if (typeof clave !== 'string' || clave.length < 8) return 'La clave debe tener al menos 8 caracteres';
  if (clave.length > 72) return 'La clave admite hasta 72 caracteres'; // límite de bcrypt
  return null;
}

router.get('/', async (req, res, next) => {
  try {
    const { rows } = await pool.query(`SELECT ${PUBLICO} FROM usuarios ORDER BY id`);
    res.json(rows);
  } catch (err) { next(err); }
});

router.post('/', async (req, res, next) => {
  try {
    const usuario = String(req.body.usuario || '').trim().toLowerCase();
    const nombre = String(req.body.nombre || '').trim();
    const { rol, clave } = req.body;

    if (!/^[a-z0-9._-]{3,40}$/.test(usuario)) {
      return res.status(400).json({ error: 'El usuario debe tener 3 a 40 caracteres: letras, números, punto, guion' });
    }
    if (!nombre || nombre.length > 100) return res.status(400).json({ error: 'El nombre es obligatorio (hasta 100 caracteres)' });
    if (!ROLES.includes(rol)) return res.status(400).json({ error: `El rol debe ser uno de: ${ROLES.join(', ')}` });
    const errClave = validarClave(clave);
    if (errClave) return res.status(400).json({ error: errClave });

    const hash = await bcrypt.hash(clave, 10);
    const { rows } = await pool.query(
      `INSERT INTO usuarios (usuario, nombre, clave_hash, rol) VALUES ($1, $2, $3, $4) RETURNING ${PUBLICO}`,
      [usuario, nombre, hash, rol]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Ese usuario ya existe' });
    next(err);
  }
});

// Edita nombre, rol y, si viene, la clave.
router.put('/:id', async (req, res, next) => {
  try {
    const id = idValido(req, res); if (!id) return;
    const nombre = String(req.body.nombre || '').trim();
    const { rol, clave } = req.body;

    if (!nombre || nombre.length > 100) return res.status(400).json({ error: 'El nombre es obligatorio (hasta 100 caracteres)' });
    if (!ROLES.includes(rol)) return res.status(400).json({ error: `El rol debe ser uno de: ${ROLES.join(', ')}` });
    if (id === req.usuario.id && rol !== 'direccion') {
      return res.status(400).json({ error: 'No podés sacarte a vos mismo el rol de Dirección' });
    }

    let rows;
    if (clave !== undefined && clave !== '') {
      const errClave = validarClave(clave);
      if (errClave) return res.status(400).json({ error: errClave });
      const hash = await bcrypt.hash(clave, 10);
      ({ rows } = await pool.query(
        `UPDATE usuarios SET nombre = $1, rol = $2, clave_hash = $3 WHERE id = $4 RETURNING ${PUBLICO}`,
        [nombre, rol, hash, id]
      ));
    } else {
      ({ rows } = await pool.query(
        `UPDATE usuarios SET nombre = $1, rol = $2 WHERE id = $3 RETURNING ${PUBLICO}`,
        [nombre, rol, id]
      ));
    }
    if (!rows[0]) return res.status(404).json({ error: 'No existe' });
    res.json(rows[0]);
  } catch (err) { next(err); }
});

router.patch('/:id/activo', async (req, res, next) => {
  try {
    const id = idValido(req, res); if (!id) return;
    if (typeof req.body.activo !== 'boolean') return res.status(400).json({ error: '"activo" debe ser true o false' });
    if (id === req.usuario.id && !req.body.activo) {
      return res.status(400).json({ error: 'No podés desactivarte a vos mismo' });
    }
    const { rows } = await pool.query(
      `UPDATE usuarios SET activo = $1 WHERE id = $2 RETURNING ${PUBLICO}`,
      [req.body.activo, id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'No existe' });
    res.json(rows[0]);
  } catch (err) { next(err); }
});

module.exports = router;
