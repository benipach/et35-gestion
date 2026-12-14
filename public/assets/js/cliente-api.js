/* =========================================================================
   CLIENTE DE LA API (reemplaza al viejo roles.js)
   - Habla con el servidor (/api) para iniciar sesión y para leer y
     modificar novedades, mesas de examen, documentos y usuarios.
   - Cada rol tiene permisos tildados en una matriz (la edita Dirección en
     usuarios.html). El servidor los manda al iniciar sesión.
   - IMPORTANTE: lo que acá se oculta o se muestra según el rol es solo
     comodidad visual. Quien decide si se puede hacer algo es el servidor
     (api/middleware/auth.js): sin permiso, responde 403 aunque se
     manipule esta página.
   ========================================================================= */
(function () {
  const ROLES = { direccion: 'Dirección', preceptoria: 'Preceptoría', lector: 'Lector' };

  const K_SESION = 'et35_sesion';
  // localStorage puede fallar (modo privado, bloqueos): nunca rompemos la página
  const leer = () => { try { return JSON.parse(localStorage.getItem(K_SESION)); } catch (e) { return null; } };
  const guardar = v => { try { localStorage.setItem(K_SESION, JSON.stringify(v)); } catch (e) {} };
  const borrar = () => { try { localStorage.removeItem(K_SESION); } catch (e) {} };

  /* ---------- Pedidos al servidor ---------- */
  async function pedir(metodo, ruta, cuerpo) {
    const sesion = leer();
    const headers = {};
    if (cuerpo !== undefined) headers['Content-Type'] = 'application/json';
    if (sesion && sesion.token) headers.Authorization = 'Bearer ' + sesion.token;

    let res;
    try {
      res = await fetch('/api' + ruta, { method: metodo, headers, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
    } catch (e) {
      throw new Error('No se pudo conectar con el servidor. Probá de nuevo en un momento.');
    }
    let datos = null;
    try { datos = await res.json(); } catch (e) { /* respuesta sin cuerpo */ }

    if (!res.ok) {
      // Token vencido o usuario desactivado: se limpia la sesión guardada
      if (res.status === 401 && sesion && ruta !== '/auth/login') {
        borrar();
        setTimeout(() => location.reload(), 1500);
        throw new Error('Tu sesión venció. Volvé a ingresar.');
      }
      throw new Error((datos && datos.error) || 'Error del servidor (' + res.status + ')');
    }
    return datos;
  }

  /* ---------- Sesión ---------- */
  const Auth = {
    ROLES,
    // { usuario, nombre, rol } guardado en este navegador, o null. Solo sirve
    // para dibujar la pantalla; el servidor revalida el token en cada pedido.
    actual() {
      const s = leer();
      return s && s.token && s.usuario ? s.usuario : null;
    },
    async ingresar(usuario, clave) {
      const r = await pedir('POST', '/auth/login', { usuario, clave });
      guardar({ token: r.token, usuario: r.usuario });
      return r.usuario;
    },
    async salir() {
      try { await pedir('POST', '/auth/logout'); } catch (e) { /* igual se cierra acá */ }
      borrar();
    },
    // ¿Este usuario tiene este permiso? ('novedades', 'mesas', 'documentos', 'usuarios')
    puede(permiso) {
      const u = this.actual();
      return !!u && Array.isArray(u.permisos) && u.permisos.includes(permiso);
    },
    // Confirma con el servidor que la sesión guardada sigue valiendo y trae
    // los permisos actuales. Si Dirección los cambió, recarga la página una vez.
    async verificar() {
      const s = leer();
      if (!s || !s.usuario) return;
      try {
        const yo = await pedir('GET', '/auth/yo');
        const antes = JSON.stringify(s.usuario.permisos || []);
        s.usuario = Object.assign({}, s.usuario, yo);
        guardar(s);
        if (JSON.stringify(yo.permisos || []) !== antes) location.reload();
      } catch (e) { /* pedir() ya limpia la sesión si venció */ }
    }
  };

  /* ---------- Listas: novedades, documentos, mesas, usuarios ---------- */
  function crearLista(recurso) {
    return {
      cache: [], // última lista leída; el panel de edición la usa para buscar por id
      async todas() { this.cache = await pedir('GET', '/' + recurso); return this.cache.slice(); },
      crear(x) { return pedir('POST', '/' + recurso, x); },
      editar(id, x) { return pedir('PUT', '/' + recurso + '/' + id, x); },
      eliminar(id) { return pedir('DELETE', '/' + recurso + '/' + id); }
    };
  }

  window.ET35_AUTH = Auth;
  window.ET35_NOV = crearLista('novedades');
  window.ET35_DOCS = crearLista('documentos');
  window.ET35_MESAS_LISTA = crearLista('mesas');
  window.ET35_USUARIOS = Object.assign(crearLista('usuarios'), {
    activar: (id, activo) => pedir('PATCH', '/usuarios/' + id + '/activo', { activo })
  });

  window.ET35_PERMISOS = {
    leer: () => pedir('GET', '/permisos'),
    guardar: matriz => pedir('PUT', '/permisos', { matriz })
  };

  Auth.verificar();
})();
