/* =========================================================================
   PÁGINA USUARIOS (usuarios.html): alta, edición y desactivación de cuentas.
   Solo Dirección. El control real de permisos lo hace el servidor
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
  const detalles = $('usr-detalles');
  const out = $('usr-lista');
  let editando = null;
  const yo = AUTH.actual();

  const mostrarError = m => { error.textContent = m; error.hidden = !m; };

  function modoNuevo() {
    editando = null;
    form.reset();
    form.usuario.disabled = false;
    $('usr-titulo').textContent = 'Crear un usuario';
    $('usr-clave-etiqueta').textContent = 'Clave (mínimo 8 caracteres)';
    enviar.textContent = 'Crear usuario';
    cancelar.hidden = true;
    mostrarError('');
  }

  function dibujar() {
    const U = LISTA.cache;
    out.innerHTML = `
      <div class="table-wrap"><table class="tabla-plan">
        <thead><tr><th scope="col">Usuario</th><th scope="col">Nombre</th><th scope="col">Rol</th><th scope="col">Estado</th><th scope="col">Acciones</th></tr></thead>
        <tbody>${U.map(u => `
          <tr>
            <td>${esc(u.usuario)}</td>
            <td>${esc(u.nombre)}</td>
            <td>${esc(AUTH.ROLES[u.rol] || u.rol)}</td>
            <td>${u.activo ? 'Activo' : '<b>Desactivado</b>'}</td>
            <td><span class="acciones-admin">
              <button type="button" class="btn-texto" data-editar="${u.id}">Editar</button>
              ${u.id === yo.id ? '' : `<button type="button" class="btn-texto ${u.activo ? 'btn-texto-peligro' : ''}" data-activo="${u.id}" data-valor="${!u.activo}">${u.activo ? 'Desactivar' : 'Activar'}</button>`}
            </span></td>
          </tr>`).join('')}
        </tbody></table></div>`;
  }

  async function cargar() {
    try { await LISTA.todas(); dibujar(); }
    catch (err) { out.innerHTML = `<p class="empty">${esc(err.message)}</p>`; }
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    mostrarError('');
    const datos = { nombre: form.nombre.value.trim(), rol: form.rol.value };
    if (!editando) datos.usuario = form.usuario.value.trim();
    if (form.clave.value) datos.clave = form.clave.value;
    if (!editando && !datos.clave) { form.clave.focus(); return mostrarError('Completá la clave.'); }

    enviar.disabled = true;
    try {
      if (editando) await LISTA.editar(editando, datos);
      else await LISTA.crear(datos);
    } catch (err) { enviar.disabled = false; return mostrarError(err.message); }
    enviar.disabled = false;
    modoNuevo();
    detalles.open = false;
    cargar();
  });

  cancelar.addEventListener('click', () => { modoNuevo(); detalles.open = false; });

  out.addEventListener('click', async e => {
    const bEditar = e.target.closest('[data-editar]');
    const bActivo = e.target.closest('[data-activo]');
    if (bEditar) {
      const u = LISTA.cache.find(x => String(x.id) === bEditar.dataset.editar);
      if (!u) return;
      editando = u.id;
      form.usuario.value = u.usuario;
      form.usuario.disabled = true; // el nombre de usuario no se cambia
      form.nombre.value = u.nombre;
      form.rol.value = u.rol;
      form.clave.value = '';
      $('usr-titulo').textContent = 'Editar usuario';
      $('usr-clave-etiqueta').textContent = 'Clave nueva (dejala vacía para no cambiarla)';
      enviar.textContent = 'Guardar cambios';
      cancelar.hidden = false;
      mostrarError('');
      detalles.open = true;
      detalles.scrollIntoView({ block: 'start' });
    }
    if (bActivo) {
      const u = LISTA.cache.find(x => String(x.id) === bActivo.dataset.activo);
      const activar = bActivo.dataset.valor === 'true';
      if (!u || (!activar && !confirm(`¿Desactivar a “${u.nombre}”? No va a poder ingresar hasta que lo actives de nuevo.`))) return;
      try { await LISTA.activar(u.id, activar); } catch (err) { return alert(err.message); }
      cargar();
    }
  });

  /* ---------- Matriz de permisos por rol ---------- */
  const NOMBRE_PERMISO = {
    novedades: 'Publicar, editar y borrar novedades',
    mesas: 'Publicar, editar y borrar mesas de examen',
    documentos: 'Publicar, editar y borrar documentos',
    usuarios: 'Crear, editar y desactivar usuarios'
  };
  const permError = $('perm-error');
  const permOk = $('perm-ok');
  let matrizInfo = null;

  function dibujarMatriz() {
    const { roles, permisos, matriz } = matrizInfo;
    $('perm-matriz').innerHTML = `
      <div class="table-wrap"><table class="tabla-plan">
        <thead><tr><th scope="col">Permiso</th>${roles.map(r => `<th scope="col">${esc(AUTH.ROLES[r] || r)}</th>`).join('')}</tr></thead>
        <tbody>${permisos.map(p => `
          <tr>
            <th scope="row">${esc(NOMBRE_PERMISO[p] || p)}</th>
            ${roles.map(r => {
              const fijo = r === 'direccion' && p === 'usuarios';
              return `<td><input type="checkbox" data-rol="${r}" data-permiso="${p}" ${matriz[r].includes(p) ? 'checked' : ''} ${fijo ? 'disabled' : ''} aria-label="${esc((AUTH.ROLES[r] || r) + ': ' + (NOMBRE_PERMISO[p] || p))}"></td>`;
            }).join('')}
          </tr>`).join('')}
        </tbody></table></div>`;
  }

  async function cargarMatriz() {
    try { matrizInfo = await window.ET35_PERMISOS.leer(); dibujarMatriz(); }
    catch (err) { $('perm-matriz').innerHTML = `<p class="empty">${esc(err.message)}</p>`; }
  }

  $('perm-guardar').addEventListener('click', async () => {
    permError.hidden = true; permOk.hidden = true;
    const matriz = {};
    for (const r of matrizInfo.roles) matriz[r] = [];
    document.querySelectorAll('#perm-matriz input[type=checkbox]').forEach(c => {
      if (c.checked) matriz[c.dataset.rol].push(c.dataset.permiso);
    });
    matriz.direccion = matriz.direccion.includes('usuarios') ? matriz.direccion : matriz.direccion.concat('usuarios');
    try {
      matrizInfo = await window.ET35_PERMISOS.guardar(matriz);
      dibujarMatriz();
      permOk.hidden = false;
    } catch (err) { permError.textContent = err.message; permError.hidden = false; }
  });

  modoNuevo();
  cargar();
  cargarMatriz();
})();
