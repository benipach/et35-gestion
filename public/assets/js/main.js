/* =========================================================================
   FUNCIONES DEL SITIO
   Cada bloque se activa solo si la página tiene el elemento que usa,
   así un mismo archivo sirve para todas las páginas.
   ========================================================================= */
(function () {
  const PLANES = (window.ET35_PLANES || { planes: [] }).planes;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  // Animaciones solo si el sistema no pide "reducir movimiento"
  const conMovimiento = window.matchMedia('(prefers-reduced-motion: no-preference)').matches && 'IntersectionObserver' in window;

  /* ---------- Utilidades ---------- */
  // Escapa texto antes de meterlo en HTML (los datos nunca se insertan crudos)
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Minúsculas y sin tildes, para que "matematica" encuentre "Matemática"
  const norm = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  // Resalta la búsqueda dentro de un texto (comparando sin tildes)
  function resaltar(texto, q) {
    if (!q) return esc(texto);
    const i = norm(texto).indexOf(norm(q));
    if (i < 0) return esc(texto);
    return esc(texto.slice(0, i)) + '<mark>' + esc(texto.slice(i, i + q.length)) + '</mark>' + esc(texto.slice(i + q.length));
  }
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  function fechaLarga(iso) {
    const [a, m, d] = iso.split('-').map(Number);
    return `${d} de ${MESES[m - 1]} de ${a}`;
  }
  const claseCampo = campo => 'campo-' + norm(campo).replace(/[^a-z]+/g, '-');

  // Campos de formación, en el orden en que se apilan en los gráficos
  const CAMPOS = ['General', 'Científico-Tecnológica', 'Técnica Específica', 'Taller', 'Práctica Profesionalizante'];
  const TECNICOS = ['Técnica Específica', 'Taller', 'Práctica Profesionalizante'];
  // Horas por campo de una lista de materias: { 'General': 18, ... }
  const horasPorCampo = materias => materias.reduce((acc, [, h, c]) => (acc[c] = (acc[c] || 0) + h, acc), {});
  // Barra apilada mínima (sin números) a partir de horas por campo
  const mezcla = porCampo => CAMPOS.filter(c => porCampo[c]).map(c =>
    `<span class="${claseCampo(c)}" style="flex:${porCampo[c]}" title="${esc(c)}: ${porCampo[c]} hs"></span>`).join('');

  /* ---------- Ficha del encabezado de cada plan ----------
     <div data-plan-ficha="automotores"> con [data-ficha="carga|tecnica|mix|leyenda"] adentro */
  $$('[data-plan-ficha]').forEach(el => {
    const plan = PLANES.find(p => p.id === el.dataset.planFicha);
    if (!plan) return;
    const totales = plan.anios.map(a => a.totalHs);
    const min = Math.min(...totales), max = Math.max(...totales);
    const porCampo = horasPorCampo(plan.anios.flatMap(a => a.materias));
    const total = totales.reduce((s, h) => s + h, 0);
    const tecnico = TECNICOS.reduce((s, c) => s + (porCampo[c] || 0), 0);
    const set = (k, html) => { const t = $(`[data-ficha="${k}"]`, el); if (t) t.innerHTML = html; };
    set('carga', `${min === max ? min : `${min} a ${max}`} hs cátedra semanales`);
    set('tecnica', `${Math.round(tecnico / total * 100)}% de las horas`);
    set('mix', mezcla(porCampo));
    set('leyenda', CAMPOS.filter(c => porCampo[c]).map(c =>
      `<li class="${claseCampo(c)}">${esc(c)} <b>${Math.round(porCampo[c] / total * 100)}%</b></li>`).join(''));
  });

  /* ---------- Plan de estudios por año (páginas de cada plan) ----------
     <div data-plan="automotores"></div> */
  $$('[data-plan]').forEach(el => {
    const plan = PLANES.find(p => p.id === el.dataset.plan);
    if (!plan) return;
    const maxMateria = Math.max(...PLANES.flatMap(p => p.anios.flatMap(a => a.materias.map(m => m[1]))));
    const nav = plan.anios.map((a, i) =>
      `<a href="#anio-${a.anio}"${i === 0 ? ' class="is-active"' : ''}>${a.anio}° año</a>`).join('');
    const anios = plan.anios.map(a => `
      <section class="py" id="anio-${a.anio}" aria-label="${a.anio}° año">
        <div class="py-side">
          <span class="py-num" aria-hidden="true">${a.anio}°</span>
          <span class="py-label mono">${a.anio}° año</span>
          <dl class="py-stats">
            <div><dt class="mono">Carga semanal</dt><dd>${a.totalHs} hs cátedra</dd></div>
            <div><dt class="mono">Materias</dt><dd>${a.materias.length}</dd></div>
          </dl>
          <div class="py-mix" aria-hidden="true">${mezcla(horasPorCampo(a.materias))}</div>
        </div>
        <div class="py-tablewrap">
          <table class="py-table">
            <caption class="visually-hidden">Materias de ${a.anio}° año, ${esc(plan.nombre)}</caption>
            <thead><tr><th scope="col">Materia</th><th scope="col">Campo de formación</th><th scope="col" class="num">Hs/sem</th></tr></thead>
            <tbody>
              ${a.materias.map(([n, h, c]) => `
              <tr>
                <th scope="row">${esc(n)}</th>
                <td><span class="tag ${claseCampo(c)}">${esc(c)}</span></td>
                <td class="num"><span class="py-hs"><span class="py-hsbar ${claseCampo(c)}" style="--p:${(h / maxMateria).toFixed(3)}"></span><b>${h}</b></span></td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </section>`).join('');
    el.innerHTML = `
      <nav class="py-nav no-print" aria-label="Ir a un año">${nav}</nav>
      ${anios}
      <p class="plan-fuente">Fuente: <a href="${plan.normaUrl}" target="_blank" rel="noopener">${esc(plan.norma)}</a>.
      ${plan.nota ? esc(plan.nota) : ''} Hs/sem = horas cátedra semanales (de 40 minutos).</p>`;

    // La navegación de años marca el año que se está leyendo
    if ('IntersectionObserver' in window) {
      const links = $$('.py-nav a', el);
      const io = new IntersectionObserver(entries => entries.forEach(e => {
        if (!e.isIntersecting) return;
        links.forEach(l => l.classList.toggle('is-active', l.getAttribute('href') === '#' + e.target.id));
      }), { rootMargin: '-35% 0px -60% 0px' });
      $$('.py', el).forEach(s => io.observe(s));
    }
  });

  /* ---------- Botones de imprimir / guardar como PDF ---------- */
  $$('[data-print]').forEach(b => b.addEventListener('click', () => window.print()));

  /* ---------- Buscador de materias (oferta.html) ---------- */
  const buscador = $('#buscador-materias');
  if (buscador) {
    const input = $('#q-materia', buscador);
    const selAnio = $('#f-anio', buscador);
    const out = $('#resultados-materias', buscador);
    const contador = $('#contador-materias', buscador);
    let filtroPlan = 'todos';

    // Lista plana: una fila por materia y año
    const filas = PLANES.flatMap(p => p.anios.flatMap(a =>
      a.materias.map(([n, h, c]) => ({ plan: p, anio: a.anio, nombre: n, hs: h, campo: c }))));

    function opcionesAnio() {
      const anios = filtroPlan === 'todos'
        ? [1, 2, 3, 4, 5, 6]
        : PLANES.find(p => p.id === filtroPlan).anios.map(a => a.anio);
      const actual = selAnio.value;
      selAnio.innerHTML = '<option value="">Todos los años</option>' +
        anios.map(a => `<option value="${a}">${a}° año</option>`).join('');
      if (anios.includes(Number(actual))) selAnio.value = actual;
    }

    function render() {
      const q = input.value.trim();
      const anio = Number(selAnio.value) || null;
      const res = filas.filter(f =>
        (filtroPlan === 'todos' || f.plan.id === filtroPlan) &&
        (!anio || f.anio === anio) &&
        (!q || norm(f.nombre).includes(norm(q))));
      contador.textContent = res.length === 1 ? '1 materia' : `${res.length} materias`;
      if (!res.length) {
        out.innerHTML = `<p class="empty">No encontramos materias para “${esc(q)}”. Probá con otra palabra o sacá los filtros.</p>`;
        return;
      }
      out.innerHTML = `
        <div class="table-wrap">
          <table class="tabla-plan tabla-busqueda">
            <thead><tr><th scope="col">Materia</th><th scope="col">Plan</th><th scope="col" class="num">Año</th><th scope="col" class="num">Hs/sem</th></tr></thead>
            <tbody>${res.map(f => `
              <tr>
                <td>${resaltar(f.nombre, q)}<span class="tag ${claseCampo(f.campo)} tag-inline">${esc(f.campo)}</span>
                  <a class="mob-meta" href="${f.plan.id}.html#anio-${f.anio}">${esc(f.plan.nombre)} · ${f.anio}° año</a></td>
                <td><a href="${f.plan.id}.html#anio-${f.anio}">${esc(f.plan.nombre)}</a></td>
                <td class="num">${f.anio}°</td>
                <td class="num">${f.hs}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>`;
    }

    $$('[data-filtro-plan]', buscador).forEach(b => b.addEventListener('click', () => {
      filtroPlan = b.dataset.filtroPlan;
      $$('[data-filtro-plan]', buscador).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      opcionesAnio();
      render();
    }));
    input.addEventListener('input', render);
    selAnio.addEventListener('change', render);
    // Sugerencias rápidas: completan el buscador
    $$('[data-sugerencia]').forEach(b => b.addEventListener('click', () => {
      input.value = b.dataset.sugerencia;
      render();
      input.focus();
    }));
    opcionesAnio();
    render();
  }

  /* ---------- Gráfico "Cómo se reparte la semana" (oferta.html) ----------
     Barras apiladas por año: horas cátedra por campo de formación.
     1° y 2° salen del Ciclo Básico; 3° a 6° de la especialidad elegida. */
  const reparto = $('[data-reparto]');
  if (reparto) {
    const filasEl = $('[data-reparto-filas]', reparto);
    const tip = $('.reparto-tooltip', reparto);
    const cb = PLANES.find(p => p.id === 'ciclo-basico');
    const maxHs = Math.max(...PLANES.flatMap(p => p.anios.map(a => a.totalHs)));

    const fila = a => {
      const segs = CAMPOS.map(c => {
        const mats = a.materias.filter(m => m[2] === c);
        const hs = mats.reduce((s, m) => s + m[1], 0);
        if (!hs) return '';
        const lista = mats.map(m => `${m[0]} (${m[1]})`).join(' · ');
        return `<span class="rf-seg ${claseCampo(c)}" style="flex:${hs}" tabindex="0"
          data-campo="${esc(c)}" data-hs="${hs}" data-mats="${esc(lista)}"
          aria-label="${esc(c)}: ${hs} horas. ${esc(lista)}">${hs >= 3 ? hs : ''}</span>`;
      }).join('');
      return `
        <div class="rf">
          <span class="rf-anio">${a.anio}° año</span>
          <div class="rf-track"><div class="rf-bar" style="--w:${(a.totalHs / maxHs * 100).toFixed(2)}%">${segs}</div></div>
          <span class="rf-total">${a.totalHs} hs</span>
        </div>`;
    };

    function render(planId) {
      const plan = PLANES.find(p => p.id === planId);
      filasEl.innerHTML =
        `<p class="rf-sep">Ciclo Básico</p>${cb.anios.map(fila).join('')}` +
        `<p class="rf-sep">Especialidad · ${esc(plan.nombre)}</p>${plan.anios.map(fila).join('')}`;
      // Crecimiento de las barras (si el sistema permite movimiento)
      if (conMovimiento) {
        reparto.classList.remove('is-drawn');
        requestAnimationFrame(() => requestAnimationFrame(() => reparto.classList.add('is-drawn')));
      } else reparto.classList.add('is-drawn');
    }

    // Tooltip: mouse, teclado (foco) y toque
    function mostrar(seg) {
      tip.innerHTML = `<strong>${esc(seg.dataset.campo)} · ${seg.dataset.hs} hs</strong><span>${esc(seg.dataset.mats)}</span>`;
      tip.hidden = false;
      const r = reparto.getBoundingClientRect(), s = seg.getBoundingClientRect();
      const x = Math.min(Math.max(s.left + s.width / 2 - r.left, 140), r.width - 140);
      tip.style.left = x + 'px';
      tip.style.top = (s.top - r.top) + 'px';
    }
    const ocultar = () => { tip.hidden = true; };
    filasEl.addEventListener('pointerover', e => { const s = e.target.closest('.rf-seg'); if (s) mostrar(s); });
    filasEl.addEventListener('pointerleave', ocultar);
    filasEl.addEventListener('focusin', e => { const s = e.target.closest('.rf-seg'); if (s) mostrar(s); });
    filasEl.addEventListener('focusout', ocultar);

    $$('[data-reparto-plan]', reparto).forEach(b => b.addEventListener('click', () => {
      $$('[data-reparto-plan]', reparto).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      ocultar();
      render(b.dataset.repartoPlan);
    }));
    render('automotores');
  }

  /* ---------- Novedades ----------
     #novedades-recientes (inicio, últimas 3) y #novedades (página completa con filtros) */
  // Los datos vienen del servidor (cliente-api.js). Los permisos de cada
  // recurso (puedeNov, puedeMesas, puedeDocs) solo controlan qué botones se
  // ven; el servidor es quien realmente valida.
  const AUTH = window.ET35_AUTH;
  const puedeNov = !!(AUTH && AUTH.puede('novedades'));
  const puedeMesas = !!(AUTH && AUTH.puede('mesas'));
  const puedeDocs = !!(AUTH && AUTH.puede('documentos'));
  const MSJ_ERROR = '<p class="empty">No se pudo cargar la información. Revisá tu conexión y recargá la página.</p>';
  let NOV = [];
  const leerNovedades = () => window.ET35_NOV.todas();
  /* Cursos y "ver para": alumnos (su curso) y familias (cada hijo) pueden filtrar por curso */
  const CURSOS = {};
  const cursosListos = window.ET35_CURSOS ? window.ET35_CURSOS.leer().then(l => { l.forEach(c => { CURSOS[c.id] = c; }); return l; }).catch(() => []) : Promise.resolve([]);
  // 'todos' | 'turno:Tarde,Noche|esp:Computación|anio:3,4|div:1ª' → { turno:[], esp:[], anio:[], div:[] }
  const leerDest = d => {
    if (!d || d === 'todos') return null;
    const o = {};
    d.split('|').forEach(p => { const i = p.indexOf(':'); o[p.slice(0, i)] = p.slice(i + 1).split(','); });
    return o;
  };
  const etiquetaDestino = d => {
    const o = leerDest(d);
    if (!o) return '';
    return 'Para ' + [o.turno && 'turno ' + o.turno.join(' y ').toLowerCase(), o.esp && o.esp.join(' y '), o.anio && o.anio.map(a => a + '°').join(' y ') + ' año', o.div && 'división ' + o.div.join(' y ')].filter(Boolean).join(' · ');
  };
  const destinoIncluye = (d, c) => { // ¿la novedad con destino d llega al curso c?
    const o = leerDest(d);
    if (!o) return true;
    return (!o.turno || o.turno.includes(c.turno)) && (!o.esp || o.esp.includes(c.especialidad)) &&
      (!o.anio || o.anio.includes(String(c.anio))) && (!o.div || o.div.includes(c.division));
  };
  // Hijos de la familia con sesión (se cargan en armarPara). Sirven para decir en cada novedad
  // para qué hijo es, con nombre y apellido, en vez de nombrar el curso o la especialidad.
  let HIJOS = [];
  const etiquetaPara = d => {
    const u = AUTH && AUTH.actual();
    if (!u || u.rol !== "familia" || !HIJOS.length) return etiquetaDestino(d);
    if (!leerDest(d)) return "";
    const nombres = HIJOS.filter(h => destinoIncluye(d, h.curso)).map(h => (h.nombre + " " + (h.apellido || "")).trim());
    return nombres.length ? "Para: " + nombres.join(" y ") : etiquetaDestino(d);
  };
  const PARA = { nov: null, mesas: null }; // curso elegido en cada "Ver para" (null = sin filtro)
  // // { curso:{id,anio,turno,especialidad,division} } del hijo o curso elegido, o null = sin filtro
  const coincideNov = n => !PARA.nov || destinoIncluye(n.destino, PARA.nov);
  let filtroMesas = null; // filtro de cursos de las mesas (se arma al cargar los cursos)
  const coincideMesa = m => (!PARA.mesas || (m.curso === PARA.mesas.anio + '°' && m.especialidad === PARA.mesas.especialidad)) &&
    (!filtroMesas || !filtroMesas.hayFiltro() || Object.values(CURSOS).some(c => c.anio + '°' === m.curso && c.especialidad === m.especialidad && filtroMesas.coincide(c)));
  // Arma el selector "Ver para" si la persona es alumno o familia con cursos; llama a alCambiar al elegir
  async function armarPara(sel, clave, alCambiar) {
    const u = AUTH && AUTH.actual();
    if (!sel || !u || (u.rol !== 'alumno' && u.rol !== 'familia')) return;
    let perfil;
    try { perfil = await AUTH.perfil(); } catch (e) { return; }
    const opciones = u.rol === 'alumno'
      ? (perfil.curso ? [{ etiqueta: 'Mi curso (' + perfil.curso.etiqueta + ')', curso: perfil.curso }] : [])
      : (perfil.hijos || []).filter(h => h.curso).map(h => ({ etiqueta: h.nombre + ' ' + (h.apellido || '') + ' (' + h.curso.etiqueta + ')', curso: h.curso }));
    if (u.rol === "familia") {
      const antes = HIJOS.length;
      HIJOS = (perfil.hijos || []).filter(h => h.curso);
      if (HIJOS.length !== antes && clave === "nov") alCambiar(); // redibuja las novedades con el nombre del hijo
    }
    if (!opciones.length) return;
    sel.innerHTML = '<option value="">' + (u.rol === 'familia' ? 'Todos mis hijos' : 'Todo lo que me corresponde') + '</option>' + opciones.map((o, i) => `<option value="${i}">${esc(o.etiqueta)}</option>`).join('');
    sel.hidden = false;
    sel.addEventListener('change', () => { PARA[clave] = sel.value === '' ? null : opciones[Number(sel.value)].curso; alCambiar(); });
  }
  const tarjetaNovedad = n => `
    <article class="card novedad">
      <div class="novedad-meta"><span class="tag">${esc(n.categoria)}</span>${etiquetaPara(n.destino) ? `<span class="tag tag-destino">${esc(etiquetaPara(n.destino))}</span>` : ''}<time datetime="${esc(n.fecha)}">${fechaLarga(n.fecha)}</time></div>
      <h3>${esc(n.titulo)}</h3>
      <p>${esc(n.texto)}</p>
      ${n.link ? `<a class="link-arrow" href="${esc(n.link)}"${/^https?:/.test(n.link) ? ' target="_blank" rel="noopener"' : ''}>Más información</a>` : ''}
      ${puedeNov ? `<div class="novedad-admin">${accionesAdmin(n.id, puedeNov)}</div>` : ''}
    </article>`;

  // Inicio: últimas 3 novedades en formato lista editorial (<ol id="novedades-recientes">)
  const filaNovedad = n => {
    const ext = n.link && /^https?:/.test(n.link);
    return `
    <li class="nov-item">
      <a href="${esc(n.link || 'novedades.html')}"${ext ? ' target="_blank" rel="noopener"' : ''}>
        <span class="nov-meta"><time datetime="${n.fecha}">${fechaLarga(n.fecha)}</time><span>${esc(n.categoria)}</span></span>
        <h3>${esc(n.titulo)}</h3>
        <p>${esc(n.texto)}</p>
        <span class="nov-go" aria-hidden="true">${window.ET35_ARROW || '→'}</span>
      </a>
    </li>`;
  };
  // Sin sesión el servidor entrega solo las novedades públicas; el resto pide iniciar sesión
  const AVISO_SESION = '<a href="ingresar.html">Ingresá con tu cuenta</a> para ver el resto de las novedades de la escuela.';
  const recientes = $('#novedades-recientes');
  if (recientes) {
    leerNovedades().then(lista => {
      NOV = lista;
      recientes.innerHTML = NOV.length ? NOV.slice(0, 3).map(filaNovedad).join('')
        : '<li class="empty">Todavía no hay novedades publicadas.</li>';
    }).catch(() => { recientes.innerHTML = '<li class="empty">No se pudieron cargar las novedades.</li>'; });
  }

  /* ---------- Movimiento (solo si el sistema no pide "reducir movimiento") ---------- */

  // Aparición suave de bloques con data-reveal (el CSS los oculta solo si hay JS)
  const reveals = $$('[data-reveal]');
  if (conMovimiento && reveals.length) {
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
    }), { rootMargin: '0px 0px -8% 0px' });
    reveals.forEach(el => io.observe(el));
  } else {
    reveals.forEach(el => el.classList.add('is-in'));
  }

  // Contadores: <strong data-count="4428" data-prefix="+">4.428</strong>
  const contadores = $$('[data-count]');
  const formato = n => n.toLocaleString('es-AR');
  if (conMovimiento && contadores.length) {
    const animar = el => {
      const fin = Number(el.dataset.count), pre = el.dataset.prefix || '', t0 = performance.now(), dur = 1400;
      const paso = t => {
        const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); // ease-out cúbico
        el.textContent = pre + formato(Math.round(fin * e));
        if (k < 1) requestAnimationFrame(paso);
      };
      requestAnimationFrame(paso);
    };
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      if (e.isIntersecting) { animar(e.target); io.unobserve(e.target); }
    }), { threshold: .6 });
    contadores.forEach(el => io.observe(el));
  }

  /* ---------- Panel del administrador (sirve para novedades, mesas y documentos) ----------
     Conecta un recuadro <div class="admin-box" data-admin="..."> con su lista de roles.js.
       caja:       el recuadro con el formulario
       lista:      ET35_NOV, ET35_DOCS o ET35_MESAS_LISTA (assets/js/roles.js)
       contenedor: donde están los botones Editar / Eliminar de cada elemento
       nombre:     cómo se llama un elemento (para preguntar antes de eliminar)
       alCambiar:  vuelve a dibujar la sección después de un cambio
     Los campos del formulario se leen por su atributo name, así que el name
     de cada <input>/<select> tiene que ser igual al nombre del dato. */
  const hoyISO = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const accionesAdmin = (id, permitido) => permitido ? `
    <span class="acciones-admin">
      <button type="button" class="btn-texto" data-editar="${esc(id)}">Editar</button>
      <button type="button" class="btn-texto btn-texto-peligro" data-eliminar="${esc(id)}">Eliminar</button>
    </span>` : '';

  function panelAdmin({ caja, lista, contenedor, nombre, alCambiar, permitido }) {
    if (!caja || !lista || !permitido) return;
    caja.hidden = false;
    const detalles = $('details', caja);
    const form = $('form', caja);
    const error = $('.form-error', caja);
    const enviar = $('[data-af-enviar]', caja);
    const cancelar = $('[data-af-cancelar]', caja);
    const titulo = $('[data-af-titulo]', caja);
    const campos = [...form.elements].filter(el => el.name);
    let editando = null; // id del elemento que se está editando, o null si es nuevo

    const mostrarError = msj => { error.textContent = msj; error.hidden = !msj; };
    const modoNuevo = () => {
      editando = null;
      form.reset();
      $$('[data-hoy]', form).forEach(el => { el.value = hoyISO(); });
      enviar.textContent = caja.dataset.boton;
      titulo.textContent = caja.dataset.nuevo;
      cancelar.hidden = true;
      mostrarError('');
    };
    modoNuevo();

    form.addEventListener('submit', async e => {
      e.preventDefault();
      const datos = {};
      for (const el of campos) {
        const v = el.value.trim();
        const etiqueta = el.closest('label').querySelector('span').firstChild.textContent.trim();
        if (el.required && !v) { el.focus(); return mostrarError(`Completá el campo “${etiqueta}”.`); }
        // Links: direcciones web (https://) o archivos del sitio; nunca "javascript:" u otros
        const sinEspacios = v.replace(/[\s\u0000-\u001f]/g, '');
        if (v && el.hasAttribute('data-link') && /^[a-z][\w+.-]*:/i.test(sinEspacios) && !/^https?:\/\//i.test(sinEspacios)) {
          el.focus();
          return mostrarError('El link tiene que empezar con https:// o ser un archivo del sitio (ej.: oferta.html).');
        }
        if (v) datos[el.name] = v;
      }
      enviar.disabled = true;
      try {
        if (editando) await lista.editar(editando, datos);
        else await lista.crear(datos);
      } catch (err) { enviar.disabled = false; return mostrarError(err.message); }
      enviar.disabled = false;
      modoNuevo();
      detalles.open = false;
      alCambiar();
    });
    cancelar.addEventListener('click', () => { modoNuevo(); detalles.open = false; });

    contenedor.addEventListener('click', async e => {
      const bEditar = e.target.closest('[data-editar]');
      const bEliminar = e.target.closest('[data-eliminar]');
      if (bEditar) {
        const item = lista.cache.find(x => String(x.id) === bEditar.dataset.editar);
        if (!item) return;
        editando = item.id;
        campos.forEach(el => {
          const v = el.name === 'hora' ? String(item.hora || '').slice(0, 5) : (item[el.name] ?? '');
          // Si el dato no está entre las opciones del <select>, se agrega para no perderlo
          if (el.tagName === 'SELECT' && v && ![...el.options].some(o => o.value === v)) el.add(new Option(v, v));
          el.value = v;
          el.dispatchEvent(new Event('valor-cargado'));
        });
        enviar.textContent = 'Guardar cambios';
        titulo.textContent = caja.dataset.tituloEditar;
        cancelar.hidden = false;
        mostrarError('');
        detalles.open = true;
        caja.scrollIntoView({ behavior: conMovimiento ? 'smooth' : 'auto', block: 'start' });
        campos[0].focus({ preventScroll: true });
      }
      if (bEliminar) {
        const item = lista.cache.find(x => String(x.id) === bEliminar.dataset.eliminar);
        if (!item || !confirm(`¿Eliminar “${nombre(item)}”? No se puede deshacer.`)) return;
        try { await lista.eliminar(item.id); } catch (err) { return alert(err.message); }
        if (editando === item.id) modoNuevo();
        alCambiar();
      }
    });
  }

  /* ---------- Página Novedades ---------- */
  const novPage = $('#novedades');
  if (novPage) {
    const input = $('#q-novedad', novPage);
    const sel = $('#f-categoria', novPage);
    const out = $('#lista-novedades', novPage);
    const categorias = () => {
      const actual = sel.value;
      sel.length = 1; // deja "Todas las categorías"
      [...new Set(NOV.map(n => n.categoria))].sort().forEach(c => sel.add(new Option(c, c)));
      sel.value = [...sel.options].some(o => o.value === actual) ? actual : '';
    };
    const render = () => {
      const q = norm(input.value.trim());
      const res = NOV.filter(n => coincideNov(n) && (!sel.value || n.categoria === sel.value) &&
        (!q || norm(n.titulo + ' ' + n.texto).includes(q)));
      out.innerHTML = res.length ? res.map(tarjetaNovedad).join('')
        : '<p class="empty">No hay novedades que coincidan con la búsqueda.</p>';
    };
    input.addEventListener('input', render);
    sel.addEventListener('change', render);
    const conSesion = !!(AUTH && AUTH.actual());
    out.innerHTML = '<p class="empty">Cargando novedades…</p>';
    if (!conSesion) novPage.insertAdjacentHTML('beforeend', '<p class="aviso-sesion">' + AVISO_SESION + '</p>');
    const cargar = () => leerNovedades().then(l => { NOV = l; categorias(); render(); })
      .catch(() => { out.innerHTML = MSJ_ERROR; });
    cargar();
    armarPara($('#f-para'), 'nov', render);
    cursosListos.then(l => {
      render();
      const d = $('#nov-destino');
      if (!d || !window.ET35_FILTRO_CURSOS) return;
      const resumen = $('#nov-d-resumen');
      const sync = f => { // arma el valor "destino" a partir de las casillas
        const v = f.valor(), cs = f.cursos();
        const partes = [v.turnos.length && 'turno:' + v.turnos.join(','), v.especialidades.length && 'esp:' + v.especialidades.join(','),
          v.anios.length && 'anio:' + v.anios.join(','), v.divisiones.length && 'div:' + v.divisiones.join(',')].filter(Boolean);
        d.value = partes.length ? partes.join('|') : 'todos';
        resumen.textContent = !partes.length ? 'Sin filtros: la novedad es para todos.'
          : cs.length ? 'Les llega a ' + cs.length + (cs.length === 1 ? ' curso: ' : ' cursos: ') + cs.slice(0, 6).map(x => x.anio + '° ' + x.division + ' ' + x.especialidad.replace('Ciclo Básico', 'CB').replace('Computación', 'Comp.').replace('Automotores', 'Auto')).join(', ') + (cs.length > 6 ? '…' : '')
          : 'Ningún curso cumple esa combinación.';
      };
      const filtro = window.ET35_FILTRO_CURSOS.crear($('#nov-d-filtro'), l, sync);
      const desdeValor = () => { // al editar o limpiar: las casillas siguen al valor guardado
        const o = leerDest(d.value);
        filtro.poner(!o ? null : { turnos: o.turno, especialidades: o.esp, anios: o.anio, divisiones: o.div });
        sync(filtro);
      };
      d.addEventListener('valor-cargado', desdeValor);
      d.form.addEventListener('reset', () => setTimeout(desdeValor, 0));
    });

    panelAdmin({
      caja: $('[data-admin="novedades"]'),
      lista: window.ET35_NOV,
      contenedor: out,
      nombre: n => n.titulo,
      permitido: puedeNov,
      alCambiar: cargar
    });
  }

  /* ---------- Documentos ---------- */
  const docs = $('#documentos-buscador');
  if (docs) {
    let DOCS = [];
    const input = $('#q-doc', docs);
    const sel = $('#f-tipo', docs);
    const out = $('#lista-documentos', docs);
    const tipos = () => {
      const actual = sel.value;
      sel.length = 1; // deja "Todos los tipos"
      [...new Set(DOCS.map(d => d.tipo))].sort().forEach(t => sel.add(new Option(t, t)));
      sel.value = [...sel.options].some(o => o.value === actual) ? actual : '';
    };
    const render = () => {
      const q = input.value.trim();
      const res = DOCS.filter(d => (!sel.value || d.tipo === sel.value) &&
        (!q || norm(d.titulo + ' ' + d.descripcion).includes(norm(q))));
      out.innerHTML = res.length ? res.map(d => `
        <li class="doc">
          <div>
            <a href="${esc(d.url)}" target="_blank" rel="noopener" class="doc-title">${resaltar(d.titulo, q)}</a>
            <p>${esc(d.descripcion)}</p>
            ${accionesAdmin(d.id, puedeDocs)}
          </div>
          <span class="tag">${esc(d.tipo)}</span>
        </li>`).join('')
        : '<li class="empty">No hay documentos que coincidan con la búsqueda.</li>';
    };
    input.addEventListener('input', render);
    sel.addEventListener('change', render);
    out.innerHTML = '<li class="empty">Cargando documentos…</li>';
    const cargar = () => window.ET35_DOCS.todas().then(l => { DOCS = l; tipos(); render(); })
      .catch(() => { out.innerHTML = '<li class="empty">No se pudieron cargar los documentos.</li>'; });
    cargar();

    panelAdmin({
      caja: $('[data-admin="documentos"]'),
      lista: window.ET35_DOCS,
      contenedor: out,
      nombre: d => d.titulo,
      permitido: puedeDocs,
      alCambiar: cargar
    });
  }

  /* ---------- Mesas de examen ---------- */
  const mesas = $('#mesas-buscador');
  if (mesas) {
    let M = [];
    const input = $('#q-mesa', mesas);
    const out = $('#lista-mesas', mesas);
    const render = () => {
      input.disabled = !M.length;
      if (!M.length) {
        out.innerHTML = '<p class="empty">Todavía no hay mesas de examen publicadas. Consultá en secretaría o en el Instagram de la escuela.</p>';
        return;
      }
      const q = input.value.trim();
      const res = M.filter(m => coincideMesa(m) && (!q || norm(`${m.materia} ${m.curso} ${m.especialidad} ${m.turno}`).includes(norm(q))));
      out.innerHTML = res.length ? `
        <div class="table-wrap"><table class="tabla-plan">
          <thead><tr><th scope="col">Materia</th><th scope="col">Curso</th><th scope="col">Fecha</th><th scope="col">Hora</th><th scope="col">Aula</th>${puedeMesas ? '<th scope="col">Acciones</th>' : ''}</tr></thead>
          <tbody>${res.map(m => `<tr><td>${resaltar(m.materia, q)}<span class="tag tag-inline">${esc(m.especialidad || '')}</span></td>
            <td>${esc(m.curso)}</td><td>${fechaLarga(m.fecha)}</td><td>${esc(String(m.hora).slice(0, 5))}</td><td>${esc(m.aula)}</td>${puedeMesas ? `<td>${accionesAdmin(m.id, puedeMesas)}</td>` : ''}</tr>`).join('')}
          </tbody></table></div>`
        : '<p class="empty">No hay mesas que coincidan con la búsqueda.</p>';
    };
    input.addEventListener('input', render);
    out.innerHTML = '<p class="empty">Cargando mesas de examen…</p>';
    const cargar = () => window.ET35_MESAS_LISTA.todas().then(l => { M = l; render(); })
      .catch(() => { input.disabled = true; out.innerHTML = MSJ_ERROR; });
    cargar();
    armarPara($('#f-para-mesas'), 'mesas', render);
    cursosListos.then(l => {
      if (!$('#mesa-f-filtro') || !window.ET35_FILTRO_CURSOS) return;
      filtroMesas = window.ET35_FILTRO_CURSOS.crear($('#mesa-f-filtro'), l, render);
    });

    panelAdmin({
      caja: $('[data-admin="mesas"]'),
      lista: window.ET35_MESAS_LISTA,
      contenedor: out,
      nombre: m => `${m.materia} ${m.curso} (${fechaLarga(m.fecha)})`,
      permitido: puedeMesas,
      alCambiar: cargar
    });
  }

  /* ---------- Buscador de egresados (estructura vacía) ---------- */
  const egr = $('#egresados-buscador');
  if (egr) {
    const E = window.ET35_EGRESADOS || [];
    const input = $('#q-egresado', egr);
    const out = $('#lista-egresados', egr);
    if (!E.length) {
      input.disabled = true;
      out.innerHTML = '<p class="empty">El listado de egresados todavía no está cargado.</p>';
    } else {
      const render = () => {
        const q = input.value.trim();
        const res = E.filter(e => !q || norm(`${e.nombre} ${e.promocion} ${e.especialidad}`).includes(norm(q)));
        out.innerHTML = res.length ? `<ul class="lista-simple">${res.map(e =>
          `<li><strong>${resaltar(e.nombre, q)}</strong> — Promoción ${esc(e.promocion)}, ${esc(e.especialidad)}</li>`).join('')}</ul>`
          : '<p class="empty">Sin resultados.</p>';
      };
      input.addEventListener('input', render);
      render();
    }
  }

  /* ---------- Video de YouTube liviano: carga el reproductor recién al hacer clic ---------- */
  $$('[data-youtube]').forEach(el => {
    const id = el.dataset.youtube || (window.ET35 && window.ET35.youtubeVideo);
    el.style.backgroundImage = `url(https://i.ytimg.com/vi/${id}/hqdefault.jpg)`;
    el.addEventListener('click', () => {
      el.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1" title="Video institucional de la E.T. N° 35"
        allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
    }, { once: true });
  });
})();
