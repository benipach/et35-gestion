const { crearRecurso } = require('./recurso');
const { alcanceDe } = require('../alcance');

const pool = require('../db/pool');

// Destinatario de una novedad: 'todos' o filtros separados por "|", cada uno con una lista
// separada por comas: 'turno:Tarde,Noche|esp:Computación|anio:3,4|div:1ª,2ª'.
// Dentro de una lista se suman las opciones; entre listas se combinan (turno Y especialidad Y
// año Y división). En la base son cuatro columnas de lista (NULL = cualquiera; todas NULL = todos).
// También se acepta el formato viejo 'curso:12' y 'anio:3'.
const TURNOS = ['Mañana', 'Tarde', 'Noche'];
const ESPECIALIDADES = ['Ciclo Básico', 'Automotores', 'Computación'];
const ERROR_DESTINO = 'El destinatario debe ser "todos" o filtros como turno:Tarde,Noche|esp:Computación|anio:3,4|div:1ª';
const unicos = a => [...new Set(a)];

// Devuelve { valores: [turnos, especialidades, anios, divisiones] } (cada uno lista o null) o { error }
async function leerDestino(body) {
  const d = String(body.destino ?? 'todos').trim();
  if (d === '' || d === 'todos') return { valores: [null, null, null, null] };
  if (d === 'ambiguo') return { error: 'Para elegir una división tenés que elegir también turno, especialidad y año' };
  let m = /^curso:(\d{1,9})$/.exec(d);
  if (m) {
    const { rows } = await pool.query('SELECT turno, especialidad, anio, division FROM cursos WHERE id = $1', [Number(m[1])]);
    if (!rows.length) return { error: 'El curso elegido no existe' };
    return { valores: [[rows[0].turno], [rows[0].especialidad], [rows[0].anio], [rows[0].division]] };
  }
  const f = { turno: null, esp: null, anio: null, div: null };
  for (const parte of d.split('|')) {
    m = /^(turno|esp|anio|div):(.{1,120})$/.exec(parte);
    if (!m || f[m[1]] !== null) return { error: ERROR_DESTINO };
    f[m[1]] = unicos(m[2].split(','));
    if (f[m[1]].some(v => v === '' || v.length > 20)) return { error: ERROR_DESTINO };
  }
  if (f.turno && !f.turno.every(v => TURNOS.includes(v))) return { error: ERROR_DESTINO };
  if (f.esp && !f.esp.every(v => ESPECIALIDADES.includes(v))) return { error: ERROR_DESTINO };
  if (f.anio && !f.anio.every(v => /^[1-6]$/.test(v))) return { error: ERROR_DESTINO };
  if (f.div && !f.div.every(v => /^\d{1,2}ª$/.test(v))) return { error: ERROR_DESTINO };
  const anios = f.anio && f.anio.map(Number).sort();
  const { rows } = await pool.query(
    `SELECT 1 FROM cursos WHERE ($1::text[] IS NULL OR turno = ANY($1)) AND ($2::text[] IS NULL OR especialidad = ANY($2))
        AND ($3::int[] IS NULL OR anio = ANY($3)) AND ($4::text[] IS NULL OR division = ANY($4)) LIMIT 1`,
    [f.turno, f.esp, anios, f.div]);
  if (!rows.length) return { error: 'No hay cursos con esa combinación de turno, especialidad, año y división' };
  return { valores: [f.turno, f.esp, anios, f.div] };
}

const textoDestino = f => {
  const p = [f.destino_turnos && 'turno:' + f.destino_turnos.join(','), f.destino_especialidades && 'esp:' + f.destino_especialidades.join(','),
    f.destino_anios && 'anio:' + f.destino_anios.join(','), f.destino_divisiones && 'div:' + f.destino_divisiones.join(',')].filter(Boolean);
  return p.length ? p.join('|') : 'todos';
};

// Quién ve qué: sin sesión solo las marcadas como públicas (por ejemplo, cómo recibir el usuario).
// Con sesión, una novedad para todos la ve cualquier cuenta.
// Una dirigida, solo quien la publica o administra (permiso de novedades) y los alumnos
// de esos cursos o las familias que tengan hijos ahí.
async function filtroNovedades(req) {
  const generales = '(destino_turnos IS NULL AND destino_especialidades IS NULL AND destino_anios IS NULL AND destino_divisiones IS NULL)';
  const u = req.usuario;
  if (!u) return { where: 'publica', params: [] };
  if (u.permisos.includes('novedades')) return { where: '', params: [] };
  const { cursos } = await alcanceDe(u);
  return {
    where: `${generales} OR EXISTS (SELECT 1 FROM cursos c WHERE c.id = ANY($1::int[])
              AND (destino_turnos IS NULL OR c.turno = ANY(destino_turnos))
              AND (destino_especialidades IS NULL OR c.especialidad = ANY(destino_especialidades))
              AND (destino_anios IS NULL OR c.anio = ANY(destino_anios))
              AND (destino_divisiones IS NULL OR c.division = ANY(destino_divisiones)))`,
    params: [cursos],
  };
}

// Una novedad "publica" se puede leer sin iniciar sesión (y tiene que ser para todos)
async function leerNovedad(body) {
  const d = await leerDestino(body);
  if (d.error) return d;
  const p = body.publica;
  if (p !== undefined && p !== null && p !== '' && p !== true && p !== false && p !== 'true' && p !== 'false') return { error: '"publica" debe ser sí o no' };
  const publica = p === true || p === 'true';
  if (publica && d.valores.some(v => v !== null)) return { error: 'Una novedad visible sin iniciar sesión tiene que ser para todos' };
  return { valores: [...d.valores, publica] };
}

// Los valores permitidos son los mismos que fija la base con CHECK.

const novedades = crearRecurso({
  tabla: 'novedades',
  permiso: 'novedades',
  orden: 'fecha DESC, id DESC',
  campos: {
    fecha: { tipo: 'fecha' },
    categoria: { valores: ['Institucional', 'Inscripción', 'Académico', 'Eventos', 'Suyai'] },
    titulo: { max: 120 },
    texto: { max: 1500 },
    link: { tipo: 'url', opcional: true },
  },
  extras: {
    columnas: ['destino_turnos', 'destino_especialidades', 'destino_anios', 'destino_divisiones', 'publica'],
    leer: leerNovedad,
    decorar: f => ({ ...f, destino: textoDestino(f) }),
    filtro: filtroNovedades,
  },
});

const mesas = crearRecurso({
  tabla: 'mesas',
  permiso: 'mesas',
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
  permiso: 'documentos',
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
