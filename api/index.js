require('dotenv').config();
const app = require('./app');

// En local (npm start / npm run dev) se levanta el servidor.
// En Vercel este archivo lo carga la plataforma como función: solo exporta la app.
if (require.main === module) {
  const puerto = process.env.PORT || 3000;
  app.listen(puerto, () => {
    console.log(`ET35 Gestión escuchando en http://localhost:${puerto}`);
  });
}

module.exports = app;
