require('dotenv').config();
const { Pool, types } = require('pg');

// DATE (1082) se devuelve como texto "2026-12-11" y no como objeto Date,
// para que no cambie por zona horaria al pasar a JSON.
types.setTypeParser(1082, (v) => v);

if (!process.env.DATABASE_URL) {
  throw new Error('Falta DATABASE_URL en el archivo .env');
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
});

module.exports = pool;
