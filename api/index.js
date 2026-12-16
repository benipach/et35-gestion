require('dotenv').config();
const app = require('./app');
const { limpiarSinFallar } = require('./vencimientos');

// En local (npm start / npm run dev) se levanta el servidor.
// Solo escucha si se ejecuta directo (npm start); los tests importan la app sin abrir puerto.
if (require.main === module) {
  const puerto = process.env.PORT || 3000;
  setInterval(limpiarSinFallar, 15 * 60 * 1000); // solicitudes y cuentas de familia vencidas (48 h)
  limpiarSinFallar();
  app.listen(puerto, () => {
    console.log(`ET35 Gestión escuchando en http://localhost:${puerto}`);
  });
}

module.exports = app;
