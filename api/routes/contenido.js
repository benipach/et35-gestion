const { crearRecurso } = require('./recurso');

// Los valores permitidos son los mismos que fija la base con CHECK.

const novedades = crearRecurso({
  tabla: 'novedades',
  roles: ['direccion'],
  orden: 'fecha DESC, id DESC',
  campos: {
    fecha: { tipo: 'fecha' },
    categoria: { valores: ['Institucional', 'Inscripción', 'Académico', 'Eventos', 'Suyai'] },
    titulo: { max: 120 },
    texto: { max: 1500 },
    link: { tipo: 'url', opcional: true },
  },
});

const mesas = crearRecurso({
  tabla: 'mesas',
  roles: ['direccion', 'preceptoria'],
  orden: 'fecha, hora, id',
  campos: {
    materia: { max: 100 },
    curso: { valores: ['1°', '2°', '3°', '4°', '5°', '6°'] },
    especialidad: { valores: ['Ciclo Básico', 'Automotores', 'Computación'] },
    turno: { valores: ['Diciembre', 'Febrero', 'Julio', 'Otro'] },
    fecha: { tipo: 'fecha' },
    hora: { tipo: 'hora' },
    aula: { max: 30 },
  },
});

const documentos = crearRecurso({
  tabla: 'documentos',
  roles: ['direccion'],
  orden: 'fecha DESC, id DESC',
  campos: {
    titulo: { max: 150 },
    tipo: { valores: ['Plan de estudios', 'Calendario', 'Formulario', 'Reglamento', 'Otro'] },
    fecha: { tipo: 'fecha' },
    url: { tipo: 'url' },
    descripcion: { max: 400 },
  },
});

module.exports = { novedades, mesas, documentos };
