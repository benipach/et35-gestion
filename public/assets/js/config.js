/* =========================================================================
   DATOS DEL COLEGIO — editá acá y se actualiza en todo el sitio
   (header, footer, botón flotante y página de contacto).
   Lo que dice "[Completar ...]" no figura en ninguna fuente pública:
   hay que confirmarlo con dirección.
   ========================================================================= */
window.ET35 = {
  nombreCorto: 'E.T. N° 35 D.E. 18',
  nombre: 'Escuela Técnica N° 35 D.E. 18 “Ingeniero Eduardo Latzina”',
  lema: 'Formando técnicos desde 1951',

  direccion: 'Av. Lope de Vega 2150 / Baigorria 5360',
  barrio: 'Monte Castro, Ciudad Autónoma de Buenos Aires',
  // Teléfonos: el sitio actual publica "Tel/Fax: 4567-5838/1441"
  telefonos: [
    { texto: '4567-5838', link: 'tel:+541145675838' },
    { texto: '4567-1441', link: 'tel:+541145671441' }
  ],
  email: 'det_35_de18@bue.edu.ar',

  // Dejá en '' lo que no exista: el botón flotante y el footer lo ocultan solos.
  // Formato WhatsApp: código de país + área sin 0 + número sin 15. Ej: '5491112345678'
  whatsapp: '',
  instagram: 'https://www.instagram.com/et.35.ing.eduardo.latzina/',
  facebookEgresados: 'https://www.facebook.com/EgresadosET35/',
  youtubeVideo: 'S4B7r3kew-4', // video institucional que usa el sitio actual

  horarioSecretaria: '[Completar - confirmar con dirección]',

  // Menú principal (también arma el footer)
  menu: [
    { texto: 'El Colegio', url: 'colegio.html', id: 'colegio' },
    { texto: 'Oferta Educativa', url: 'oferta.html', id: 'oferta' },
    { texto: 'Inscripción', url: 'inscripcion.html', id: 'inscripcion' },
    { texto: 'Novedades', url: 'novedades.html', id: 'novedades' },
    { texto: 'Comunidad', url: 'comunidad.html', id: 'comunidad' },
    { texto: 'Suyai', url: 'suyai.html', id: 'suyai' },
    { texto: 'Contacto', url: 'contacto.html', id: 'contacto' }
  ]
};
