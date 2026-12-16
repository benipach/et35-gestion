// Tests de la API. Se corren con: npm test
//
// Usan la base real definida en .env. Para no tocar datos de verdad:
//  - crean sus propios usuarios con prefijo "zz_test_" y los borran al final
//  - todo lo que publican lleva el título "ZZ_TEST" y también se borra
const { test, before, beforeEach, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const pool = require('../api/db/pool');
const app = require('../api/app');

const CLAVE = 'ClaveDePrueba123';
const T = 'ZZ_TEST';
let servidor, base;
const tokens = {};   // rol -> token
const ids = {};      // rol -> id de usuario

async function api(metodo, ruta, { token, cuerpo } = {}) {
  const headers = {};
  if (cuerpo !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = 'Bearer ' + token;
  const res = await fetch(base + ruta, { method: metodo, headers, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
  let datos = null;
  try { datos = await res.json(); } catch { /* sin cuerpo */ }
  return { status: res.status, datos };
}

const login = (usuario, clave = CLAVE) => api('POST', '/api/auth/login', { cuerpo: { usuario, clave } });

const novedadOk = (extra = {}) => ({ fecha: '2026-12-11', categoria: 'Eventos', titulo: T, texto: 'texto de prueba', ...extra });
const mesaOk = (extra = {}) => ({ materia: T, curso: '6°', especialidad: 'Computación', turno: 'Diciembre', fecha: '2026-12-15', hora: '08:30', aula: '12', ...extra });
const docOk = (extra = {}) => ({ titulo: T, tipo: 'Otro', fecha: '2026-12-11', url: 'https://example.com/doc.pdf', descripcion: 'descripción de prueba', ...extra });

before(async () => {
  await new Promise(r => { servidor = app.listen(0, r); });
  base = 'http://localhost:' + servidor.address().port;

  const hash = await bcrypt.hash(CLAVE, 4); // costo bajo: solo para que los tests sean rápidos
  for (const rol of ['rectoria', 'regencia', 'secretaria', 'docente']) {
    const { rows } = await pool.query(
      'INSERT INTO usuarios (usuario, nombre, clave_hash, rol) VALUES ($1, $2, $3, $4) RETURNING id',
      ['zz_test_' + rol, 'Test ' + rol, hash, rol]
    );
    ids[rol] = rows[0].id;
    tokens[rol] = (await login('zz_test_' + rol)).datos.token;
  }
});

after(async () => {
  await pool.query("DELETE FROM novedades WHERE titulo = $1", [T]);
  await pool.query("DELETE FROM mesas WHERE materia = $1", [T]);
  await pool.query("DELETE FROM documentos WHERE titulo = $1", [T]);
  await pool.query("DELETE FROM usuarios WHERE usuario LIKE 'zz\\_test\\_%'");
  await new Promise(r => servidor.close(r));
  await pool.end();
});

/* ====================================================================== */
describe('Login y sesión', () => {
  test('login correcto devuelve token y datos del usuario, sin la clave', async () => {
    const r = await login('zz_test_rectoria');
    assert.equal(r.status, 200);
    assert.ok(r.datos.token);
    assert.equal(r.datos.usuario.rol, 'rectoria');
    assert.equal(r.datos.usuario.clave_hash, undefined);
    assert.equal(JSON.stringify(r.datos).includes(CLAVE), false);
  });

  test('el usuario no distingue mayúsculas', async () => {
    assert.equal((await login('ZZ_TEST_Rectoria')).status, 200);
  });

  test('clave incorrecta: 401', async () => {
    assert.equal((await login('zz_test_rectoria', 'mala')).status, 401);
  });

  test('usuario inexistente: 401 con el mismo mensaje que clave incorrecta', async () => {
    const a = await login('no_existe_nadie');
    const b = await login('zz_test_rectoria', 'mala');
    assert.equal(a.status, 401);
    assert.equal(a.datos.error, b.datos.error);
  });

  test('faltan datos: 400', async () => {
    assert.equal((await api('POST', '/api/auth/login', { cuerpo: {} })).status, 400);
    assert.equal((await api('POST', '/api/auth/login', { cuerpo: { usuario: 'x' } })).status, 400);
  });

  test('la clave se guarda con bcrypt, no en texto plano', async () => {
    const { rows } = await pool.query('SELECT clave_hash FROM usuarios WHERE usuario = $1', ['zz_test_rectoria']);
    assert.match(rows[0].clave_hash, /^\$2[aby]\$/);
    assert.notEqual(rows[0].clave_hash, CLAVE);
  });

  test('GET /api/auth/yo con token devuelve el usuario', async () => {
    const r = await api('GET', '/api/auth/yo', { token: tokens.secretaria });
    assert.equal(r.status, 200);
    assert.equal(r.datos.usuario, 'zz_test_secretaria');
    assert.equal(r.datos.rol, 'secretaria');
  });

  test('sin token: 401', async () => {
    assert.equal((await api('GET', '/api/auth/yo')).status, 401);
  });

  test('token inventado: 401', async () => {
    assert.equal((await api('GET', '/api/auth/yo', { token: 'esto.no.es.un.token' })).status, 401);
  });

  test('token firmado con otra clave: 401', async () => {
    const falso = jwt.sign({ id: ids.rectoria, rol: 'rectoria' }, 'otra-clave-que-no-es-la-del-servidor-1234567890');
    assert.equal((await api('GET', '/api/auth/yo', { token: falso })).status, 401);
  });

  test('token vencido: 401', async () => {
    const vencido = jwt.sign({ id: ids.rectoria, rol: 'rectoria' }, process.env.JWT_SECRET, { expiresIn: -10 });
    assert.equal((await api('GET', '/api/auth/yo', { token: vencido })).status, 401);
  });

  test('el rol sale de la base, no del token: un token que dice "rectoria" no sirve para un docente', async () => {
    const mentiroso = jwt.sign({ id: ids.docente, rol: 'rectoria' }, process.env.JWT_SECRET);
    assert.equal((await api('POST', '/api/novedades', { token: mentiroso, cuerpo: novedadOk() })).status, 403);
  });

  test('logout con sesión: 200', async () => {
    assert.equal((await api('POST', '/api/auth/logout', { token: tokens.docente })).status, 200);
  });

  test('el token vence según JWT_EXPIRES_IN', async () => {
    const { datos } = await login('zz_test_docente');
    const { iat, exp } = jwt.decode(datos.token);
    assert.ok(exp > iat, 'el token tiene que traer vencimiento');
    assert.ok(exp - iat <= 24 * 3600, 'no debería durar más de un día');
  });
});

/* ====================================================================== */
describe('Permisos por rol (matriz del diseño)', () => {
  // [recurso, cuerpo válido, quiénes pueden escribir]
  const recursos = [
    ['novedades', novedadOk, ['rectoria', 'regencia', 'secretaria']],
    ['mesas', mesaOk, ['rectoria', 'regencia', 'secretaria', 'docente']],
    ['documentos', docOk, ['rectoria', 'regencia']],
  ];

  for (const [recurso, cuerpoOk, permitidos] of recursos) {
    test(`GET /api/${recurso} es público`, async () => {
      const r = await api('GET', '/api/' + recurso);
      assert.equal(r.status, 200);
      assert.ok(Array.isArray(r.datos));
    });

    test(`POST /api/${recurso} sin sesión: 401`, async () => {
      assert.equal((await api('POST', '/api/' + recurso, { cuerpo: cuerpoOk() })).status, 401);
    });

    for (const rol of ['rectoria', 'regencia', 'secretaria', 'docente']) {
      const puede = permitidos.includes(rol);
      test(`${rol} ${puede ? 'PUEDE' : 'NO puede'} crear, editar y borrar en ${recurso}`, async () => {
        // Siempre se crea un registro como Rectoría para poder probar PUT y DELETE
        const base = await api('POST', '/api/' + recurso, { token: tokens.rectoria, cuerpo: cuerpoOk() });
        assert.equal(base.status, 201);
        const id = base.datos.id;

        const crear = await api('POST', '/api/' + recurso, { token: tokens[rol], cuerpo: cuerpoOk() });
        const editar = await api('PUT', `/api/${recurso}/${id}`, { token: tokens[rol], cuerpo: cuerpoOk() });
        const borrar = await api('DELETE', `/api/${recurso}/${id}`, { token: tokens[rol] });

        if (puede) {
          assert.equal(crear.status, 201);
          assert.equal(editar.status, 200);
          assert.equal(borrar.status, 200);
        } else {
          assert.equal(crear.status, 403);
          assert.equal(editar.status, 403);
          assert.equal(borrar.status, 403);
          await api('DELETE', `/api/${recurso}/${id}`, { token: tokens.rectoria });
        }
      });
    }
  }

  test('solo Rectoría gestiona usuarios', async () => {
    assert.equal((await api('GET', '/api/usuarios')).status, 401);
    assert.equal((await api('GET', '/api/usuarios', { token: tokens.docente })).status, 403);
    assert.equal((await api('GET', '/api/usuarios', { token: tokens.docente })).status, 403);
    assert.equal((await api('GET', '/api/usuarios', { token: tokens.secretaria })).status, 403);
    assert.equal((await api('GET', '/api/usuarios', { token: tokens.rectoria })).status, 200);
    const cuerpo = { usuario: 'zz_test_x', nombre: 'X', apellido: 'Y', email: 'y@example.com', rol: 'docente', clave: CLAVE };
    assert.equal((await api('POST', '/api/usuarios', { token: tokens.docente, cuerpo })).status, 403);
    assert.equal((await api('PATCH', `/api/usuarios/${ids.docente}/activo`, { token: tokens.docente, cuerpo: { activo: false } })).status, 403);
  });

  test('ruta inexistente de la API: 404 en JSON', async () => {
    const r = await api('GET', '/api/no-existe');
    assert.equal(r.status, 404);
    assert.ok(r.datos.error);
  });
});

/* ====================================================================== */
describe('CRUD de contenido', () => {
  test('novedad: crear, leer, editar y borrar', async () => {
    const t = tokens.rectoria;
    const c = await api('POST', '/api/novedades', { token: t, cuerpo: novedadOk({ link: 'oferta.html' }) });
    assert.equal(c.status, 201);
    assert.equal(c.datos.creado_por, ids.rectoria, 'guarda quién la publicó');
    assert.equal(c.datos.fecha, '2026-12-11', 'la fecha vuelve como texto, sin corrimiento de zona horaria');

    const lista = await api('GET', '/api/novedades', { token: tokens.rectoria });
    assert.ok(lista.datos.some(n => n.id === c.datos.id));

    const e = await api('PUT', `/api/novedades/${c.datos.id}`, { token: t, cuerpo: novedadOk({ texto: 'editado', link: '' }) });
    assert.equal(e.status, 200);
    assert.equal(e.datos.texto, 'editado');
    assert.equal(e.datos.link, null, 'link vacío se guarda como null');

    assert.equal((await api('DELETE', `/api/novedades/${c.datos.id}`, { token: t })).status, 200);
    const despues = await api('GET', '/api/novedades', { token: tokens.rectoria });
    assert.equal(despues.datos.some(n => n.id === c.datos.id), false);
  });

  test('las novedades salen de la más nueva a la más vieja', async () => {
    const t = tokens.rectoria;
    const a = await api('POST', '/api/novedades', { token: t, cuerpo: novedadOk({ fecha: '2020-01-01' }) });
    const b = await api('POST', '/api/novedades', { token: t, cuerpo: novedadOk({ fecha: '2030-01-01' }) });
    const fechas = (await api('GET', '/api/novedades', { token: tokens.rectoria })).datos.map(n => n.fecha);
    assert.deepEqual(fechas, [...fechas].sort().reverse());
    await api('DELETE', `/api/novedades/${a.datos.id}`, { token: t });
    await api('DELETE', `/api/novedades/${b.datos.id}`, { token: t });
  });

  test('mesa: crear, editar y borrar (Secretaría)', async () => {
    const t = tokens.secretaria;
    const c = await api('POST', '/api/mesas', { token: t, cuerpo: mesaOk() });
    assert.equal(c.status, 201);
    assert.equal(c.datos.hora, '08:30:00');
    const e = await api('PUT', `/api/mesas/${c.datos.id}`, { token: t, cuerpo: mesaOk({ aula: 'Taller 2', hora: '14:00' }) });
    assert.equal(e.datos.aula, 'Taller 2');
    assert.equal((await api('DELETE', `/api/mesas/${c.datos.id}`, { token: t })).status, 200);
  });

  test('documento: crear, editar y borrar', async () => {
    const t = tokens.rectoria;
    const c = await api('POST', '/api/documentos', { token: t, cuerpo: docOk() });
    assert.equal(c.status, 201);
    const e = await api('PUT', `/api/documentos/${c.datos.id}`, { token: t, cuerpo: docOk({ tipo: 'Calendario' }) });
    assert.equal(e.datos.tipo, 'Calendario');
    assert.equal((await api('DELETE', `/api/documentos/${c.datos.id}`, { token: t })).status, 200);
  });

  test('editar o borrar algo que no existe: 404', async () => {
    const t = tokens.rectoria;
    assert.equal((await api('PUT', '/api/novedades/999999', { token: t, cuerpo: novedadOk() })).status, 404);
    assert.equal((await api('DELETE', '/api/novedades/999999', { token: t })).status, 404);
  });

  test('id que no es un número: 400', async () => {
    const t = tokens.rectoria;
    assert.equal((await api('DELETE', '/api/novedades/abc', { token: t })).status, 400);
    assert.equal((await api('DELETE', '/api/novedades/-5', { token: t })).status, 400);
    assert.equal((await api('PUT', '/api/novedades/1.5', { token: t, cuerpo: novedadOk() })).status, 400);
  });
});

/* ====================================================================== */
describe('Validación de datos', () => {
  const t = () => tokens.rectoria;
  const rechaza = async (ruta, cuerpo) => {
    const r = await api('POST', ruta, { token: t(), cuerpo });
    assert.equal(r.status, 400, `esperaba 400 y fue ${r.status}: ${JSON.stringify(cuerpo)}`);
    assert.ok(r.datos.error);
  };

  test('novedad: campos obligatorios', async () => {
    for (const campo of ['fecha', 'categoria', 'titulo', 'texto']) {
      await rechaza('/api/novedades', novedadOk({ [campo]: '' }));
      await rechaza('/api/novedades', novedadOk({ [campo]: '   ' }));
    }
  });

  test('novedad: categoría fuera de la lista', async () => {
    await rechaza('/api/novedades', novedadOk({ categoria: 'Inventada' }));
  });

  test('novedad: fechas inválidas', async () => {
    for (const fecha of ['11/12/2026', '2026-13-01', '2026-02-30', 'hoy', '2026-1-1']) {
      await rechaza('/api/novedades', novedadOk({ fecha }));
    }
  });

  test('novedad: largos máximos (título 120, texto 1500)', async () => {
    await rechaza('/api/novedades', novedadOk({ titulo: 'a'.repeat(121) }));
    await rechaza('/api/novedades', novedadOk({ texto: 'a'.repeat(1501) }));
  });

  test('novedad: se acepta el largo máximo justo', async () => {
    const r = await api('POST', '/api/novedades', { token: t(), cuerpo: novedadOk({ titulo: T + 'a'.repeat(120 - T.length) }) });
    assert.equal(r.status, 201);
    await api('DELETE', `/api/novedades/${r.datos.id}`, { token: t() });
    await pool.query("DELETE FROM novedades WHERE titulo LIKE $1", [T + '%']);
  });

  test('links peligrosos o raros se rechazan', async () => {
    for (const link of ['javascript:alert(1)', 'JAVASCRIPT:alert(1)', ' javascript:alert(1)', 'java\tscript:alert(1)', 'data:text/html,hola', 'vbscript:x', 'file:///etc/passwd', '//evil.com', '\\\\evil.com']) {
      await rechaza('/api/novedades', novedadOk({ link }));
    }
    await rechaza('/api/documentos', docOk({ url: 'javascript:alert(1)' }));
  });

  test('links válidos se aceptan: https, http y archivos del sitio', async () => {
    for (const link of ['https://example.com/a?b=c', 'http://example.com', 'oferta.html', 'assets/docs/calendario.pdf']) {
      const r = await api('POST', '/api/novedades', { token: t(), cuerpo: novedadOk({ link }) });
      assert.equal(r.status, 201, link);
      await api('DELETE', `/api/novedades/${r.datos.id}`, { token: t() });
    }
  });

  test('un texto con HTML se guarda tal cual (el escape se hace al mostrarlo)', async () => {
    const r = await api('POST', '/api/novedades', { token: t(), cuerpo: novedadOk({ texto: '<script>alert(1)</script>' }) });
    assert.equal(r.status, 201);
    assert.equal(r.datos.texto, '<script>alert(1)</script>');
    await api('DELETE', `/api/novedades/${r.datos.id}`, { token: t() });
  });

  test('inyección SQL en un campo no rompe nada ni se ejecuta', async () => {
    const r = await api('POST', '/api/novedades', { token: t(), cuerpo: novedadOk({ texto: "x'); DROP TABLE novedades; --" }) });
    assert.equal(r.status, 201);
    assert.equal((await api('GET', '/api/novedades', { token: tokens.rectoria })).status, 200, 'la tabla sigue existiendo');
    await api('DELETE', `/api/novedades/${r.datos.id}`, { token: t() });
  });

  test('mesa: curso, especialidad y turno fuera de la lista', async () => {
    await rechaza('/api/mesas', mesaOk({ curso: '7°' }));
    await rechaza('/api/mesas', mesaOk({ especialidad: 'Química' }));
    await rechaza('/api/mesas', mesaOk({ turno: 'Marzo' }));
  });

  test('mesa: horas inválidas', async () => {
    for (const hora of ['25:00', '8:30', '08:60', 'mediodía', '']) {
      await rechaza('/api/mesas', mesaOk({ hora }));
    }
  });

  test('mesa: aula obligatoria y de hasta 30 caracteres', async () => {
    await rechaza('/api/mesas', mesaOk({ aula: '' }));
    await rechaza('/api/mesas', mesaOk({ aula: 'a'.repeat(31) }));
  });

  test('documento: tipo, url y descripción', async () => {
    await rechaza('/api/documentos', docOk({ tipo: 'Otra cosa' }));
    await rechaza('/api/documentos', docOk({ url: '' }));
    await rechaza('/api/documentos', docOk({ descripcion: '' }));
    await rechaza('/api/documentos', docOk({ titulo: 'a'.repeat(151) }));
  });

  test('JSON mal formado: 400 y sin detalles internos', async () => {
    const res = await fetch(base + '/api/novedades', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t() },
      body: '{esto no es json',
    });
    assert.equal(res.status, 400);
    const d = await res.json();
    assert.equal(d.error, 'JSON inválido');
  });

  test('cuerpo vacío: 400, no 500', async () => {
    const r = await api('POST', '/api/novedades', { token: t(), cuerpo: {} });
    assert.equal(r.status, 400);
  });
});

/* ====================================================================== */
describe('Gestión de usuarios', () => {
  const t = () => tokens.rectoria;
  const nuevo = (extra = {}) => ({ usuario: 'zz_test_nuevo', nombre: 'Usuario', apellido: 'Nuevo', email: 'nuevo@example.com', rol: 'docente', clave: CLAVE, ...extra });

  test('el listado nunca incluye la clave ni su hash', async () => {
    const r = await api('GET', '/api/usuarios', { token: t() });
    assert.equal(r.status, 200);
    const texto = JSON.stringify(r.datos);
    assert.equal(texto.includes('clave'), false);
    assert.equal(texto.includes('$2'), false);
  });

  test('crear usuario, ingresar con él, y que el nombre se guarde en minúsculas', async () => {
    const c = await api('POST', '/api/usuarios', { token: t(), cuerpo: nuevo({ usuario: 'ZZ_Test_Nuevo' }) });
    assert.equal(c.status, 201);
    assert.equal(c.datos.usuario, 'zz_test_nuevo');
    assert.equal(c.datos.activo, true);
    assert.equal(c.datos.clave_hash, undefined);
    assert.equal((await login('zz_test_nuevo')).status, 200);
  });

  test('usuario repetido: 409', async () => {
    const r = await api('POST', '/api/usuarios', { token: t(), cuerpo: nuevo() });
    assert.equal(r.status, 409);
  });

  test('datos inválidos al crear: 400', async () => {
    const malos = [
      nuevo({ usuario: 'ab' }),
      nuevo({ usuario: 'con espacio' }),
      nuevo({ usuario: "a'; DROP TABLE usuarios;--" }),
      nuevo({ usuario: 'zz_test_otro', nombre: '' }),
      nuevo({ usuario: 'zz_test_otro', apellido: '' }),
      nuevo({ usuario: 'zz_test_otro', apellido: undefined }),
      nuevo({ usuario: 'zz_test_otro', email: '' }),
      nuevo({ usuario: 'zz_test_otro', email: undefined }),
      nuevo({ usuario: 'zz_test_otro', email: 'no-es-un-mail' }),
      nuevo({ usuario: 'zz_test_otro', email: 'a b@c.com' }),
      nuevo({ usuario: 'zz_test_otro', curso_id: 1 }),
      nuevo({ usuario: 'zz_test_otro', rol: 'superadmin' }),
      nuevo({ usuario: 'zz_test_otro', clave: 'corta' }),
      nuevo({ usuario: 'zz_test_otro', clave: 'a'.repeat(73) }),
      nuevo({ usuario: 'zz_test_otro', clave: undefined }),
    ];
    for (const cuerpo of malos) {
      const r = await api('POST', '/api/usuarios', { token: t(), cuerpo });
      assert.equal(r.status, 400, JSON.stringify(cuerpo));
    }
  });

  test('editar nombre y rol sin tocar la clave', async () => {
    const { rows } = await pool.query("SELECT id FROM usuarios WHERE usuario = 'zz_test_nuevo'");
    const id = rows[0].id;
    const e = await api('PUT', `/api/usuarios/${id}`, { token: t(), cuerpo: { nombre: 'Nombre', apellido: 'Editado', email: 'e@example.com', rol: 'docente' } });
    assert.equal(e.status, 200);
    assert.equal(e.datos.rol, 'docente');
    assert.equal((await login('zz_test_nuevo')).status, 200, 'la clave anterior sigue valiendo');
  });

  test('apellido y email se guardan, se devuelven en /yo, y el email es obligatorio', async () => {
    const { rows } = await pool.query("SELECT id FROM usuarios WHERE usuario = 'zz_test_nuevo'");
    const id = rows[0].id;
    const e = await api('PUT', `/api/usuarios/${id}`, { token: t(), cuerpo: { nombre: 'Ana', apellido: 'Pérez', email: 'ana@example.com', rol: 'docente' } });
    assert.equal(e.status, 200);
    assert.equal(e.datos.apellido, 'Pérez');
    assert.equal(e.datos.email, 'ana@example.com');
    const yo = await api('GET', '/api/auth/yo', { token: (await login('zz_test_nuevo')).datos.token });
    assert.equal(yo.datos.apellido, 'Pérez');
    assert.equal(yo.datos.email, 'ana@example.com');
    assert.equal(yo.datos.clave_hash, undefined);
    // el email no se puede vaciar
    const sinMail = await api('PUT', `/api/usuarios/${id}`, { token: t(), cuerpo: { nombre: 'Ana', apellido: 'Pérez', email: '', rol: 'docente' } });
    assert.equal(sinMail.status, 400);
  });

  test('cambiar la clave: la vieja deja de servir y la nueva sirve', async () => {
    const { rows } = await pool.query("SELECT id FROM usuarios WHERE usuario = 'zz_test_nuevo'");
    const id = rows[0].id;
    const e = await api('PUT', `/api/usuarios/${id}`, { token: t(), cuerpo: { nombre: 'X', apellido: 'Y', email: 'y@example.com', rol: 'docente', clave: 'OtraClave456' } });
    assert.equal(e.status, 200);
    assert.equal((await login('zz_test_nuevo', CLAVE)).status, 401);
    assert.equal((await login('zz_test_nuevo', 'OtraClave456')).status, 200);
  });

  test('clave nueva demasiado corta al editar: 400', async () => {
    const { rows } = await pool.query("SELECT id FROM usuarios WHERE usuario = 'zz_test_nuevo'");
    const e = await api('PUT', `/api/usuarios/${rows[0].id}`, { token: t(), cuerpo: { nombre: 'X', apellido: 'Y', email: 'y@example.com', rol: 'docente', clave: '123' } });
    assert.equal(e.status, 400);
  });

  test('desactivar: no puede ingresar, y su token actual deja de servir al instante', async () => {
    const { rows } = await pool.query("SELECT id FROM usuarios WHERE usuario = 'zz_test_nuevo'");
    const id = rows[0].id;
    const tokenViejo = (await login('zz_test_nuevo', 'OtraClave456')).datos.token;
    assert.equal((await api('GET', '/api/auth/yo', { token: tokenViejo })).status, 200);

    const d = await api('PATCH', `/api/usuarios/${id}/activo`, { token: t(), cuerpo: { activo: false } });
    assert.equal(d.status, 200);
    assert.equal(d.datos.activo, false);

    assert.equal((await login('zz_test_nuevo', 'OtraClave456')).status, 403);
    assert.equal((await api('GET', '/api/auth/yo', { token: tokenViejo })).status, 401);
  });

  test('reactivar: vuelve a poder ingresar', async () => {
    const { rows } = await pool.query("SELECT id FROM usuarios WHERE usuario = 'zz_test_nuevo'");
    const r = await api('PATCH', `/api/usuarios/${rows[0].id}/activo`, { token: t(), cuerpo: { activo: true } });
    assert.equal(r.status, 200);
    assert.equal((await login('zz_test_nuevo', 'OtraClave456')).status, 200);
  });

  test('activo tiene que ser true o false', async () => {
    const r = await api('PATCH', `/api/usuarios/${ids.docente}/activo`, { token: t(), cuerpo: { activo: 'no' } });
    assert.equal(r.status, 400);
  });

  test('Rectoría no puede desactivarse ni sacarse el rol a sí misma', async () => {
    const a = await api('PATCH', `/api/usuarios/${ids.rectoria}/activo`, { token: t(), cuerpo: { activo: false } });
    assert.equal(a.status, 400);
    const b = await api('PUT', `/api/usuarios/${ids.rectoria}`, { token: t(), cuerpo: { nombre: 'X', apellido: 'Y', email: 'y@example.com', rol: 'docente' } });
    assert.equal(b.status, 400);
    assert.equal((await api('GET', '/api/auth/yo', { token: t() })).datos.rol, 'rectoria');
  });

  test('editar o desactivar un usuario que no existe: 404', async () => {
    assert.equal((await api('PUT', '/api/usuarios/999999', { token: t(), cuerpo: { nombre: 'X', apellido: 'Y', email: 'y@example.com', rol: 'docente' } })).status, 404);
    assert.equal((await api('PATCH', '/api/usuarios/999999/activo', { token: t(), cuerpo: { activo: false } })).status, 404);
  });

  test('un usuario desactivado conserva lo que publicó (no se borra nada)', async () => {
    const { rows } = await pool.query("SELECT id FROM usuarios WHERE usuario = 'zz_test_nuevo'");
    const id = rows[0].id;
    await api('PUT', `/api/usuarios/${id}`, { token: t(), cuerpo: { nombre: 'X', apellido: 'Y', email: 'y@example.com', rol: 'rectoria' } });
    const tk = (await login('zz_test_nuevo', 'OtraClave456')).datos.token;
    const n = await api('POST', '/api/novedades', { token: tk, cuerpo: novedadOk() });
    assert.equal(n.status, 201);
    await api('PATCH', `/api/usuarios/${id}/activo`, { token: t(), cuerpo: { activo: false } });
    const lista = await api('GET', '/api/novedades', { token: tokens.rectoria });
    const mia = lista.datos.find(x => x.id === n.datos.id);
    assert.ok(mia, 'la novedad sigue publicada');
    assert.equal(mia.creado_por, id);
  });
});

/* ====================================================================== */
describe('Eliminar usuarios', () => {
  const t = () => tokens.rectoria;
  const crear = async (usuario) => {
    const r = await api('POST', '/api/usuarios', { token: t(), cuerpo: { usuario, nombre: 'Borrar', apellido: 'Prueba', email: 'b@example.com', rol: 'docente', clave: CLAVE } });
    assert.equal(r.status, 201);
    return r.datos.id;
  };

  test('sin sesión o sin el permiso de usuarios: 401 / 403', async () => {
    const id = await crear('zz_test_borrar1');
    assert.equal((await api('DELETE', '/api/usuarios/' + id)).status, 401);
    assert.equal((await api('DELETE', '/api/usuarios/' + id, { token: tokens.docente })).status, 403);
    assert.equal((await api('DELETE', '/api/usuarios/' + id, { token: tokens.secretaria })).status, 403);
    assert.equal((await api('DELETE', '/api/usuarios/' + id, { token: tokens.docente })).status, 403);
    const { rows } = await pool.query('SELECT 1 FROM usuarios WHERE id = $1', [id]);
    assert.equal(rows.length, 1, 'el usuario sigue existiendo');
    await api('DELETE', '/api/usuarios/' + id, { token: t() });
  });

  test('Rectoría elimina un usuario: desaparece y ya no puede ingresar ni usar su token', async () => {
    const id = await crear('zz_test_borrar2');
    const tk = (await login('zz_test_borrar2')).datos.token;
    const r = await api('DELETE', '/api/usuarios/' + id, { token: t() });
    assert.equal(r.status, 200);
    assert.equal((await login('zz_test_borrar2')).status, 401);
    assert.equal((await api('GET', '/api/auth/yo', { token: tk })).status, 401);
    const lista = await api('GET', '/api/usuarios', { token: t() });
    assert.equal(lista.datos.some(u => u.id === id), false);
  });

  test('no se puede eliminar a uno mismo', async () => {
    const r = await api('DELETE', '/api/usuarios/' + ids.rectoria, { token: t() });
    assert.equal(r.status, 400);
    assert.equal((await login('zz_test_rectoria')).status, 200);
  });

  test('id inexistente: 404; id inválido: 400', async () => {
    assert.equal((await api('DELETE', '/api/usuarios/999999', { token: t() })).status, 404);
    assert.equal((await api('DELETE', '/api/usuarios/abc', { token: t() })).status, 400);
    assert.equal((await api('DELETE', '/api/usuarios/99999999999999', { token: t() })).status, 400);
  });

  test('lo que publicó un usuario eliminado queda en el sitio', async () => {
    const id = await crear('zz_test_borrar3');
    await api('PUT', '/api/usuarios/' + id, { token: t(), cuerpo: { nombre: 'Borrar', apellido: 'Prueba', email: 'b@example.com', rol: 'personalizado', rol_nombre: 'Temporal', permisos: ['novedades'] } });
    const tk = (await login('zz_test_borrar3')).datos.token;
    const n = await api('POST', '/api/novedades', { token: tk, cuerpo: novedadOk() });
    assert.equal(n.status, 201);
    assert.equal((await api('DELETE', '/api/usuarios/' + id, { token: t() })).status, 200);
    const { rows } = await pool.query('SELECT creado_por FROM novedades WHERE id = $1', [n.datos.id]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].creado_por, null);
    await api('DELETE', '/api/novedades/' + n.datos.id, { token: t() });
  });
});

/* ====================================================================== */
describe('Matriz de permisos por rol (fija, solo lectura)', () => {
  const INICIAL = {
    rectoria: ['documentos', 'mesas', 'novedades', 'usuarios'],
    regencia: ['documentos', 'mesas', 'novedades', 'usuarios'],
    secretaria: ['mesas', 'novedades'],
    docente: ['mesas'],
    alumno: [],
    familia: [],
  };

  test('el login devuelve los permisos del rol', async () => {
    assert.deepEqual((await login('zz_test_rectoria')).datos.usuario.permisos, INICIAL.rectoria);
    assert.deepEqual((await login('zz_test_secretaria')).datos.usuario.permisos, ['mesas', 'novedades']);
    assert.deepEqual((await login('zz_test_docente')).datos.usuario.permisos, ['mesas']);
  });

  test('GET /api/permisos: solo con el permiso de usuarios', async () => {
    assert.equal((await api('GET', '/api/permisos')).status, 401);
    assert.equal((await api('GET', '/api/permisos', { token: tokens.docente })).status, 403);
    assert.equal((await api('GET', '/api/permisos', { token: tokens.docente })).status, 403);
    const r = await api('GET', '/api/permisos', { token: tokens.rectoria });
    assert.equal(r.status, 200);
    assert.deepEqual(r.datos.matriz, INICIAL);
    assert.deepEqual(r.datos.roles, ['rectoria', 'regencia', 'secretaria', 'docente', 'alumno', 'familia']);
  });

  test('la matriz no se puede modificar: PUT, POST y DELETE no existen', async () => {
    const cuerpo = { matriz: { rectoria: INICIAL.rectoria, secretaria: ['usuarios'], docente: ['usuarios'] } };
    for (const metodo of ['PUT', 'POST', 'DELETE']) {
      const r = await api(metodo, '/api/permisos', { token: tokens.rectoria, cuerpo: metodo === 'DELETE' ? undefined : cuerpo });
      assert.equal(r.status, 404, metodo);
    }
    const g = await api('GET', '/api/permisos', { token: tokens.rectoria });
    assert.deepEqual(g.datos.matriz, INICIAL);
    // y el docente sigue sin poder publicar
    assert.equal((await api('POST', '/api/novedades', { token: tokens.docente, cuerpo: novedadOk() })).status, 403);
  });

  test('GET /api/auth/yo devuelve los permisos del usuario', async () => {
    const yo = await api('GET', '/api/auth/yo', { token: tokens.docente });
    assert.deepEqual(yo.datos.permisos, ['mesas']);
  });
});

/* ====================================================================== */
describe('Rol personalizado (permisos propios y nombre a elección)', () => {
  const t = () => tokens.rectoria;
  const custom = (extra = {}) => ({
    usuario: 'zz_test_custom', nombre: 'Sandra', apellido: 'Secretaria', email: 'sandra@example.com', rol: 'personalizado',
    rol_nombre: 'Secretaría', permisos: ['mesas', 'documentos'], clave: CLAVE, ...extra,
  });
  const borrar = () => pool.query("DELETE FROM usuarios WHERE usuario = 'zz_test_custom'");
  after(borrar);

  test('se crea con sus permisos y su nombre de rol; el login los devuelve', async () => {
    await borrar();
    const c = await api('POST', '/api/usuarios', { token: t(), cuerpo: custom() });
    assert.equal(c.status, 201);
    assert.equal(c.datos.rol, 'personalizado');
    assert.equal(c.datos.rol_nombre, 'Secretaría');
    assert.deepEqual(c.datos.permisos_propios, ['mesas', 'documentos']);

    const l = await login('zz_test_custom');
    assert.equal(l.status, 200);
    assert.equal(l.datos.usuario.rol, 'personalizado');
    assert.equal(l.datos.usuario.rol_nombre, 'Secretaría');
    assert.deepEqual(l.datos.usuario.permisos, ['documentos', 'mesas']);
  });

  test('puede lo que se le tildó y nada más', async () => {
    const tk = (await login('zz_test_custom')).datos.token;
    const mesa = await api('POST', '/api/mesas', { token: tk, cuerpo: mesaOk() });
    assert.equal(mesa.status, 201);
    await api('DELETE', '/api/mesas/' + mesa.datos.id, { token: t() });
    const doc = await api('POST', '/api/documentos', { token: tk, cuerpo: docOk() });
    assert.equal(doc.status, 201);
    await api('DELETE', '/api/documentos/' + doc.datos.id, { token: t() });
    assert.equal((await api('POST', '/api/novedades', { token: tk, cuerpo: novedadOk() })).status, 403);
    assert.equal((await api('GET', '/api/usuarios', { token: tk })).status, 403);
    assert.equal((await api('GET', '/api/permisos', { token: tk })).status, 403);
  });

  test('cambiarle los permisos se aplica enseguida', async () => {
    const { rows } = await pool.query("SELECT id FROM usuarios WHERE usuario = 'zz_test_custom'");
    const id = rows[0].id;
    const tk = (await login('zz_test_custom')).datos.token;
    const e = await api('PUT', `/api/usuarios/${id}`, { token: t(), cuerpo: custom({ permisos: ['novedades', 'usuarios'], clave: undefined }) });
    assert.equal(e.status, 200);
    assert.equal((await api('POST', '/api/mesas', { token: tk, cuerpo: mesaOk() })).status, 403);
    assert.equal((await api('GET', '/api/usuarios', { token: tk })).status, 200);
    const n = await api('POST', '/api/novedades', { token: tk, cuerpo: novedadOk() });
    assert.equal(n.status, 201);
    await api('DELETE', '/api/novedades/' + n.datos.id, { token: t() });
  });

  test('datos inválidos del rol personalizado: 400', async () => {
    const malos = [
      custom({ usuario: 'zz_test_custom2', rol_nombre: '' }),
      custom({ usuario: 'zz_test_custom2', rol_nombre: undefined }),
      custom({ usuario: 'zz_test_custom2', rol_nombre: 'x'.repeat(41) }),
      custom({ usuario: 'zz_test_custom2', permisos: undefined }),
      custom({ usuario: 'zz_test_custom2', permisos: 'mesas' }),
      custom({ usuario: 'zz_test_custom2', permisos: ['borrar_todo'] }),
      custom({ usuario: 'zz_test_custom2', rol: 'superadmin' }),
    ];
    for (const cuerpo of malos) {
      const r = await api('POST', '/api/usuarios', { token: t(), cuerpo });
      assert.equal(r.status, 400, JSON.stringify(cuerpo));
    }
    const { rows } = await pool.query("SELECT COUNT(*) FROM usuarios WHERE usuario = 'zz_test_custom2'");
    assert.equal(rows[0].count, '0');
  });

  test('un permiso repetido se guarda una sola vez', async () => {
    const { rows } = await pool.query("SELECT id FROM usuarios WHERE usuario = 'zz_test_custom'");
    const e = await api('PUT', `/api/usuarios/${rows[0].id}`, { token: t(), cuerpo: custom({ permisos: ['mesas', 'mesas'], clave: undefined }) });
    assert.equal(e.status, 200);
    assert.deepEqual(e.datos.permisos_propios, ['mesas']);
  });

  test('volver a un rol estándar borra el nombre y los permisos propios y pasa a seguir la matriz', async () => {
    const { rows } = await pool.query("SELECT id FROM usuarios WHERE usuario = 'zz_test_custom'");
    const e = await api('PUT', `/api/usuarios/${rows[0].id}`, { token: t(), cuerpo: { nombre: 'Sandra', apellido: 'Secretaria', email: 'sandra@example.com', rol: 'docente', rol_nombre: 'ignorado', permisos: ['usuarios'] } });
    assert.equal(e.status, 200);
    assert.equal(e.datos.rol, 'docente');
    assert.equal(e.datos.rol_nombre, null);
    assert.equal(e.datos.permisos_propios, null);
    const l = await login('zz_test_custom');
    assert.deepEqual(l.datos.usuario.permisos, ['mesas']);
  });

  test('Rectoría no puede quitarse a sí misma el permiso de usuarios, ni siendo personalizada', async () => {
    const base = { nombre: 'Test', apellido: 'Rectoria', email: 'test@example.com' };
    const sin = await api('PUT', `/api/usuarios/${ids.rectoria}`, { token: t(), cuerpo: { ...base, rol: 'personalizado', rol_nombre: 'Casi', permisos: ['novedades', 'mesas'] } });
    assert.equal(sin.status, 400);
    const con = await api('PUT', `/api/usuarios/${ids.rectoria}`, { token: t(), cuerpo: { ...base, rol: 'personalizado', rol_nombre: 'Casi', permisos: ['novedades', 'usuarios'] } });
    assert.equal(con.status, 200);
    // se deja como estaba
    const vuelve = await api('PUT', `/api/usuarios/${ids.rectoria}`, { token: t(), cuerpo: { ...base, rol: 'rectoria' } });
    assert.equal(vuelve.status, 200);
    assert.equal(vuelve.datos.permisos_propios, null);
  });
});

/* ====================================================================== */
describe('Cursos, alumnos y familias', () => {
  const t = () => tokens.rectoria;
  let c1, c2, c3; // c1 y c2: dos cursos del mismo año; c3: de otro año
  const persona = (usuario, extra = {}) => ({ usuario, nombre: 'Test', apellido: 'Persona', email: usuario + '@example.com', clave: CLAVE, ...extra });
  const crear = (usuario, extra) => api('POST', '/api/usuarios', { token: t(), cuerpo: persona(usuario, extra) });
  const borrar = () => pool.query("DELETE FROM usuarios WHERE usuario LIKE 'zz\\_test\\_cf%'");

  before(async () => {
    const { rows } = await pool.query('SELECT id, anio FROM cursos ORDER BY anio, id');
    const mismoAnio = rows.find(a => rows.filter(b => b.anio === a.anio).length >= 2);
    const delAnio = rows.filter(b => b.anio === mismoAnio.anio);
    c1 = delAnio[0]; c2 = delAnio[1];
    c3 = rows.find(b => b.anio !== mismoAnio.anio);
    await borrar();
  });
  after(borrar);

  test('GET /api/cursos es público y trae la lista para elegir', async () => {
    const r = await api('GET', '/api/cursos');
    assert.equal(r.status, 200);
    assert.ok(r.datos.length >= 6);
    for (const c of r.datos) {
      assert.ok(c.id && c.anio >= 1 && c.anio <= 6 && c.division && c.especialidad && c.etiqueta);
    }
  });

  test('alumno: se crea con un curso de la lista, y el curso es obligatorio', async () => {
    const ok = await crear('zz_test_cf_al1', { rol: 'alumno', curso_id: c1.id });
    assert.equal(ok.status, 201);
    assert.equal(ok.datos.rol, 'alumno');
    assert.equal(ok.datos.curso_id, c1.id);
    assert.equal((await crear('zz_test_cf_al2', { rol: 'alumno' })).status, 400);
    assert.equal((await crear('zz_test_cf_al2', { rol: 'alumno', curso_id: '' })).status, 400);
    assert.equal((await crear('zz_test_cf_al2', { rol: 'alumno', curso_id: 'abc' })).status, 400);
    assert.equal((await crear('zz_test_cf_al2', { rol: 'alumno', curso_id: 99999999 })).status, 400, 'un curso que no existe');
  });

  test('solo los alumnos tienen curso: cualquier otro rol con curso es rechazado', async () => {
    for (const rol of ['rectoria', 'regencia', 'secretaria', 'docente', 'familia']) {
      const r = await crear('zz_test_cf_x', { rol, curso_id: c1.id });
      assert.equal(r.status, 400, rol);
    }
    const p = await crear('zz_test_cf_x', { rol: 'personalizado', rol_nombre: 'Algo', permisos: [], curso_id: c1.id });
    assert.equal(p.status, 400);
    const { rows } = await pool.query("SELECT COUNT(*) FROM usuarios WHERE usuario = 'zz_test_cf_x'");
    assert.equal(rows[0].count, '0');
  });

  test('familia: se vincula con uno o más alumnos', async () => {
    const a1 = (await crear('zz_test_cf_h1', { rol: 'alumno', curso_id: c1.id })).datos.id;
    const a2 = (await crear('zz_test_cf_h2', { rol: 'alumno', curso_id: c3.id })).datos.id;
    const f = await crear('zz_test_cf_fam', { rol: 'familia', hijos: [a1, a2] });
    assert.equal(f.status, 201);
    assert.deepEqual(f.datos.hijos, [a1, a2].sort((x, y) => x - y));
    const lista = await api('GET', '/api/usuarios', { token: t() });
    assert.deepEqual(lista.datos.find(u => u.id === f.datos.id).hijos, [a1, a2].sort((x, y) => x - y));
    // una familia sin hijos todavía se puede crear
    const sin = await crear('zz_test_cf_fam0', { rol: 'familia' });
    assert.equal(sin.status, 201);
    assert.deepEqual(sin.datos.hijos, []);
  });

  test('hijos inválidos: que no sean alumnos, que no existan, o que no sea una familia', async () => {
    const alumno = (await crear('zz_test_cf_h3', { rol: 'alumno', curso_id: c1.id })).datos.id;
    assert.equal((await crear('zz_test_cf_fam2', { rol: 'familia', hijos: [ids.docente] })).status, 400, 'un docente no es alumno');
    assert.equal((await crear('zz_test_cf_fam2', { rol: 'familia', hijos: [99999999] })).status, 400, 'un id que no existe');
    assert.equal((await crear('zz_test_cf_fam2', { rol: 'familia', hijos: ['x'] })).status, 400);
    assert.equal((await crear('zz_test_cf_fam2', { rol: 'familia', hijos: 5 })).status, 400);
    assert.equal((await crear('zz_test_cf_fam2', { rol: 'docente', hijos: [alumno] })).status, 400, 'solo las familias tienen hijos');
    const { rows } = await pool.query("SELECT COUNT(*) FROM usuarios WHERE usuario = 'zz_test_cf_fam2'");
    assert.equal(rows[0].count, '0');
  });

  test('editar: cambiar los hijos, y pasar un alumno a otro rol lo saca de la familia', async () => {
    const a = (await crear('zz_test_cf_e1', { rol: 'alumno', curso_id: c1.id })).datos.id;
    const b = (await crear('zz_test_cf_e2', { rol: 'alumno', curso_id: c2.id })).datos.id;
    const f = (await crear('zz_test_cf_efam', { rol: 'familia', hijos: [a] })).datos.id;
    const cuerpo = (extra) => ({ nombre: 'Test', apellido: 'Persona', email: 'e@example.com', ...extra });

    const e1 = await api('PUT', '/api/usuarios/' + f, { token: t(), cuerpo: cuerpo({ rol: 'familia', hijos: [b] }) });
    assert.equal(e1.status, 200);
    assert.deepEqual(e1.datos.hijos, [b]);

    // el alumno b deja de ser alumno: ya no es hijo de nadie y pierde el curso
    const e2 = await api('PUT', '/api/usuarios/' + b, { token: t(), cuerpo: cuerpo({ rol: 'docente' }) });
    assert.equal(e2.status, 200);
    assert.equal(e2.datos.curso_id, null);
    const lista = await api('GET', '/api/usuarios', { token: t() });
    assert.deepEqual(lista.datos.find(u => u.id === f).hijos, []);

    // la familia deja de ser familia: se borran sus vínculos
    await api('PUT', '/api/usuarios/' + f, { token: t(), cuerpo: cuerpo({ rol: 'familia', hijos: [a] }) });
    const e3 = await api('PUT', '/api/usuarios/' + f, { token: t(), cuerpo: cuerpo({ rol: 'docente' }) });
    assert.deepEqual(e3.datos.hijos, []);
    const { rows } = await pool.query('SELECT COUNT(*) FROM familia_alumnos WHERE familia_id = $1', [f]);
    assert.equal(rows[0].count, '0');
  });

  test('un usuario no puede ser hijo de sí mismo', async () => {
    const f = (await crear('zz_test_cf_yo', { rol: 'familia' })).datos.id;
    const r = await api('PUT', '/api/usuarios/' + f, { token: t(), cuerpo: { nombre: 'T', apellido: 'P', email: 'a@example.com', rol: 'familia', hijos: [f] } });
    assert.equal(r.status, 400);
  });

  test('eliminar un alumno lo saca de su familia', async () => {
    const a = (await crear('zz_test_cf_d1', { rol: 'alumno', curso_id: c1.id })).datos.id;
    const f = (await crear('zz_test_cf_dfam', { rol: 'familia', hijos: [a] })).datos.id;
    assert.equal((await api('DELETE', '/api/usuarios/' + a, { token: t() })).status, 200);
    const lista = await api('GET', '/api/usuarios', { token: t() });
    assert.deepEqual(lista.datos.find(u => u.id === f).hijos, []);
  });

  test('/api/auth/yo: el alumno ve su curso y la familia ve a sus hijos con el curso de cada uno', async () => {
    const a = (await crear('zz_test_cf_y1', { rol: 'alumno', curso_id: c1.id, nombre: 'Ana', apellido: 'Zeta' })).datos.id;
    await crear('zz_test_cf_yfam', { rol: 'familia', hijos: [a] });
    const al = await api('GET', '/api/auth/yo', { token: (await login('zz_test_cf_y1')).datos.token });
    assert.equal(al.datos.curso.id, c1.id);
    assert.ok(al.datos.curso.etiqueta.includes('°'));
    const fam = await api('GET', '/api/auth/yo', { token: (await login('zz_test_cf_yfam')).datos.token });
    assert.equal(fam.datos.hijos.length, 1);
    assert.equal(fam.datos.hijos[0].id, a);
    assert.equal(fam.datos.hijos[0].nombre, 'Ana');
    assert.equal(fam.datos.hijos[0].curso.id, c1.id);
    // los demás roles no traen ni curso ni hijos
    const rec = await api('GET', '/api/auth/yo', { token: tokens.rectoria });
    assert.equal(rec.datos.curso, undefined);
    assert.equal(rec.datos.hijos, undefined);
  });
});

/* ====================================================================== */
describe('Novedades dirigidas: cada uno ve solo lo que le corresponde', () => {
  const t = () => tokens.rectoria;
  let c1, c2, c3;
  const tk = {};
  const MARCAS = ['General', 'Anio1', 'Curso1', 'Curso3', 'Anio3', 'Cambiante'];
  const persona = (usuario, extra = {}) => ({ usuario, nombre: 'Test', apellido: 'Persona', email: usuario + '@example.com', clave: CLAVE, ...extra });
  const crearU = async (usuario, extra) => {
    const r = await api('POST', '/api/usuarios', { token: t(), cuerpo: persona(usuario, extra) });
    assert.equal(r.status, 201, usuario);
    tk[usuario] = (await login(usuario)).datos.token;
    return r.datos.id;
  };
  const publicar = async (marca, destino) => {
    const r = await api('POST', '/api/novedades', { token: t(), cuerpo: novedadOk({ texto: marca, ...(destino ? { destino } : {}) }) });
    assert.equal(r.status, 201, marca);
    return r.datos;
  };
  // Marcas (texto) de las novedades de prueba que ve un token
  const vistas = async (token) => {
    const r = await api('GET', '/api/novedades', { token });
    assert.equal(r.status, 200);
    // solo las novedades que publica esta suite (otros tests dejan las suyas con el mismo título)
    return r.datos.filter(n => n.titulo === T && MARCAS.includes(n.texto)).map(n => n.texto).sort();
  };

  before(async () => {
    const { rows } = await pool.query('SELECT id, anio FROM cursos ORDER BY anio, id');
    const mismoAnio = rows.find(a => rows.filter(b => b.anio === a.anio).length >= 2);
    const delAnio = rows.filter(b => b.anio === mismoAnio.anio);
    c1 = delAnio[0]; c2 = delAnio[1];
    c3 = rows.find(b => b.anio !== mismoAnio.anio);
    c1.anio = mismoAnio.anio; c3.anio = rows.find(b => b.id === c3.id).anio;

    const a1 = await crearU('zz_test_nd_a1', { rol: 'alumno', curso_id: c1.id });
    await crearU('zz_test_nd_a2', { rol: 'alumno', curso_id: c2.id });
    const a3 = await crearU('zz_test_nd_a3', { rol: 'alumno', curso_id: c3.id });
    await crearU('zz_test_nd_fam', { rol: 'familia', hijos: [a1, a3] });
    await crearU('zz_test_nd_fam0', { rol: 'familia' });
    await crearU('zz_test_nd_doc', { rol: 'docente' });
    await crearU('zz_test_nd_lec', { rol: 'docente' });
    await crearU('zz_test_nd_sec', { rol: 'secretaria' });

    await publicar('General');
    await publicar('Anio1', 'anio:' + c1.anio);
    await publicar('Curso1', 'curso:' + c1.id);
    await publicar('Curso3', 'curso:' + c3.id);
    await publicar('Anio3', 'anio:' + c3.anio);
  });
  after(async () => { await pool.query("DELETE FROM usuarios WHERE usuario LIKE 'zz\\_test\\_nd%'"); });

  test('sin sesión solo se ven las novedades marcadas como públicas', async () => {
    const r = await api('GET', '/api/novedades');
    assert.equal(r.status, 200);
    assert.ok(r.datos.every(n => n.publica === true));
  });

  test('Rectoría y quien tiene el permiso de novedades ven todas', async () => {
    const todas = ['Anio1', 'Anio3', 'Curso1', 'Curso3', 'General'];
    assert.deepEqual(await vistas(tokens.rectoria), todas);
    assert.deepEqual(await vistas(tk.zz_test_nd_sec), todas);
  });

  test('un alumno ve las generales, las de su año y las de su curso', async () => {
    assert.deepEqual(await vistas(tk.zz_test_nd_a1), ['Anio1', 'Curso1', 'General']);
  });

  test('un alumno de otro curso del mismo año ve las del año pero no las del curso de su compañero', async () => {
    assert.deepEqual(await vistas(tk.zz_test_nd_a2), ['Anio1', 'General']);
  });

  test('un alumno de otro año ve solo lo suyo', async () => {
    assert.deepEqual(await vistas(tk.zz_test_nd_a3), ['Anio3', 'Curso3', 'General']);
  });

  test('una familia ve las de todos sus hijos juntas', async () => {
    assert.deepEqual(await vistas(tk.zz_test_nd_fam), ['Anio1', 'Anio3', 'Curso1', 'Curso3', 'General']);
  });

  test('familia sin hijos y docente ven solo las generales', async () => {
    for (const u of ['zz_test_nd_fam0', 'zz_test_nd_doc', 'zz_test_nd_lec']) {
      assert.deepEqual(await vistas(tk[u]), ['General'], u);
    }
  });

  test('las novedades dirigidas traen su destinatario', async () => {
    const r = await api('GET', '/api/novedades', { token: t() });
    const por = Object.fromEntries(r.datos.filter(n => n.titulo === T).map(n => [n.texto, n]));
    assert.equal(por.General.destino, 'todos');
    assert.match(por.Curso1.destino, /^turno:[^|]+\|esp:[^|]+\|anio:\d\|div:\d+ª$/);
    assert.equal(por.Anio1.destino, 'anio:' + c1.anio);
  });

  test('un token vencido o falso al leer: 401 (así la página limpia la sesión)', async () => {
    assert.equal((await api('GET', '/api/novedades', { token: 'falso' })).status, 401);
    const vencido = jwt.sign({ id: ids.rectoria, rol: 'rectoria' }, process.env.JWT_SECRET, { expiresIn: -10 });
    assert.equal((await api('GET', '/api/novedades', { token: vencido })).status, 401);
  });

  test('un alumno desactivado pierde el acceso a lo dirigido', async () => {
    const lista = await api('GET', '/api/usuarios', { token: t() });
    const a1 = lista.datos.find(u => u.usuario === 'zz_test_nd_a1');
    await api('PATCH', `/api/usuarios/${a1.id}/activo`, { token: t(), cuerpo: { activo: false } });
    assert.equal((await api('GET', '/api/novedades', { token: tk.zz_test_nd_a1 })).status, 401);
    // y su familia ya no recibe lo de ese hijo
    assert.deepEqual(await vistas(tk.zz_test_nd_fam), ['Anio3', 'Curso3', 'General']);
    await api('PATCH', `/api/usuarios/${a1.id}/activo`, { token: t(), cuerpo: { activo: true } });
  });

  test('al publicar: destinatario inválido o curso inexistente es 400, y sin destinatario es para todos', async () => {
    for (const destino of ['anio:7', 'anio:0', 'curso:99999999', 'curso:abc', 'raro', 'todos:1', 'anio:1;DROP']) {
      const r = await api('POST', '/api/novedades', { token: t(), cuerpo: novedadOk({ texto: 'Malo', destino }) });
      assert.equal(r.status, 400, destino);
    }
    const ok = await api('POST', '/api/novedades', { token: t(), cuerpo: novedadOk({ texto: 'SinDestino' }) });
    assert.equal(ok.status, 201);
    assert.equal(ok.datos.destino, 'todos');
  });

  test('editar el destinatario de una novedad lo cambia (y puede volver a ser para todos)', async () => {
    const n = await publicar('Cambiante', 'curso:' + c1.id);
    assert.match(n.destino, /^turno:/);
    const e = await api('PUT', '/api/novedades/' + n.id, { token: t(), cuerpo: novedadOk({ texto: 'Cambiante', destino: 'anio:' + c3.anio }) });
    assert.equal(e.status, 200);
    assert.equal(e.datos.destino, 'anio:' + c3.anio);
    assert.equal(e.datos.destino_divisiones, null);
    const todos = await api('PUT', '/api/novedades/' + n.id, { token: t(), cuerpo: novedadOk({ texto: 'Cambiante', destino: 'todos' }) });
    assert.equal(todos.datos.destino, 'todos');
    assert.ok((await vistas(tk.zz_test_nd_doc)).includes('Cambiante'), 'ahora la ve cualquier cuenta');
  });

  test('sin el permiso de novedades no se puede publicar para un curso', async () => {
    const r = await api('POST', '/api/novedades', { token: tk.zz_test_nd_a1, cuerpo: novedadOk({ destino: 'curso:' + c1.id }) });
    assert.equal(r.status, 403);
  });
});

/* ====================================================================== */
describe('Sitio y seguridad general', () => {
  test('el sitio estático se sirve', async () => {
    const res = await fetch(base + '/index.html');
    assert.equal(res.status, 200);
    assert.match(await res.text(), /<html/);
  });

  test('el sitio ya no incluye usuarios ni claves en el código', async () => {
    const js = await (await fetch(base + '/assets/js/cliente-api.js')).text();
    assert.equal(/admin123|alumno123/.test(js), false);
    assert.equal((await fetch(base + '/assets/js/roles.js')).status, 404);
  });

  test('el servidor no revela que usa Express', async () => {
    const res = await fetch(base + '/api/novedades');
    assert.equal(res.headers.get('x-powered-by'), null);
  });

  test('un id enorme (fuera del rango de la base) da 400, no un error 500', async () => {
    const t = tokens.rectoria;
    assert.equal((await api('DELETE', '/api/novedades/99999999999999', { token: t })).status, 400);
    assert.equal((await api('PUT', '/api/mesas/99999999999999', { token: t, cuerpo: mesaOk() })).status, 400);
    assert.equal((await api('PATCH', '/api/usuarios/99999999999999/activo', { token: t, cuerpo: { activo: true } })).status, 400);
  });
});

/* ====================================================================== */
describe('Familias: registro propio y solicitudes de vínculo (vencen a las 48 h)', () => {
  const t = () => tokens.rectoria;
  const limpiar = async () => {
    await pool.query("DELETE FROM usuarios WHERE usuario LIKE 'zz\\_test\\_sf%'");
    await pool.query('DELETE FROM novedades WHERE titulo = $1', [T]);
  };
  const reg = (usuario, extra = {}) => api('POST', '/api/auth/registro-familia', {
    cuerpo: { usuario, nombre: 'Fam', apellido: 'Prueba', email: usuario + '@example.com', clave: CLAVE, ...extra },
  });
  const pedir = (token, alumno) => api('POST', '/api/solicitudes', { token, cuerpo: { alumno } });
  const idDe = async u => (await pool.query('SELECT id FROM usuarios WHERE usuario = $1', [u])).rows[0]?.id;
  let curso, tokFam, alumnoId, familiaId;

  before(async () => {
    await limpiar();
    curso = (await pool.query('SELECT id FROM cursos ORDER BY id LIMIT 1')).rows[0];
    const al = await api('POST', '/api/usuarios', { token: t(), cuerpo: { usuario: 'zz_test_sf_al', nombre: 'Al', apellido: 'Prueba', email: 'al@example.com', rol: 'alumno', curso_id: curso.id, clave: CLAVE } });
    assert.equal(al.status, 201);
    alumnoId = al.datos.id;
  });
  after(limpiar);

  test('una familia puede crear su cuenta sola: queda con rol familia, sin permisos, y entra con un token', async () => {
    const r = await reg('zz_test_sf_fam');
    assert.equal(r.status, 201);
    assert.equal(r.datos.usuario.rol, 'familia');
    assert.deepEqual(r.datos.usuario.permisos, []);
    tokFam = r.datos.token;
    familiaId = r.datos.usuario.id;
    assert.equal((await login('zz_test_sf_fam')).status, 200);
  });

  test('el registro valida los datos y no deja elegir el rol', async () => {
    assert.equal((await reg('ab')).status, 400, 'usuario corto');
    assert.equal((await reg('zz_test_sf_x', { apellido: '' })).status, 400);
    assert.equal((await reg('zz_test_sf_x', { nombre: '' })).status, 400);
    assert.equal((await reg('zz_test_sf_x', { email: 'no-es-mail' })).status, 400);
    assert.equal((await reg('zz_test_sf_x', { clave: '123' })).status, 400);
    assert.equal((await reg('zz_test_sf_fam')).status, 409, 'usuario repetido');
    const intento = await reg('zz_test_sf_rol', { rol: 'rectoria', permisos: ['usuarios'] });
    assert.equal(intento.status, 201);
    assert.equal(intento.datos.usuario.rol, 'familia', 'el rol lo decide el servidor');
    assert.deepEqual(intento.datos.usuario.permisos, []);
  });

  test('pedir un vínculo: crea una solicitud pendiente; repetida, inexistente o de otro rol, no', async () => {
    const r = await pedir(tokFam, 'zz_test_sf_al');
    assert.equal(r.status, 201);
    assert.equal(r.datos.estado, 'pendiente');
    assert.equal((await pedir(tokFam, 'zz_test_sf_al')).status, 409);
    assert.equal((await pedir(tokFam, 'zz_test_no_existe')).status, 404);
    assert.equal((await pedir(tokFam, 'zz_test_rectoria')).status, 404, 'solo se puede pedir un alumno');
    assert.equal((await pedir(tokFam, '')).status, 400);
    assert.equal((await pedir(tokens.docente, 'zz_test_sf_al')).status, 403, 'solo las familias piden vínculos');
    assert.equal((await api('POST', '/api/solicitudes', { cuerpo: { alumno: 'zz_test_sf_al' } })).status, 401);
  });

  test('mis solicitudes: muestra el pedido y cuándo vence', async () => {
    const r = await api('GET', '/api/solicitudes/mias', { token: tokFam });
    assert.equal(r.status, 200);
    assert.equal(r.datos.length, 1);
    assert.equal(r.datos[0].estado, 'pendiente');
    const horas = (new Date(r.datos[0].vence_en) - Date.now()) / 3600000;
    assert.ok(horas > 47 && horas <= 48, 'vence en unas 48 horas');
    assert.equal((await api('GET', '/api/solicitudes/mias', { token: tokens.docente })).status, 403);
  });

  test('mientras está pendiente la familia no ve lo dirigido al curso de su hijo', async () => {
    const n = await api('POST', '/api/novedades', { token: t(), cuerpo: novedadOk({ texto: 'SF_Curso', destino: 'curso:' + curso.id }) });
    assert.equal(n.status, 201);
    const ve = async () => (await api('GET', '/api/novedades', { token: tokFam })).datos.some(x => x.texto === 'SF_Curso');
    assert.equal(await ve(), false);
    const yo = await api('GET', '/api/auth/yo', { token: tokFam });
    assert.deepEqual(yo.datos.hijos, []);
    assert.ok(yo.datos.vence_en, 'avisa cuándo vence la cuenta');
  });

  test('la lista de solicitudes pendientes es solo para quien gestiona usuarios', async () => {
    const r = await api('GET', '/api/solicitudes', { token: t() });
    assert.equal(r.status, 200);
    const mia = r.datos.find(x => x.familia_usuario === 'zz_test_sf_fam');
    assert.ok(mia);
    assert.equal(mia.alumno_usuario, 'zz_test_sf_al');
    assert.equal((await api('GET', '/api/solicitudes', { token: tokens.docente })).status, 403);
    assert.equal((await api('GET', '/api/solicitudes', { token: tokFam })).status, 403);
    assert.equal((await api('GET', '/api/solicitudes')).status, 401);
  });

  test('aprobar: solo con permiso de usuarios; después la familia ve a su hijo y sus novedades', async () => {
    const ruta = `/api/solicitudes/${familiaId}/${alumnoId}/aprobar`;
    assert.equal((await api('POST', ruta, { token: tokens.docente })).status, 403);
    assert.equal((await api('POST', ruta, { token: tokFam })).status, 403, 'la familia no se aprueba sola');
    assert.equal((await api('POST', ruta, { token: t() })).status, 200);
    assert.equal((await api('POST', ruta, { token: t() })).status, 404, 'ya no está pendiente');
    const yo = await api('GET', '/api/auth/yo', { token: tokFam });
    assert.equal(yo.datos.hijos.length, 1);
    assert.equal(yo.datos.vence_en, undefined);
    assert.ok((await api('GET', '/api/novedades', { token: tokFam })).datos.some(x => x.texto === 'SF_Curso'));
    const mias = await api('GET', '/api/solicitudes/mias', { token: tokFam });
    assert.equal(mias.datos[0].estado, 'aprobada');
    assert.equal(mias.datos[0].vence_en, null);
  });

  test('un alumno ve qué familias pidieron vincularse con él (sin email ni usuario), y nadie más lo ve', async () => {
    const tokAl = (await login('zz_test_sf_al')).datos.token;
    const r = await api('GET', '/api/solicitudes/para-mi', { token: tokAl });
    assert.equal(r.status, 200);
    assert.ok(r.datos.some(x => x.nombre === 'Fam' && x.estado === 'aprobada'));
    for (const x of r.datos) {
      assert.deepEqual(Object.keys(x).sort(), ['apellido', 'estado', 'nombre', 'solicitada_en', 'vence_en']);
    }
    assert.equal((await api('GET', '/api/solicitudes/para-mi', { token: tokFam })).status, 403);
    assert.equal((await api('GET', '/api/solicitudes/para-mi', { token: tokens.docente })).status, 403);
    assert.equal((await api('GET', '/api/solicitudes/para-mi')).status, 401);
  });
  test('listado de alumnos: pide sesión y solo muestra nombre, apellido y curso', async () => {
    assert.equal((await api('GET', '/api/alumnos')).status, 401);
    const r = await api('GET', '/api/alumnos', { token: tokens.docente });
    assert.equal(r.status, 200);
    assert.ok(Array.isArray(r.datos));
    for (const x of r.datos) {
      assert.deepEqual(Object.keys(x).sort(), ['anio', 'apellido', 'curso', 'curso_id', 'division', 'especialidad', 'nombre', 'turno']);
    }
    const rf = await api('GET', '/api/alumnos', { token: tokFam });
    assert.equal(rf.status, 200);
  });


  test('rechazar y cancelar borran la solicitud pendiente', async () => {
    const r2 = await reg('zz_test_sf_fam2');
    const tok2 = r2.datos.token;
    assert.equal((await pedir(tok2, 'zz_test_sf_al')).status, 201);
    assert.equal((await api('DELETE', `/api/solicitudes/${r2.datos.usuario.id}/${alumnoId}`, { token: tokens.docente })).status, 403);
    assert.equal((await api('DELETE', `/api/solicitudes/${r2.datos.usuario.id}/${alumnoId}`, { token: t() })).status, 200);
    assert.equal((await api('GET', '/api/solicitudes/mias', { token: tok2 })).datos.length, 0);

    assert.equal((await pedir(tok2, 'zz_test_sf_al')).status, 201);
    assert.equal((await api('DELETE', `/api/solicitudes/mias/${alumnoId}`, { token: tok2 })).status, 200);
    assert.equal((await api('DELETE', `/api/solicitudes/mias/${alumnoId}`, { token: tok2 })).status, 404);
    // no se puede cancelar un vínculo ya aprobado
    assert.equal((await api('DELETE', `/api/solicitudes/mias/${alumnoId}`, { token: tokFam })).status, 404);
  });

  test('a las 48 h una solicitud sin aprobar se borra, y con ella la cuenta que no tiene ningún hijo', async () => {
    const r = await reg('zz_test_sf_vence');
    assert.equal((await pedir(r.datos.token, 'zz_test_sf_al')).status, 201);
    await pool.query("UPDATE familia_alumnos SET solicitada_en = NOW() - INTERVAL '49 hours' WHERE familia_id = $1", [r.datos.usuario.id]);
    await pool.query("UPDATE usuarios SET creado_en = NOW() - INTERVAL '49 hours' WHERE id = $1", [r.datos.usuario.id]);
    assert.equal((await login('zz_test_sf_vence')).status, 401, 'la cuenta ya no existe');
    assert.equal(await idDe('zz_test_sf_vence'), undefined);
  });

  test('un padre sin ningún hijo por 48 h pierde la cuenta, pero no las que tienen hijo ni las que creó la escuela', async () => {
    const sola = await reg('zz_test_sf_sola');
    await pool.query("UPDATE usuarios SET creado_en = NOW() - INTERVAL '49 hours' WHERE usuario IN ('zz_test_sf_sola', 'zz_test_sf_fam')");
    // una cuenta de familia que creó la escuela, sin hijos, también con más de 48 h
    const esc = await api('POST', '/api/usuarios', { token: t(), cuerpo: { usuario: 'zz_test_sf_escuela', nombre: 'Es', apellido: 'Cuela', email: 'e@example.com', rol: 'familia', clave: CLAVE } });
    assert.equal(esc.status, 201);
    await pool.query("UPDATE usuarios SET creado_en = NOW() - INTERVAL '49 hours' WHERE usuario = 'zz_test_sf_escuela'");

    assert.equal((await login('zz_test_sf_sola')).status, 401, 'sin hijo: eliminada');
    assert.equal((await login('zz_test_sf_fam')).status, 200, 'con un hijo aprobado: se queda');
    assert.equal((await login('zz_test_sf_escuela')).status, 200, 'la que creó la escuela no vence');
    assert.equal(sola.status, 201);
  });

  test('una cuenta que vence se lleva sus solicitudes (no quedan filas huérfanas)', async () => {
    const { rows } = await pool.query(
      "SELECT COUNT(*)::int AS n FROM familia_alumnos f LEFT JOIN usuarios u ON u.id = f.familia_id WHERE u.id IS NULL");
    assert.equal(rows[0].n, 0);
  });

  test('editar a la familia desde el panel conserva las solicitudes pendientes', async () => {
    const r = await reg('zz_test_sf_edit');
    assert.equal((await pedir(r.datos.token, 'zz_test_sf_al')).status, 201);
    const e = await api('PUT', '/api/usuarios/' + r.datos.usuario.id, { token: t(), cuerpo: { nombre: 'Nuevo', apellido: 'Nombre', email: 'n@example.com', rol: 'familia' } });
    assert.equal(e.status, 200);
    assert.equal((await api('GET', '/api/solicitudes/mias', { token: r.datos.token })).datos.length, 1);
    // y tildar al alumno en el panel lo deja aprobado
    const e2 = await api('PUT', '/api/usuarios/' + r.datos.usuario.id, { token: t(), cuerpo: { nombre: 'Nuevo', apellido: 'Nombre', email: 'n@example.com', rol: 'familia', hijos: [alumnoId] } });
    assert.deepEqual(e2.datos.hijos, [alumnoId]);
    assert.equal((await api('GET', '/api/solicitudes/mias', { token: r.datos.token })).datos[0].estado, 'aprobada');
  });

  test('novedades públicas: sin sesión se ve solo lo marcado como público', async () => {
    const pub = await api('POST', '/api/novedades', { token: t(), cuerpo: novedadOk({ texto: 'SF_Publica', publica: true }) });
    assert.equal(pub.status, 201);
    assert.equal(pub.datos.publica, true);
    await api('POST', '/api/novedades', { token: t(), cuerpo: novedadOk({ texto: 'SF_Privada' }) });

    const anon = await api('GET', '/api/novedades');
    assert.equal(anon.status, 200);
    assert.ok(anon.datos.length >= 1);
    assert.ok(anon.datos.every(n => n.publica === true), 'sin sesión, solo públicas');
    assert.ok(anon.datos.some(n => n.texto === 'SF_Publica'));
    assert.ok(!anon.datos.some(n => n.texto === 'SF_Privada'));
    assert.ok(!anon.datos.some(n => n.texto === 'SF_Curso'));

    const logueado = await api('GET', '/api/novedades', { token: tokens.docente });
    assert.ok(logueado.datos.some(n => n.texto === 'SF_Privada'), 'con sesión se ven las generales');
  });

  test('una novedad pública tiene que ser para todos, y el dato tiene que ser válido', async () => {
    const dirigida = await api('POST', '/api/novedades', { token: t(), cuerpo: novedadOk({ publica: true, destino: 'curso:' + curso.id }) });
    assert.equal(dirigida.status, 400);
    assert.equal((await api('POST', '/api/novedades', { token: t(), cuerpo: novedadOk({ publica: 'tal vez' }) })).status, 400);
    assert.equal((await api('POST', '/api/novedades', { token: tokens.docente, cuerpo: novedadOk({ publica: true }) })).status, 403);
  });

  test('existe el aviso público sobre cómo recibir el usuario', async () => {
    const anon = await api('GET', '/api/novedades');
    assert.ok(anon.datos.some(n => /usuario/i.test(n.titulo) && n.publica), 'falta el aviso para quienes no tienen usuario');
  });
});

/* ====================================================================== */
describe('Novedades dirigidas por turno, especialidad y año (filtros combinables)', () => {
  const t = () => tokens.rectoria;
  const tk = {};
  const ids = {};
  const MARCAS = ['TT_Tarde', 'TT_Noche', 'TT_Auto3', 'TT_Todos', 'TT_Multi'];
  const publicar = async (texto, destino) => {
    const r = await api('POST', '/api/novedades', { token: t(), cuerpo: novedadOk({ texto, ...(destino ? { destino } : {}) }) });
    assert.equal(r.status, 201, texto);
    return r.datos;
  };
  const vistas = async token => (await api('GET', '/api/novedades', { token })).datos
    .filter(n => n.titulo === T && MARCAS.includes(n.texto)).map(n => n.texto).sort();
  const alumno = async (usuario, curso_id) => {
    const r = await api('POST', '/api/usuarios', { token: t(), cuerpo: { usuario, nombre: 'Test', apellido: 'Turno', email: usuario + '@example.com', clave: CLAVE, rol: 'alumno', curso_id } });
    assert.equal(r.status, 201, usuario);
    tk[usuario] = (await login(usuario)).datos.token;
  };

  before(async () => {
    const curso = async (anio, esp, turno) => (await pool.query('SELECT id FROM cursos WHERE anio = $1 AND especialidad = $2 AND turno = $3 ORDER BY id LIMIT 1', [anio, esp, turno])).rows[0].id;
    ids.manana = await curso(1, 'Ciclo Básico', 'Mañana');
    ids.tarde = await curso(1, 'Ciclo Básico', 'Tarde');
    ids.noche = await curso(5, 'Computación', 'Noche');
    ids.auto3 = await curso(3, 'Automotores', 'Tarde');
    await alumno('zz_test_tt_man', ids.manana);
    await alumno('zz_test_tt_tar', ids.tarde);
    await alumno('zz_test_tt_noc', ids.noche);
    await alumno('zz_test_tt_aut', ids.auto3);
    await publicar('TT_Todos');
    await publicar('TT_Tarde', 'turno:Tarde');
    await publicar('TT_Noche', 'turno:Noche|esp:Computación');
    await publicar('TT_Auto3', 'esp:Automotores|anio:3');
    await publicar('TT_Multi', 'turno:Tarde,Noche|esp:Computación,Automotores');
  });
  after(async () => { await pool.query("DELETE FROM usuarios WHERE usuario LIKE 'zz\\_test\\_tt%'"); });

  test('cada alumno ve solo lo que corresponde a su turno, especialidad y año', async () => {
    assert.deepEqual(await vistas(tk.zz_test_tt_man), ['TT_Todos']);
    assert.deepEqual(await vistas(tk.zz_test_tt_tar), ['TT_Tarde', 'TT_Todos']);
    assert.deepEqual(await vistas(tk.zz_test_tt_noc), ['TT_Multi', 'TT_Noche', 'TT_Todos']);
    assert.deepEqual(await vistas(tk.zz_test_tt_aut), ['TT_Auto3', 'TT_Multi', 'TT_Tarde', 'TT_Todos']);
  });

  test('el destino se devuelve igual que se envió', async () => {
    const r = await publicar('TT_Todos', 'anio:3|turno:Tarde');
    assert.equal(r.destino, 'turno:Tarde|anio:3');
    assert.deepEqual(r.destino_turnos, ['Tarde']);
    assert.deepEqual(r.destino_anios, [3]);
    assert.equal(r.destino_divisiones, null);
  });

  test('combinaciones que no existen, repetidas o inválidas se rechazan', async () => {
    for (const destino of ['turno:Noche|esp:Automotores', 'turno:Tarde|esp:Computación|anio:6', 'ambiguo', 'turno:Tarde|turno:Mañana', 'turno:Otro', 'esp:Química', 'anio:9', 'turno:Tarde|curso:1', 'turno:']) {
      const r = await api('POST', '/api/novedades', { token: t(), cuerpo: novedadOk({ texto: 'TT_Todos', destino }) });
      assert.equal(r.status, 400, destino);
    }
  });

  test('se pueden marcar varias opciones y se guardan como listas', async () => {
    const r = await publicar('TT_Todos', 'turno:Tarde,Noche|anio:3,4,5|div:1ª,2ª');
    assert.deepEqual(r.destino_turnos, ['Tarde', 'Noche']);
    assert.deepEqual(r.destino_anios, [3, 4, 5]);
    assert.deepEqual(r.destino_divisiones, ['1ª', '2ª']);
    assert.equal(r.destino, 'turno:Tarde,Noche|anio:3,4,5|div:1ª,2ª');
    const mal = await api('POST', '/api/novedades', { token: t(), cuerpo: novedadOk({ texto: 'TT_Todos', destino: 'turno:Tarde,Otro' }) });
    assert.equal(mal.status, 400);
  });

  test('una novedad pública no puede tener filtros', async () => {
    const r = await api('POST', '/api/novedades', { token: t(), cuerpo: novedadOk({ publica: true, destino: 'turno:Tarde' }) });
    assert.equal(r.status, 400);
  });

  test('la lista de cursos trae el turno', async () => {
    const r = await api('GET', '/api/cursos');
    assert.equal(r.datos.length, 60);
    assert.ok(r.datos.every(c => ['Mañana', 'Tarde', 'Noche'].includes(c.turno)));
  });
});
