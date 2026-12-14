const express = require('express');
const pool = require('../db/pool');
const { requierePermiso } = require('../middleware/auth');

const router = express.Router();
const ROLES = ['direccion', 'preceptoria', 'lector'];
const PERMISOS = ['novedades', 'mesas', 'documentos', 'usuarios'];

// Solo quien puede gestionar usuarios ve y cambia la matriz de permisos.
router.use(requierePermiso('usuarios'));

async function leerMatriz() {
  const { rows } = await pool.query('SELECT rol, permiso FROM permisos_rol');
  const matriz = Object.fromEntries(ROLES.map(r => [r, []]));
  for (const f of rows) matriz[f.rol].push(f.permiso);
  for (const r of ROLES) matriz[r].sort();
  return matriz;
}

router.get('/', async (req, res, next) => {
  try {
    res.json({ roles: ROLES, permisos: PERMISOS, matriz: await leerMatriz() });
  } catch (err) { next(err); }
});

// Reemplaza la matriz completa: { matriz: { direccion: [...], preceptoria: [...], lector: [...] } }
router.put('/', async (req, res, next) => {
  const cliente = await pool.connect().catch(next);
  if (!cliente) return;
  try {
    const matriz = req.body && req.body.matriz;
    if (!matriz || typeof matriz !== 'object' || Array.isArray(matriz)) {
      return res.status(400).json({ error: 'Falta la matriz de permisos' });
    }
    const filas = [];
    for (const rol of ROLES) {
      const lista = matriz[rol];
      if (!Array.isArray(lista)) return res.status(400).json({ error: `Falta la lista de permisos de "${rol}"` });
      for (const p of lista) {
        if (!PERMISOS.includes(p)) return res.status(400).json({ error: `Permiso desconocido: "${p}"` });
        filas.push([rol, p]);
      }
    }
    // Dirección siempre conserva "usuarios": si no, nadie podría volver a cambiar nada.
    if (!(matriz.direccion || []).includes('usuarios')) {
      return res.status(400).json({ error: 'Dirección no puede perder el permiso de gestionar usuarios' });
    }

    await cliente.query('BEGIN');
    await cliente.query('DELETE FROM permisos_rol');
    const sinRepetir = new Map(filas.map(f => [f.join('|'), f])); // por si llega un permiso repetido
    for (const [rol, p] of sinRepetir.values()) {
      await cliente.query('INSERT INTO permisos_rol (rol, permiso) VALUES ($1, $2)', [rol, p]);
    }
    await cliente.query('COMMIT');
    res.json({ roles: ROLES, permisos: PERMISOS, matriz: await leerMatriz() });
  } catch (err) {
    await cliente.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    cliente.release();
  }
});

module.exports = router;
