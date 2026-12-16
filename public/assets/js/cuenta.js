/* =========================================================================
   PÁGINA MI CUENTA (cuenta.html): datos del usuario y sus permisos.
   Los datos vienen del servidor (GET /api/auth/yo), no del navegador.
   ========================================================================= */
(function () {
  const AUTH = window.ET35_AUTH;
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const PERMISOS = [
    ['novedades', 'Publicar, editar y borrar novedades'],
    ['mesas', 'Publicar, editar y borrar mesas de examen'],
    ['documentos', 'Publicar, editar y borrar documentos'],
    ['usuarios', 'Crear, editar y desactivar usuarios']
  ];

  if (!AUTH.actual()) { $('cta-sin-sesion').hidden = false; return; }

  // Único lugar del sitio donde se cierra la sesión
  $('cta-salir').addEventListener('click', async () => {
    await AUTH.salir();
    location.href = 'index.html';
  });

  /* ---------- Familias: pedir vínculo con los hijos y ver el estado ---------- */
  const SOL = window.ET35_SOLICITUDES;
  const cuando = iso => new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

  /* ---------- Alumnos: qué familias pidieron vincularse (solo informativo) ---------- */
  async function iniciarFamilias() {
    let filas;
    try { filas = await SOL.paraMi(); } catch (e) { return; }
    $('cta-familias').hidden = false;
    $('cta-familias-lista').innerHTML = filas.length ? '<ul class="ficha-permisos">' + filas.map(x => {
      const nombre = esc(x.nombre + ' ' + (x.apellido || ''));
      return x.estado === 'aprobada'
        ? '<li><span>' + nombre + '</span><span class="pill pill-si">Aprobado</span></li>'
        : '<li><span>' + nombre + '<br><small class="detalle-usuario">Pendiente de aprobación · se borra el ' + esc(cuando(x.vence_en)) + '</small></span><span class="pill pill-no">Pendiente</span></li>';
    }).join('') + '</ul>' : '<p class="empty">Nadie pidió vincularse con vos.</p>';
  }

  function iniciarHijos(p) {
    $('cta-hijos').hidden = false;
    const lista = $('cta-hijos-lista');
    const err = $('cta-pedir-error');

    async function dibujarHijos() {
      let filas;
      try { filas = await SOL.mias(); } catch (e) { lista.innerHTML = '<p class="empty">' + esc(e.message) + '</p>'; return; }
      const aprobados = filas.filter(x => x.estado === 'aprobada').length;
      // Perfil actualizado para saber cuándo vence la cuenta si todavía no hay ningún hijo aprobado
      const yo = await AUTH.perfil().catch(() => p);
      const aviso = $('cta-vence');
      aviso.hidden = !(yo.vence_en && !aprobados);
      if (!aviso.hidden) aviso.innerHTML = '<b>Tu cuenta se elimina el ' + esc(cuando(yo.vence_en)) + '</b> si para entonces la escuela no aprobó el vínculo con al menos un hijo.';
      lista.innerHTML = filas.length ? '<ul class="ficha-permisos">' + filas.map(x => {
        const nombre = esc(x.nombre + ' ' + (x.apellido || '')) + (x.curso ? ' <small class="detalle-usuario">' + esc(x.curso) + '</small>' : '');
        return x.estado === 'aprobada'
          ? '<li><span>' + nombre + '</span><span class="pill pill-si">Aprobado</span></li>'
          : '<li><span>' + nombre + '<br><small class="detalle-usuario">Pendiente · se borra el ' + esc(cuando(x.vence_en)) + '</small></span>'
            + '<button type="button" class="btn btn-outline btn-sm" data-cancelar="' + x.alumno_id + '">Cancelar</button></li>';
      }).join('') + '</ul>' : '<p class="empty">Todavía no pediste el vínculo con ningún alumno.</p>';
    }

    lista.addEventListener('click', async e => {
      const b = e.target.closest('[data-cancelar]');
      if (!b) return;
      try { await SOL.cancelar(b.dataset.cancelar); } catch (e2) { err.textContent = e2.message; err.hidden = false; return; }
      dibujarHijos();
    });

    $('cta-pedir').addEventListener('submit', async e => {
      e.preventDefault();
      err.hidden = true;
      const campo = e.target.alumno;
      if (!campo.value.trim()) { err.textContent = 'Escribí el nombre de usuario del alumno.'; err.hidden = false; return; }
      try { await SOL.pedir(campo.value.trim()); } catch (e2) { err.textContent = e2.message; err.hidden = false; return; }
      campo.value = '';
      dibujarHijos();
    });

    dibujarHijos();
  }

  AUTH.perfil().then(p => {
    const desde = p.creado_en ? new Date(p.creado_en).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' }) : '—';
    $('cta-datos').innerHTML = `
      <div class="ficha-cabecera">
        <span class="ficha-avatar" aria-hidden="true">${esc((p.nombre || '?').trim().charAt(0).toUpperCase())}</span>
        <div><h2>${esc(p.nombre)} ${esc(p.apellido || '')}</h2><p>@${esc(p.usuario)}</p></div>
      </div>
      <dl class="ficha-datos">
        <div><dt>Nombre</dt><dd>${esc(p.nombre)}</dd></div>
        <div><dt>Apellido</dt><dd>${esc(p.apellido || '—')}</dd></div>
        <div><dt>Email</dt><dd>${esc(p.email || '—')}</dd></div>
        ${p.curso ? `<div><dt>Curso</dt><dd>${esc(p.curso.etiqueta)}</dd></div>` : ''}
        ${(p.hijos || []).length ? `<div><dt>Alumnos a cargo</dt><dd>${p.hijos.map(h => esc(h.nombre + ' ' + (h.apellido || '') + (h.curso ? ' — ' + h.curso.etiqueta : ''))).join('<br>')}</dd></div>` : ''}
        <div><dt>Tipo de usuario</dt><dd>${esc(AUTH.nombreRol(p))}${p.rol === 'personalizado' ? ' <small class="detalle-usuario">(personalizado)</small>' : ''}</dd></div>
        <div><dt>Usuario</dt><dd>${esc(p.usuario)}</dd></div>
        <div><dt>Cuenta creada</dt><dd>${esc(desde)}</dd></div>
      </dl>`;
    $('cta-permisos').innerHTML = PERMISOS.map(([clave, texto]) => {
      const si = (p.permisos || []).includes(clave);
      return `<li><span>${esc(texto)}</span><span class="pill ${si ? 'pill-si' : 'pill-no'}">${si ? 'Puede' : 'No puede'}</span></li>`;
    }).join('');
    $('cta-ficha').hidden = false;
    if (p.rol === 'familia') iniciarHijos(p);
    if (p.rol === 'alumno') iniciarFamilias();
  }).catch(err => {
    $('cta-sin-sesion').hidden = false;
  });
})();
