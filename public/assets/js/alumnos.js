/* Listado de alumnos por curso (alumnos.html). Pide sesión; los datos vienen de GET /api/alumnos.
   Filtros en cascada: Turno → Especialidad → Año → División (cada uno ofrece solo lo que existe). */
(function () {
  const AUTH = window.ET35_AUTH;
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const num = s => parseInt(String(s).replace(/\D/g, ''), 10) || 0;

  if (!AUTH.actual()) { $('al-sin-sesion').hidden = false; return; }

  const FILTROS = [
    { id: 'al-turno', campo: 'turno', todos: 'Todos los turnos', orden: (a, b) => ['Mañana', 'Tarde', 'Noche'].indexOf(a) - ['Mañana', 'Tarde', 'Noche'].indexOf(b), texto: v => v },
    { id: 'al-esp', campo: 'especialidad', todos: 'Todas las especialidades', orden: (a, b) => a.localeCompare(b, 'es'), texto: v => v },
    { id: 'al-anio', campo: 'anio', todos: 'Todos los años', orden: (a, b) => a - b, texto: v => v + '° año' },
    { id: 'al-div', campo: 'division', todos: 'Todas las divisiones', orden: (a, b) => num(a) - num(b), texto: v => 'División ' + v }
  ];

  let cursos = [];   // lista fija de cursos (con turno)
  let alumnos = [];

  // Cursos que cumplen los filtros anteriores a "hasta"
  const cursosHasta = hasta => cursos.filter(c => FILTROS.slice(0, hasta).every(f => !$(f.id).value || String(c[f.campo]) === $(f.id).value));

  function armarFiltros() {
    FILTROS.forEach((f, i) => {
      const sel = $(f.id), actual = sel.value;
      const valores = [...new Set(cursosHasta(i).map(c => c[f.campo]))].sort(f.orden);
      sel.innerHTML = '<option value="">' + f.todos + '</option>' + valores.map(v => '<option value="' + esc(v) + '">' + esc(f.texto(v)) + '</option>').join('');
      sel.value = valores.map(String).includes(actual) ? actual : '';
    });
  }

  function pintar() {
    const q = norm($('al-buscar').value.trim());
    const f = alumnos.filter(a =>
      FILTROS.every(x => !$(x.id).value || String(a[x.campo]) === $(x.id).value) &&
      (!q || norm(a.apellido + ' ' + a.nombre).includes(q)));
    $('al-total').textContent = f.length + (f.length === 1 ? ' alumno' : ' alumnos');
    const grupos = new Map();
    f.forEach(a => {
      const k = a.curso ? a.curso + ' · ' + a.turno : 'Sin curso asignado';
      (grupos.get(k) || grupos.set(k, []).get(k)).push(a);
    });
    $('al-lista').innerHTML = grupos.size ? [...grupos].map(([curso, lista]) =>
      '<div class="card"><h2>' + esc(curso) + ' <small class="detalle-usuario">(' + lista.length + ')</small></h2><ul class="ficha-permisos">' +
      lista.map(a => '<li><span>' + esc((a.apellido ? a.apellido + ', ' : '') + a.nombre) + '</span></li>').join('') + '</ul></div>'
    ).join('') : '<p class="empty">No hay alumnos para mostrar.</p>';
  }

  Promise.all([window.ET35_ALUMNOS.leer(), window.ET35_CURSOS.leer()]).then(([a, c]) => {
    alumnos = a; cursos = c;
    $('al-contenido').hidden = false;
    armarFiltros(); pintar();
    FILTROS.forEach(f => $(f.id).addEventListener('change', () => { armarFiltros(); pintar(); }));
    $('al-buscar').addEventListener('input', pintar);
  }).catch(() => { $('al-sin-sesion').hidden = false; });
})();
