import { RSS_FEEDS } from "./newsRssSources";

export type OsintSourceLevel = "NACIONAL" | "REGIONAL" | "FEDERAL" | "ESTATAL" | "DATOS_ABIERTOS";
export type OsintSourceType = "RSS" | "SCRAPING" | "API";

export interface OsintSource {
  id: string;
  name: string;
  url: string;
  type: OsintSourceType;
  level: OsintSourceLevel;
  region?: string;
  searchFeed?: "WORDPRESS";
  enabled?: boolean;
  unavailableReason?: string;
}

export const OSINT_SOURCES: OsintSource[] = [
  // ==========================================
  // NIVEL 1: NOTICIAS EN TIEMPO REAL (NATIVAS RSS)
  // ==========================================
  // Aguascalientes (Foco Principal)
  { id: "rss_ags_bi", name: "BI Noticias", url: "https://binoticias.com/rss.xml", type: "RSS", level: "REGIONAL", region: "Aguascalientes", enabled:false, unavailableReason:'RSS_PUBLISHER_FEED_UNAVAILABLE' },
  { id: "rss_ags_sol", name: "El Sol del Centro", url: "https://www.elsoldelcentro.com.mx/rss", type: "RSS", level: "REGIONAL", region: "Aguascalientes" },
  { searchFeed: "WORDPRESS", id: "rss_ags_lja", name: "LJA.MX", url: "https://www.lja.mx/feed/", type: "RSS", level: "REGIONAL", region: "Aguascalientes" },
  { id: "rss_ags_newsweek", name: "Newsweek Aguascalientes", url: "https://newsweekespanol.com/aguascalientes/feed/", type: "RSS", level: "REGIONAL", region: "Aguascalientes", enabled:false, unavailableReason:'RSS_PUBLISHER_DOMAIN_CHANGED' },
  { searchFeed: "WORDPRESS", id: "rss_ags_hidro", name: "Hidrocálido Digital", url: "https://www.hidrocalidodigital.com/feed", type: "RSS", level: "REGIONAL", region: "Aguascalientes" },
  
  // Nacionales
  { id: "rss_nac_aristegui", name: "Aristegui Noticias", url: "https://editorial.aristeguinoticias.com/feed/", type: "RSS", level: "NACIONAL" },
  { id: "rss_nac_sinembargo", name: "SinEmbargo", url: "https://www.sinembargo.mx/feed/", type: "RSS", level: "NACIONAL" },
  { id: "rss_nac_proceso", name: "Proceso", url: "https://www.proceso.com.mx/feed/", type: "RSS", level: "NACIONAL" },
  { id: "rss_nac_heraldo", name: "El Heraldo de México", url: "https://heraldodemexico.com.mx/rss/feed.html?r=4", type: "RSS", level: "NACIONAL" },
  { id: "rss_nac_24hrs", name: "24 Horas", url: "https://24-horas.mx/feed", type: "RSS", level: "NACIONAL" },
  { id: "rss_nac_excelsior", name: "Excélsior", url: "https://www.excelsior.com.mx/rss", type: "RSS", level: "NACIONAL" },

  // ==========================================
  // NIVEL 2: GUBERNAMENTAL (REQUERIRÁ SCRAPING FUTURO)
  // ==========================================
  // Aguascalientes
  { id: "gov_ags_estado", name: "Gobierno del Estado AGS", url: "https://www.aguascalientes.gob.mx", type: "SCRAPING", level: "ESTATAL", region: "Aguascalientes" },
  { id: "gov_ags_fiscalia", name: "Fiscalía General AGS", url: "https://www.fiscalia-aguascalientes.gob.mx", type: "SCRAPING", level: "ESTATAL", region: "Aguascalientes" },
  { id: "gov_ags_ssp", name: "SSP Estatal AGS", url: "https://www.sspags.gob.mx", type: "SCRAPING", level: "ESTATAL", region: "Aguascalientes" },
  
  // Zacatecas
  { id: "gov_zac_fiscalia", name: "Fiscalía General ZAC", url: "https://fgjez.gob.mx", type: "SCRAPING", level: "ESTATAL", region: "Zacatecas" },
  { id: "gov_zac_ssp", name: "SSP ZAC", url: "https://ssp.zacatecas.gob.mx", type: "SCRAPING", level: "ESTATAL", region: "Zacatecas" },

  // Jalisco
  { id: "gov_jal_fiscalia", name: "Fiscalía del Estado JAL", url: "https://fiscalia.jalisco.gob.mx", type: "SCRAPING", level: "ESTATAL", region: "Jalisco" },
  { id: "gov_jal_ssp", name: "Secretaría de Seguridad JAL", url: "https://ss.jalisco.gob.mx", type: "SCRAPING", level: "ESTATAL", region: "Jalisco" },

  // Guanajuato
  { id: "gov_gto_fiscalia", name: "Fiscalía General GTO", url: "https://fgeguanajuato.gob.mx", type: "SCRAPING", level: "ESTATAL", region: "Guanajuato" },
  { id: "gov_gto_ssp", name: "SSP y Paz GTO", url: "https://seguridad.guanajuato.gob.mx", type: "SCRAPING", level: "ESTATAL", region: "Guanajuato" },

  // San Luis Potosí & Querétaro
  { id: "gov_slp_fiscalia", name: "Fiscalía General SLP", url: "https://fgeslp.gob.mx", type: "SCRAPING", level: "ESTATAL", region: "San Luis Potosí" },
  { id: "gov_qro_fiscalia", name: "Fiscalía General QRO", url: "https://fgeqro.gob.mx", type: "SCRAPING", level: "ESTATAL", region: "Querétaro" },

  // Federales
  { id: "gov_fed_fgr", name: "Fiscalía General de la República", url: "https://www.fgr.org.mx", type: "SCRAPING", level: "FEDERAL" },
  { id: "gov_fed_sspc", name: "SSPC México", url: "https://www.gob.mx/sspc", type: "SCRAPING", level: "FEDERAL" },
  { id: "gov_fed_gn", name: "Guardia Nacional", url: "https://www.gob.mx/gn", type: "SCRAPING", level: "FEDERAL" },
  { id: "gov_fed_sesnsp", name: "SESNSP", url: "https://www.gob.mx/sesnsp", type: "SCRAPING", level: "FEDERAL" },
  
  // ==========================================
  // NIVEL 3: BASES DE DATOS ABIERTOS (APIs)
  // ==========================================
  { id: "api_fed_inegi", name: "INEGI API", url: "https://www.inegi.org.mx/servicios/api_indicadores.html", type: "API", level: "DATOS_ABIERTOS" },
  { id: "api_fed_denue", name: "DENUE", url: "https://www.inegi.org.mx/app/mapa/denue/", type: "API", level: "DATOS_ABIERTOS" },
  { id: "api_fed_datamx", name: "Data México", url: "https://www.economia.gob.mx/datamexico", type: "API", level: "DATOS_ABIERTOS" },
  { id: "api_fed_datosgob", name: "Datos Abiertos de México", url: "https://datos.gob.mx", type: "API", level: "DATOS_ABIERTOS" },

  // ==========================================
  // NIVEL 4: REDES SOCIALES Y FOROS (REDDIT)
  // ==========================================
  { id: "rss_reddit_mexico", name: "Reddit r/mexico", url: "https://www.reddit.com/r/mexico/new/.rss", type: "RSS", level: "NACIONAL" },
  { id: "rss_reddit_mexicocity", name: "Reddit r/MexicoCity", url: "https://www.reddit.com/r/MexicoCity/new/.rss", type: "RSS", level: "REGIONAL", region: "Ciudad de México" },
  { id: "rss_reddit_ags", name: "Reddit r/Aguascalientes", url: "https://www.reddit.com/r/Aguascalientes/new/.rss", type: "RSS", level: "REGIONAL", region: "Aguascalientes" },
  { id: "rss_reddit_noticiasmexico", name: "Reddit r/NoticiasMexico", url: "https://www.reddit.com/r/NoticiasMexico/new/.rss", type: "RSS", level: "NACIONAL" },
  { id: "api_reddit_mexico", name: "Reddit r/mexico JSON", url: "https://www.reddit.com/r/mexico/new.json", type: "API", level: "NACIONAL" },
  { id: "api_reddit_ags", name: "Reddit r/Aguascalientes JSON", url: "https://www.reddit.com/r/Aguascalientes/new.json", type: "API", level: "REGIONAL", region: "Aguascalientes" },
  { id: "api_reddit_search_ags", name: "Reddit Search Aguascalientes", url: "https://www.reddit.com/search.json?q=Aguascalientes", type: "API", level: "REGIONAL", region: "Aguascalientes" }
];

// Compartir el listado de prensa con el barrido CIFA y la ruta OSINT regional.
// Mantener la URL explícita del catálogo existente cuando el medio ya está registrado.
const sourceIdentity = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
for (const feed of RSS_FEEDS) {
  const identity = sourceIdentity(feed.nombre);
  if (OSINT_SOURCES.some(source => source.type === "RSS" &&
    (sourceIdentity(source.name) === identity || source.url.replace(/\/$/, "") === feed.url.replace(/\/$/, "")))) continue;
  OSINT_SOURCES.push({
    id: `rss_press_${identity}`,
    name: feed.nombre,
    url: feed.url,
    ...('enabled' in feed ? {enabled:feed.enabled,unavailableReason:feed.unavailableReason} : {}),
    ...(["elheraldodeags","pagina24"].includes(identity)?{searchFeed:"WORDPRESS" as const}:{}),
    type: "RSS",
    level: feed.region ? "REGIONAL" : "NACIONAL",
    ...(feed.region ? { region: feed.region } : {}),
  });
}

/**
 * Filtra las fuentes según el estado o el nivel táctico requerido.
 */
export function getOsintSources(criteria: { level?: OsintSourceLevel, type?: OsintSourceType, region?: string }): OsintSource[] {
  return OSINT_SOURCES.filter(source => {
    let matches = true;
    if (criteria.level && source.level !== criteria.level) matches = false;
    if (criteria.type && source.type !== criteria.type) matches = false;
    if (criteria.region && source.region !== criteria.region) matches = false;
    return matches;
  });
}

/**
 * Obtiene exclusivamente los feeds RSS de la región para el barrido automatizado.
 */
export function getRegionalRSSFeeds(region: string = "Aguascalientes"): OsintSource[] {
  const normalized=(value:string)=>' '+value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()+' ';
  const requested=normalized(region);
  return OSINT_SOURCES.filter(s => s.type === "RSS" && (s.level === "NACIONAL" || Boolean(s.region&&requested.includes(normalized(s.region)))));
}
