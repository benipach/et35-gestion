/* =========================================================================
   ROLES: LECTOR Y ADMINISTRADOR
   - lector:        alumnos, familias, docentes. Pueden leer todo el sitio.
   - administrador: además publica, edita y borra novedades.

   IMPORTANTE: el sitio es estático (no tiene servidor ni base de datos),
   así que los usuarios están en este archivo y la sesión y las novedades
   nuevas se guardan en el navegador (localStorage). Sirve para el trabajo
   práctico, pero NO es seguro para un sitio real: cualquiera puede ver
   este archivo. En un sitio real esto va en un servidor (PHP, Node, etc.).
   ========================================================================= */
(function () {
  /* ---------- Usuarios de prueba (agregá los que quieras) ---------- */
  const USUARIOS = [
    { usuario: 'admin',  clave: 'admin123',  nombre: 'Dirección',        rol: 'administrador' },
    { usuario: 'alumno', clave: 'alumno123', nombre: 'Alumno de prueba', rol: 'lector' }
  ];

  const ROLES = {
    lector: 'Lector',
    administrador: 'Administrador'
  };

  const K_SESION = 'et35_sesion';
  const K_NOVEDADES = 'et35_novedades';

  // localStorage puede fallar (modo privado, bloqueos): nunca rompemos la página
  const leer = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const borrar = k => { try { localStorage.removeItem(k); } catch (e) {} };

  /* ---------- Sesión ---------- */
  const Auth = {
    ROLES,
    // Devuelve { usuario, nombre, rol } o null si nadie inició sesión
    actual() {
      const s = leer(K_SESION);
      // Se vuelve a validar contra la lista, por si se borró el usuario
      const u = s && USUARIOS.find(x => x.usuario === s.usuario);
      return u ? { usuario: u.usuario, nombre: u.nombre, rol: u.rol } : null;
    },
    ingresar(usuario, clave) {
      const u = USUARIOS.find(x => x.usuario === String(usuario).trim().toLowerCase() && x.clave === clave);
      if (!u) return null;
      guardar(K_SESION, { usuario: u.usuario });
      return this.actual();
    },
    salir() { borrar(K_SESION); },
    esAdmin() { const u = this.actual(); return !!u && u.rol === 'administrador'; }
  };

  /* ---------- Listas editables: novedades, documentos y mesas ----------
     La primera vez se usan los datos de los archivos de assets/data/.
     Cuando el administrador agrega/edita/borra, la lista completa se guarda
     en el navegador y desde ahí se usa esa. */
  const slug = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  const idNuevo = () => 'n-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  // clave:  dónde se guarda en el navegador
  // origen: función que devuelve los datos del archivo (se lee tarde, cuando ya cargó)
  // idBase: arma un id FIJO para los datos del archivo, así siempre se encuentran
  //         para editarlos o borrarlos (las cosas nuevas reciben un id al azar)
  // orden:  función para ordenar la lista (opcional)
  function crearLista(clave, origen, idBase, orden) {
    return {
      todas() {
        const g = leer(clave);
        const lista = Array.isArray(g) ? g : (origen() || []).map(x => ({ ...x, id: x.id || 'base-' + idBase(x) }));
        return orden ? lista.slice().sort(orden) : lista.slice();
      },
      // true si el navegador ya tiene cambios guardados del administrador
      hayCambios() { return Array.isArray(leer(clave)); },
      _guardar(lista) {
        if (!Auth.esAdmin()) throw new Error('Solo un administrador puede hacer cambios.');
        if (!guardar(clave, lista)) throw new Error('El navegador no permitió guardar los cambios (¿ventana de incógnito?).');
        // Se relee para confirmar que quedó guardado de verdad
        if (JSON.stringify(leer(clave)) !== JSON.stringify(lista)) throw new Error('No se pudieron guardar los cambios en el navegador.');
      },
      crear(x) { this._guardar([{ ...x, id: idNuevo() }, ...this.todas()]); },
      editar(id, cambios) { this._guardar(this.todas().map(x => x.id === id ? { ...cambios, id } : x)); },
      eliminar(id) { this._guardar(this.todas().filter(x => x.id !== id)); },
      // Vuelve a los datos originales del archivo
      restablecer() {
        if (!Auth.esAdmin()) throw new Error('Solo un administrador puede hacer cambios.');
        borrar(clave);
      }
    };
  }

  window.ET35_AUTH = Auth;
  window.ET35_NOV = crearLista(K_NOVEDADES, () => window.ET35_NOVEDADES,
    n => `${n.fecha}-${slug(n.titulo)}`,
    (a, b) => b.fecha.localeCompare(a.fecha));                       // más nuevas primero
  window.ET35_DOCS = crearLista('et35_documentos', () => window.ET35_DOCUMENTOS,
    d => `${d.fecha}-${slug(d.titulo)}`);                            // orden en que se cargaron
  window.ET35_MESAS_LISTA = crearLista('et35_mesas', () => window.ET35_MESAS,
    m => `${m.fecha}-${m.hora}-${slug(m.materia + ' ' + m.curso)}`,
    (a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));  // por fecha y hora
})();
