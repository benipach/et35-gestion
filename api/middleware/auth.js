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

// Permisos que Dirección le tildó a un rol (tabla permisos_rol)
async function permisosDe(rol) {
  const { rows } = await pool.query('SELECT permiso FROM permisos_rol WHERE rol = $1 ORDER BY permiso', [rol]);
  return rows.map(r => r.permiso);
}

// Exige un token válido y que el usuario siga existiendo y activo.
// Se consulta la base en cada pedido: si Dirección desactiva a alguien,
// pierde el acceso enseguida aunque su token no haya vencido.
async function requiereSesion(req, res, next) {
  try {
    const cabecera = req.headers.authorization || '';
    const token = cabecera.startsWith('Bearer ') ? cabecera.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Tenés que iniciar sesión' });

    let datos;
    try {
      datos = jwt.verify(token, secreto());
    } catch {
      return res.status(401).json({ error: 'La sesión venció o no es válida' });
    }

    const { rows } = await pool.query(
      'SELECT id, usuario, nombre, rol, activo FROM usuarios WHERE id = $1',
      [datos.id]
    );
    const u = rows[0];
    if (!u || !u.activo) return res.status(401).json({ error: 'Usuario inexistente o desactivado' });

    // El rol y los permisos salen de la base, no del token
    u.permisos = await permisosDe(u.rol);
    req.usuario = u;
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

module.exports = { firmarToken, requiereSesion, requierePermiso, permisosDe };
