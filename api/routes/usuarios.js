const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../db/pool');
const { requierePermiso, permisosDe } = require('../middleware/auth');
const { idValido } = require('./recurso');

const router = express.Router();
const ROLES = ['rectoria', 'regencia', 'secretaria', 'docente', 'alumno', 'familia', 'personalizado'];
const PERMISOS = ['novedades', 'mesas', 'documentos', 'usuarios'];
// Lo que se devuelve de cada usuario (nunca clave_hash). "hijos" son los ids de los alumnos de una familia.
const PUBLICO = `id, usuario, nombre, apellido, email, curso_id, rol, rol_nombre, permisos_propios, activo, creado_en,
  ARRAY(SELECT alumno_id FROM familia_alumnos WHERE familia_id = usuarios.id AND estado = 'aprobada' ORDER BY alumno_id) AS hijos`;

// Rol y permisos. Un rol estándar sigue la matriz de permisos_rol; "personalizado"
// trae sus propios permisos y un nombre a elección.
// Devuelve { error } o { rol, rol_nombre, permisos_propios }.
function validarRol(body) {
  const { rol } = body;
  if (!ROLES.includes(rol)) return { error: `El rol debe ser uno de: ${ROLES.join(', ')}` };
  if (rol !== 'personalizado') return { rol, rol_nombre: null, permisos_propios: null };

  const nombreRol = String(body.rol_nombre || '').trim();
  if (!nombreRol || nombreRol.length > 40) return { error: 'Ponele un nombre al rol personalizado (hasta 40 caracteres)' };
  if (!Array.isArray(body.permisos)) return { error: 'Faltan los permisos del rol personalizado' };
  for (const p of body.permisos) {
    if (!PERMISOS.includes(p)) return { error: `Permiso desconocido: "${p}"` };
  }
  return { rol, rol_nombre: nombreRol, permisos_propios: [...new Set(body.permisos)] };
}

// Nombre, apellido y email (obligatorios): los comparten el alta y la edición.
// Devuelve { error } o { nombre, apellido, email }.
function validarPersona(body) {
  const nombre = String(body.nombre || '').trim();
  const apellido = String(body.apellido || '').trim();
  const email = String(body.email || '').trim();
  if (!nombre || nombre.length > 100) return { error: 'El nombre es obligatorio (hasta 100 caracteres)' };
  if (!apellido || apellido.length > 100) return { error: 'El apellido es obligatorio (hasta 100 caracteres)' };
  if (!email) return { error: 'El email es obligatorio' };
  if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'El email no es válido' };
  return { nombre, apellido, email };
}

const vacio = v => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
const entero = v => Number.isInteger(v) && v >= 1 && v <= 2147483647;

// El curso es solo de los alumnos y los hijos son solo de las familias.
// Devuelve { error } o { curso_id, hijos }.
function validarVinculos(body, rol) {
  let curso_id = null;
  let hijos = [];

  if (rol === 'alumno') {
    curso_id = Number(body.curso_id);
    if (vacio(body.curso_id) || !entero(curso_id)) return { error: 'Elegí el curso del alumno' };
  } else if (!vacio(body.curso_id)) {
    return { error: 'Solo los alumnos tienen curso' };
  }

  if (rol === 'familia') {
    if (!vacio(body.hijos)) {
      if (!Array.isArray(body.hijos) || !body.hijos.every(entero)) return { error: 'Los hijos tienen que ser una lista de usuarios alumno' };
      hijos = [...new Set(body.hijos)];
    }
  } else if (!vacio(body.hijos)) {
    return { error: 'Solo las familias tienen hijos' };
  }
  return { curso_id, hijos };
}

// Deja los vínculos de familia coherentes con el rol que quedó guardado
async function sincronizarVinculos(c, id, rol, hijos) {
  if (rol !== 'familia') {
    await c.query('DELETE FROM familia_alumnos WHERE familia_id = $1', [id]);
  } else {
    // Lo que se tilda en el panel queda aprobado; las solicitudes pendientes se conservan
    await c.query("DELETE FROM familia_alumnos WHERE familia_id = $1 AND estado = 'aprobada' AND NOT (alumno_id = ANY($2::int[]))", [id, hijos]);
    for (const h of hijos) {
      await c.query(`INSERT INTO familia_alumnos (familia_id, alumno_id, estado) VALUES ($1, $2, 'aprobada')
                     ON CONFLICT (familia_id, alumno_id) DO UPDATE SET estado = 'aprobada'`, [id, h]);
    }
  }
  // Si dejó de ser alumno, deja de ser hijo de cualquier familia
  if (rol !== 'alumno') await c.query('DELETE FROM familia_alumnos WHERE alumno_id = $1', [id]);
}

// Todos los hijos indicados tienen que existir y ser alumnos
async function hijosValidos(hijos) {
  if (!hijos.length) return true;
  const { rows } = await pool.query("SELECT COUNT(*)::int AS n FROM usuarios WHERE id = ANY($1::int[]) AND rol = 'alumno'", [hijos]);
  return rows[0].n === hijos.length;
}

function errorDeDatos(err, res) {
  if (err.code === '23505') { res.status(409).json({ error: 'Ese usuario ya existe' }); return true; }
  if (err.code === '23503') { res.status(400).json({ error: 'El curso o el alumno elegido no existe' }); return true; }
  return false;
}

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
  const c = await pool.connect().catch(next);
  if (!c) return;
  try {
    const usuario = String(req.body.usuario || '').trim().toLowerCase();
    const { clave } = req.body;
    const p = validarPersona(req.body);
    const ro = validarRol(req.body);

    if (!/^[a-z0-9._-]{3,40}$/.test(usuario)) {
      return res.status(400).json({ error: 'El usuario debe tener 3 a 40 caracteres: letras, números, punto, guion' });
    }
    if (p.error) return res.status(400).json({ error: p.error });
    if (ro.error) return res.status(400).json({ error: ro.error });
    const v = validarVinculos(req.body, ro.rol);
    if (v.error) return res.status(400).json({ error: v.error });
    if (!(await hijosValidos(v.hijos))) return res.status(400).json({ error: 'Los hijos tienen que ser usuarios con rol alumno' });
    const errClave = validarClave(clave);
    if (errClave) return res.status(400).json({ error: errClave });

    const hash = await bcrypt.hash(clave, 10);
    await c.query('BEGIN');
    const { rows } = await c.query(
      `INSERT INTO usuarios (usuario, nombre, apellido, email, curso_id, clave_hash, rol, rol_nombre, permisos_propios)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [usuario, p.nombre, p.apellido, p.email, v.curso_id, hash, ro.rol, ro.rol_nombre, ro.permisos_propios]
    );
    await sincronizarVinculos(c, rows[0].id, ro.rol, v.hijos);
    await c.query('COMMIT');
    const creado = await pool.query(`SELECT ${PUBLICO} FROM usuarios WHERE id = $1`, [rows[0].id]);
    res.status(201).json(creado.rows[0]);
  } catch (err) {
    await c.query('ROLLBACK').catch(() => {});
    if (!errorDeDatos(err, res)) next(err);
  } finally {
    c.release();
  }
});

// Edita los datos de la persona, el rol, el curso o los hijos y, si viene, la clave.
router.put('/:id', async (req, res, next) => {
  const c = await pool.connect().catch(next);
  if (!c) return;
  try {
    const id = idValido(req, res); if (!id) return;
    const { clave } = req.body;
    const p = validarPersona(req.body);
    const ro = validarRol(req.body);

    if (p.error) return res.status(400).json({ error: p.error });
    if (ro.error) return res.status(400).json({ error: ro.error });
    const v = validarVinculos(req.body, ro.rol);
    if (v.error) return res.status(400).json({ error: v.error });
    if (v.hijos.includes(id)) return res.status(400).json({ error: 'Un usuario no puede ser hijo de sí mismo' });
    if (!(await hijosValidos(v.hijos))) return res.status(400).json({ error: 'Los hijos tienen que ser usuarios con rol alumno' });
    if (id === req.usuario.id) {
      // Para no quedarte sin acceso a este panel, tu propio usuario tiene que conservar el permiso de usuarios
      const quedan = ro.rol === 'personalizado' ? ro.permisos_propios : await permisosDe(ro.rol);
      if (!quedan.includes('usuarios')) {
        return res.status(400).json({ error: 'No podés quitarte a vos mismo el permiso de gestionar usuarios' });
      }
    }

    let hash = null;
    if (clave !== undefined && clave !== '') {
      const errClave = validarClave(clave);
      if (errClave) return res.status(400).json({ error: errClave });
      hash = await bcrypt.hash(clave, 10);
    }

    await c.query('BEGIN');
    const { rowCount } = await c.query(
      `UPDATE usuarios SET nombre = $1, apellido = $2, email = $3, curso_id = $4, rol = $5, rol_nombre = $6,
              permisos_propios = $7, clave_hash = COALESCE($8, clave_hash)
        WHERE id = $9`,
      [p.nombre, p.apellido, p.email, v.curso_id, ro.rol, ro.rol_nombre, ro.permisos_propios, hash, id]
    );
    if (!rowCount) { await c.query('ROLLBACK'); return res.status(404).json({ error: 'No existe' }); }
    await sincronizarVinculos(c, id, ro.rol, v.hijos);
    await c.query('COMMIT');
    const { rows } = await pool.query(`SELECT ${PUBLICO} FROM usuarios WHERE id = $1`, [id]);
    res.json(rows[0]);
  } catch (err) {
    await c.query('ROLLBACK').catch(() => {});
    if (!errorDeDatos(err, res)) next(err);
  } finally {
    c.release();
  }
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

// Elimina un usuario para siempre. Lo que publicó queda en el sitio (creado_por pasa a NULL)
// y sus vínculos de familia se borran. Para sacarle el acceso sin perder la cuenta, usar "desactivar".
router.delete('/:id', async (req, res, next) => {
  try {
    const id = idValido(req, res); if (!id) return;
    if (id === req.usuario.id) return res.status(400).json({ error: 'No podés eliminarte a vos mismo' });
    const { rows } = await pool.query('DELETE FROM usuarios WHERE id = $1 RETURNING id', [id]);
    if (!rows[0]) return res.status(404).json({ error: 'No existe' });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

module.exports = router;
