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

  const TEXTO = {
    direccion: 'Desde Novedades podés publicar avisos, mesas de examen y documentos, y desde Usuarios gestionar las cuentas.',
    preceptoria: 'Desde Novedades podés cargar y editar las mesas de examen.',
    lector: 'Podés recorrer todo el sitio.'
  };
  const IR = {
    direccion: 'Ir al panel de novedades',
    preceptoria: 'Ir a las mesas de examen',
    lector: 'Ir a Novedades'
  };

  function mostrarSesion(u) {
    form.hidden = true;
    ok.hidden = false;
    document.getElementById('login-ok-texto').textContent =
      `Estás como ${u.nombre}, con rol ${AUTH.ROLES[u.rol]}. ${TEXTO[u.rol] || ''}`;
    const ir = document.getElementById('login-ok-ir');
    ir.textContent = IR[u.rol] || 'Ir a Novedades';
    ir.href = u.rol === 'preceptoria' ? 'novedades.html#mesas' : 'novedades.html';
  }

  const actual = AUTH.actual();
  if (actual) mostrarSesion(actual);

  form.addEventListener('submit', async e => {
    e.preventDefault();
    error.hidden = true;
    boton.disabled = true;
    try {
      const u = await AUTH.ingresar(form.usuario.value, form.clave.value);
      // Dirección y Preceptoría van directo a publicar; el lector, al inicio
      location.href = u.rol === 'lector' ? 'index.html' : (u.rol === 'preceptoria' ? 'novedades.html#mesas' : 'novedades.html');
    } catch (err) {
      error.textContent = err.message;
      error.hidden = false;
      form.clave.value = '';
      form.clave.focus();
      boton.disabled = false;
    }
  });

  document.querySelector('[data-salir-pagina]').addEventListener('click', async () => {
    await AUTH.salir();
    location.reload();
  });
})();
