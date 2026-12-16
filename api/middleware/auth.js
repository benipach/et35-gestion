const jwt = require('jsonwebtoken');
const pool = require('../db/pool');

function secreto() {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 32) throw new Error('JWT_SECRET falta o es muy corto (mínimo 32 caracteres)');
  return s;
}

function firmarToken(usuario) {
  return jwt.sign(
    { id: usuario.id, rol: usuario.rol },
    secreto(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
  );
}

// Permisos que Rectoría le tildó a un rol (tabla permisos_rol)
async function permisosDe(rol) {
  const { rows } = await pool.query('SELECT permiso FROM permisos_rol WHERE rol = $1 ORDER BY permiso', [rol]);
  return rows.map(r => r.permiso);
}

// Permisos reales de un usuario: los propios si es "personalizado",
// y si no, los que Rectoría le tildó a su rol en la matriz.
async function permisosDelUsuario(u) {
  if (u.rol === 'personalizado') return [...(u.permisos_propios || [])].sort();
  return permisosDe(u.rol);
}

// Lee el token y trae al usuario de la base. Devuelve { usuario } o { status, error }.
// Se consulta la base en cada pedido: si Rectoría desactiva a alguien,
// pierde el acceso enseguida aunque su token no haya vencido.
async function leerSesion(req) {
  const cabecera = req.headers.authorization || '';
  const token = cabecera.startsWith('Bearer ') ? cabecera.slice(7) : null;
  if (!token) return { vacia: true, status: 401, error: 'Tenés que iniciar sesión' };

  let datos;
  try {
    datos = jwt.verify(token, secreto());
  } catch {
    return { status: 401, error: 'La sesión venció o no es válida' };
  }

  const { rows } = await pool.query(
    'SELECT id, usuario, nombre, apellido, email, curso_id, rol, rol_nombre, permisos_propios, activo, registro_propio, creado_en FROM usuarios WHERE id = $1',
    [datos.id]
  );
  const u = rows[0];
  if (!u || !u.activo) return { status: 401, error: 'Usuario inexistente o desactivado' };

  // El rol y los permisos salen de la base, no del token
  u.permisos = await permisosDelUsuario(u);
  return { usuario: u };
}

// Exige un token válido.
async function requiereSesion(req, res, next) {
  try {
    const r = await leerSesion(req);
    if (r.error) return res.status(r.status).json({ error: r.error });
    req.usuario = r.usuario;
    next();
  } catch (err) {
    next(err);
  }
}

// Sin token, sigue como visitante (req.usuario queda sin definir).
// Con un token inválido o vencido, responde 401 para que la página limpie la sesión.
async function sesionOpcional(req, res, next) {
  try {
    const r = await leerSesion(req);
    if (r.error && !r.vacia) return res.status(r.status).json({ error: r.error });
    if (r.usuario) req.usuario = r.usuario;
    next();
  } catch (err) {
    next(err);
  }
}

// Uso: requierePermiso('mesas'). Lo decide la tabla permisos_rol, no el nombre del rol.
function requierePermiso(permiso) {
  return [
    requiereSesion,
    (req, res, next) => {
      if (!req.usuario.permisos.includes(permiso)) {
        return res.status(403).json({ error: 'No tenés permiso para hacer esto' });
      }
      next();
    },
  ];
}

module.exports = { firmarToken, requiereSesion, sesionOpcional, requierePermiso, permisosDe, permisosDelUsuario };
