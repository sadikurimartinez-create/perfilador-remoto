"use server";
import {authorizeInstitutionalProjectAccess} from '@/services/institutionalProjectAccessService';
import {requirePandillasDenueArea,type PandillasDenueArea} from '@/modules/pandillas/pandillasDenueArea';
import {searchTelegram} from '@/utils/socialProviders';
import {buildTelegramContext} from '@/lib/telegramObservations';


import { queryDenue, validateDenueQuery, denueDistanceMeters } from "./denueClient";
import { VertexAI } from "@google-cloud/vertexai";
import { GCP_PROJECT_ID, GCP_LOCATION, GEMINI_MODEL, GCP_CLIENT_EMAIL, GCP_PRIVATE_KEY } from "@/lib/geminiEnv";
import type { AcquisitionMode, AcquisitionStatus, EpistemicIntegrityMetadata, EpistemicValidationStatus, IntelligenceSemanticRole } from "@/types/epistemicIntegrity";
import { prepareDenueAcquisitionPois } from "@/utils/denueCanonicalPoi";
import { searchDatosGobMx, type DatosGobMxResult } from "./datosGobMx";
import { resolveInegiTerritory } from "./inegiTerritorialResolver";
import { cookies } from "next/headers";
import { resolveScinceCanonicalContext } from "@/services/scinceCanonicalContextService";
import { classifyExternalFailure, classifyHttpFailure, invalidProviderResponse } from "@/utils/externalProviderError";

export type DenueQueryStatus =
  | "SUCCESS"
  | "EMPTY"
  | "NOT_CONFIGURED"
  | "AUTH_ERROR"
  | "PROVIDER_ERROR"
  | "INVALID_RESPONSE"
  | "NOT_ELIGIBLE";

const DENUE_STATUS_MESSAGES: Record<DenueQueryStatus, string> = {
  SUCCESS: "DENUE consultado correctamente.",
  EMPTY: "SIN ESTABLECIMIENTOS DENUE EN LA GEOMETRÍA CONSULTADA",
  NOT_CONFIGURED: "DENUE no está configurado en este entorno.",
  AUTH_ERROR: "Credencial DENUE inválida o no autorizada.",
  PROVIDER_ERROR: "Error del proveedor INEGI DENUE.",
  INVALID_RESPONSE: "Respuesta inválida del proveedor INEGI DENUE.",
  NOT_ELIGIBLE: "DENUE requiere coordenadas GPS válidas del expediente.",
};

function osintEpistemicIntegrity(params: {
  sourceId: string;
  providerId: string;
  providerName?: string | null;
  sourceType: string;
  acquisitionMode: AcquisitionMode;
  acquisitionStatus: AcquisitionStatus;
  semanticRole: IntelligenceSemanticRole;
  validationStatus?: EpistemicValidationStatus;
  isSimulated?: boolean;
  isConnectivityOnly?: boolean;
  observedAt?: string | null;
  generatedAt?: string | null;
  sourceReference: string;
  sourceUrl?: string | null;
  rawSourceReference?: string | null;
  query?: string | null;
  resultCount?: number | null;
  geolocationSource?: string | null;
  traceabilityId?: string | null;
}): EpistemicIntegrityMetadata {
  return {
    sourceId: params.sourceId,
    providerId: params.providerId,
    providerName: params.providerName ?? null,
    sourceType: params.sourceType,
    acquisitionMode: params.acquisitionMode,
    acquisitionStatus: params.acquisitionStatus,
    semanticRole: params.semanticRole,
    validationStatus: params.validationStatus || "UNREVIEWED",
    isSimulated: Boolean(params.isSimulated),
    isDerived: false,
    isConnectivityOnly: Boolean(params.isConnectivityOnly),
    observedAt: params.observedAt ?? null,
    acquiredAt: params.observedAt ?? params.generatedAt ?? new Date().toISOString(),
    generatedAt: params.generatedAt ?? null,
    sourceReference: params.sourceReference,
    sourceUrl: params.sourceUrl ?? null,
    rawSourceReference: params.rawSourceReference ?? null,
    query: params.query ?? null,
    resultCount: params.resultCount ?? null,
    geolocationSource: params.geolocationSource ?? null,
    traceabilityId: params.traceabilityId ?? null,
    lineage: [],
  };
}

// Ping silencioso para la telemetría (Centro de Conexiones)
export async function pingOsint() {
  return {
    status: "ok",
    epistemicIntegrity: osintEpistemicIntegrity({
      sourceId: "osint-connectivity-ping",
      providerId: "CEIPOL_OSINT_CONNECTIVITY",
      providerName: "CEIPOL OSINT Connectivity Healthcheck",
      sourceType: "CONNECTIVITY_HEALTHCHECK",
      acquisitionMode: "CONNECTIVITY_ONLY",
      acquisitionStatus: "ACQUIRED",
      semanticRole: "DIAGNOSTIC",
      isConnectivityOnly: true,
      generatedAt: new Date().toISOString(),
      sourceReference: "src/lib/osintActions.ts:pingOsint",
      rawSourceReference: "local-healthcheck:osint-actions",
      resultCount: 0,
    }),
  };
}

// Obtener la URL de Ngrok rápidamente para conexión directa desde el cliente
export async function getNgrokUrl() {
  return (process.env.MORELOGIN_API_URL || "http://127.0.0.1:3005").trim().replace(/\/$/, "");
}

export async function getScinceData(lat: number, lng: number, radiusMeters?: number, projectId?: string): Promise<import("./scinceCircleQuery").ScinceCircleResult> {
  if (radiusMeters !== undefined) {
    const { queryScinceCircle } = await import("./scinceCircleQuery");
    return queryScinceCircle(lat, lng, radiusMeters, projectId);
  }
  return resolveInegiTerritory(Number(lat), Number(lng));
}

export async function getCanonicalScinceData(projectId: string) {
  return resolveScinceCanonicalContext({ projectId }, (await cookies()).get("ceipol_session")?.value);
}

export async function getDenueData(lat: number, lng: number, radio: number = 500) {
  try {
    const query = `${lat},${lng},${radio}`;
    const denueIntegrity = (params: {
      acquisitionStatus: AcquisitionStatus;
      observedAt?: string | null;
      generatedAt?: string | null;
      resultCount: number;
    }) => osintEpistemicIntegrity({
      sourceId: "inegi-denue-api",
      providerId: "INEGI_DENUE",
      providerName: "INEGI DENUE API Publica",
      sourceType: "DENUE",
      acquisitionMode: "OBSERVED",
      acquisitionStatus: params.acquisitionStatus,
      semanticRole: "SOURCE_FACT",
      observedAt: params.observedAt ?? null,
      generatedAt: params.generatedAt ?? undefined,
      sourceReference: "src/lib/osintActions.ts:getDenueData",
      sourceUrl: "https://www.inegi.org.mx/app/api/denue/v1/consulta/Buscar",
      rawSourceReference: "denue:v1:consulta:Buscar:todos",
      query,
      resultCount: params.resultCount,
      geolocationSource: "INPUT_COORDINATES_UNVERIFIED",
    });

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180 || (lat === 0 && lng === 0)) {
      return {
        exito: false,
        denueStatus: "NOT_ELIGIBLE" as DenueQueryStatus,
        error: DENUE_STATUS_MESSAGES.NOT_ELIGIBLE,
        sanitizedFailureReason: "INVALID_REQUEST",
        providerErrorCode: "INVALID_COORDINATES",
        epistemicIntegrity: denueIntegrity({
          acquisitionStatus: "FAILED",
          generatedAt: new Date().toISOString(),
          resultCount: 0,
        }),
      };
    }
    const token = process.env.INEGI_DENUE_TOKEN;
    if (!token) {
      return {
        exito: false,
        denueStatus: "NOT_CONFIGURED" as DenueQueryStatus,
        error: DENUE_STATUS_MESSAGES.NOT_CONFIGURED,
        sanitizedFailureReason: "NOT_CONFIGURED",
        providerErrorCode: "DENUE_TOKEN_NOT_CONFIGURED",
        epistemicIntegrity: denueIntegrity({
          acquisitionStatus: "NOT_CONFIGURED",
          generatedAt: new Date().toISOString(),
          resultCount: 0,
        }),
      };
    }
    validateDenueQuery(lat, lng, radio);
    const response = await queryDenue(lat, lng, radio);
    const records = response.records;
    const acquiredAt = new Date().toISOString();
    const pois = prepareDenueAcquisitionPois(records, { query, acquiredAt });
    const negocios = records.map((n: any) => `${n.Nombre} (${n.Clase_actividad})`);
    const topNegocios = negocios.slice(0, 8).join(" | ");

    return {
      exito: true,
      denueStatus: (records.length > 0 ? "SUCCESS" : "EMPTY") as DenueQueryStatus,
      total: records.length,
      pois,
      coverage: response.coverage,
      queryArea: response.query,
      resumen: records.length > 0 ? `${topNegocios}${records.length > 8 ? `... y ${records.length - 8} más` : ""}` : DENUE_STATUS_MESSAGES.EMPTY,
      epistemicIntegrity: denueIntegrity({
        acquisitionStatus: records.length > 0 ? "ACQUIRED" : "NO_DATA",
        observedAt: acquiredAt,
        resultCount: records.length,
      }),
    };
  } catch (error: unknown) {
    const failure = classifyExternalFailure(error).failure;
    return {
      exito: false,
      denueStatus: (failure.reason === "INVALID_RESPONSE" ? "INVALID_RESPONSE" : failure.reason === "AUTH_FAILED" || failure.httpStatus === 403 ? "AUTH_ERROR" : failure.reason === "INVALID_REQUEST" ? "NOT_ELIGIBLE" : "PROVIDER_ERROR") as DenueQueryStatus,
      error: failure.message,
      httpStatus: failure.httpStatus,
      sanitizedFailureReason: failure.reason,
      providerErrorCode: failure.technicalCode,
      nativeErrorCode: failure.nativeErrorCode,
      nativeCauseCode: failure.nativeCauseCode,
      epistemicIntegrity: osintEpistemicIntegrity({
        sourceId: "inegi-denue-api",
        providerId: "INEGI_DENUE",
        providerName: "INEGI DENUE API Publica",
        sourceType: "DENUE",
        acquisitionMode: "OBSERVED",
        acquisitionStatus: "FAILED",
        semanticRole: "SOURCE_FACT",
        observedAt: null,
        generatedAt: new Date().toISOString(),
        sourceReference: "src/lib/osintActions.ts:getDenueData",
        sourceUrl: "https://www.inegi.org.mx/app/api/denue/v1/consulta/Buscar",
        rawSourceReference: "denue:v1:consulta:Buscar:todos",
        query: `${lat},${lng},${radio}`,
        resultCount: 0,
        geolocationSource: "INPUT_COORDINATES_UNVERIFIED",
      }),
    };
  }
}

// Función táctica para resolver Captchas de imagen usando 2Captcha
async function solveImageCaptchaLocal(base64Image: string, apiKey: string): Promise<string> {
  const formData = new URLSearchParams();
  formData.append("key", apiKey);
  formData.append("method", "base64");
  formData.append("body", base64Image);
  formData.append("json", "1");

  const inRes = await fetch("https://2captcha.com/in.php", { method: "POST", body: formData });
  const inData = await inRes.json();
  if (inData.status !== 1) throw new Error("Error enviando CAPTCHA: " + inData.request);

  const captchaId = inData.request;

  for (let i = 0; i < 12; i++) {
    await new Promise(r => setTimeout(r, 5000));
    const resRes = await fetch(`https://2captcha.com/res.php?key=${apiKey}&action=get&id=${captchaId}&json=1`);
    const resData = await resRes.json();
    
    if (resData.status === 1) return resData.request;
    if (resData.request !== "CAPCHA_NOT_READY") throw new Error("Error de 2Captcha: " + resData.request);
  }
  throw new Error("Timeout: 2Captcha tardó demasiado en resolver la imagen.");
}

export async function getDatosGobMxData(
  datasetUrl: string,
  lat: number,
  lng: number,
  radio: number = 1000
): Promise<{ exito: boolean; data?: DatosGobMxResult; error?: string }> {
  try {
    if (!datasetUrl || !lat || !lng) {
      throw new Error("Faltan URL del dataset o coordenadas");
    }
    // Basic URL validation
    if (!datasetUrl.includes("datos.gob.mx/dataset/")) {
      throw new Error("La URL no parece ser un dataset válido de datos.gob.mx");
    }

    const result = await searchDatosGobMx(datasetUrl, lat, lng, radio);
    return { exito: true, data: result };
  } catch (error: any) {
    console.error("[osintActions.getDatosGobMxData] Error:", error);
    return { exito: false, error: error.message || "Error al consultar datos.gob.mx" };
  }
}

export async function getTelegramOsintData(queryTelegram:string,projectId?:string,circle?:PandillasDenueArea) {
  const baseMetadata={sourceId:'telegram-bot-updates',providerId:'TELEGRAM_BOT_API',providerName:'Telegram Bot API',sourceType:'TELEGRAM_BOT_UPDATES',acquisitionMode:'OBSERVED' as const,semanticRole:'OBSERVATION' as const,sourceReference:'src/lib/osintActions.ts:getTelegramOsintData',rawSourceReference:'telegram:getUpdates:bot-delivered-groups-and-channels',query:queryTelegram||null};
  const integrity=(status:AcquisitionStatus,count=0)=>osintEpistemicIntegrity({...baseMetadata,acquisitionStatus:status,validationStatus:'PENDING_REVIEW',resultCount:count});
  try {
    const access=await authorizeInstitutionalProjectAccess({projectId,sessionToken:(await cookies()).get('ceipol_session')?.value,action:'READ'});
    if(!access.allowed)return {success:false,error:'TELEGRAM_ACCESS_DENIED',messages:[],epistemicIntegrity:integrity('FAILED')};
    const area=requirePandillasDenueArea(circle);
    if(queryTelegram!==area.colonyName)throw new Error('TELEGRAM_COLONY_QUERY_REQUIRED');
    const acquired=await searchTelegram(queryTelegram);
    const messages=acquired.filter(message=>!message.coordinates||denueDistanceMeters(area.center,message.coordinates)<=area.radiusMeters).map(message=>({...message,circleStatus:message.coordinates?'POINT_WITHIN_CIRCLE':'UNCONFIRMED_TEXTUAL_CONTEXT'}));
    const acquisition={...acquired.acquisition,outsideExcluded:acquired.length-messages.length};
    const available=!['NOT_CONFIGURED','DISABLED'].includes(acquisition.status);
    const context={messages,acquisition};
    return {success:available&&messages.length>0,...(!available?{error:'TELEGRAM_'+acquisition.status}:{}),messages,acquisition,osintSummary:messages.length?buildTelegramContext(context):undefined,epistemicIntegrity:integrity(!available?'NOT_CONFIGURED':acquisition.status==='PARTIAL'?'PARTIAL':messages.length?'ACQUIRED':'NO_DATA',messages.length)};
  }catch(error){const failure=classifyExternalFailure(error).failure;return {success:false,error:failure.technicalCode??'TELEGRAM_ACQUISITION_FAILED',messages:[],epistemicIntegrity:integrity('FAILED')};}
}
export async function getRnpdnoData(estado: string, municipio: string) {
  try {
    // Intenta usar la URL de ngrok si está configurada, si no, usa localhost directo.
    const NGROK_URL = (process.env.ROBOT_NGROK_URL || "http://127.0.0.1:3005").trim().replace(/\/$/, "");
    const url = `${NGROK_URL}/rnpdno?estado=${encodeURIComponent(estado || "Aguascalientes")}&municipio=${encodeURIComponent(municipio || "Todos")}`;
    
    const res = await fetch(url, { 
      method: "GET", 
      cache: 'no-store',
      headers: { "ngrok-skip-browser-warning": "true" }
    });
    
    if (!res.ok) {
      throw new Error(`Error en la conexión con el Robot (Status: ${res.status})`);
    }

    const data = await res.json();
    return data;
  } catch (error: any) {
    console.error("[osintActions.getRnpdnoData] Error:", error);
    // Interceptar específicamente el error de servidor caído (fetch failed / ECONNREFUSED)
    if (error.message?.includes("fetch failed") || error.cause?.code === "ECONNREFUSED") {
      return { exito: false, error: "⚠️ Vercel no puede comunicarse con el Robot local. Asegúrate de encender el robot (node robot-repuve.js) y de configurar la variable ROBOT_NGROK_URL en Vercel." };
    }
    return { exito: false, error: error.message || "Error conectando al cuartel general (Robot RNPDNO)." };
  }
}

export async function getRepuveData(placa: string) {
  try {
    const NGROK_URL = (process.env.ROBOT_NGROK_URL || "http://127.0.0.1:3005").trim().replace(/\/$/, "");
    const url = `${NGROK_URL}/repuve?placa=${encodeURIComponent(placa)}`;
    
    const res = await fetch(url, { 
      method: "GET", 
      cache: 'no-store',
      headers: { "ngrok-skip-browser-warning": "true" }
    });
    
    if (!res.ok) throw new Error(`Error en la conexión con el Robot (Status: ${res.status})`);
    return await res.json();
  } catch (error: any) {
    console.error("[osintActions.getRepuveData] Error:", error);
    if (error.message?.includes("fetch failed") || error.cause?.code === "ECONNREFUSED") {
      return { exito: false, error: "⚠️ Vercel no puede comunicarse con el Robot local. Asegúrate de encender el robot (node robot-repuve.js) y de configurar la variable ROBOT_NGROK_URL en Vercel." };
    }
    return { exito: false, error: error.message || "Error conectando al cuartel general (Robot REPUVE)." };
  }
}
