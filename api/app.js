const path = require('path');
const express = require('express');
const { novedades, mesas, documentos } = require('./routes/contenido');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '50kb' }));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/novedades', novedades);
app.use('/api/mesas', mesas);
app.use('/api/documentos', documentos);
app.use('/api/usuarios', require('./routes/usuarios'));
app.use('/api/permisos', require('./routes/permisos'));
app.use('/api/cursos', require('./routes/cursos'));
app.use('/api/alumnos', require('./routes/alumnos'));
app.use('/api/solicitudes', require('./routes/solicitudes'));

app.use('/api', (req, res) => res.status(404).json({ error: 'Ruta inexistente' }));

// Express sirve el sitio (public/) y la API desde el mismo servidor.
app.use(express.static(path.join(__dirname, '..', 'public')));

// JSON mal formado, etc.
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON inválido' });
  console.error(err); // el detalle queda en el servidor, no se le muestra al cliente
  res.status(500).json({ error: 'Error interno del servidor' });
});

module.exports = app;
