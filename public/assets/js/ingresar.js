/* =========================================================================
   PÁGINA INGRESAR (ingresar.html): inicio de sesión con rol.
   Los usuarios y la lógica de sesión están en assets/js/roles.js
   ========================================================================= */
(function () {
  const AUTH = window.ET35_AUTH;
  const form = document.getElementById('form-login');
  const error = document.getElementById('login-error');
  const ok = document.getElementById('login-ok');

  function mostrarSesion(u) {
    form.hidden = true;
    ok.hidden = false;
    document.getElementById('login-ok-texto').textContent =
      `Estás como ${u.nombre}, con rol ${AUTH.ROLES[u.rol]}.` +
      (u.rol === 'administrador' ? ' Desde Novedades podés publicar, editar y borrar avisos.' : ' Podés recorrer todo el sitio.');
    document.getElementById('login-ok-ir').textContent = u.rol === 'administrador' ? 'Ir al panel de novedades' : 'Ir a Novedades';
  }

  const actual = AUTH.actual();
  if (actual) mostrarSesion(actual);

  form.addEventListener('submit', e => {
    e.preventDefault();
    const u = AUTH.ingresar(form.usuario.value, form.clave.value);
    if (!u) {
      error.textContent = 'Usuario o contraseña incorrectos.';
      error.hidden = false;
      form.clave.value = '';
      form.clave.focus();
      return;
    }
    // El administrador va directo a publicar; el lector, al inicio
    location.href = u.rol === 'administrador' ? 'novedades.html' : 'index.html';
  });

  document.querySelector('[data-salir-pagina]').addEventListener('click', () => {
    AUTH.salir();
    location.reload();
  });
})();
