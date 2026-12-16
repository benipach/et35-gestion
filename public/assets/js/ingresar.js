/* =========================================================================
   PÁGINA INGRESAR (ingresar.html): inicio de sesión con rol.
   El login lo valida el servidor (api/routes/auth.js); el cliente está
   en assets/js/cliente-api.js
   ========================================================================= */
(function () {
  const AUTH = window.ET35_AUTH;
  const form = document.getElementById('form-login');
  const error = document.getElementById('login-error');
  const ok = document.getElementById('login-ok');
  const boton = form.querySelector('button[type="submit"]');

  // Los avisos dependen de los permisos que tenga el rol, no de su nombre
  const QUE_PUEDE = [
    ['novedades', 'publicar novedades'],
    ['mesas', 'cargar mesas de examen'],
    ['documentos', 'cargar documentos'],
    ['usuarios', 'gestionar usuarios']
  ];
  // Adónde ir al ingresar: lo primero que el usuario pueda publicar
  function destino(u) {
    if (AUTH.puede('novedades') || AUTH.puede('documentos') || AUTH.puede('usuarios')) return 'novedades.html';
    if (AUTH.puede('mesas')) return 'novedades.html#mesas';
    return 'index.html';
  }

  function mostrarSesion(u) {
    form.hidden = true;
    ok.hidden = false;
    const cosas = QUE_PUEDE.filter(([p]) => AUTH.puede(p)).map(([, t]) => t);
    const texto = cosas.length ? 'Podés ' + cosas.join(', ') + '.' : 'Podés recorrer todo el sitio.';
    document.getElementById('login-ok-texto').textContent =
      `Estás como ${[u.nombre, u.apellido].filter(Boolean).join(' ')}, con rol ${AUTH.nombreRol(u)}. ${texto}`;
    const ir = document.getElementById('login-ok-ir');
    ir.href = destino(u);
    ir.textContent = ir.href.endsWith('index.html') ? 'Ir al inicio' : 'Ir a Novedades';
  }

  const actual = AUTH.actual();
  if (actual) mostrarSesion(actual);

  /* Estudiante / familiar: se alterna entre el login y cada explicación */
  const vistas = { login: form, estudiante: document.getElementById('vista-estudiante'), familiar: document.getElementById('vista-familiar') };
  function ver(nombre) {
    if (AUTH.actual()) return;
    for (const [k, el] of Object.entries(vistas)) el.hidden = k !== nombre;
    window.scrollTo({ top: 0 });
  }
  document.querySelectorAll('[data-vista]').forEach(b => b.addEventListener('click', () => ver(b.dataset.vista)));

  /* Una familia crea su cuenta y pasa directo a Mi cuenta para pedir el vínculo con sus hijos */
  const formFam = vistas.familiar;
  const errorFam = document.getElementById('familiar-error');
  formFam.addEventListener('submit', async e => {
    e.preventDefault();
    errorFam.hidden = true;
    const btn = formFam.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      await AUTH.registrarFamilia({
        nombre: formFam.nombre.value.trim(), apellido: formFam.apellido.value.trim(), email: formFam.email.value.trim(),
        usuario: formFam.usuario.value.trim(), clave: formFam.clave.value
      });
      location.href = 'cuenta.html';
    } catch (err) {
      errorFam.textContent = err.message;
      errorFam.hidden = false;
      btn.disabled = false;
    }
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    error.hidden = true;
    boton.disabled = true;
    try {
      const u = await AUTH.ingresar(form.usuario.value, form.clave.value);
      // Quien puede publicar algo va directo a Novedades; el resto, al inicio
      location.href = destino(u);
    } catch (err) {
      error.textContent = err.message;
      error.hidden = false;
      form.clave.value = '';
      form.clave.focus();
      boton.disabled = false;
    }
  });
})();
