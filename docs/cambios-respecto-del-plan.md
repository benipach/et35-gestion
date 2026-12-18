# Cambios respecto del plan del proyecto

Anexo del documento *Proyecto: continuación del sitio web de la ET N° 35* (30/11/2026). Compara lo planificado con lo ejecutado, como pide la evaluación post de la Guía de Proyectos Institucionales.

## 1. Qué cambió

| Tema | En el plan | Lo que se hizo | Por qué |
|---|---|---|---|
| Publicación | Vercel (plan Hobby) | Render (plan Free), https://et35-gestion.onrender.com | Vercel obligaba a crear un equipo de pago. El riesgo ya estaba previsto en el plan ("pasar a otro, por ejemplo Render") |
| Roles | 3 roles: Dirección, Preceptoría y lector | Matriz de permisos por rol (novedades, mesas, documentos, usuarios) con 6 roles —Rectoría, Regencia, Secretaría/Preceptoría, Docencia, Alumnos y Familia— más el rol Personalizado | Pedido de los docentes: permisos por matriz en vez de roles fijos en el código. Se unificó Lector con Docencia porque hacían lo mismo |
| Nombre del rol | Dirección | Rectoría | Cambio de nombre en todo el sistema |
| Alcance | Usuarios, novedades, mesas y documentos | Se sumaron cursos reales, alumnos, familias con vínculo aprobado por la escuela, novedades dirigidas por turno, especialidad, año y división, novedades públicas y vencimiento a las 48 horas | Ampliación para que cada persona vea solo lo que le corresponde |
| Documentos | Carga de PDF | Solo links (por ejemplo, a Google Drive) | Ya figuraba en el plan; se mantuvo |
| Manuales | Manual de usuario actualizado y manual técnico | `docs/manual-usuario.pdf` y `docs/manual-tecnico.md` | Sin cambios |

## 2. Objetivos y metas

| Objetivo específico | Estado |
|---|---|
| 1. Backend con base de datos (usuarios, novedades, mesas, documentos) | Cumplido |
| 2. Inicio de sesión seguro (bcrypt, tokens que vencen) | Cumplido: 0 contraseñas en el código |
| 3. Permisos por rol, validados en el servidor | Cumplido (matriz de permisos) |
| 4. Panel para gestionar usuarios y documentos | Cumplido |
| 5. Pruebas, publicación en Internet y documentación | Pruebas automáticas, sitio publicado y manuales hechos; demostración a los docentes pendiente |

## 3. Indicadores

| Indicador | Esperado | Resultado |
|---|---|---|
| Casos de prueba aprobados | 100 % | 100 % (134 de 134 pruebas automáticas aprobadas el 18/12) |
| Roles con permisos funcionando | 3 de 3 | 6 roles más Personalizado, todos cubiertos por pruebas |
| Contraseñas visibles en el código | 0 | 0 |
| Lo publicado en una PC se ve en otra | Sí | Sí (base de datos compartida) |

## 4. Pendientes y mejoras futuras

- Confirmar con la escuela la numeración de divisiones de Computación y Automotores (marcadas `a_confirmar`).
- Límite de intentos de login y token fuera de `localStorage` (ver "Limitaciones conocidas" del manual técnico).
- Evaluación ex-post: revisar más adelante que el sitio siga activo y la base conserve los datos.
