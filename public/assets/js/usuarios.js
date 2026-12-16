/* =========================================================================
   PÁGINA USUARIOS (usuarios.html): alta, edición y desactivación de cuentas.
   Solo Rectoría. El control real de permisos lo hace el servidor
   (api/routes/usuarios.js); acá solo se evita mostrar la pantalla a quien
   no corresponde.
   ========================================================================= */
(function () {
  const AUTH = window.ET35_AUTH;
  const LISTA = window.ET35_USUARIOS;
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  if (!AUTH.puede('usuarios')) {
    $('usr-sin-permiso').hidden = false;
    return;
  }
  $('usr-panel').hidden = false;

  const form = $('usr-form');
  const error = $('usr-error');
  const enviar = $('usr-enviar');
  const cancelar = $('usr-cancelar');
  const dialogo = $('usr-dialogo');
  const zona = $('usr-zona');
  const out = $('usr-lista');
  let editando = null;
  let cursos = [];
  // Roles que se muestran: al empezar, el personal; alumnos y familias se prenden a mano
  const rolesVisibles = new Set(['rectoria', 'regencia', 'secretaria', 'docente', 'personalizado']);
  const yo = AUTH.actual();

  const mostrarError = m => { error.textContent = m; error.hidden = !m; };

  function modoNuevo() {
    editando = null;
    form.reset();
    aplicarRol(form.rol.value);
    form.usuario.disabled = false;
    $('usr-titulo').textContent = 'Crear un usuario';
    $('usr-clave-etiqueta').textContent = 'Clave (mínimo 8 caracteres)';
    enviar.textContent = 'Crear usuario';
    zona.hidden = true;
    mostrarError('');
  }

  const etiquetaCurso = id => { const c = cursos.find(x => x.id === id); return c ? c.etiqueta : ''; };
  function detalleU(u) {
    const extra = u.rol === 'alumno' && u.curso_id ? etiquetaCurso(u.curso_id)
      : u.rol === 'familia' && (u.hijos || []).length ? 'Hijos: ' + u.hijos.map(h => { const a = LISTA.cache.find(x => x.id === h); return a ? a.nombre + ' ' + (a.apellido || '') : ''; }).filter(Boolean).join(', ') : '';
    return [u.email, extra].filter(Boolean).join(' · ');
  }

  const ETIQUETA_FILTRO = { personalizado: 'Otros' };
  const ORDEN_ROLES = ['rectoria', 'regencia', 'secretaria', 'docente', 'alumno', 'familia', 'personalizado'];
  function dibujarFiltros() {
    const cuenta = r => LISTA.cache.filter(u => u.rol === r).length;
    const chip = r => `<button type="button" class="chip-rol${rolesVisibles.has(r) ? ' activo' : ''}" data-rol="${r}" aria-pressed="${rolesVisibles.has(r)}">${esc(ETIQUETA_FILTRO[r] || AUTH.ROLES[r] || r)} <span>${cuenta(r)}</span></button>`;
    $('usr-filtros').innerHTML = ORDEN_ROLES.map(chip).join('');
  }
  $('usr-filtros').addEventListener('click', e => {
    const b = e.target.closest('[data-rol]');
    if (!b) return;
    const r = b.dataset.rol;
    if (rolesVisibles.has(r)) rolesVisibles.delete(r); else rolesVisibles.add(r);
    dibujar();
  });

  /* ---------- Buscador y filtros por curso (turno → especialidad → año → división) ---------- */
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const num = s => parseInt(String(s).replace(/\D/g, ''), 10) || 0;
  const TURNOS = ['Mañana', 'Tarde', 'Noche'];
  const FILTROS_CURSO = [
    { id: 'usr-f-turno', campo: 'turno', todos: 'Todos los turnos', orden: (a, b) => TURNOS.indexOf(a) - TURNOS.indexOf(b), texto: v => v },
    { id: 'usr-f-esp', campo: 'especialidad', todos: 'Todas las especialidades', orden: (a, b) => a.localeCompare(b, 'es'), texto: v => v },
    { id: 'usr-f-anio', campo: 'anio', todos: 'Todos los años', orden: (a, b) => a - b, texto: v => v + '° año' },
    { id: 'usr-f-div', campo: 'division', todos: 'Todas las divisiones', orden: (a, b) => num(a) - num(b), texto: v => 'División ' + v }
  ];
  const cursosHasta = hasta => cursos.filter(c => FILTROS_CURSO.slice(0, hasta).every(f => !$(f.id).value || String(c[f.campo]) === $(f.id).value));
  function armarFiltrosCurso() {
    FILTROS_CURSO.forEach((f, i) => {
      const sel = $(f.id), actual = sel.value;
      const valores = [...new Set(cursosHasta(i).map(c => c[f.campo]))].sort(f.orden);
      sel.innerHTML = '<option value="">' + f.todos + '</option>' + valores.map(v => '<option value="' + esc(v) + '">' + esc(f.texto(v)) + '</option>').join('');
      sel.value = valores.map(String).includes(actual) ? actual : '';
    });
  }
  const hayFiltroCurso = () => FILTROS_CURSO.some(f => $(f.id).value);
  FILTROS_CURSO.forEach(f => $(f.id).addEventListener('change', () => {
    armarFiltrosCurso();
    if (hayFiltroCurso()) rolesVisibles.add('alumno'); // los cursos son de alumnos
    dibujar();
  }));
  $('usr-buscar').addEventListener('input', dibujar);

  function pasaFiltros(u) {
    const q = norm($('usr-buscar').value.trim());
    // Al buscar por nombre se busca entre todos, aunque el rol esté apagado en los botones
    if (!q && !rolesVisibles.has(u.rol)) return false;
    if (q && !norm(u.nombre + ' ' + (u.apellido || '') + ' ' + (u.apellido || '') + ' ' + u.nombre + ' ' + u.usuario).includes(q)) return false;
    if (hayFiltroCurso()) {
      const c = u.rol === 'alumno' ? cursos.find(x => x.id === u.curso_id) : null;
      if (!c || !FILTROS_CURSO.every(f => !$(f.id).value || String(c[f.campo]) === $(f.id).value)) return false;
    }
    return true;
  }

  function dibujar() {
    dibujarFiltros();
    const U = LISTA.cache.filter(pasaFiltros);
    $('usr-total').textContent = U.length + (U.length === 1 ? ' usuario' : ' usuarios');
    if (!U.length) { out.innerHTML = `<p class="empty">${rolesVisibles.size ? 'No hay usuarios que coincidan con la búsqueda y los filtros.' : 'Elegí al menos un rol para ver usuarios.'}</p>`; return; }
    out.innerHTML = `
      <div class="table-wrap"><table class="tabla-plan tabla-admin tabla-usuarios">
        <thead><tr><th scope="col">Usuario</th><th scope="col">Nombre y apellido</th><th scope="col">Rol</th><th scope="col">Estado</th><th scope="col">Acciones</th></tr></thead>
        <tbody>${U.map(u => `
          <tr>
            <td>${esc(u.usuario)}</td>
            <td>${esc(u.nombre)} ${esc(u.apellido || '')}${detalleU(u) ? `<br><small class="detalle-usuario">${esc(detalleU(u))}</small>` : ''}</td>
            <td>${esc(AUTH.nombreRol(u))}${u.rol === 'personalizado' ? '<br><small class="detalle-usuario">personalizado</small>' : ''}</td>
            <td>${u.activo ? '<span class="pill pill-si">Activo</span>' : '<span class="pill pill-no">Desactivado</span>'}</td>
            <td><button type="button" class="btn btn-outline btn-sm" data-editar="${u.id}">Editar</button></td>
          </tr>`).join('')}
        </tbody></table></div>`;
  }

  /* ---------- Solicitudes de vínculo pendientes ---------- */
  const SOL = window.ET35_SOLICITUDES;
  const cuando = iso => new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  async function cargarSolicitudes() {
    let s;
    try { s = await SOL.pendientes(); } catch (err) { return; }
    $('usr-solicitudes').hidden = !s.length;
    $('usr-solicitudes-lista').innerHTML = s.length ? `
      <div class="table-wrap"><table class="tabla-plan tabla-admin">
        <thead><tr><th scope="col">Familia</th><th scope="col">Quiere vincularse con</th><th scope="col">Vence</th><th scope="col">Acciones</th></tr></thead>
        <tbody>${s.map(x => `
          <tr>
            <td>${esc(x.familia_nombre)} ${esc(x.familia_apellido)}<br><small class="detalle-usuario">@${esc(x.familia_usuario)} · ${esc(x.familia_email || '')}</small></td>
            <td>${esc(x.alumno_nombre)} ${esc(x.alumno_apellido)}<br><small class="detalle-usuario">@${esc(x.alumno_usuario)}${x.alumno_curso ? ' · ' + esc(x.alumno_curso) : ''}</small></td>
            <td>${esc(cuando(x.vence_en))}</td>
            <td><div class="acciones-tabla">
              <button type="button" class="btn btn-primary btn-sm" data-aprobar="${x.familia_id}-${x.alumno_id}">Aprobar</button>
              <button type="button" class="btn btn-peligro btn-sm" data-rechazar="${x.familia_id}-${x.alumno_id}">Rechazar</button>
            </div></td>
          </tr>`).join('')}
        </tbody></table></div>` : '';
  }
  $('usr-solicitudes').addEventListener('click', async e => {
    const a = e.target.closest('[data-aprobar]');
    const r = e.target.closest('[data-rechazar]');
    const b = a || r;
    if (!b) return;
    const [fam, alu] = (a ? a.dataset.aprobar : r.dataset.rechazar).split('-').map(Number);
    if (r && !confirm('¿Rechazar esta solicitud? La familia va a poder pedirla de nuevo.')) return;
    try { await (a ? SOL.aprobar(fam, alu) : SOL.rechazar(fam, alu)); } catch (err) { return alert(err.message); }
    cargar();
  });

  async function cargar() {
    cargarSolicitudes();
    try { await LISTA.todas(); dibujar(); }
    catch (err) { out.innerHTML = `<p class="empty">${esc(err.message)}</p>`; }
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    mostrarError('');
    const datos = { nombre: form.nombre.value.trim(), apellido: form.apellido.value.trim(), email: form.email.value.trim(), rol: form.rol.value };
    if (datos.rol === 'alumno') datos.curso_id = form.curso_id.value ? Number(form.curso_id.value) : null;
    if (datos.rol === 'familia') datos.hijos = [...form.querySelectorAll('input[name="hijo"]:checked')].map(c => Number(c.value));
    if (datos.rol === 'personalizado') { datos.rol_nombre = form.rol_nombre.value.trim(); datos.permisos = marcados(); }
    if (!editando) datos.usuario = form.usuario.value.trim();
    if (form.clave.value) datos.clave = form.clave.value;
    if (!editando && !datos.clave) { form.clave.focus(); return mostrarError('Completá la clave.'); }

    enviar.disabled = true;
    try {
      if (editando) await LISTA.editar(editando, datos);
      else await LISTA.crear(datos);
    } catch (err) { enviar.disabled = false; return mostrarError(err.message); }
    enviar.disabled = false;
    rolesVisibles.add(datos.rol); // la cuenta recién guardada tiene que quedar a la vista
    modoNuevo();
    dialogo.close();
    cargar();
  });

  const cerrarDialogo = () => { dialogo.close(); modoNuevo(); };
  cancelar.addEventListener('click', cerrarDialogo);
  $('usr-cerrar').addEventListener('click', cerrarDialogo);
  dialogo.addEventListener('click', e => { if (e.target === dialogo) cerrarDialogo(); }); // clic en el fondo
  $('usr-nuevo').addEventListener('click', () => { modoNuevo(); dialogo.showModal(); });

  out.addEventListener('click', async e => {
    const bEditar = e.target.closest('[data-editar]');
    if (bEditar) {
      const u = LISTA.cache.find(x => String(x.id) === bEditar.dataset.editar);
      if (!u) return;
      editando = u.id;
      form.usuario.value = u.usuario;
      form.usuario.disabled = true; // el nombre de usuario no se cambia
      form.nombre.value = u.nombre;
      form.apellido.value = u.apellido || '';
      form.email.value = u.email || '';
      form.curso_id.value = u.curso_id || '';
      form.rol.value = u.rol;
      form.rol_nombre.value = u.rol_nombre || '';
      if (u.rol === 'personalizado') { ponerPermisos(u.permisos_propios || []); mostrarNombreRol(true); vinculos(u.rol); } else aplicarRol(u.rol);
      ponerHijos(u.hijos || []);
      form.clave.value = '';
      $('usr-titulo').textContent = 'Editar usuario';
      $('usr-clave-etiqueta').textContent = 'Clave nueva (dejala vacía para no cambiarla)';
      enviar.textContent = 'Guardar cambios';
      const esYo = u.id === yo.id;
      zona.hidden = esYo; // no podés desactivarte ni eliminarte a vos mismo
      $('usr-activar').textContent = u.activo ? 'Desactivar' : 'Activar';
      mostrarError('');
      dialogo.showModal();
    }
  });

  /* Activar / desactivar y eliminar: botones dentro de la ventana de edición */
  $('usr-activar').addEventListener('click', async () => {
    const u = LISTA.cache.find(x => x.id === editando);
    if (!u) return;
    const activar = !u.activo;
    if (!activar && !confirm('¿Desactivar a “' + u.nombre + '”? No va a poder ingresar hasta que lo actives de nuevo.')) return;
    try { await LISTA.activar(u.id, activar); } catch (err) { return mostrarError(err.message); }
    cerrarDialogo();
    cargar();
  });

  $('usr-eliminar').addEventListener('click', async () => {
    const u = LISTA.cache.find(x => x.id === editando);
    if (!u) return;
    const quien = [u.nombre, u.apellido].filter(Boolean).join(' ') + ' (' + u.usuario + ')';
    if (!confirm('¿Eliminar a ' + quien + '?\n\nLa cuenta se borra para siempre y no se puede deshacer. Lo que publicó sigue en el sitio.\n\nSi solo querés que no ingrese más, usá "Desactivar".')) return;
    try { await LISTA.eliminar(u.id); } catch (err) { return mostrarError(err.message); }
    cerrarDialogo();
    cargar();
  });

  /* ---------- Matriz de permisos por rol ---------- */
  const NOMBRE_PERMISO = {
    novedades: 'Publicar, editar y borrar novedades',
    mesas: 'Publicar, editar y borrar mesas de examen',
    documentos: 'Publicar, editar y borrar documentos',
    usuarios: 'Crear, editar y desactivar usuarios'
  };
  let matrizInfo = null;
  const SI = '<span class="marca marca-si" role="img" aria-label="Sí"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/></svg></span>';
  const NO = '<span class="marca marca-no" role="img" aria-label="No">—</span>';

  function dibujarMatriz() {
    const { matriz } = matrizInfo;
    // Filas de más a menos roles con el permiso, para que los checks queden escalonados
    const cuantos = p => matrizInfo.roles.filter(r => matriz[r].includes(p)).length;
    const permisos = [...matrizInfo.permisos].sort((a, b) => cuantos(b) - cuantos(a));
    // Los roles con exactamente los mismos permisos comparten columna (siguen siendo roles distintos)
    const grupos = [];
    matrizInfo.roles.forEach(r => {
      const clave = [...matriz[r]].sort().join();
      const g = grupos.find(x => x.clave === clave);
      if (g) g.roles.push(r); else grupos.push({ clave, roles: [r] });
    });
    $('perm-matriz').innerHTML = `
      <div class="table-wrap"><table class="tabla-plan tabla-admin tabla-matriz">
        <thead><tr><th scope="col">Permiso</th>${grupos.map(g => `<th scope="col">${g.roles.map(r => esc(AUTH.ROLES[r] || r)).join(' / ')}</th>`).join('')}</tr></thead>
        <tbody>${permisos.map(p => `
          <tr>
            <th scope="row">${esc(NOMBRE_PERMISO[p] || p)}</th>
            ${grupos.map(g => `<td>${matriz[g.roles[0]].includes(p) ? SI : NO}</td>`).join('')}
          </tr>`).join('')}
        </tbody></table></div>`;
  }

  async function cargarMatriz() {
    try { matrizInfo = await window.ET35_PERMISOS.leer(); dibujarMatriz(); }
    catch (err) { $('perm-matriz').innerHTML = `<p class="empty">${esc(err.message)}</p>`; }
  }

  /* ---------- Permisos dentro del formulario ----------
     Elegir un rol tilda sus permisos; tocar un permiso busca si la combinación
     coincide con algún rol y, si no, el rol pasa a "Personalizado". */
  const checks = () => [...form.querySelectorAll('input[name="permiso"]')];
  const marcados = () => checks().filter(c => c.checked).map(c => c.value).sort();
  const ponerPermisos = lista => checks().forEach(c => { c.checked = lista.includes(c.value); });
  const mostrarNombreRol = si => { $('usr-rol-nombre-campo').hidden = !si; };
  const iguales = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

  function vinculos(rol) {
    $('usr-curso-campo').hidden = rol !== 'alumno';
    $('usr-hijos-campo').hidden = rol !== 'familia';
    if (rol === 'familia') dibujarHijos();
  }
  function dibujarHijos(marcadosIds) {
    const previos = marcadosIds || [...form.querySelectorAll('input[name="hijo"]:checked')].map(c => Number(c.value));
    const alumnos = LISTA.cache.filter(u => u.rol === 'alumno');
    $('usr-hijos-lista').innerHTML = alumnos.length ? alumnos.map(a => `<label><input type="checkbox" name="hijo" value="${a.id}"${previos.includes(a.id) ? ' checked' : ''}> ${esc(a.nombre)} ${esc(a.apellido || '')} <small>${esc(etiquetaCurso(a.curso_id))}</small></label>`).join('') : '<small>Todavía no hay alumnos cargados. Creá primero las cuentas de alumnos.</small>';
  }
  const ponerHijos = ids => { if (form.rol.value === 'familia') dibujarHijos(ids); };

  function aplicarRol(rol) {
    vinculos(rol);
    if (rol === 'personalizado') { mostrarNombreRol(true); return; }
    mostrarNombreRol(false);
    if (matrizInfo) ponerPermisos(matrizInfo.matriz[rol] || []);
  }

  form.rol.addEventListener('change', () => aplicarRol(form.rol.value));
  checks().forEach(c => c.addEventListener('change', () => {
    if (!matrizInfo) return;
    const actuales = marcados();
    const coincide = matrizInfo.roles.find(r => iguales([...matrizInfo.matriz[r]].sort(), actuales));
    if (!(matrizInfo.matriz[form.rol.value] && iguales([...matrizInfo.matriz[form.rol.value]].sort(), actuales))) form.rol.value = coincide || 'personalizado';
    mostrarNombreRol(form.rol.value === 'personalizado');
    vinculos(form.rol.value);
  }));

  window.ET35_CURSOS.leer().then(c => {
    cursos = c;
    armarFiltrosCurso();
    form.curso_id.innerHTML = '<option value="">Elegí un curso…</option>' + c.map(x => `<option value="${x.id}">${esc(x.etiqueta + " · " + x.turno)}</option>`).join('');
    if (LISTA.cache.length) dibujar();
  }).catch(() => {});
  modoNuevo();
  cargar();
  cargarMatriz().then(() => { if (!editando) aplicarRol(form.rol.value); });
})();
