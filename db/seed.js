// Crea tres usuarios de prueba (ficticios) con claves aleatorias.
// Uso: node db/seed.js
// Las claves se muestran UNA sola vez en pantalla: anotalas.
// Si el usuario ya existe, no se toca.
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const pool = require('../api/db/pool');

const usuarios = [
  { usuario: 'direccion', nombre: 'Dirección (prueba)', rol: 'direccion' },
  { usuario: 'preceptoria', nombre: 'Preceptoría (prueba)', rol: 'preceptoria' },
  { usuario: 'lector', nombre: 'Lector (prueba)', rol: 'lector' },
];

(async () => {
  for (const u of usuarios) {
    const clave = crypto.randomBytes(6).toString('hex'); // 12 caracteres
    const hash = await bcrypt.hash(clave, 10);
    const r = await pool.query(
      `INSERT INTO usuarios (usuario, nombre, clave_hash, rol) VALUES ($1, $2, $3, $4)
       ON CONFLICT (usuario) DO NOTHING`,
      [u.usuario, u.nombre, hash, u.rol]
    );
    console.log(r.rowCount ? `${u.usuario}  clave: ${clave}` : `${u.usuario}  ya existía, sin cambios`);
  }
  await pool.end();
})().catch((e) => { console.error('ERROR:', e.message); process.exit(1); });
