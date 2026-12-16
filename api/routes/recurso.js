const express = require('express');
const pool = require('../db/pool');
const { requierePermiso, requiereSesion, sesionOpcional } = require('../middleware/auth');

// Valida un valor según su definición. Devuelve { valor } o { error }.
function validarCampo(nombre, def, bruto) {
  const vacio = bruto === undefined || bruto === null || String(bruto).trim() === '';
  if (vacio) {
    if (def.opcional) return { valor: null };
    return { error: `Falta el campo "${nombre}"` };
  }
  const v = String(bruto).trim();

  if (def.tipo === 'fecha') {
    const f = new Date(v + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(f.getTime()) || f.toISOString().slice(0, 10) !== v) {
      return { error: `"${nombre}" debe ser una fecha válida (AAAA-MM-DD)` };
    }
  } else if (def.tipo === 'hora') {
    if (!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(v)) {
      return { error: `"${nombre}" debe ser una hora válida (HH:MM)` };
    }
  } else if (def.tipo === 'url') {
    // Se acepta http(s) o un archivo del propio sitio (ej.: oferta.html).
    // Cualquier otro esquema ("javascript:", "data:"...) se rechaza porque
    // el link se pone luego en un <a href>.
    const sinBlancos = v.replace(/[\s\u0000-\u001f]/g, '');
    const esquema = /^[a-z][\w+.-]*:/i.test(sinBlancos);
    const otroEsquema = esquema && !/^https?:\/\/\S+$/i.test(sinBlancos);
    if (otroEsquema || sinBlancos.startsWith('//') || sinBlancos.startsWith('\\')) {
      return { error: `"${nombre}" debe empezar con https:// o ser un archivo del sitio (ej.: oferta.html)` };
    }
  }
  if (def.max && v.length > def.max) return { error: `"${nombre}" admite hasta ${def.max} caracteres` };
  if (def.valores && !def.valores.includes(v)) {
    return { error: `"${nombre}" debe ser uno de: ${def.valores.join(', ')}` };
  }
  return { valor: v };
}

function validarCuerpo(campos, cuerpo) {
  const valores = [];
  for (const [nombre, def] of Object.entries(campos)) {
    const r = validarCampo(nombre, def, cuerpo[nombre]);
    if (r.error) return { error: r.error };
    valores.push(r.valor);
  }
  return { valores };
}

function idValido(req, res) {
  const id = Number(req.params.id);
  // Máximo de un INTEGER de Postgres; más que eso la base daría error 500
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
    res.status(400).json({ error: 'Id inválido' });
    return null;
  }
  return id;
}

// Errores de la base que son culpa de los datos enviados, no del servidor
function errorDeDatos(err, res) {
  if (err.code === '23503') { res.status(400).json({ error: 'El curso elegido no existe' }); return true; }
  if (err.code === '23514') { res.status(400).json({ error: 'El destinatario no es válido' }); return true; }
  return false;
}

// Crea el CRUD completo de un recurso. La lectura es pública (con sesión opcional),
// salvo que soloConSesion sea true (entonces hace falta haber iniciado sesión);
// escribir exige el permiso `permiso` (tabla permisos_rol).
// `extras` (opcional) agrega columnas que no salen de `campos`:
//   columnas: nombres de columnas extra
//   leer(body): { valores } o { error } con los valores de esas columnas
//   decorar(fila): agrega datos calculados a cada fila que se devuelve
//   filtro(req): { where, params } para limitar lo que ve cada usuario al leer
function crearRecurso({ tabla, campos, permiso, orden, soloConSesion = false, extras = {} }) {
  const router = express.Router();
  const nombres = Object.keys(campos);
  const cols = [...nombres, ...(extras.columnas || [])];
  const columnas = ['id', ...cols, 'creado_por', 'creado_en'].join(', ');
  const salida = fila => (extras.decorar ? extras.decorar(fila) : fila);

  // Valida el cuerpo y devuelve { cols, valores } o { error }
  async function leerCuerpo(body) {
    const v = validarCuerpo(campos, body);
    if (v.error) return { error: v.error };
    if (!extras.leer) return { valores: v.valores };
    const e = await extras.leer(body);
    if (e.error) return { error: e.error };
    return { valores: [...v.valores, ...e.valores] };
  }

  router.get('/', soloConSesion ? requiereSesion : sesionOpcional, async (req, res, next) => {
    try {
      const f = extras.filtro ? await extras.filtro(req) : { where: '', params: [] };
      const { rows } = await pool.query(
        `SELECT ${columnas} FROM ${tabla} ${f.where ? 'WHERE ' + f.where : ''} ORDER BY ${orden}`, f.params);
      res.json(rows.map(salida));
    } catch (err) { next(err); }
  });

  router.post('/', requierePermiso(permiso), async (req, res, next) => {
    try {
      const { valores, error } = await leerCuerpo(req.body);
      if (error) return res.status(400).json({ error });
      const marcas = valores.map((_, i) => `$${i + 1}`).join(', ');
      const { rows } = await pool.query(
        `INSERT INTO ${tabla} (${cols.join(', ')}, creado_por)
         VALUES (${marcas}, $${valores.length + 1}) RETURNING ${columnas}`,
        [...valores, req.usuario.id]
      );
      res.status(201).json(salida(rows[0]));
    } catch (err) { if (!errorDeDatos(err, res)) next(err); }
  });

  router.put('/:id', requierePermiso(permiso), async (req, res, next) => {
    try {
      const id = idValido(req, res); if (!id) return;
      const { valores, error } = await leerCuerpo(req.body);
      if (error) return res.status(400).json({ error });
      const sets = cols.map((n, i) => `${n} = $${i + 1}`).join(', ');
      const { rows } = await pool.query(
        `UPDATE ${tabla} SET ${sets} WHERE id = $${valores.length + 1} RETURNING ${columnas}`,
        [...valores, id]
      );
      if (!rows[0]) return res.status(404).json({ error: 'No existe' });
      res.json(salida(rows[0]));
    } catch (err) { if (!errorDeDatos(err, res)) next(err); }
  });

  router.delete('/:id', requierePermiso(permiso), async (req, res, next) => {
    try {
      const id = idValido(req, res); if (!id) return;
      const { rowCount } = await pool.query(`DELETE FROM ${tabla} WHERE id = $1`, [id]);
      if (!rowCount) return res.status(404).json({ error: 'No existe' });
      res.json({ ok: true });
    } catch (err) { next(err); }
  });

  return router;
}

module.exports = { crearRecurso, idValido };
