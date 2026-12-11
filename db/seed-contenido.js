// Carga en la base las novedades y documentos que el sitio traía de fábrica
// (datos públicos: planes de estudio oficiales y avisos de la escuela).
// Uso: node db/seed-contenido.js
// Es seguro correrlo de nuevo: no duplica lo que ya existe (mismo título y fecha).
const pool = require('../api/db/pool');

const novedades = [
  {
    fecha: '2026-11-06', categoria: 'Inscripción',
    titulo: 'Cerró la preinscripción para el ciclo lectivo 2027',
    texto: 'El período de preinscripción online del GCBA para ingresar a 1° año de secundaria estatal en 2027 fue del 5 de octubre al 6 de noviembre de 2026. Para consultas sobre vacantes, comunicate con la secretaría de la escuela.',
    link: 'https://buenosaires.gob.ar/Inscripcionescolar',
  },
  {
    fecha: '2026-04-23', categoria: 'Institucional',
    titulo: '75 años de la Escuela Técnica N° 35',
    texto: 'El 23 de abril de 1951 la escuela comenzó a funcionar como Escuela Fábrica de la Nación Automotores. En 2026 cumplimos 75 años formando técnicos en Monte Castro.',
    link: null,
  },
  {
    fecha: '2026-01-26', categoria: 'Académico',
    titulo: 'Nuevos planes de estudio en Automotores y Computación',
    texto: 'Desde el ciclo lectivo 2026 se aplican de forma gradual los nuevos diseños curriculares de la Ciudad para las especialidades Automotores (Res. 659/2025) y Computación (Res. 80/2026), comenzando por 3° año. Los cursos que empezaron antes siguen con su plan anterior.',
    link: 'oferta.html',
  },
];

const documentos = [
  {
    titulo: 'Plan de estudios — Ciclo Básico (1° y 2° año)', tipo: 'Plan de estudios', fecha: '2012-12-28',
    url: 'https://boletinoficialpdf.buenosaires.gob.ar/util/imagen.php?idn=252992&idf=1',
    descripcion: 'Res. 4145/SSGECP/12 — Diseño curricular del Primer Ciclo de la Modalidad Técnico Profesional (GCBA).',
  },
  {
    titulo: 'Plan de estudios — Técnico en Automotores (3° a 6° año)', tipo: 'Plan de estudios', fecha: '2025-06-18',
    url: 'https://documentosboletinoficial.buenosaires.gob.ar/publico/PE-RES-MEDGC-MEDGC-659-25-ANX-1.pdf',
    descripcion: 'Res. 659/MEDGC/25 — Anexo II: estructura y composición. Se aplica desde 2026.',
  },
  {
    titulo: 'Plan de estudios — Técnico en Computación (3° a 6° año)', tipo: 'Plan de estudios', fecha: '2026-01-26',
    url: 'https://documentosboletinoficial.buenosaires.gob.ar/publico/PE-RES-MEDGC-MEDGC-80-26-ANX-2.pdf',
    descripcion: 'Res. 80/MEDGC/26 — Anexo II: estructura y composición. Se aplica desde 2026.',
  },
];

(async () => {
  let n = 0;
  for (const x of novedades) {
    const r = await pool.query(
      `INSERT INTO novedades (fecha, categoria, titulo, texto, link)
       SELECT $1::date, $2::text, $3::text, $4::text, $5::text
       WHERE NOT EXISTS (SELECT 1 FROM novedades WHERE fecha = $1::date AND titulo = $3::text)`,
      [x.fecha, x.categoria, x.titulo, x.texto, x.link]
    );
    n += r.rowCount;
  }
  let d = 0;
  for (const x of documentos) {
    const r = await pool.query(
      `INSERT INTO documentos (titulo, tipo, fecha, url, descripcion)
       SELECT $1::text, $2::text, $3::date, $4::text, $5::text
       WHERE NOT EXISTS (SELECT 1 FROM documentos WHERE fecha = $3::date AND titulo = $1::text)`,
      [x.titulo, x.tipo, x.fecha, x.url, x.descripcion]
    );
    d += r.rowCount;
  }
  console.log(`Novedades cargadas: ${n}. Documentos cargados: ${d}.`);
  await pool.end();
})().catch((e) => { console.error('ERROR:', e.message); process.exit(1); });
