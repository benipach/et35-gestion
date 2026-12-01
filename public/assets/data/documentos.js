/* =========================================================================
   DOCUMENTOS Y MESAS DE EXAMEN (buscador de la página Novedades)

   DOCUMENTOS: { titulo, tipo, fecha 'AAAA-MM-DD', url, descripcion }
     tipo: 'Plan de estudios' | 'Calendario' | 'Formulario' | 'Reglamento' | 'Otro'
     Para un PDF propio: guardalo en assets/docs/ y poné url: 'assets/docs/archivo.pdf'

   MESAS DE EXAMEN: { materia, curso, especialidad, fecha 'AAAA-MM-DD', hora, aula, turno }
     El sitio actual no publica mesas: la lista arranca vacía.
     Ejemplo (borrá las barras // para usarlo):
     // { materia: 'Matemática', curso: '3°', especialidad: 'Automotores', fecha: '2026-12-10', hora: '08:00', aula: '12', turno: 'Diciembre' },
   ========================================================================= */
window.ET35_DOCUMENTOS = [
  {
    titulo: 'Plan de estudios — Ciclo Básico (1° y 2° año)',
    tipo: 'Plan de estudios',
    fecha: '2012-12-28',
    url: 'https://boletinoficialpdf.buenosaires.gob.ar/util/imagen.php?idn=252992&idf=1',
    descripcion: 'Res. 4145/SSGECP/12 — Diseño curricular del Primer Ciclo de la Modalidad Técnico Profesional (GCBA).'
  },
  {
    titulo: 'Plan de estudios — Técnico en Automotores (3° a 6° año)',
    tipo: 'Plan de estudios',
    fecha: '2025-06-18',
    url: 'https://documentosboletinoficial.buenosaires.gob.ar/publico/PE-RES-MEDGC-MEDGC-659-25-ANX-1.pdf',
    descripcion: 'Res. 659/MEDGC/25 — Anexo II: estructura y composición. Se aplica desde 2026.'
  },
  {
    titulo: 'Plan de estudios — Técnico en Computación (3° a 6° año)',
    tipo: 'Plan de estudios',
    fecha: '2026-01-26',
    url: 'https://documentosboletinoficial.buenosaires.gob.ar/publico/PE-RES-MEDGC-MEDGC-80-26-ANX-2.pdf',
    descripcion: 'Res. 80/MEDGC/26 — Anexo II: estructura y composición. Se aplica desde 2026.'
  }
];

window.ET35_MESAS = [];
