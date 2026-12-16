/* =========================================================================
   LAYOUT COMPARTIDO: header, menú mobile, footer y botón flotante.
   Se arma desde config.js, así los datos se editan en un solo lugar.
   Cada página tiene <div id="site-header"></div> y <div id="site-footer"></div>
   y marca su sección con <body data-page="...">.
   ========================================================================= */
(function () {
  const C = window.ET35;
  const page = document.body.dataset.page || '';

  /* Íconos SVG inline (sin librerías externas) */
  const ICON = {
    tel: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/></svg>',
    mail: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 4.2-8 5-8-5V6l8 5 8-5z"/></svg>',
    ig: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 8.2a3.2 3.2 0 1 1 0-6.4 3.2 3.2 0 0 1 0 6.4zM17.3 5.5a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4zM21.9 7.1c-.1-1.6-.4-3-1.6-4.2S17.6 1.3 16 1.2C14.3 1.1 9.7 1.1 8 1.2c-1.6.1-3 .4-4.2 1.6S2.2 5.5 2.1 7.1C2 8.8 2 13.2 2.1 15c.1 1.6.4 3 1.6 4.2s2.6 1.5 4.2 1.6c1.7.1 6.3.1 8 0 1.6-.1 3-.4 4.2-1.6s1.5-2.6 1.6-4.2c.1-1.7.1-6.2 0-7.9zM19.8 18a3.3 3.3 0 0 1-1.8 1.8c-1.3.5-4.3.4-5.7.4s-4.4.1-5.7-.4A3.3 3.3 0 0 1 4.8 18c-.5-1.3-.4-4.3-.4-5.7s-.1-4.4.4-5.7A3.3 3.3 0 0 1 6.6 4.8C7.9 4.3 10.9 4.4 12.3 4.4s4.4-.1 5.7.4A3.3 3.3 0 0 1 19.8 6.6c.5 1.3.4 4.3.4 5.7s.1 4.4-.4 5.7z"/></svg>',
    fb: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 8V6.2c0-.8.2-1.2 1.4-1.2H17V2h-2.6C11.5 2 10.6 3.5 10.6 6v2H8v3h2.6v11H14V11h2.6l.4-3z"/></svg>',
    wa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15l-1.4 5 5.1-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-3-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.6.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4a.5.5 0 0 0 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 2.9 2.9 0 0 0-.9 2.2 5.1 5.1 0 0 0 1.1 2.7 11.6 11.6 0 0 0 4.4 3.9c1.6.7 2.3.8 3.1.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.2-.2-.5-.3z"/></svg>',
    chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2zM7 9h10v2H7zm6 5H7v-2h6zm4-6H7V6h10z"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z"/></svg>',
    pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>'
  };
  window.ET35_ICON = ICON;

  const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.2 5.3 11.8 6.7l4.3 4.3H4v2h12.1l-4.3 4.3 1.4 1.4L20 12z"/></svg>';
  window.ET35_ARROW = ARROW;

  // data-n numera los links en el menú mobile (01, 02…); data-id permite ocultar alguno por CSS
  const navLinks = C.menu.map((m, i) =>
    `<li data-id="${m.id}"><a href="${m.url}" data-n="${String(i + 1).padStart(2, '0')}"${m.id === page ? ' aria-current="page"' : ''}>${m.texto}</a></li>`).join('');

  /* ---------- SESIÓN (roles.js) ---------- */
  const AUTH = window.ET35_AUTH;
  const sesion = AUTH ? AUTH.actual() : null;
  const escH = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const USER_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm0 2c-4.4 0-9 2.2-9 5v3h18v-3c0-2.8-4.6-5-9-5z"/></svg>';
  // La cuenta vive al final del menú desplegable (tarjeta de usuario o botón Ingresar)
  const nombreCompleto = sesion ? [sesion.nombre, sesion.apellido].filter(Boolean).join(' ') : '';
  const inicial = sesion ? escH((sesion.nombre || sesion.usuario || '?').trim().charAt(0).toUpperCase()) : '';
  const cuenta = !AUTH ? '' : sesion
    ? `<div class="cuenta-panel">
         <div class="cuenta-user">
           <span class="cuenta-avatar" aria-hidden="true">${inicial}</span>
           <span class="cuenta-datos"><b>${escH(nombreCompleto)}</b><span class="cuenta-rol">${escH(AUTH.nombreRol(sesion))}</span></span>
         </div>
         <div class="cuenta-acciones">
           <a class="btn btn-outline" href="cuenta.html">Mi cuenta</a>
           <a class="btn btn-outline" href="alumnos.html">Lista de alumnos</a>
           ${AUTH.puede('usuarios') ? '<a class="btn btn-primary" href="usuarios.html">Administrar usuarios</a>' : ''}
         </div>
       </div>`
    : `<div class="cuenta-panel">
         <p class="cuenta-aviso">Ingresá con tu usuario para ver todo el contenido.</p>
         <a class="btn btn-primary" href="ingresar.html">${USER_ICON}Ingresar</a>
       </div>`;

  /* ---------- HEADER ---------- */
  const header = document.getElementById('site-header');
  if (header) {
    header.outerHTML = `
    <a class="skip-link" href="#contenido">Saltar al contenido</a>
    <header class="site-header">
      <div class="container header-inner">
        <a class="brand" href="index.html" aria-label="Inicio — ${C.nombre}">
          <img src="assets/img/escudo-256.png" alt="" width="46" height="46">
          <span class="brand-text">
            <span class="brand-top">${C.nombreCorto}</span>
            <span class="brand-name">Ing. Eduardo Latzina</span>
          </span>
        </a>
        <div class="nav-overlay" data-cerrar-menu></div>
        <nav class="main-nav" id="main-nav" aria-label="Principal">
          <div class="nav-head">
            <span class="nav-head-titulo">Menú</span>
            <button type="button" class="nav-cerrar" data-cerrar-menu aria-label="Cerrar menú">${ICON.close}</button>
          </div>
          <ul>${navLinks}</ul>
          <div class="nav-extra">
            <span>${C.direccion}</span>
            <span><a href="${C.telefonos[0].link}">${C.telefonos[0].texto}</a> · <a href="mailto:${C.email}">${C.email}</a></span>
          </div>
          ${cuenta}
        </nav>
        <a class="btn btn-primary btn-sm header-cta" href="inscripcion.html">Inscripción ${ARROW}</a>
        <button class="menu-toggle" aria-expanded="false" aria-controls="main-nav" aria-label="Abrir menú">
          <span></span><span></span><span></span>
        </button>
      </div>
    </header>`;

    // Cerrar sesión: solo se hace desde Mi cuenta (cuenta.html)

    // Borde inferior del header recién cuando la página se scrollea
    const siteHeader = document.querySelector('.site-header');
    const onScroll = () => siteHeader.classList.toggle('is-scrolled', window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    const btn = document.querySelector('.menu-toggle');
    const nav = document.getElementById('main-nav');
    function menu(abrir) {
      btn.setAttribute('aria-expanded', String(abrir));
      btn.setAttribute('aria-label', abrir ? 'Cerrar menú' : 'Abrir menú');
      nav.classList.toggle('open', abrir);
      document.body.classList.toggle('menu-open', abrir);
      if (abrir) nav.querySelector('.nav-cerrar').focus({ preventScroll: true });
    }
    btn.addEventListener('click', () => menu(!nav.classList.contains('open')));
    document.querySelectorAll('[data-cerrar-menu]').forEach(el => el.addEventListener('click', () => { menu(false); btn.focus(); }));
    // Cerrar el menú con Escape
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && nav.classList.contains('open')) { menu(false); btn.focus(); }
    });
    // Al tocar un link a una sección de la misma página, el menú se cierra
    nav.addEventListener('click', e => { if (e.target.closest('a')) menu(false); });
  }

  /* ---------- FOOTER ---------- */
  const tels = C.telefonos.map(t => `<a href="${t.link}">${t.texto}</a>`).join(' / ');
  const redes = [
    C.instagram && `<a href="${C.instagram}" target="_blank" rel="noopener" aria-label="Instagram">${ICON.ig}</a>`,
    C.facebookEgresados && `<a href="${C.facebookEgresados}" target="_blank" rel="noopener" aria-label="Facebook del Centro de Egresados">${ICON.fb}</a>`,
    C.whatsapp && `<a href="https://wa.me/${C.whatsapp}" target="_blank" rel="noopener" aria-label="WhatsApp">${ICON.wa}</a>`
  ].filter(Boolean).join('');

  const footer = document.getElementById('site-footer');
  if (footer) {
    const footerLinks = C.menu.map(m => `<li><a href="${m.url}">${m.texto}</a></li>`).join('');
    footer.outerHTML = `
    <footer class="site-footer">
      <div class="container">
        <div class="footer-top">
          <div class="footer-wordmark">
            <img src="assets/img/escudo-256.png" alt="Escudo de la E.T. N° 35" width="84" height="84" loading="lazy">
            <p><span class="footer-big">Escuela Técnica N° 35</span>
               <span class="footer-sub">D.E. 18 · Ing. Eduardo Latzina · ${C.lema}</span></p>
          </div>
          <div class="btn-row">
            <a class="btn btn-primary" href="inscripcion.html">Inscripción ${ARROW}</a>
            <a class="btn btn-ghost-light" href="contacto.html">Contacto</a>
          </div>
        </div>
        <div class="footer-grid">
          <div>
            <h2 class="footer-title">Navegación</h2>
            <ul class="footer-links"><li><a href="index.html">Inicio</a></li>${footerLinks}</ul>
          </div>
          <div>
            <h2 class="footer-title">Oferta educativa</h2>
            <ul class="footer-links">
              <li><a href="ciclo-basico.html">Ciclo Básico</a></li>
              <li><a href="automotores.html">Técnico en Automotores</a></li>
              <li><a href="computacion.html">Técnico en Computación</a></li>
              <li><a href="oferta.html#buscador">Buscador de materias</a></li>
              <li><a href="novedades.html#documentos">Documentos y mesas</a></li>
            </ul>
          </div>
          <div>
            <h2 class="footer-title">Contacto</h2>
            <ul class="footer-contact">
              <li>${ICON.pin}<span>${C.direccion}<br>${C.barrio}</span></li>
              <li>${ICON.tel}<span>${tels}</span></li>
              <li>${ICON.mail}<span><a href="mailto:${C.email}">${C.email}</a></span></li>
              <li><span>Secretaría: ${C.horarioSecretaria}</span></li>
            </ul>
          </div>
          <div>
            <h2 class="footer-title">Redes</h2>
            <div class="footer-social">${redes}</div>
          </div>
        </div>
        <div class="footer-bottom">
          <p>© <span data-year></span> E.T. N° 35 D.E. 18 “Ing. Eduardo Latzina”</p>
          <p>Planes de estudio: diseños curriculares oficiales del GCBA</p>
        </div>
      </div>
    </footer>`;
  }
  document.querySelectorAll('[data-year]').forEach(el => { el.textContent = new Date().getFullYear(); });

  /* ---------- BOTÓN FLOTANTE DE CONTACTO ---------- */
  const opciones = [
    C.whatsapp && { href: `https://wa.me/${C.whatsapp}`, icon: ICON.wa, texto: 'WhatsApp', ext: true },
    { href: C.telefonos[0].link, icon: ICON.tel, texto: 'Llamar ' + C.telefonos[0].texto },
    { href: `mailto:${C.email}`, icon: ICON.mail, texto: 'Enviar un mail' },
    C.instagram && { href: C.instagram, icon: ICON.ig, texto: 'Instagram', ext: true }
  ].filter(Boolean);

  const fab = document.createElement('div');
  fab.className = 'fab';
  fab.innerHTML = `
    <ul class="fab-menu" id="fab-menu" hidden>
      ${opciones.map(o => `<li><a href="${o.href}"${o.ext ? ' target="_blank" rel="noopener"' : ''}>${o.icon}<span>${o.texto}</span></a></li>`).join('')}
    </ul>
    <button class="fab-btn" aria-expanded="false" aria-controls="fab-menu" aria-label="Contactar a la escuela">
      <span class="fab-open">${ICON.chat}</span><span class="fab-close">${ICON.close}</span>
    </button>`;
  document.body.appendChild(fab);
  const fabBtn = fab.querySelector('.fab-btn');
  const fabMenu = fab.querySelector('.fab-menu');
  fabBtn.addEventListener('click', () => {
    const open = fabBtn.getAttribute('aria-expanded') === 'true';
    fabBtn.setAttribute('aria-expanded', String(!open));
    fabMenu.hidden = open;
    fab.classList.toggle('open', !open);
  });
})();
