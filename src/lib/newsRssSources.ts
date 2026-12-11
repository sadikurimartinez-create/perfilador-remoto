// Catálogo compartido de fuentes; registrar una URL no certifica su disponibilidad.
// Canales RSS hiperlocales y nacionales de nota roja
export const RSS_FEEDS = [
  // Nacionales y Aguascalientes (Existentes)
  { nombre: "El Heraldo de Ags", url: "https://www.heraldo.mx/feed/", region: "Aguascalientes" },
  { nombre: "El Sol del Centro", url: "https://www.elsoldelcentro.com.mx/rss", region: "Aguascalientes" },
  { nombre: "BI Noticias", url: "https://www.binoticias.com/feed/", region: "Aguascalientes", enabled:false, unavailableReason:'RSS_PUBLISHER_FEED_UNAVAILABLE' },
  { nombre: "Milenio Policía", url: "https://www.milenio.com/rss/policia", region: null, enabled:false, unavailableReason:'RSS_PUBLISHER_FEED_UNAVAILABLE' },
  // Aguascalientes (Nuevos)
  { nombre: "Hidrocálido Digital", url: "https://www.hidrocalidodigital.com/feed/", region: "Aguascalientes" },
  { nombre: "Página 24", url: "https://pagina24.com.mx/feed/", region: "Aguascalientes" },
  { nombre: "LJA.mx", url: "https://www.lja.mx/feed/", region: "Aguascalientes" },
  // Zacatecas
  { nombre: "El Sol de Zacatecas", url: "https://www.elsoldezacatecas.com.mx/rss", region: "Zacatecas" },
  { nombre: "NTR Zacatecas", url: "https://ntrzacatecas.com/feed/", region: "Zacatecas" },
  { nombre: "Página 24 Zacatecas", url: "https://pagina24zacatecas.com.mx/feed/", region: "Zacatecas" },
  { nombre: "Imagen Zacatecas", url: "https://imagenzac.com.mx/feed/", region: "Zacatecas" },
  { nombre: "La Jornada Zacatecas", url: "https://ljz.mx/feed/", region: "Zacatecas" },
  // Jalisco
  { nombre: "El Informador", url: "https://www.informador.mx/rss/ultimas-noticias.xml", region: "Jalisco" },
  { nombre: "El Occidental", url: "https://www.eloccidental.com.mx/rss", region: "Jalisco" },
  { nombre: "Notisistema", url: "https://www.notisistema.com/noticias/feed/", region: "Jalisco" },
  { nombre: "Tráfico ZMG", url: "https://traficozmg.com/feed/", region: "Jalisco" },
  { nombre: "UDG TV", url: "https://udgtv.com/feed/", region: "Jalisco" },
  { nombre: "Líder Informativo", url: "https://lider919.com/feed/", region: "Jalisco" },
  // San Luis Potosí
  { nombre: "El Sol de San Luis", url: "https://www.elsoldesanluis.com.mx/rss", region: "San Luis Potosí" },
  { nombre: "Plano Informativo", url: "https://planoinformativo.com/feed/", region: "San Luis Potosí" },
  { nombre: "Pulso Diario de San Luis", url: "https://pulsoslp.com.mx/feedgooglenews/seguridad", region: "San Luis Potosí" },
  { nombre: "Astrolabio Diario Digital", url: "https://www.astrolabio.com.mx/feed/", region: "San Luis Potosí" },
  { nombre: "La Orquesta", url: "https://laorquesta.mx/feed/", region: "San Luis Potosí" },
  // Guanajuato
  { nombre: "Periódico AM (León)", url: "https://www.am.com.mx/feed/", region: "Guanajuato" },
  { nombre: "El Sol de León", url: "https://www.elsoldeleon.com.mx/rss", region: "Guanajuato" },
  { nombre: "El Sol de Irapuato", url: "https://www.elsoldeirapuato.com.mx/rss", region: "Guanajuato" },
  { nombre: "Periódico Correo", url: "https://periodicocorreo.com.mx/rss/feed.xml", region: "Guanajuato" },
  { nombre: "Zona Franca", url: "https://zonafranca.mx/feed/", region: "Guanajuato" },
  // Querétaro
  { nombre: "Diario de Querétaro", url: "https://www.diariodequeretaro.com.mx/rss", region: "Querétaro" },
  { nombre: "Códice Informativo", url: "https://codiceinformativo.com/feed/", region: "Querétaro" },
  { nombre: "Plaza de Armas QRO", url: "https://plazadearmas.com.mx/feed/", region: "Querétaro" },
  // Foros y Redes Sociales (Reddit)
  { nombre: "Reddit México", url: "https://www.reddit.com/r/mexico/new/.rss", region: null },
  { nombre: "Reddit CDMX", url: "https://www.reddit.com/r/MexicoCity/new/.rss", region: "Ciudad de México" },
  { nombre: "Reddit Aguascalientes", url: "https://www.reddit.com/r/Aguascalientes/new/.rss", region: "Aguascalientes" },
  { nombre: "Reddit NoticiasMéxico", url: "https://www.reddit.com/r/NoticiasMexico/new/.rss", region: null }
];
