// Agrega apellido, email y curso a los usuarios de una base que ya existe.
// Uso: node db/migrar-datos-usuario.js   (se puede correr más de una vez)
// También completa, con datos ficticios, a los 3 usuarios de prueba.
const pool = require('../api/db/pool');

(async () => {
  await pool.query(`
    ALTER TABLE usuarios
      ADD COLUMN IF NOT EXISTS apellido VARCHAR(100),
      ADD COLUMN IF NOT EXISTS email    VARCHAR(120),
      ADD COLUMN IF NOT EXISTS curso    VARCHAR(40)`);
  const r = await pool.query(`
    UPDATE usuarios SET nombre = v.nombre, apellido = v.apellido, email = v.usuario || '@example.com'
    FROM (VALUES ('rectoria', 'Rectoría', 'Prueba'),
                 ('preceptoria', 'Preceptoría', 'Prueba'),
                 ('lector', 'Lector', 'Prueba')) AS v(usuario, nombre, apellido)
    WHERE usuarios.usuario = v.usuario AND usuarios.apellido IS NULL`);
  console.log(`Columnas listas. Usuarios de prueba completados: ${r.rowCount}.`);
  await pool.end();
})().catch((e) => { console.error('ERROR:', e.message); process.exit(1); });
