const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../db/pool');
const { firmarToken, requiereSesion, permisosDe } = require('../middleware/auth');

const router = express.Router();

// Hash falso para que tardar lo mismo cuando el usuario no existe
// (así no se puede adivinar qué usuarios existen midiendo el tiempo).
const HASH_FALSO = bcrypt.hashSync('no-es-una-clave-real', 10);

router.post('/login', async (req, res, next) => {
  try {
    const usuario = String(req.body.usuario || '').trim().toLowerCase();
    const clave = String(req.body.clave || '');
    if (!usuario || !clave) return res.status(400).json({ error: 'Completá usuario y clave' });

    const { rows } = await pool.query('SELECT * FROM usuarios WHERE usuario = $1', [usuario]);
    const u = rows[0];
    const ok = await bcrypt.compare(clave, u ? u.clave_hash : HASH_FALSO);

    if (!u || !ok) return res.status(401).json({ error: 'Usuario o clave incorrectos' });
    if (!u.activo) return res.status(403).json({ error: 'Tu usuario está desactivado' });

    res.json({
      token: firmarToken(u),
      usuario: { id: u.id, usuario: u.usuario, nombre: u.nombre, rol: u.rol, permisos: await permisosDe(u.rol) },
    });
  } catch (err) {
    next(err);
  }
});

// El token vive en el navegador; cerrar sesión es descartarlo.
// La ruta existe para que el frontend tenga un punto único de salida.
router.post('/logout', requiereSesion, (req, res) => {
  res.json({ ok: true });
});

router.get('/yo', requiereSesion, (req, res) => {
  const { id, usuario, nombre, rol, permisos } = req.usuario;
  res.json({ id, usuario, nombre, rol, permisos });
});

module.exports = router;
