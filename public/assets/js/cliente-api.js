/* =========================================================================
   CLIENTE DE LA API (reemplaza al viejo roles.js)
   - Habla con el servidor (/api) para iniciar sesión y para leer y
     modificar novedades, mesas de examen, documentos y usuarios.
   - Cada rol tiene permisos tildados en una matriz (la edita Rectoría en
     usuarios.html). El servidor los manda al iniciar sesión.
   - IMPORTANTE: lo que acá se oculta o se muestra según el rol es solo
     comodidad visual. Quien decide si se puede hacer algo es el servidor
     (api/middleware/auth.js): sin permiso, responde 403 aunque se
     manipule esta página.
   ========================================================================= */
(function () {
  const ROLES = { rectoria: 'Rectoría', regencia: 'Regencia', secretaria: 'Secretaría / Preceptoría', docente: 'Docencia', alumno: 'Alumnos', familia: 'Familia', personalizado: 'Personalizado' };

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
    // Nombre del rol para mostrar: el que le puso Rectoría si es personalizado
    nombreRol(u) { return u && u.rol === 'personalizado' && u.rol_nombre ? u.rol_nombre : (ROLES[u && u.rol] || (u && u.rol) || ''); },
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
    // Las familias crean su cuenta sola; queda con la sesión iniciada
    async registrarFamilia(datos) {
      const r = await pedir('POST', '/auth/registro-familia', datos);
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
    // Datos actuales del usuario (nombre, rol, permisos, fecha de alta)
    perfil() { return pedir('GET', '/auth/yo'); },
    // Confirma con el servidor que la sesión guardada sigue valiendo y trae
    // los datos y permisos actuales. Si Rectoría los cambió, recarga la página una vez.
    async verificar() {
      const s = leer();
      if (!s || !s.usuario) return;
      try {
        const yo = await pedir('GET', '/auth/yo');
        const marca = x => JSON.stringify([x.nombre, x.apellido, x.rol, x.rol_nombre, x.permisos || []]);
        const antes = marca(s.usuario);
        s.usuario = Object.assign({}, s.usuario, yo);
        guardar(s);
        if (marca(yo) !== antes) location.reload();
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

  // Lista fija de cursos (año + división + especialidad), se pide una sola vez
  let cursosPromesa = null;
  window.ET35_ALUMNOS = { leer: () => pedir('GET', '/alumnos') };
  window.ET35_CURSOS = { leer: () => (cursosPromesa = cursosPromesa || pedir('GET', '/cursos').catch(e => { cursosPromesa = null; throw e; })) };

  // Filtro de cursos con listas de casillas: Turno, Especialidad, Año y División.
  // Se pueden marcar varias opciones de cada lista (se suman); entre listas se combinan.
  // Las opciones que no existen según lo marcado en las otras listas se deshabilitan.
  // Se usa para dirigir novedades y para filtrar las mesas de examen.
  window.ET35_FILTRO_CURSOS = {
    crear(contenedor, cursos, alCambiar) {
      const num = s => parseInt(String(s).replace(/\D/g, ''), 10) || 0;
      const TURNOS = ['Mañana', 'Tarde', 'Noche'];
      const D = [
        { clave: 'turnos', campo: 'turno', titulo: 'Turno', orden: (a, b) => TURNOS.indexOf(a) - TURNOS.indexOf(b), texto: v => v },
        { clave: 'especialidades', campo: 'especialidad', titulo: 'Especialidad', orden: (a, b) => a.localeCompare(b, 'es'), texto: v => v },
        { clave: 'anios', campo: 'anio', titulo: 'Año', orden: (a, b) => a - b, texto: v => v + '°' },
        { clave: 'divisiones', campo: 'division', titulo: 'División', orden: (a, b) => num(a) - num(b), texto: v => v }
      ];
      const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
      contenedor.classList.add('filtro-multi');
      contenedor.innerHTML = D.map(d => {
        const vals = [...new Set(cursos.map(c => c[d.campo]))].sort(d.orden);
        return '<fieldset class="filtro-multi-grupo"><legend>' + d.titulo + '</legend>' +
          vals.map(v => '<label class="filtro-multi-op"><input type="checkbox" data-dim="' + d.clave + '" value="' + esc(v) + '"> <span>' + esc(d.texto(v)) + '</span></label>').join('') + '</fieldset>';
      }).join('');
      const cajas = d => [...contenedor.querySelectorAll('input[data-dim="' + d.clave + '"]')];
      const marcados = d => cajas(d).filter(x => x.checked).map(x => x.value);
      const cumple = (c, excepto) => D.every(d => {
        if (d === excepto) return true;
        const m = marcados(d);
        return !m.length || m.includes(String(c[d.campo]));
      });
      const refrescar = () => D.forEach(d => cajas(d).forEach(x => {
        x.disabled = !x.checked && !cursos.some(c => cumple(c, d) && String(c[d.campo]) === x.value);
        x.closest('label').classList.toggle('apagada', x.disabled);
      }));
      const api = {
        refrescar,
        valor: () => ({ turnos: marcados(D[0]), especialidades: marcados(D[1]), anios: marcados(D[2]).map(Number), divisiones: marcados(D[3]) }),
        poner(v) {
          D.forEach(d => { const q = ((v && v[d.clave]) || []).map(String); cajas(d).forEach(x => { x.checked = q.includes(x.value); }); });
          refrescar();
        },
        hayFiltro: () => D.some(d => marcados(d).length),
        coincide: c => cumple(c, null),
        cursos: () => cursos.filter(c => cumple(c, null))
      };
      contenedor.addEventListener('change', () => { refrescar(); if (alCambiar) alCambiar(api); });
      refrescar();
      return api;
    }
  };

  // Pedidos de vínculo entre una familia y sus hijos (vencen a las 48 h si no se aprueban)
  window.ET35_SOLICITUDES = {
    mias: () => pedir('GET', '/solicitudes/mias'),
    paraMi: () => pedir('GET', '/solicitudes/para-mi'), // lo que ve un alumno
    pedir: alumno => pedir('POST', '/solicitudes', { alumno }),
    cancelar: alumnoId => pedir('DELETE', '/solicitudes/mias/' + alumnoId),
    pendientes: () => pedir('GET', '/solicitudes'),
    aprobar: (familiaId, alumnoId) => pedir('POST', '/solicitudes/' + familiaId + '/' + alumnoId + '/aprobar'),
    rechazar: (familiaId, alumnoId) => pedir('DELETE', '/solicitudes/' + familiaId + '/' + alumnoId)
  };

  window.ET35_PERMISOS = {
    leer: () => pedir('GET', '/permisos') // matriz fija de los roles (solo lectura)
  };

  Auth.verificar();
})();
