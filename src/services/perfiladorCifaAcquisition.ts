import "server-only";
import {getPlacesApiKey} from "@/lib/googlePlaces";
import type {PlacesStudyCriteria} from '@/lib/placesReviewAnalysis';
import {searchGdeltNgrams,searchGdeltGkg} from '@/lib/gdeltNativeFeeds';
import {perfiladorAnalysisArea} from '@/utils/perfiladorAnalysisArea';
import {validCifaSearchWindow,cifaEffectiveCoverage,type CifaSearchWindow} from '@/utils/cifaSearchScope';

import { searchSerpAPI, searchYouTubeOSINT } from "@/utils/osintProviders";
import {
  analyzeStreetViewWithGemini,
  buscarEnWebOSINT,
  searchReddit,
  searchTelegram,
  searchX,
} from "@/utils/socialProviders";
import { getOverpassSourceReference, searchGooglePlaces, searchOverpass } from "@/utils/urbanProviders";
import { DriveIngestionEngine } from "../modules/drive-ingestion/drive-ingestion.engine";


import { getRegionalRSSFeeds } from "@/lib/osintSources";
import {acquireRss} from "@/lib/rssAcquisition";
import {buildCifaRssScope} from '@/lib/cifaRssScope';
import { getDenueData } from "@/lib/osintActions";
import { resolveCanonicalAcquisitionGeography } from "@/utils/canonicalProjectGeography";
import { getSourceRoutes } from "@/lib/providers/sourceRegistry";
import {
  getProviderCollectionMetadata,
  getProviderCollectionStatus,
  searchBluesky,
  searchFediverse,
  searchGdeltContext,
  searchGdeltDocuments,
  searchGdeltGeo,
  searchNewsApi,
  searchOfficialCeipolSources,
} from "@/utils/cifaExpandedProviders";
import { deduplicateCifaRecords } from "@/utils/cifaMultisourceDeduplication";
import {
  executeCifaBatch,
  executeCifaSource,
  summarizeCifaSourceCoverage,
  type CifaSourceDefinition,
  type CifaSourceEnvelope,
} from "@/utils/cifaAcquisition";
import {
  ExternalProviderError,
  classifyExternalFailure,
  classifyHttpFailure,
  type ExternalFailureReason,
} from "@/utils/externalProviderError";

function envConfigured(...values: Array<string | undefined>): boolean {
  return values.some((value) => Boolean(value?.trim()));
}

async function fetchRegionalRss(location: string, query: string): Promise<any[]> {
  let scope:ReturnType<typeof buildCifaRssScope>;
  try{
    if(query.length>500)throw Error('RSS_QUERY_TOO_LONG');
    scope=buildCifaRssScope(location,query);
  }catch(error){throw new ExternalProviderError({reason:'INVALID_REQUEST',technicalCode:error instanceof Error&&/^RSS_[A-Z_]+$/.test(error.message)?error.message:'RSS_QUERY_INVALID'});}
  const feeds = getRegionalRSSFeeds(location);
  const result = await acquireRss(feeds.map(feed=>({...feed,kind:feed.id.startsWith('rss_reddit')?'FORUM' as const:'PRESS' as const})), {maxAgeDays:30,locationTerms:scope.locationTerms,matchesQuery:scope.matchesQuery});
  return Object.assign(result.articles.map(article=>({...article,query})), {rssAcquisition:{...result,lexicalQuery:scope.query,locationName:location}});
}
function hasCoordinates(lat: number | null, lng: number | null): boolean {
  return lat !== null && lng !== null;
}

function observedData(envelope: CifaSourceEnvelope | undefined): unknown {
  if (!envelope || envelope.acquisitionMode !== "OBSERVED") return [];
  if (envelope.acquisitionStatus !== "ACQUIRED" && envelope.acquisitionStatus !== "PARTIAL") return [];
  return envelope.data;
}

function observedItems(envelope: CifaSourceEnvelope | undefined): any[] {
  const data = observedData(envelope);
  return Array.isArray(data) ? data : [];
}

function countGeoreferenced(data: unknown): number {
  const values = Array.isArray(data) ? data : data ? [data] : [];
  return values.filter((item: any) => {
    const coordinates = item?.geometry?.coordinates ?? item?.location?.coordinates;
    const placesLocation = item?.geometry?.location;
    const center = item?.center;
    return (Array.isArray(coordinates) && coordinates.length >= 2) ||
      (Number.isFinite(Number(item?.lat)) && Number.isFinite(Number(item?.lng))) ||
      (Number.isFinite(Number(item?.lat)) && Number.isFinite(Number(item?.lon))) ||
      (Number.isFinite(Number(item?.latitude)) && Number.isFinite(Number(item?.longitude))) ||
      (Number.isFinite(Number(placesLocation?.lat)) && Number.isFinite(Number(placesLocation?.lng))) ||
      (Number.isFinite(Number(center?.lat)) && Number.isFinite(Number(center?.lon ?? center?.lng)));
  }).length;
}

export async function acquireCifaSources(project: any, selectedSources: string[], customQuery?: string,options?:{rssLocation?:string;searchWindow?:CifaSearchWindow;placesStudyCriteria?:PlacesStudyCriteria|null;checkpoint?:()=>Promise<void>}) {
  // Automated fresh Street View acquisition stays suspended in every Perfilador entry point.
  selectedSources=selectedSources.filter(source=>source!=='street_view');
  const startedAt = Date.now();
  const searchWindow=validCifaSearchWindow(options?.searchWindow),asOf=new Date(startedAt).toISOString();
  const newsWindow=cifaEffectiveCoverage('news_api',asOf,searchWindow).effectiveWindow!;
  const rssLocation=[options?.rssLocation,project?.osintRssLocationName,project?.locationName].find(value=>typeof value==='string'&&value.trim())?.trim();
  const location = rssLocation || "";
  const geographyContext = resolveCanonicalAcquisitionGeography(project ?? {});
  const lat = geographyContext?.queryPoint.lat ?? null;
  const lng = geographyContext?.queryPoint.lng ?? null;
  const coordinatesReady = hasCoordinates(lat, lng);
  const placesArea=perfiladorAnalysisArea(project);
  const query = customQuery?.trim();if(!query||query.length>180)throw Error("CIFA_PREPARED_QUERY_REQUIRED");
  const definitions: CifaSourceDefinition[] = [];
  const registeredRoutes = getSourceRoutes();
  const registeredRoute = (routeId: string) => {
    const route = registeredRoutes.find((candidate) => candidate.routeId === routeId);
    if (!route) throw new Error(`Missing governed source route: ${routeId}`);
    return route;
  };
  const add = (selectedKey: string, definition: CifaSourceDefinition) => {
    if (selectedSources.includes(selectedKey)) definitions.push(definition);
  };

  add("osint_territorial", {
    sourceKey: "osint_territorial",
    sourceId: "osint-territorial-group",
    providerId: "NO_PROVIDER",
    providerName: "OSINT Territorial (agrupador)",
    sourceType: "ORCHESTRATION_GROUP",
    classification: "OBSERVED_REAL",
    acquisitionMode: "OBSERVED",
    semanticRole: "OBSERVATION",
    applicable: false,
    sourceReference: "src/services/perfiladorCifaAcquisition.ts:acquireCifaSources",
    readiness: () => ({ ready: false, status: "UNAVAILABLE", code: "NOT_APPLICABLE_AGGREGATOR", message: "OSINT Territorial es un agrupador y no produce evidencia autónoma." }),
    execute: async () => [],
  });

  add("rss_regional", {
    sourceKey: "rss_regional",
    sourceId: "regional-rss-feeds",
    providerId: "REGIONAL_RSS",
    providerName: "Fuentes RSS regionales registradas",
    sourceType: "RSS",
    classification: "OBSERVED_REAL",
    acquisitionMode: "OBSERVED",
    semanticRole: "SOURCE_FACT",
    sourceReference: "src/lib/osintSources.ts:getRegionalRSSFeeds",
    rawSourceReference: "rss:regional:http",
    readiness:()=>rssLocation?{ready:true}:{ready:false,status:'UNAVAILABLE',code:'RSS_EXPLICIT_LOCATION_REQUIRED',message:'RSS requiere una ubicación explícita del expediente.'},
    execute: () => fetchRegionalRss(rssLocation as string, query),
    providerMetadata: (data:any) => data.rssAcquisition,
    resolveStatus: (data:any) => data.rssAcquisition.status === "FAILED" ? "FAILED" : data.rssAcquisition.status === "PARTIAL" ? "PARTIAL" : data.length ? "ACQUIRED" : "NO_DATA",
    failureCode: "RSS_REQUEST_FAILED",
    failureMessage: "Ningún feed RSS respondió correctamente.",
  });

  const newsApiRoute = registeredRoute("newsapi.everything");
  add("news_api", {
    sourceKey: "news_api",
    sourceId: newsApiRoute.routeId,
    providerId: newsApiRoute.providerId,
    providerName: newsApiRoute.providerName,
    sourceType: newsApiRoute.sourceType,
    classification: "OBSERVED_REAL",
    acquisitionMode: "OBSERVED",
    semanticRole: "SOURCE_FACT",
    sourceReference: "src/utils/cifaExpandedProviders.ts:searchNewsApi",
    sourceUrl: "https://newsapi.org/v2/everything",
    rawSourceReference: "newsapi:v2:everything",
    readiness: () => ({
      ready: envConfigured(process.env.NEWS_API_TOKEN),
      code: "SOURCE_NOT_CONFIGURED",
      message: "NewsAPI requiere NEWS_API_TOKEN server-side.",
    }),
    execute: () => searchNewsApi(query, process.env.NEWS_API_TOKEN as string,{from:newsWindow.from,to:newsWindow.to}),
    providerMetadata: getProviderCollectionMetadata,
    failureCode: "NEWS_API_REQUEST_FAILED",
  });

  const gdeltDocRoute = registeredRoute("gdelt.doc.v2");
  for(const [key,routeId,execute]of [['gdelt_ngrams','gdelt.ngrams.native',searchGdeltNgrams],['gdelt_gkg','gdelt.gkg.v21',searchGdeltGkg]] as const){
    const route=registeredRoute(routeId);
    add(key,{sourceKey:key,sourceId:route.routeId,providerId:route.providerId,providerName:route.providerName,sourceType:route.sourceType,classification:'OBSERVED_REAL',acquisitionMode:'OBSERVED',semanticRole:'SOURCE_FACT',sourceReference:'src/lib/gdeltNativeFeeds.ts',sourceUrl:'https://data.gdeltproject.org/',rawSourceReference:route.routeId,readiness:()=>({ready:Boolean(rssLocation),configured:true,status:'UNAVAILABLE',code:'GDELT_EXPLICIT_LOCATION_REQUIRED',message:'Confirma la ubicación textual del expediente para el barrido GDELT.'}),geographyContext:geographyContext??undefined,execute:()=>execute(query,{location:rssLocation!}),resolveStatus:getProviderCollectionStatus,providerMetadata:getProviderCollectionMetadata,failureCode:'GDELT_NATIVE_FEED_FAILED'});
  }
  add("gdelt_doc", {
    sourceKey: "gdelt_doc",
    sourceId: gdeltDocRoute.routeId,
    providerId: gdeltDocRoute.providerId,
    providerName: gdeltDocRoute.providerName,
    sourceType: gdeltDocRoute.sourceType,
    classification: "OBSERVED_REAL",
    acquisitionMode: "OBSERVED",
    semanticRole: "SOURCE_FACT",
    sourceReference: "src/utils/cifaExpandedProviders.ts:searchGdeltDocuments",
    sourceUrl: "https://api.gdeltproject.org/api/v2/doc/doc",
    rawSourceReference: "gdelt:doc:2.0:ArtList",
    execute: () => searchGdeltDocuments(query),
    providerMetadata: getProviderCollectionMetadata,
    failureCode: "GDELT_DOC_REQUEST_FAILED",
  });

  const gdeltContextRoute = registeredRoute("gdelt.context.v2");
  add("gdelt_context", {
    sourceKey: "gdelt_context",
    sourceId: gdeltContextRoute.routeId,
    providerId: gdeltContextRoute.providerId,
    providerName: gdeltContextRoute.providerName,
    sourceType: gdeltContextRoute.sourceType,
    classification: "OBSERVED_REAL",
    acquisitionMode: "OBSERVED",
    semanticRole: "SOURCE_FACT",
    sourceReference: "src/utils/cifaExpandedProviders.ts:searchGdeltContext",
    sourceUrl: "https://api.gdeltproject.org/api/v2/context/context",
    rawSourceReference: "gdelt:context:2.0:ArtList",
    execute: () => searchGdeltContext(query),
    providerMetadata: getProviderCollectionMetadata,
    failureCode: "GDELT_CONTEXT_REQUEST_FAILED",
  });

  const gdeltGeoRoute = registeredRoute("gdelt.geo.v2");
  add("gdelt_geo", {
    sourceKey: "gdelt_geo",
    sourceId: gdeltGeoRoute.routeId,
    providerId: gdeltGeoRoute.providerId,
    providerName: gdeltGeoRoute.providerName,
    sourceType: gdeltGeoRoute.sourceType,
    classification: "OBSERVED_REAL",
    acquisitionMode: "OBSERVED",
    semanticRole: "SOURCE_FACT",
    sourceReference: "src/utils/cifaExpandedProviders.ts:searchGdeltGeo",
    sourceUrl: "https://api.gdeltproject.org/api/v2/geo/geo",
    rawSourceReference: "gdelt:geo:2.0:GeoJSON",
    execute: () => searchGdeltGeo(query),
    providerMetadata: getProviderCollectionMetadata,
    failureCode: "GDELT_GEO_REQUEST_FAILED",
  });

  const blueskyRoute = registeredRoute("bluesky.search-posts");
  add("bluesky", {
    sourceKey: "bluesky",
    sourceId: blueskyRoute.routeId,
    providerId: blueskyRoute.providerId,
    providerName: blueskyRoute.providerName,
    sourceType: blueskyRoute.sourceType,
    classification: "OBSERVED_REAL",
    acquisitionMode: "OBSERVED",
    semanticRole: "SOURCE_FACT",
    sourceReference: "src/utils/cifaExpandedProviders.ts:searchBluesky",
    sourceUrl: "https://api.bsky.app/xrpc/app.bsky.feed.searchPosts",
    rawSourceReference: "atproto:app.bsky.feed.searchPosts",
    execute: () => searchBluesky(query),
    resolveStatus: getProviderCollectionStatus,
    providerMetadata: getProviderCollectionMetadata,
    failureCode: "BLUESKY_REQUEST_FAILED",
  });

  const fediverseRoute = registeredRoute("fediverse.governed-instances");
  add("fediverse", {
    sourceKey: "fediverse",
    sourceId: fediverseRoute.routeId,
    providerId: fediverseRoute.providerId,
    providerName: fediverseRoute.providerName,
    sourceType: fediverseRoute.sourceType,
    classification: "OBSERVED_REAL",
    acquisitionMode: "OBSERVED",
    semanticRole: "SOURCE_FACT",
    sourceReference: "src/utils/cifaExpandedProviders.ts:searchFediverse",
    sourceUrl: "https://docs.joinmastodon.org/methods/search/",
    rawSourceReference: "mastodon:governed-instances:api-v2-search",
    execute: () => searchFediverse(query),
    resolveStatus: getProviderCollectionStatus,
    providerMetadata: getProviderCollectionMetadata,
    failureCode: "FEDIVERSE_REQUEST_FAILED",
  });

  const officialRoute = registeredRoute("ceipol.official-sources");
  add("official_ceipol", {
    sourceKey: "official_ceipol",
    sourceId: officialRoute.routeId,
    providerId: officialRoute.providerId,
    providerName: officialRoute.providerName,
    sourceType: officialRoute.sourceType,
    classification: "OBSERVED_REAL",
    acquisitionMode: "OBSERVED",
    semanticRole: "SOURCE_FACT",
    sourceReference: "src/utils/cifaOfficialSourceRegistry.ts:CIFA_OFFICIAL_SOURCE_REGISTRY",
    rawSourceReference: "ceipol:official-source-registry",
    execute: () => searchOfficialCeipolSources(query),
    resolveStatus: getProviderCollectionStatus,
    providerMetadata: getProviderCollectionMetadata,
    failureCode: "OFFICIAL_SOURCES_REQUEST_FAILED",
  });

  add("google_dorks", {
    sourceKey: "google_dorks",
    sourceId: "serpapi-google-search",
    providerId: "SERPAPI",
    providerName: "SerpAPI Google Search",
    sourceType: "WEB_SEARCH",
    classification: "OBSERVED_REAL",
    acquisitionMode: "OBSERVED",
    semanticRole: "SOURCE_FACT",
    sourceReference: "src/utils/osintProviders.ts:searchSerpAPI",
    sourceUrl: "https://serpapi.com/search.json",
    rawSourceReference: "serpapi:google:organic_results",
    readiness: () => ({ ready: envConfigured(process.env.PGP_SERPAPI_API_KEY) }),
    execute: () => searchSerpAPI(query,{location,window:searchWindow}),
    failureCode: "SERPAPI_REQUEST_FAILED",
  });

  add("telegram", {
    sourceKey: "telegram",
    sourceId: "telegram-bot-updates",
    providerId: "TELEGRAM_BOT_API",
    providerName: "Telegram Bot API (updates recibidos)",
    sourceType: "TELEGRAM_BOT_UPDATES",
    classification: "OBSERVED_REAL",
    acquisitionMode: "OBSERVED",
    semanticRole: "SOURCE_FACT",
    sourceReference: "src/utils/socialProviders.ts:searchTelegram",
    sourceUrl: "https://api.telegram.org/",
    rawSourceReference: "telegram:getUpdates:configured-chats-only",
    readiness: () => ({
      ready: envConfigured(process.env.PGP_TELEGRAM_BOT_TOKEN, process.env.TELEGRAM_BOT_TOKEN),
      code: "SOURCE_NOT_CONFIGURED",
      message: "Telegram requiere un token de bot y sólo analiza updates entregados a ese bot.",
    }),
    execute: () => searchTelegram(query),
    providerMetadata:(data:any)=>data.acquisition,
    resolveStatus:(data:any)=>data.acquisition?.status==='PARTIAL'?'PARTIAL':data.acquisition?.status==='NOT_CONFIGURED'||data.acquisition?.status==='DISABLED'?'NOT_CONFIGURED':data.length?'ACQUIRED':'NO_DATA',
    failureCode: "TELEGRAM_REQUEST_FAILED",
  });

  add("x_twitter", {
    sourceKey: "x_twitter",
    sourceId: "x-recent-search",
    providerId: "X_API_V2",
    providerName: "X API v2",
    sourceType: "X_DIRECT_OBSERVATION",
    classification: "OBSERVED_REAL",
    acquisitionMode: "OBSERVED",
    semanticRole: "SOURCE_FACT",
    sourceReference: "src/utils/socialProviders.ts:searchX",
    sourceUrl: "https://api.x.com/2/tweets/search/recent",
    rawSourceReference: "x:v2:recent-search",
    readiness: () => ({ ready: process.env.ENABLE_X!=='false' && envConfigured(process.env.PGP_X_BEARER_TOKEN, process.env.X_BEARER_TOKEN, process.env.TWITTER_BEARER_TOKEN) }),
    execute: () => searchX(query),
    providerMetadata: (data:any) => data.acquisition,
    resolveStatus: (data:any) => data.acquisition?.status==='PARTIAL'?'PARTIAL':data.acquisition?.status==='NOT_CONFIGURED'||data.acquisition?.status==='DISABLED'?'NOT_CONFIGURED':data.length?'ACQUIRED':'NO_DATA',
    failureCode: "X_REQUEST_FAILED",
  });

  add("reddit", {
    sourceKey: "reddit",
    sourceId: "reddit-public-search",
    providerId: "REDDIT_DATA_API",
    providerName: "Reddit Data API OAuth",
    sourceType: "REDDIT_DIRECT_OBSERVATION",
    classification: "OBSERVED_REAL",
    acquisitionMode: "OBSERVED",
    semanticRole: "SOURCE_FACT",
    sourceReference: "src/utils/socialProviders.ts:searchReddit",
    sourceUrl: "https://oauth.reddit.com/search",
    rawSourceReference: "reddit:oauth:search",
    readiness: () => ({ ready: envConfigured(process.env.PGP_REDDIT_BEARER_TOKEN, process.env.REDDIT_BEARER_TOKEN) }),
    execute: () => searchReddit(query),
    failureCode: "REDDIT_REQUEST_FAILED",
  });

  add("youtube", {
    sourceKey: "youtube",
    sourceId: "youtube-data-search",
    providerId: "YOUTUBE_DATA_API_V3",
    providerName: "YouTube Data API v3",
    sourceType: "VIDEO_SEARCH",
    classification: "OBSERVED_REAL",
    acquisitionMode: "OBSERVED",
    semanticRole: "SOURCE_FACT",
    sourceReference: "src/utils/osintProviders.ts:searchYouTubeOSINT",
    sourceUrl: "https://www.googleapis.com/youtube/v3/search",
    rawSourceReference: "youtube:v3:search",
    readiness: () => ({ ready: envConfigured(process.env.YOUTUBE_API_KEY, process.env.YPU_TUBE_API_KEY) }),
    execute: () => searchYouTubeOSINT(query,searchWindow),
    failureCode: "YOUTUBE_REQUEST_FAILED",
  });

  add("drive_intelligence", {
    sourceKey: "drive_intelligence",
    sourceId: "drive-ingested-intelligence",
    providerId: "CEIPOL_DRIVE_INGESTION",
    providerName: "Google Drive institucional indexado",
    sourceType: "INTERNAL_DOCUMENT_AI_EXTRACTION",
    classification: "AI_DERIVED",
    acquisitionMode: "AI_GENERATED",
    semanticRole: "SYNTHESIS",
    sourceReference: "src/modules/drive-ingestion/drive-ingestion.engine.ts:getIngestedIntelligence",
    rawSourceReference: "postgres:drive_ingested_intelligence",
    readiness: () => ({ ready: envConfigured(process.env.DATABASE_URL) }),
    execute: async () => {
      const intelligence = await DriveIngestionEngine.getIngestedIntelligence();
      const target = location.toLowerCase();
      return intelligence.filter((item) => item.extractedText.toLowerCase().includes(target) || item.summary.toLowerCase().includes(target));
    },
    failureCode: "DRIVE_INTELLIGENCE_FAILED",
  });

  add("google_maps", {
    sourceKey: "google_maps",
    sourceId: "google-places-nearby-search",
    providerId: "GOOGLE_PLACES",
    providerName: "Google Places API",
    sourceType: "POINT_OF_INTEREST",
    classification: "OBSERVED_REAL",
    acquisitionMode: "OBSERVED",
    semanticRole: "SOURCE_FACT",
    sourceReference: "src/utils/urbanProviders.ts:searchGooglePlaces",
    sourceUrl: "https://places.googleapis.com/v1/places:searchNearby",
    rawSourceReference: "google-places:nearbysearch",
    geographyContext: geographyContext ?? undefined,
    readiness: () => {
      const configured = Boolean(getPlacesApiKey());
      return coordinatesReady
        ? { ready: configured, configured }
        : { ready: false, configured, status: "UNAVAILABLE", code: "INVALID_COORDINATES", message: "El expediente no tiene coordenadas válidas." };
    },
    execute: () => searchGooglePlaces(placesArea?.center.lat??lat as number,placesArea?.center.lng??lng as number,placesArea?.radiusMeters??500,options?.placesStudyCriteria?{...options.placesStudyCriteria,...searchWindow}:options?.placesStudyCriteria,options?.checkpoint),
    providerMetadata:(data:any)=>({acquisition:data.acquisition,reviewRole:'UNVERIFIED_USER_GENERATED_CONTEXT',reviewCount:data.reduce((n:number,p:any)=>n+(p.reviews?.length??0),0),reviewAnalysis:data.reviewAnalysis??null,analysisBasis:'HUMAN_OBJECTIVE_AND_CURRENT_PREDECESSOR_CONTEXT_IN_CIFA_SYNTHESIS'}),
    resolveStatus:(data:any)=>data.acquisition?.status==='PARTIAL'||data.reviewAnalysis&& !['ANALYZED','NO_REVIEW_TEXT'].includes(data.reviewAnalysis.status)?'PARTIAL':data.length?'ACQUIRED':'NO_DATA',
    failureCode: "GOOGLE_PLACES_REQUEST_FAILED",
  });

  add("apis_gubernamentales", {
    sourceKey: "apis_gubernamentales",
    sourceId: "inegi-denue-api",
    providerId: "INEGI_DENUE",
    providerName: "INEGI DENUE API Pública",
    sourceType: "DENUE",
    classification: "OBSERVED_REAL",
    acquisitionMode: "OBSERVED",
    semanticRole: "SOURCE_FACT",
    authoritative: true,
    sourceReference: "src/lib/osintActions.ts:getDenueData",
    sourceUrl: "https://www.inegi.org.mx/app/api/denue/v1/consulta/Buscar",
    rawSourceReference: "denue:v1:consulta:Buscar:todos",
    geographyContext: geographyContext ?? undefined,
    readiness: () => {
      const configured = envConfigured(process.env.INEGI_DENUE_TOKEN);
      return coordinatesReady
        ? { ready: configured, configured }
        : { ready: false, configured, status: "UNAVAILABLE", code: "INVALID_COORDINATES", message: "DENUE requiere coordenadas válidas." };
    },
    execute: async () => {
      const result = await getDenueData(lat as number, lng as number);
      if (!result.exito && result.denueStatus !== "EMPTY") {
        throw new ExternalProviderError({
          reason: (result.sanitizedFailureReason || "UNKNOWN_FAILURE") as ExternalFailureReason,
          technicalCode: result.providerErrorCode,
          httpStatus: result.httpStatus,
          nativeErrorCode: result.nativeErrorCode,
          nativeCauseCode: result.nativeCauseCode,
        });
      }
      return result.pois ?? [];
    },
    failureCode: "DENUE_REQUEST_FAILED",
  });

  add("openstreetmap", {
    sourceKey: "openstreetmap",
    sourceId: "openstreetmap-overpass",
    providerId: "OPENSTREETMAP_OVERPASS",
    providerName: "OpenStreetMap Overpass API",
    sourceType: "OPEN_GEODATA",
    classification: "OBSERVED_REAL",
    acquisitionMode: "OBSERVED",
    semanticRole: "SOURCE_FACT",
    sourceReference: "src/utils/urbanProviders.ts:searchOverpass",
    sourceUrl: getOverpassSourceReference(),
    rawSourceReference: "overpass:interpreter",
    geographyContext: geographyContext ?? undefined,
    readiness: () => coordinatesReady
      ? { ready: true }
      : { ready: false, configured: true, status: "UNAVAILABLE", code: "INVALID_COORDINATES", message: "Overpass requiere coordenadas válidas." },
    execute: () => searchOverpass(lat as number, lng as number),
    failureCode: "OVERPASS_REQUEST_FAILED",
  });

  for (const sourceKey of ["facebook_public", "instagram_public"] as const) {
    add(sourceKey, {
      sourceKey,
      sourceId: sourceKey.replace("_", "-"),
      providerId: "NO_AUTHORIZED_PROVIDER",
      providerName: sourceKey === "facebook_public" ? "Facebook público" : "Instagram público",
      sourceType: sourceKey === "facebook_public" ? "FACEBOOK_PUBLIC" : "INSTAGRAM_PUBLIC",
      classification: "OBSERVED_REAL",
      acquisitionMode: "OBSERVED",
      semanticRole: "SOURCE_FACT",
      applicable: false,
      sourceReference: "src/services/perfiladorCifaAcquisition.ts:acquireCifaSources",
      readiness: () => ({ ready: false, status: "UNAVAILABLE", code: "UNSUPPORTED_PROVIDER", message: `No existe un proveedor ${sourceKey === "facebook_public" ? "Facebook" : "Instagram"} autorizado para búsqueda pública general productiva.` }),
      execute: async () => [],
    });
  }

  const sourceResults = await executeCifaBatch(definitions, query);

  if (selectedSources.includes("discovery_engine")) {
    let analysis: unknown = null;
    let providerMetadata: unknown = null;
    const discovery = await executeCifaSource({
      sourceKey: "discovery_engine",
      sourceId: "vertex-ai-search",
      providerId: "GOOGLE_DISCOVERY_ENGINE",
      providerName: "Google Vertex AI Search",
      sourceType: "WEB_SEARCH",
      classification: "OBSERVED_REAL",
      acquisitionMode: "OBSERVED",
      semanticRole: "SOURCE_FACT",
      sourceReference: "src/utils/socialProviders.ts:buscarEnWebOSINT",
      sourceUrl: "https://discoveryengine.googleapis.com/",
      rawSourceReference: "discovery-engine:default_search",
      readiness: () => ({ ready: envConfigured(process.env.PGP_DISCOVERY_PROJECT_ID) && envConfigured(process.env.PGP_DISCOVERY_LOCATION) && envConfigured(process.env.PGP_DISCOVERY_ENGINE_ID) }),
      execute: async () => {
        const result = await buscarEnWebOSINT(query,{skipAnalysis:true});
        analysis = result.analisisInteligencia;
        providerMetadata = result.discoveryMetadata ?? null;
        return result.resultadosWeb;
      },
      failureCode: "DISCOVERY_ENGINE_FAILED",
    }, query);
    discovery.providerMetadata = providerMetadata;
    sourceResults.push(discovery);
    if (analysis) {
      sourceResults.push(await executeCifaSource({
        sourceKey: "discovery_engine_analysis",
        sourceId: "vertex-ai-search-analysis",
        providerId: "GOOGLE_VERTEX_AI",
        providerName: "Google Vertex AI Gemini",
        sourceType: "WEB_SEARCH_AI_ANALYSIS",
        classification: "AI_DERIVED",
        acquisitionMode: "AI_GENERATED",
        semanticRole: "SYNTHESIS",
        sourceReference: "src/utils/socialProviders.ts:buscarEnWebOSINT",
        rawSourceReference: "discovery-engine:observed-results:ai-analysis",
        execute: async () => analysis,
      }, query));
    }
  }

  if (selectedSources.includes("street_view")) {
    let analysis: unknown = null;
    const evidence = await executeCifaSource({
      sourceKey: "street_view",
      sourceId: "google-street-view-images",
      providerId: "GOOGLE_STREET_VIEW",
      providerName: "Google Street View Static API",
      sourceType: "STREET_VIEW_IMAGE_EVIDENCE",
      classification: "OBSERVED_REAL",
      acquisitionMode: "OBSERVED",
      semanticRole: "OBSERVATION",
      sourceReference: "src/utils/socialProviders.ts:analyzeStreetViewWithGemini",
      sourceUrl: "https://maps.googleapis.com/maps/api/streetview",
      rawSourceReference: "street-view:headings:0,90,180,270",
      geographyContext: geographyContext ?? undefined,
      readiness: () => {
        const configured = envConfigured(process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY, process.env.GOOGLE_MAPS_API_KEY);
        return coordinatesReady && configured
          ? { ready: true, configured: true }
          : {
              ready: false,
              configured,
              status: coordinatesReady ? "NOT_CONFIGURED" : "UNAVAILABLE",
              code: coordinatesReady ? "SOURCE_NOT_CONFIGURED" : "INVALID_COORDINATES",
              message: coordinatesReady
                ? "Street View requiere una API key configurada."
                : "Street View requiere una geografía canónica válida.",
            };
      },
      execute: async () => {
        const result = await analyzeStreetViewWithGemini(lat as number, lng as number);
        analysis = result?.analisis ?? null;
        return (result?.imagenesBase64 ?? []).map((imageBase64: string, imageIndex: number) => ({
          imageBase64,
          imageIndex,
          requestedLocation: { lat, lng },
        }));
      },
      failureCode: "STREET_VIEW_REQUEST_FAILED",
    }, query);
    sourceResults.push(evidence);
    if (analysis) {
      sourceResults.push(await executeCifaSource({
        sourceKey: "street_view_analysis",
        sourceId: "street-view-gemini-analysis",
        providerId: "GOOGLE_VERTEX_AI",
        providerName: "Google Vertex AI Gemini",
        sourceType: "STREET_VIEW_AI_ANALYSIS",
        classification: "AI_DERIVED",
        acquisitionMode: "AI_GENERATED",
        semanticRole: "SYNTHESIS",
        sourceReference: "src/utils/socialProviders.ts:analyzeStreetViewWithGemini",
        rawSourceReference: "google-street-view-images:ai-analysis",
        execute: async () => analysis,
      }, query));
    }
  }

  for(const result of sourceResults){const metadata=result.providerMetadata&&typeof result.providerMetadata==='object'?result.providerMetadata as any:{};result.providerMetadata={...metadata,cifaSearchScope:cifaEffectiveCoverage(result.sourceKey,asOf,searchWindow,metadata.nativeCoverage)};}
  const byKey = new Map(sourceResults.map((result) => [result.sourceKey, result]));
  const newsDeduplication = deduplicateCifaRecords([
    observedData(byKey.get("rss_regional")),
    observedData(byKey.get("google_dorks")),
    observedData(byKey.get("discovery_engine")),
    observedData(byKey.get("news_api")),
    observedData(byKey.get("gdelt_doc")),
    observedData(byKey.get("gdelt_ngrams")),
    observedData(byKey.get("gdelt_gkg")),
    observedData(byKey.get("gdelt_context")),
    observedData(byKey.get("official_ceipol")),
  ]);
  const rawResults = {
    rssData: observedData(byKey.get("rss_regional")),
    serp: observedData(byKey.get("google_dorks")),
    discoveryEngine: observedData(byKey.get("discovery_engine")),
    telegram: observedData(byKey.get("telegram")),
    x: observedData(byKey.get("x_twitter")),
    reddit: observedData(byKey.get("reddit")),
    youtube: observedData(byKey.get("youtube")),
    driveData: [],
    googlePlaces: observedData(byKey.get("google_maps")),
    denue: observedData(byKey.get("apis_gubernamentales")),
    overpass: observedData(byKey.get("openstreetmap")),
    newsApi: observedData(byKey.get("news_api")),
    gdeltDoc: observedData(byKey.get("gdelt_doc")),
    gdeltContext: observedData(byKey.get("gdelt_context")),
    gdeltGeo: observedData(byKey.get("gdelt_geo")),
    gdeltNgrams: observedData(byKey.get("gdelt_ngrams")),
    gdeltGkg: observedData(byKey.get("gdelt_gkg")),
    bluesky: observedData(byKey.get("bluesky")),
    fediverse: observedData(byKey.get("fediverse")),
    officialCeipol: observedData(byKey.get("official_ceipol")),
    deduplicatedNews: newsDeduplication.records,
    expandedSocial: [
      ...observedItems(byKey.get("bluesky")),
      ...observedItems(byKey.get("fediverse")),
    ],
  };

  const correlation = {correlatedEntities:[],updatedHypothesis:'',graphData:{nodes:[],links:[]},chronology:[]};
  const primaryResults = sourceResults.filter((result) => selectedSources.includes(result.sourceKey));
  const observed = sourceResults.filter((result) => result.resultCount>0&&result.acquisitionMode === "OBSERVED" && (result.acquisitionStatus === "ACQUIRED" || result.acquisitionStatus === "PARTIAL"));
  const aiDerived = sourceResults.filter((result) => result.acquisitionMode === "AI_GENERATED" && result.acquisitionStatus === "ACQUIRED");
  const failed = primaryResults.filter((result) => result.acquisitionStatus === "FAILED");
  const notConfigured = primaryResults.filter((result) => result.acquisitionStatus === "NOT_CONFIGURED");
  const unavailable = primaryResults.filter((result) => result.acquisitionStatus === "UNAVAILABLE");
  const noData = primaryResults.filter((result) => result.acquisitionStatus === "NO_DATA");
  const partial = primaryResults.filter((result) => result.acquisitionStatus === "PARTIAL");
  const notApplicable = primaryResults.filter((result) => result.applicable === false);
  const applicablePrimaryResults = primaryResults.filter((result) => result.applicable !== false);
  const validResponses = primaryResults.filter((result) =>
    result.acquisitionStatus === "ACQUIRED" || result.acquisitionStatus === "NO_DATA" || result.acquisitionStatus === "PARTIAL"
  );
  const resultsAcquired = primaryResults.reduce((sum, result) => sum + result.resultCount, 0);
  const georeferencedResults = primaryResults.reduce((sum, result) => sum + countGeoreferenced(result.data), 0);
  const unavailableApplicable = unavailable.filter((result) => !notApplicable.includes(result));
  const degradedCount = failed.length + notConfigured.length + unavailableApplicable.length + partial.length;

  const institutionalUse = observed.length > 0
    ? (degradedCount > 0 ? "PARTIAL_PRODUCTIVE" : "PRODUCTIVE_OBSERVED")
    : aiDerived.length > 0
      ? "AI_DERIVED_ONLY"
      : failed.length > 0 && failed.length === applicablePrimaryResults.length
        ? "FAILED"
        : applicablePrimaryResults.length > 0 && notConfigured.length === applicablePrimaryResults.length
          ? "NOT_CONFIGURED"
          : applicablePrimaryResults.length === 0 || unavailableApplicable.length === applicablePrimaryResults.length
            ? "UNAVAILABLE"
          : "NO_DATA";

  const totalProcessingTime = Number(((Date.now() - startedAt) / 1000).toFixed(2));
  const coverageSummary = summarizeCifaSourceCoverage(primaryResults, selectedSources.length);
  const coveragePanel = {
    sourcesConsulted: selectedSources,
    totalProcessingTime,
    ...coverageSummary,
    sourcesObserved: observed.length,
    sourcesAiDerived: aiDerived.length,
    sourcesNoData: noData.length,
    sourcesPartial: partial.length,
    sourcesFailed: failed.length,
    sourcesNotConfigured: notConfigured.length,
    sourcesUnavailable: coverageSummary.sourcesUnavailable,
    resultsAcquired,
    georeferencedResults,
    territorialCoverage: null,
    territorialCoverageStatus: "NOT_COMPUTABLE",
    publicationsAnalyzed: observed.reduce((sum, result) => sum + (result.sourceType === "VIDEO_SEARCH" || result.sourceType === "POINT_OF_INTEREST" ? 0 : result.resultCount), 0),
    documentsConsulted: byKey.get("drive_intelligence")?.resultCount ?? 0,
    videosProcessed: byKey.get("youtube")?.resultCount ?? 0,
    imagesAnalyzed: byKey.get("street_view")?.resultCount ?? 0,
    findingsObtained: correlation.correlatedEntities.length,
  };

  const recommendations: string[] = [];
  if (observed.length === 0) recommendations.push("No hay evidencia observada adquirida; revise configuración, disponibilidad y alcance de las fuentes.");
  if (failed.length > 0) recommendations.push(`${failed.length} fuente(s) fallaron y requieren revisión técnica; el resto del barrido se conservó.`);
  if (correlation.correlatedEntities.length > 0) recommendations.push(`Se detectaron ${correlation.correlatedEntities.length} menciones correlacionadas que requieren validación analista.`);

  return {
    success: validResponses.length > 0 || aiDerived.length > 0,
    institutionalUse,
    orchestrator: {
      engine: "CIFA-CEIPOL",
      role: "MULTISOURCE_ORCHESTRATOR",
      generatedAt: new Date().toISOString(),
      query,
      isSimulated: false,
      geographyContext,
    },
    correlation,
    coveragePanel,
    recommendations,
    sourceResults,
    rawResults,
    deduplication: newsDeduplication,
  };
}
