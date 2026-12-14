require('dotenv').config();
const app = require('./app');

// En local (npm start / npm run dev) se levanta el servidor.
// Solo escucha si se ejecuta directo (npm start); los tests importan la app sin abrir puerto.
if (require.main === module) {
  const puerto = process.env.PORT || 3000;
  app.listen(puerto, () => {
    console.log(`ET35 Gestión escuchando en http://localhost:${puerto}`);
  });
}

module.exports = app;
