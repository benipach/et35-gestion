const express = require('express');
const pool = require('../db/pool');
const { requierePermiso } = require('../middleware/auth');

const router = express.Router();
const ROLES = ['rectoria', 'regencia', 'secretaria', 'docente', 'alumno', 'familia'];
const PERMISOS = ['novedades', 'mesas', 'documentos', 'usuarios'];

// La matriz de permisos de los roles es FIJA: se carga al crear la base
// (db/schema.sql) y acá solo se lee, para mostrarla como referencia y para
// tildar los permisos de cada rol en el formulario de usuarios.
// Para dar permisos distintos a una persona se usa el rol "personalizado".
router.use(requierePermiso('usuarios'));

router.get('/', async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT rol, permiso FROM permisos_rol');
    const matriz = Object.fromEntries(ROLES.map(r => [r, []]));
    for (const f of rows) matriz[f.rol].push(f.permiso);
    for (const r of ROLES) matriz[r].sort();
    res.json({ roles: ROLES, permisos: PERMISOS, matriz });
  } catch (err) { next(err); }
});

module.exports = router;
