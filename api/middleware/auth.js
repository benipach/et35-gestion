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

    req.usuario = u; // el rol sale de la base, no del token
    next();
  } catch (err) {
    next(err);
  }
}

// Uso: requiereRol('direccion', 'preceptoria')
function requiereRol(...roles) {
  return [
    requiereSesion,
    (req, res, next) => {
      if (!roles.includes(req.usuario.rol)) {
        return res.status(403).json({ error: 'No tenés permiso para hacer esto' });
      }
      next();
    },
  ];
}

module.exports = { firmarToken, requiereSesion, requiereRol };
