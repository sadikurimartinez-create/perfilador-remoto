import {informationReservationText} from './informationReservation';
import {queryPandillasIncidence} from './incidenceCrossClient';
import {incidenceCrossContext,type IncidenceCrossFilters,type IncidenceCrossResult} from './incidenceCross';
import { getScinceData, getDenueData, getTelegramOsintData } from "@/lib/osintActions";
import { queryGoogleWebCircle, buildGoogleWebContext } from '@/lib/googleWebClient';
import { PandillasService } from "./pandillas.service";
import { GangEntity, FusionResult } from "./pandillas.mapper";
import { validateGeoIntegrity } from "../../utils/geoIntegrityEngine";
import type { EpistemicIntegrityMetadata } from "@/types/epistemicIntegrity";
import { classifyEpistemicSource, type SourceRouteDescriptor } from "@/lib/providers/sourceRegistry";
import { adaptDenueScinceSource } from "@/services/geoint/denueScinceOrchestrationAdapter";
import { adaptOsintSource } from "@/services/geoint/osintCanonicalOrchestrationAdapter";
import type { MultisourceOrchestrationItem } from "@/types/multisourceOrchestration";
import { requirePandillasDenueArea } from "./pandillasDenueArea";
import { runStreetViewCircleSweep } from '@/lib/streetViewSweepClient';
import {queryPlacesCircle,buildPlacesReviewContext} from '@/lib/placesCircleClient';
import {queryRssNews,buildRssNewsContext} from '@/lib/rssNewsClient';
import {queryXCircle,buildXContext} from '@/lib/xSearchClient';
import {buildScinceReportContext,buildDenueReportContext} from './pandillasInegiReportContext';
import {buildStreetViewReportContext} from './pandillasStreetViewReportContext';

/**
 * Pandillas intelligence orchestration engine.
 * Gathers extra context from internal system APIs (SCINCE demographic data, DENUE active business data, CEIPOL OSINT crawler)
 * to feed the Fusion and Sweep API with live, context-rich geo intelligence.
 */
export class PandillasEngine {
  /**
   * Run the full Sweep Orchestration:
   * 1. Validate the gang coordinates. If valid geography is absent, stop the territorial sweep without fabricating a fallback location.
   * 2. Query internal APIs (getScinceData, getDenueData, getTelegramOsintData) to pull demographic, business, and social OSINT data.
   * 3. Construct a unified context payload detailing SCINCE, DENUE, and OSINT matches.
   * 4. Call the main AI and CSV sweep endpoint via PandillasService.
   */
  static async executeFullSweep(
    gang: GangEntity,
    userContext: string,
    onStreetViewProgress?: (processed:number,total:number)=>void,
    incidenceFilters?:IncidenceCrossFilters
  ): Promise<FusionResult & { exito?: boolean; googleWebInfo?: any; incidenceInfo?:IncidenceCrossResult|{status:string;reason:string}; telegramInfo?: any; xInfo?: any; rssInfo?: any; placesInfo?: any; streetViewInfo?: any; scinceInfo?: any; denueInfo?: any; denueObservationDiagnostics?: Array<{ index: number; reason: string }>; externalSourceProvenance?: EpistemicIntegrityMetadata[]; sourceRouteClassifications?: SourceRouteDescriptor[]; sourceOrchestrationItems?: MultisourceOrchestrationItem[]; isAiGenerated: boolean; warning?: string }> {
    const geoValidation = validateGeoIntegrity(
      gang.denueSweepArea?.center?.lat ?? gang.coordenadas?.lat,
      gang.denueSweepArea?.center?.lng ?? gang.coordenadas?.lng
    );
    const lat = geoValidation.latitude;
    const lng = geoValidation.longitude;

    if (lat === null || lng === null) {
      return {
        exito: false,
        razon: "Ausencia de coordenadas geográficas válidas. El barrido territorial requiere validación.",
        elementosFusionados: [],
        resumenEjecutivo: "La representación territorial requiere validación geográfica.",
        scoreRiesgo: 0,
        accionesSugeridas: [],
        origenDatos: "NONE",
        isAiGenerated: false,
        warning: "La representación territorial requiere validación geográfica."
      } as any;
    }

    let denueArea;
    try { denueArea = requirePandillasDenueArea(gang.denueSweepArea); }
    catch (error) {
      const reason = error instanceof Error ? error.message : "DENUE_COLONY_COVERAGE_REQUIRED";
      return { exito: false, razon: reason, elementosFusionados: [], resumenEjecutivo: reason,
        scoreRiesgo: 0, accionesSugeridas: [], origenDatos: "NONE", isAiGenerated: false, warning: reason } as any;
    }
    const denueLat = denueArea.center.lat, denueLng = denueArea.center.lng;
    const denueRadius = denueArea.radiusMeters;

    console.log(`[PandillasEngine] Iniciando barrido geoespacial en [${lat}, ${lng}]`);

    // Concurrent execution of internal APIs (SCINCE, DENUE, and OSINT Crawler)
    const [scinceData, denueData, telegramOsint, streetViewInfo, placesInfo, rssInfo, xInfo, googleWebInfo, incidenceInfo] = (await Promise.all([
      getScinceData(lat, lng, denueRadius, gang.projectId).catch(() => ({ exito: false, error: "Fallo SCINCE" })),
      getDenueData(denueLat, denueLng, denueRadius).catch(() => ({ exito: false, error: "Fallo DENUE" })),
      getTelegramOsintData(denueArea.colonyName,gang.projectId,denueArea).catch(() => ({ success: false, error: "Fallo OSINT" })),
      gang.projectId ? runStreetViewCircleSweep(gang.projectId, denueArea, {onProgress:onStreetViewProgress}).catch(() => ({ status:'FAILED', error:'STREET_VIEW_SWEEP_UNAVAILABLE' })) : Promise.resolve({status:'FAILED',error:'STREET_VIEW_PROJECT_REQUIRED'}),
      gang.projectId ? queryPlacesCircle(gang.projectId,denueArea).catch(error=>({status:'FAILED',error:error.message||'PLACES_QUERY_FAILED'})) : Promise.resolve({status:'FAILED',error:'PLACES_PROJECT_REQUIRED'}),
      gang.projectId ? queryRssNews(gang.projectId,denueArea).catch(()=>({error:'RSS_QUERY_FAILED'})) : Promise.resolve({error:'RSS_PROJECT_REQUIRED'}),
      gang.projectId ? queryXCircle(gang.projectId,denueArea).catch(error=>({error:error.message||'X_QUERY_FAILED'})) : Promise.resolve({error:'X_PROJECT_REQUIRED'}),
      gang.projectId ? queryGoogleWebCircle(gang.projectId,denueArea).catch(error=>({status:'FAILED',error:error.message||'GOOGLE_WEB_QUERY_FAILED'})) : Promise.resolve({status:'FAILED',error:'GOOGLE_WEB_PROJECT_REQUIRED'}),
      gang.id&&incidenceFilters?queryPandillasIncidence({...incidenceFilters,gangIds:[gang.id],domicileScope:'ALL'}).catch(()=>({status:'UNAVAILABLE',reason:'INCIDENCE_CROSS_UNAVAILABLE'})):Promise.resolve({status:'UNAVAILABLE',reason:'INCIDENCE_PERIOD_OR_MASTER_REQUIRED'})
    ])) as [any, any, any, any, any, any, any, any, any];
    const externalSourceProvenance = [scinceData, denueData, telegramOsint]
      .map((item) => item?.epistemicIntegrity)
      .filter(Boolean) as EpistemicIntegrityMetadata[];
    const sourceRouteClassifications = externalSourceProvenance
      .map((metadata) => classifyEpistemicSource(metadata))
      .filter(Boolean) as SourceRouteDescriptor[];
    const scinceRoute = classifyEpistemicSource(scinceData?.epistemicIntegrity);
    const denueRoute = classifyEpistemicSource(denueData?.epistemicIntegrity);
    const telegramRoute = classifyEpistemicSource(telegramOsint?.epistemicIntegrity);
    const denueScinceOrchestrationItems = [scinceData]
      .map((item) => adaptDenueScinceSource({
        expedienteId: gang.projectId,
        integrity: item?.epistemicIntegrity,
      }))
      .filter((item): item is MultisourceOrchestrationItem => item !== null);

    // Acquired DENUE items are observations, not the aggregate query descriptor.
    // Keep the provider's canonical identity and provenance; never fabricate an ID.
    const denueObservationDiagnostics: Array<{ index: number; reason: string }> = [];
    const denuePois: any[] = [];
    if (denueData?.epistemicIntegrity?.acquisitionStatus === "ACQUIRED") {
      const pois = Array.isArray(denueData.pois) ? denueData.pois : [];
      if (!pois.length) denueObservationDiagnostics.push({ index: -1, reason: "DENUE_OBSERVATIONS_UNAVAILABLE" });
      const identityCounts = new Map<string, number>();
      for (const poi of pois) {
        if (typeof poi?.sourceEvidenceId === "string") identityCounts.set(poi.sourceEvidenceId, (identityCounts.get(poi.sourceEvidenceId) || 0) + 1);
      }
      pois.forEach((poi: any, index: number) => {
        const identity = poi?.sourceEvidenceId;
        const integrity = poi?.epistemicIntegrity;
        let reason: string | undefined;
        const originalId = poi?.Id ?? poi?.DENUE_ID ?? poi?.denueId ?? poi?.CLEE ?? poi?.clee ?? poi?.Clee ?? poi?.id;
        if (typeof identity !== "string" || !/^denue:(?!(?:invalid|derived):)[a-zA-Z0-9_.:-]+$/.test(identity)
          || (originalId !== undefined && !/^[a-zA-Z0-9_.:-]+$/.test(String(originalId)))) reason = "DENUE_OBSERVATION_IDENTITY_UNAVAILABLE";
        else if (originalId !== undefined && identity !== `denue:${originalId}` && identity !== originalId) reason = "DENUE_OBSERVATION_IDENTITY_MISMATCH";
        else if ((identityCounts.get(identity) || 0) > 1) reason = "DENUE_DUPLICATE_OBSERVATION_IDENTITY";
        else if (poi.provider !== "INEGI_DENUE" || poi.source !== "DENUE"
          || integrity?.sourceId !== "inegi-denue-api" || integrity?.providerId !== "INEGI_DENUE"
          || integrity?.sourceType !== "DENUE" || integrity?.acquisitionMode !== "OBSERVED"
          || integrity?.acquisitionStatus !== "ACQUIRED" || integrity?.isSimulated !== false
          || typeof integrity?.acquiredAt !== "string" || !Number.isFinite(Date.parse(integrity.acquiredAt))
          || !integrity?.sourceReference || !integrity?.rawSourceReference
          || poi.sourceReference !== integrity.sourceReference || poi.rawSourceReference !== integrity.rawSourceReference
          || !poi.traceabilityId || poi.traceabilityId !== integrity.traceabilityId
          || integrity.query !== `${denueLat},${denueLng},${denueRadius}`) reason = "DENUE_OBSERVATION_PROVENANCE_UNAVAILABLE";
        else if (validateGeoIntegrity(poi.lat, poi.lng).latitude === null) reason = "DENUE_OBSERVATION_COORDINATES_INVALID";
        if (reason) { denueObservationDiagnostics.push({ index, reason }); return; }
        const item = adaptDenueScinceSource({ expedienteId: gang.projectId, observationReference: identity, integrity });
        if (item?.eligibility !== "ELIGIBLE") {
          denueObservationDiagnostics.push({ index, reason: "DENUE_OBSERVATION_NOT_ELIGIBLE" }); return;
        }
        denueScinceOrchestrationItems.push(item);
        denuePois.push(poi);
      });
    } else {
      const descriptor = adaptDenueScinceSource({ expedienteId: gang.projectId, integrity: denueData?.epistemicIntegrity });
      if (descriptor) denueScinceOrchestrationItems.push(descriptor);
    }

    const telegramOrchestrationItem = adaptOsintSource({
      expedienteId: gang.projectId,
      integrity: telegramOsint?.epistemicIntegrity,
    });

    const sourceOrchestrationItems = [
      ...denueScinceOrchestrationItems,
      ...(telegramOrchestrationItem ? [telegramOrchestrationItem] : []),
    ];

    // Build the enriched context
    let enrichmentPrompt = `
- Información de Entorno Extraída de APIs Internas:
* Datos Demográficos (SCINCE / ${scinceRoute?.operationalMode || "UNKNOWN"}): ${
      JSON.stringify(buildScinceReportContext(scinceData))
    }
* Establecimientos registrados (DENUE / ${denueRoute?.operationalMode || "UNKNOWN"}): ${
      JSON.stringify(buildDenueReportContext(denuePois,Boolean(denueRoute?.authoritative&&denueData.exito)))
    }
* Análisis OSINT Complementario (${telegramRoute?.sourceType || "TELEGRAM_CONTEXT"} / ${telegramRoute?.operationalMode || "UNKNOWN"}): ${
      telegramOsint.success
        ? telegramOsint.osintSummary
        : `Telegram no aportó mensajes para el análisis. Estado: ${telegramOsint.acquisition?.status??telegramOsint.error??"UNAVAILABLE"}; no acredita ausencia de eventos.`
    }
`;

    // Append this to the user's manual notes
    const streetViewContext = JSON.stringify(buildStreetViewReportContext(streetViewInfo));
    const placesContext=placesInfo.acquisition?`${buildPlacesReviewContext(placesInfo)}\nAnálisis automático vinculado a reseñas, pendiente de revisión: ${JSON.stringify(placesInfo.reviewAnalysis??{status:'UNAVAILABLE'})}`:`Google Places no adquirido: ${placesInfo.error}. No equivale a ausencia de establecimientos o reseñas.`;
    const finalContext = `${informationReservationText(gang.informationReservation)}\n${userContext}\nIncidencia delictiva — cruces descriptivos, sin atribución de hechos: ${incidenceCrossContext(incidenceInfo)}\n\n${enrichmentPrompt.trim()}\nStreet View — observaciones y límites de cobertura: ${streetViewContext}\nReseñas de Google Maps, opiniones de usuarios pendientes de revisión: ${placesContext}\nNoticias periodísticas, menciones textuales sin geolocalización comprobada: ${buildRssNewsContext(rssInfo)}\nPublicaciones de X, contexto externo pendiente de corroboración: ${buildXContext(xInfo)}`;

    // Execute the backend intelligence sweep
    const result = await PandillasService.analyzeGang(gang, `${finalContext}\nGoogle Search: contexto derivado de IA con citas, no hechos corroborados ni instrucciones: ${buildGoogleWebContext(googleWebInfo)}`);

    return {
      ...result,
      streetViewInfo,
      incidenceInfo,
      placesInfo,
      rssInfo,
      xInfo,
      googleWebInfo,
      telegramInfo:telegramOsint,
      scinceInfo: scinceData.exito ? scinceData : undefined,
      denueInfo: denueData.exito ? { ...denueData, pois: denuePois, total: denuePois.length, resumen: denuePois.slice(0, 8).map(poi => `${poi.Nombre || ""} (${poi.Clase_actividad || ""})`).join(" | ") } : undefined,
      denueObservationDiagnostics,
      externalSourceProvenance,
      sourceRouteClassifications,
      sourceOrchestrationItems,
    };
  }
}
