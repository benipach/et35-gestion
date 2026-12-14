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
  for (const rol of ['direccion', 'preceptoria', 'lector']) {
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
    const r = await login('zz_test_direccion');
    assert.equal(r.status, 200);
    assert.ok(r.datos.token);
    assert.equal(r.datos.usuario.rol, 'direccion');
    assert.equal(r.datos.usuario.clave_hash, undefined);
    assert.equal(JSON.stringify(r.datos).includes(CLAVE), false);
  });

  test('el usuario no distingue mayúsculas', async () => {
    assert.equal((await login('ZZ_TEST_Direccion')).status, 200);
  });

  test('clave incorrecta: 401', async () => {
    assert.equal((await login('zz_test_direccion', 'mala')).status, 401);
  });

  test('usuario inexistente: 401 con el mismo mensaje que clave incorrecta', async () => {
    const a = await login('no_existe_nadie');
    const b = await login('zz_test_direccion', 'mala');
    assert.equal(a.status, 401);
    assert.equal(a.datos.error, b.datos.error);
  });

  test('faltan datos: 400', async () => {
    assert.equal((await api('POST', '/api/auth/login', { cuerpo: {} })).status, 400);
    assert.equal((await api('POST', '/api/auth/login', { cuerpo: { usuario: 'x' } })).status, 400);
  });

  test('la clave se guarda con bcrypt, no en texto plano', async () => {
    const { rows } = await pool.query('SELECT clave_hash FROM usuarios WHERE usuario = $1', ['zz_test_direccion']);
    assert.match(rows[0].clave_hash, /^\$2[aby]\$/);
    assert.notEqual(rows[0].clave_hash, CLAVE);
  });

  test('GET /api/auth/yo con token devuelve el usuario', async () => {
    const r = await api('GET', '/api/auth/yo', { token: tokens.preceptoria });
    assert.equal(r.status, 200);
    assert.equal(r.datos.usuario, 'zz_test_preceptoria');
    assert.equal(r.datos.rol, 'preceptoria');
  });

  test('sin token: 401', async () => {
    assert.equal((await api('GET', '/api/auth/yo')).status, 401);
  });

  test('token inventado: 401', async () => {
    assert.equal((await api('GET', '/api/auth/yo', { token: 'esto.no.es.un.token' })).status, 401);
  });

  test('token firmado con otra clave: 401', async () => {
    const falso = jwt.sign({ id: ids.direccion, rol: 'direccion' }, 'otra-clave-que-no-es-la-del-servidor-1234567890');
    assert.equal((await api('GET', '/api/auth/yo', { token: falso })).status, 401);
  });

  test('token vencido: 401', async () => {
    const vencido = jwt.sign({ id: ids.direccion, rol: 'direccion' }, process.env.JWT_SECRET, { expiresIn: -10 });
    assert.equal((await api('GET', '/api/auth/yo', { token: vencido })).status, 401);
  });

  test('el rol sale de la base, no del token: un token que dice "direccion" no sirve para un lector', async () => {
    const mentiroso = jwt.sign({ id: ids.lector, rol: 'direccion' }, process.env.JWT_SECRET);
    assert.equal((await api('POST', '/api/novedades', { token: mentiroso, cuerpo: novedadOk() })).status, 403);
  });

  test('logout con sesión: 200', async () => {
    assert.equal((await api('POST', '/api/auth/logout', { token: tokens.lector })).status, 200);
  });

  test('el token vence según JWT_EXPIRES_IN', async () => {
    const { datos } = await login('zz_test_lector');
    const { iat, exp } = jwt.decode(datos.token);
    assert.ok(exp > iat, 'el token tiene que traer vencimiento');
    assert.ok(exp - iat <= 24 * 3600, 'no debería durar más de un día');
  });
});

/* ====================================================================== */
describe('Permisos por rol (matriz del diseño)', () => {
  // [recurso, cuerpo válido, quiénes pueden escribir]
  const recursos = [
    ['novedades', novedadOk, ['direccion']],
    ['mesas', mesaOk, ['direccion', 'preceptoria']],
    ['documentos', docOk, ['direccion']],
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

    for (const rol of ['direccion', 'preceptoria', 'lector']) {
      const puede = permitidos.includes(rol);
      test(`${rol} ${puede ? 'PUEDE' : 'NO puede'} crear, editar y borrar en ${recurso}`, async () => {
        // Siempre se crea un registro como Dirección para poder probar PUT y DELETE
        const base = await api('POST', '/api/' + recurso, { token: tokens.direccion, cuerpo: cuerpoOk() });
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
          await api('DELETE', `/api/${recurso}/${id}`, { token: tokens.direccion });
        }
      });
    }
  }

  test('solo Dirección gestiona usuarios', async () => {
    assert.equal((await api('GET', '/api/usuarios')).status, 401);
    assert.equal((await api('GET', '/api/usuarios', { token: tokens.lector })).status, 403);
    assert.equal((await api('GET', '/api/usuarios', { token: tokens.preceptoria })).status, 403);
    assert.equal((await api('GET', '/api/usuarios', { token: tokens.direccion })).status, 200);
    const cuerpo = { usuario: 'zz_test_x', nombre: 'X', rol: 'lector', clave: CLAVE };
    assert.equal((await api('POST', '/api/usuarios', { token: tokens.preceptoria, cuerpo })).status, 403);
    assert.equal((await api('PATCH', `/api/usuarios/${ids.lector}/activo`, { token: tokens.lector, cuerpo: { activo: false } })).status, 403);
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
    const t = tokens.direccion;
    const c = await api('POST', '/api/novedades', { token: t, cuerpo: novedadOk({ link: 'oferta.html' }) });
    assert.equal(c.status, 201);
    assert.equal(c.datos.creado_por, ids.direccion, 'guarda quién la publicó');
    assert.equal(c.datos.fecha, '2026-12-11', 'la fecha vuelve como texto, sin corrimiento de zona horaria');

    const lista = await api('GET', '/api/novedades');
    assert.ok(lista.datos.some(n => n.id === c.datos.id));

    const e = await api('PUT', `/api/novedades/${c.datos.id}`, { token: t, cuerpo: novedadOk({ texto: 'editado', link: '' }) });
    assert.equal(e.status, 200);
    assert.equal(e.datos.texto, 'editado');
    assert.equal(e.datos.link, null, 'link vacío se guarda como null');

    assert.equal((await api('DELETE', `/api/novedades/${c.datos.id}`, { token: t })).status, 200);
    const despues = await api('GET', '/api/novedades');
    assert.equal(despues.datos.some(n => n.id === c.datos.id), false);
  });

  test('las novedades salen de la más nueva a la más vieja', async () => {
    const t = tokens.direccion;
    const a = await api('POST', '/api/novedades', { token: t, cuerpo: novedadOk({ fecha: '2020-01-01' }) });
    const b = await api('POST', '/api/novedades', { token: t, cuerpo: novedadOk({ fecha: '2030-01-01' }) });
    const fechas = (await api('GET', '/api/novedades')).datos.map(n => n.fecha);
    assert.deepEqual(fechas, [...fechas].sort().reverse());
    await api('DELETE', `/api/novedades/${a.datos.id}`, { token: t });
    await api('DELETE', `/api/novedades/${b.datos.id}`, { token: t });
  });

  test('mesa: crear, editar y borrar (Preceptoría)', async () => {
    const t = tokens.preceptoria;
    const c = await api('POST', '/api/mesas', { token: t, cuerpo: mesaOk() });
    assert.equal(c.status, 201);
    assert.equal(c.datos.hora, '08:30:00');
    const e = await api('PUT', `/api/mesas/${c.datos.id}`, { token: t, cuerpo: mesaOk({ aula: 'Taller 2', hora: '14:00' }) });
    assert.equal(e.datos.aula, 'Taller 2');
    assert.equal((await api('DELETE', `/api/mesas/${c.datos.id}`, { token: t })).status, 200);
  });

  test('documento: crear, editar y borrar', async () => {
    const t = tokens.direccion;
    const c = await api('POST', '/api/documentos', { token: t, cuerpo: docOk() });
    assert.equal(c.status, 201);
    const e = await api('PUT', `/api/documentos/${c.datos.id}`, { token: t, cuerpo: docOk({ tipo: 'Calendario' }) });
    assert.equal(e.datos.tipo, 'Calendario');
    assert.equal((await api('DELETE', `/api/documentos/${c.datos.id}`, { token: t })).status, 200);
  });

  test('editar o borrar algo que no existe: 404', async () => {
    const t = tokens.direccion;
    assert.equal((await api('PUT', '/api/novedades/999999', { token: t, cuerpo: novedadOk() })).status, 404);
    assert.equal((await api('DELETE', '/api/novedades/999999', { token: t })).status, 404);
  });

  test('id que no es un número: 400', async () => {
    const t = tokens.direccion;
    assert.equal((await api('DELETE', '/api/novedades/abc', { token: t })).status, 400);
    assert.equal((await api('DELETE', '/api/novedades/-5', { token: t })).status, 400);
    assert.equal((await api('PUT', '/api/novedades/1.5', { token: t, cuerpo: novedadOk() })).status, 400);
  });
});

/* ====================================================================== */
describe('Validación de datos', () => {
  const t = () => tokens.direccion;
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
    assert.equal((await api('GET', '/api/novedades')).status, 200, 'la tabla sigue existiendo');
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
  const t = () => tokens.direccion;
  const nuevo = (extra = {}) => ({ usuario: 'zz_test_nuevo', nombre: 'Usuario Nuevo', rol: 'lector', clave: CLAVE, ...extra });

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
    const e = await api('PUT', `/api/usuarios/${id}`, { token: t(), cuerpo: { nombre: 'Nombre Editado', rol: 'preceptoria' } });
    assert.equal(e.status, 200);
    assert.equal(e.datos.rol, 'preceptoria');
    assert.equal((await login('zz_test_nuevo')).status, 200, 'la clave anterior sigue valiendo');
  });

  test('cambiar la clave: la vieja deja de servir y la nueva sirve', async () => {
    const { rows } = await pool.query("SELECT id FROM usuarios WHERE usuario = 'zz_test_nuevo'");
    const id = rows[0].id;
    const e = await api('PUT', `/api/usuarios/${id}`, { token: t(), cuerpo: { nombre: 'X', rol: 'lector', clave: 'OtraClave456' } });
    assert.equal(e.status, 200);
    assert.equal((await login('zz_test_nuevo', CLAVE)).status, 401);
    assert.equal((await login('zz_test_nuevo', 'OtraClave456')).status, 200);
  });

  test('clave nueva demasiado corta al editar: 400', async () => {
    const { rows } = await pool.query("SELECT id FROM usuarios WHERE usuario = 'zz_test_nuevo'");
    const e = await api('PUT', `/api/usuarios/${rows[0].id}`, { token: t(), cuerpo: { nombre: 'X', rol: 'lector', clave: '123' } });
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
    const r = await api('PATCH', `/api/usuarios/${ids.lector}/activo`, { token: t(), cuerpo: { activo: 'no' } });
    assert.equal(r.status, 400);
  });

  test('Dirección no puede desactivarse ni sacarse el rol a sí misma', async () => {
    const a = await api('PATCH', `/api/usuarios/${ids.direccion}/activo`, { token: t(), cuerpo: { activo: false } });
    assert.equal(a.status, 400);
    const b = await api('PUT', `/api/usuarios/${ids.direccion}`, { token: t(), cuerpo: { nombre: 'X', rol: 'lector' } });
    assert.equal(b.status, 400);
    assert.equal((await api('GET', '/api/auth/yo', { token: t() })).datos.rol, 'direccion');
  });

  test('editar o desactivar un usuario que no existe: 404', async () => {
    assert.equal((await api('PUT', '/api/usuarios/999999', { token: t(), cuerpo: { nombre: 'X', rol: 'lector' } })).status, 404);
    assert.equal((await api('PATCH', '/api/usuarios/999999/activo', { token: t(), cuerpo: { activo: false } })).status, 404);
  });

  test('un usuario desactivado conserva lo que publicó (no se borra nada)', async () => {
    const { rows } = await pool.query("SELECT id FROM usuarios WHERE usuario = 'zz_test_nuevo'");
    const id = rows[0].id;
    await api('PUT', `/api/usuarios/${id}`, { token: t(), cuerpo: { nombre: 'X', rol: 'direccion' } });
    const tk = (await login('zz_test_nuevo', 'OtraClave456')).datos.token;
    const n = await api('POST', '/api/novedades', { token: tk, cuerpo: novedadOk() });
    assert.equal(n.status, 201);
    await api('PATCH', `/api/usuarios/${id}/activo`, { token: t(), cuerpo: { activo: false } });
    const lista = await api('GET', '/api/novedades');
    const mia = lista.datos.find(x => x.id === n.datos.id);
    assert.ok(mia, 'la novedad sigue publicada');
    assert.equal(mia.creado_por, id);
  });
});

/* ====================================================================== */
describe('Matriz de permisos por rol', () => {
  const INICIAL = {
    direccion: ['documentos', 'mesas', 'novedades', 'usuarios'],
    preceptoria: ['mesas'],
    lector: [],
  };
  const guardar = (matriz, token = tokens.direccion) => api('PUT', '/api/permisos', { token, cuerpo: { matriz } });
  // Pase lo que pase, la matriz real queda como estaba
  const restaurar = () => guardar(INICIAL);
  beforeEach(restaurar); // cada test parte de la matriz original
  after(restaurar);

  test('el login devuelve los permisos del rol', async () => {
    const d = await login('zz_test_direccion');
    assert.deepEqual(d.datos.usuario.permisos, INICIAL.direccion);
    const p = await login('zz_test_preceptoria');
    assert.deepEqual(p.datos.usuario.permisos, ['mesas']);
    const l = await login('zz_test_lector');
    assert.deepEqual(l.datos.usuario.permisos, []);
  });

  test('GET /api/permisos: solo con el permiso de usuarios', async () => {
    assert.equal((await api('GET', '/api/permisos')).status, 401);
    assert.equal((await api('GET', '/api/permisos', { token: tokens.preceptoria })).status, 403);
    assert.equal((await api('GET', '/api/permisos', { token: tokens.lector })).status, 403);
    const r = await api('GET', '/api/permisos', { token: tokens.direccion });
    assert.equal(r.status, 200);
    assert.deepEqual(r.datos.matriz, INICIAL);
    assert.deepEqual(r.datos.roles, ['direccion', 'preceptoria', 'lector']);
  });

  test('PUT /api/permisos: Preceptoría y lector no pueden cambiarlos', async () => {
    assert.equal((await guardar(INICIAL, tokens.preceptoria)).status, 403);
    assert.equal((await guardar(INICIAL, tokens.lector)).status, 403);
    assert.equal((await guardar(INICIAL, null)).status, 401);
  });

  test('tildar un permiso lo habilita enseguida y destildarlo lo quita', async () => {
    // Antes: el lector no puede publicar una novedad
    assert.equal((await api('POST', '/api/novedades', { token: tokens.lector, cuerpo: novedadOk() })).status, 403);

    const r = await guardar({ ...INICIAL, lector: ['novedades'] });
    assert.equal(r.status, 200);
    assert.deepEqual(r.datos.matriz.lector, ['novedades']);

    const crea = await api('POST', '/api/novedades', { token: tokens.lector, cuerpo: novedadOk() });
    assert.equal(crea.status, 201);
    // pero sigue sin poder tocar las mesas ni los usuarios
    assert.equal((await api('POST', '/api/mesas', { token: tokens.lector, cuerpo: mesaOk() })).status, 403);
    assert.equal((await api('GET', '/api/usuarios', { token: tokens.lector })).status, 403);
    await api('DELETE', '/api/novedades/' + crea.datos.id, { token: tokens.direccion });

    await restaurar();
    assert.equal((await api('POST', '/api/novedades', { token: tokens.lector, cuerpo: novedadOk() })).status, 403);
  });

  test('quitarle mesas a Preceptoría le corta el acceso', async () => {
    const ok = await api('POST', '/api/mesas', { token: tokens.preceptoria, cuerpo: mesaOk() });
    assert.equal(ok.status, 201);
    await api('DELETE', '/api/mesas/' + ok.datos.id, { token: tokens.direccion });

    assert.equal((await guardar({ ...INICIAL, preceptoria: [] })).status, 200);
    assert.equal((await api('POST', '/api/mesas', { token: tokens.preceptoria, cuerpo: mesaOk() })).status, 403);
  });

  test('un rol puede recibir el permiso de usuarios y entonces gestiona cuentas', async () => {
    assert.equal((await guardar({ ...INICIAL, preceptoria: ['usuarios'] })).status, 200);
    assert.equal((await api('GET', '/api/usuarios', { token: tokens.preceptoria })).status, 200);
    assert.equal((await api('GET', '/api/permisos', { token: tokens.preceptoria })).status, 200);
  });

  test('Dirección no puede quitarse el permiso de usuarios', async () => {
    const r = await guardar({ ...INICIAL, direccion: ['documentos', 'mesas', 'novedades'] });
    assert.equal(r.status, 400);
    // y la matriz quedó intacta
    const g = await api('GET', '/api/permisos', { token: tokens.direccion });
    assert.ok(g.datos.matriz.direccion.includes('usuarios'));
  });

  test('datos inválidos: 400 y no se cambia nada', async () => {
    assert.equal((await api('PUT', '/api/permisos', { token: tokens.direccion, cuerpo: {} })).status, 400);
    assert.equal((await api('PUT', '/api/permisos', { token: tokens.direccion, cuerpo: { matriz: [] } })).status, 400);
    assert.equal((await guardar({ ...INICIAL, lector: ['borrar_todo'] })).status, 400);
    assert.equal((await guardar({ direccion: INICIAL.direccion, preceptoria: ['mesas'] })).status, 400); // falta "lector"
    assert.equal((await guardar({ ...INICIAL, lector: 'mesas' })).status, 400);
    const g = await api('GET', '/api/permisos', { token: tokens.direccion });
    assert.deepEqual(g.datos.matriz, INICIAL);
  });

  test('un permiso repetido no rompe nada', async () => {
    const r = await guardar({ ...INICIAL, lector: ['mesas', 'mesas'] });
    assert.equal(r.status, 200);
    assert.deepEqual(r.datos.matriz.lector, ['mesas']);
  });

  test('GET /api/auth/yo refleja los permisos actuales', async () => {
    await guardar({ ...INICIAL, lector: ['documentos'] });
    const yo = await api('GET', '/api/auth/yo', { token: tokens.lector });
    assert.deepEqual(yo.datos.permisos, ['documentos']);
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
    const t = tokens.direccion;
    assert.equal((await api('DELETE', '/api/novedades/99999999999999', { token: t })).status, 400);
    assert.equal((await api('PUT', '/api/mesas/99999999999999', { token: t, cuerpo: mesaOk() })).status, 400);
    assert.equal((await api('PATCH', '/api/usuarios/99999999999999/activo', { token: t, cuerpo: { activo: true } })).status, 400);
  });
});
