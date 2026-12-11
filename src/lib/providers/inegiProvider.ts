import { IProvider, ProviderResponse, HealthCheckResult } from "./baseProvider";
import { GeoDataNormalizerEngine } from "./geoNormalizer";
import { getDenueData } from "@/lib/osintActions";
import { resolveInegiTerritory } from "@/lib/inegiTerritorialResolver";
import { validateGeoIntegrity } from "../../utils/geoIntegrityEngine";
import { queryDenue } from "@/lib/denueClient";
import { classifyExternalFailure } from "@/utils/externalProviderError";

export class InegiProvider implements IProvider {
  getId(): string {
    return "inegi";
  }

  getName(): string {
    return "Instituto Nacional de Estadística y Geografía (INEGI)";
  }

  isEnabled(): boolean {
    return process.env.ENABLE_INEGI !== "false";
  }

  getCatalogDetails() {
    return {
      name: this.getName(),
      version: "2.1.0",
      status: this.isEnabled() ? "Active" : "Disabled",
      featureFlag: "ENABLE_INEGI",
      authType: "API Token (DENUE and Indicators)",
      geographicCoverage: "Mexico (Nacional / Aguascalientes)",
      outputFormat: "JSON (Demographics / DENUE) / OGC GeoServer Catalog"
    };
  }

  async fetchData(params: any): Promise<ProviderResponse> {
    const start = Date.now();
    const action = params?.action || "denue";
    
    const geoValidation = validateGeoIntegrity(params?.lat, params?.lng);
    if (geoValidation.confidence === "UNKNOWN" || geoValidation.latitude === null || geoValidation.longitude === null) {
      return {
        provider: this.getId(),
        status: "error",
        timestamp: new Date().toISOString(),
        confidence: 0,
        payload: null,
        latency: Date.now() - start,
        errors: ["Ausencia de coordenadas geográficas válidas. Consulta cancelada para preservar la integridad."]
      };
    }
    const lat = geoValidation.latitude;
    const lng = geoValidation.longitude;

    try {
      if (!this.isEnabled()) {
        return {
          provider: this.getId(),
          status: "disabled",
          timestamp: new Date().toISOString(),
          confidence: 0,
          payload: null,
          latency: Date.now() - start,
          errors: ["Provider is disabled."]
        };
      }

      let data: any = null;
      let confidence = 100;

      if (action === "scince") {
        data = await resolveInegiTerritory(lat, lng);
      } else if (action === "denue") {
        const radio = params?.radio ?? params?.radius ?? 500;
        data = await getDenueData(lat, lng, radio);
        if (!data.exito) {
          return { provider: this.getId(), status: "error", timestamp: new Date().toISOString(),
            confidence: 0, payload: null, latency: Date.now() - start,
            errors: [data.error || "DENUE_REQUEST_FAILED"],
            metadata: { denueStatus: data.denueStatus, technicalCode: data.providerErrorCode, acquisitionStatus: "FAILED" } };
        }
      } else if (action === "marco_geoestadistico") {
        data = await resolveInegiTerritory(lat, lng);
      } else if (action === "elevation_model") {
        // Infrastructure ready for Modelo Digital de Elevación (CEM 3.0)
        data = {
          status: "ready_for_integration",
          layer_type: "KML / GeoTIFF / WMS",
          endpoints: {
            wms: "https://geoportal.inegi.org.mx/geoserver/cem/wms",
            download: "https://www.inegi.org.mx/app/biblioteca/ficha.html?upc=889463842859"
          },
          target_layers: ["continente_elevacion_cem_30m"],
          description: "Continuo de Elevación Mexicano de alta resolución (30 metros) para cálculos hidrológicos de escurrimiento."
        };
      } else if (action === "hydrography") {
        // Infrastructure ready for Hidrografía layers (corrientes de agua, cuerpos de agua)
        data = {
          status: "ready_for_integration",
          layer_type: "WMS / GeoJSON",
          endpoints: {
            wms: "https://geoportal.inegi.org.mx/geoserver/hidrografia/wms"
          },
          target_layers: ["corrientes_agua_lineal", "cuerpos_agua_poligonal"],
          description: "Red hidrológica nacional de corrientes superficiales perennes e intermitentes, arroyos y escurrimientos."
        };
      } else if (action === "land_use") {
        // Infrastructure ready for Uso de Suelo y Vegetación layers
        data = {
          status: "ready_for_integration",
          layer_type: "WMS",
          endpoints: {
            wms: "https://geoportal.inegi.org.mx/geoserver/uso_suelo_vegetacion/wms"
          },
          target_layers: ["uso_suelo_serie_vii"],
          description: "Clasificación de cobertura vegetal y asfalto urbano para modelar coeficientes de impermeabilidad de suelo."
        };
      } else {
        throw new Error(`Unknown action: '${action}' for INEGI provider.`);
      }

      if((action==='scince'||action==='marco_geoestadistico')&&!data?.exito)return {
        provider:this.getId(),status:'error',timestamp:new Date().toISOString(),confidence:0,payload:null,latency:Date.now()-start,
        metadata:{acquisitionStatus:data?.epistemicIntegrity?.acquisitionStatus??'FAILED',recordsCount:0},errors:['INEGI_TERRITORIAL_DATA_UNAVAILABLE'],
      };
      console.log(`[LOG] Provider: inegi | Action: ${action} | Status: ok | Duration: ${Date.now() - start}ms`);

      const normalized = GeoDataNormalizerEngine.normalize(this.getId(), action, data, lat, lng);
      const provenance = GeoDataNormalizerEngine.getProvenance(this.getId(), action, data, normalized);

      return {
        provider: this.getId(),
        status: "ok",
        timestamp: new Date().toISOString(),
        location: { lat, lng },
        confidence: normalized.confidence.score,
        payload: normalized,
        latency: Date.now() - start,
        metadata: { version: "2.1.0", ...(data?.status==='ready_for_integration'?{isConnectivityOnly:true,operationalMode:'CONNECTIVITY_ONLY',recordsCount:0}:{}), ...(action === "denue" ? { recordsCount: data.total, acquisitionStatus: data.epistemicIntegrity?.acquisitionStatus, coverage: data.coverage } : {}) },
        ...provenance
      };
    } catch (err: any) {
      console.error(`[LOG] Provider: inegi | Action: ${action} | Exception: ${err.message || String(err)}`);
      return {
        provider: this.getId(),
        status: "error",
        timestamp: new Date().toISOString(),
        confidence: 0,
        payload: null,
        latency: Date.now() - start,
        errors: [err.message || String(err)]
      };
    }
  }

  async healthCheck(): Promise<HealthCheckResult> {
    const start = Date.now();
    try {
      if (!this.isEnabled()) {
        return {
          isHealthy: false,
          latencyMs: Date.now() - start,
          details: "INEGI Provider is disabled via ENABLE_INEGI.",
          timestamp: new Date().toISOString(),
          authenticationStatus: "invalid",
          availability: 0
        };
      }

      const token = process.env.INEGI_DENUE_TOKEN;
      if (!token) {
        return {
          isHealthy: false,
          latencyMs: Date.now() - start,
          details: "Falta INEGI_DENUE_TOKEN en variables de entorno.",
          timestamp: new Date().toISOString(),
          authenticationStatus: "invalid",
          availability: 0,
          recordsCount: 0
        };
      }

      const data = await queryDenue(21.8818, -102.2950, 10);
      const recordsCount = data.unidades.length;

      return {
        isHealthy: true,
        latencyMs: Date.now() - start,
        details: recordsCount ? "DENUE respondió con establecimientos válidos dentro del radio." : "DENUE respondió correctamente; sin establecimientos utilizables en el radio de prueba.",
        timestamp: new Date().toISOString(),
        authenticationStatus: "valid",
        availability: 100,
        recordsCount
      };
    } catch (err: any) {
      const failure = classifyExternalFailure(err).failure;
      return {
        isHealthy: false,
        latencyMs: Date.now() - start,
        details: failure.message,
        timestamp: new Date().toISOString(),
        authenticationStatus: failure.reason === "AUTH_FAILED" || failure.httpStatus === 403 ? "invalid" : "unknown",
        availability: 0
      };
    }
  }
}
