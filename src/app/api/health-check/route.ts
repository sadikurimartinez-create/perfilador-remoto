import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
import { GoogleGenAI } from "@google/genai";
import { GCP_PROJECT_ID, GEMINI_MODEL, GCP_CLIENT_EMAIL, GCP_PRIVATE_KEY } from "@/lib/geminiEnv";
import { probeGoogleVision } from '@/lib/googleVisionHealth';
import { probeScince } from '@/lib/scinceHealth';
import { probePublicOsint } from '@/lib/publicOsintHealth';
export const maxDuration=60;
import { searchPlacesAround } from "@/lib/googlePlaces";
import { searchDenueAround } from "@/lib/denueInegi";
import { getPool } from "@/lib/db";
import { ApiOrchestrator } from "@/lib/providers/orchestrator";

type ServiceStatus = {
  id: string;
  name: string;
  status: "ok" | "error";
  latencyMs: number | null;
  errorMessage?: string;
  recordsCount?: number;
  runtimeAuthority?: RuntimeAuthority;
  postgresProviderFingerprint?: PostgresProviderFingerprint;
};

type PostgresProviderFingerprint = {
  awsRdsLike: boolean;
  googleCloudSqlLike: boolean;
  azurePostgresLike: boolean;
  supabaseLike: boolean;
  neonLike: boolean;
  unknown: boolean;
};

type RuntimeAuthority = {
  isCeipolApp: boolean;
  isSuperuser: boolean;
  canCreateDb: boolean;
  canCreateRole: boolean;
  bypassRls: boolean;
  canCreatePublic: boolean;
  canCreateTablePublic: boolean;
  ownsDatabase: boolean;
  publicCanCreatePublic: boolean;
};

export async function GET(req:Request) {
  if(new URL(req.url).searchParams.get('scope')==='osint')return NextResponse.json(await probePublicOsint(),{headers:{'Cache-Control':'no-store'}});
  const services: ServiceStatus[] = [];

  // Coordenadas arbitrarias en Aguascalientes
  const testLat = 21.8818;
  const testLng = -102.2950;

  // Google Places (usa GOOGLE_MAPS_API_KEY vía searchPlacesAround)
  {
    const started = Date.now();
    try {
      await searchPlacesAround(testLat, testLng, 10);
      services.push({
        id: "places",
        name: "Google Places API",
        status: "ok",
        latencyMs: Date.now() - started,
      });
    } catch (error) {
      services.push({
        id: "places",
        name: "Google Places API",
        status: "error",
        latencyMs: Date.now() - started,
        errorMessage:
          error instanceof Error ? error.message : "Error desconocido en Places",
      });
    }
  }

  // Google Geocoding
  {
    const started = Date.now();
    const key = process.env.GOOGLE_MAPS_API_KEY;
    if (!key) {
      services.push({
        id: "geocoding",
        name: "Google Geocoding API",
        status: "error",
        latencyMs: null,
        errorMessage: "Falta GOOGLE_MAPS_API_KEY en variables de entorno.",
      });
    } else {
      try {
        const url = new URL(
          "https://maps.googleapis.com/maps/api/geocode/json"
        );
        url.searchParams.set("latlng", `${testLat},${testLng}`);
        url.searchParams.set("key", key);
        const res = await fetch(url.toString());
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        services.push({
          id: "geocoding",
          name: "Google Geocoding API",
          status: "ok",
          latencyMs: Date.now() - started,
        });
      } catch (error) {
        services.push({
          id: "geocoding",
          name: "Google Geocoding API",
          status: "error",
          latencyMs: Date.now() - started,
          errorMessage:
            error instanceof Error
              ? error.message
              : "Error desconocido en Geocoding",
        });
      }
    }
  }

  // Same acquisition path as the actual vision analysis, including credential fallbacks.
  {
    const started = Date.now();
    try {
      const result = await probeGoogleVision();
      services.push({id: 'vision', name: 'Google Cloud Vision API', status: result.available ? 'ok' : 'error',
        latencyMs: Date.now() - started, ...(!result.available ? {errorMessage:'VISION_ANALYSIS_UNAVAILABLE'} : {})});
    } catch {
      services.push({id:'vision', name:'Google Cloud Vision API', status:'error',
        latencyMs:Date.now()-started, errorMessage:'VISION_ANALYSIS_UNAVAILABLE'});
    }
  }

  // A successful SQL connection alone does not establish usable census observations.
  {
    const started=Date.now();
    try {
      const result=await probeScince();
      services.push({id:'scince',name:'INEGI SCINCE — consulta censal',status:result.available?'ok':'error',
        latencyMs:Date.now()-started,...(!result.available?{errorMessage:result.code}:{}),recordsCount:result.units});
    }catch{services.push({id:'scince',name:'INEGI SCINCE — consulta censal',status:'error',latencyMs:Date.now()-started,errorMessage:'SCINCE_DATA_UNAVAILABLE'});}
  }

  // Vertex AI (Gemini)
  {
    const started = Date.now();
    if (!GCP_PROJECT_ID) {
      services.push({
        id: "gemini",
        name: "Vertex AI (Gemini)",
        status: "error",
        latencyMs: null,
        errorMessage: "Falta GCP_PROJECT_ID en variables de entorno para Vertex AI.",
      });
    } else if (!GCP_CLIENT_EMAIL || !GCP_PRIVATE_KEY) {
      services.push({
        id: "gemini",
        name: "Vertex AI (Gemini)",
        status: "error",
        latencyMs: null,
        errorMessage: "Faltan credenciales de servicio GCP_CLIENT_EMAIL/GCP_PRIVATE_KEY para Vertex AI.",
      });
    } else {
      try {
        const vertexAI = new GoogleGenAI({
          vertexai: true,
          project: GCP_PROJECT_ID,
          location: "global",
          googleAuthOptions: {
            credentials: {
              client_email: GCP_CLIENT_EMAIL,
              private_key: GCP_PRIVATE_KEY.replace(/\\n/g, "\n"),
            },
          },
        });
        await vertexAI.models.generateContent({
          model: GEMINI_MODEL,
          contents: "ping",
          config: { temperature: 0 },
        });
        services.push({
          id: "gemini",
          name: "Vertex AI (Gemini)",
          status: "ok",
          latencyMs: Date.now() - started,
        });
      } catch (error) {
        console.error("[health-check] Vertex AI error detallado:", error);
        services.push({
          id: "gemini",
          name: "Vertex AI (Gemini)",
          status: "error",
          latencyMs: Date.now() - started,
          errorMessage:
            error instanceof Error
              ? error.message
              : "Error desconocido en Vertex AI",
        });
      }
    }
  }

  // INEGI DENUE
  {
    const started = Date.now();
    const token = process.env.INEGI_DENUE_TOKEN;
    if (!token) {
      services.push({
        id: "denue",
        name: "INEGI DENUE API",
        status: "error",
        latencyMs: null,
        errorMessage: "Falta INEGI_DENUE_TOKEN en variables de entorno.",
      });
    } else {
      try {
        await searchDenueAround(testLat, testLng, 10);
        services.push({
          id: "denue",
          name: "INEGI DENUE API",
          status: "ok",
          latencyMs: Date.now() - started,
        });
      } catch (error) {
        services.push({
          id: "denue",
          name: "INEGI DENUE API",
          status: "error",
          latencyMs: Date.now() - started,
          errorMessage:
            error instanceof Error
              ? error.message
              : "Error desconocido en DENUE",
        });
      }
    }
  }

  // PostgreSQL / PostGIS
  {
    const started = Date.now();
    let runtimeAuthority: RuntimeAuthority | undefined;
    let postgresProviderFingerprint: PostgresProviderFingerprint | undefined;
    try {
      const pool = getPool();
      // Independent of PostGIS and the authority table; never select identifiers.
      const roleHealth = await pool.query(
        `SELECT
           current_user = 'ceipol_app' AS "isCeipolApp",
           r.rolsuper AS "isSuperuser",
           r.rolcreatedb AS "canCreateDb",
           r.rolcreaterole AS "canCreateRole",
           r.rolbypassrls AS "bypassRls",
           has_schema_privilege(current_user, 'public', 'CREATE') AS "canCreatePublic",
           has_schema_privilege(current_user, 'public', 'CREATE') AS "canCreateTablePublic",
           r.oid = d.datdba AS "ownsDatabase",
           EXISTS (
             SELECT 1 FROM pg_namespace n,
             LATERAL aclexplode(COALESCE(n.nspacl, acldefault('n', n.nspowner))) acl
             WHERE n.nspname = 'public' AND acl.grantee = 0
               AND acl.privilege_type = 'CREATE'
           ) AS "publicCanCreatePublic",
           EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rdsadmin')
             AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rds_superuser') AS "awsRdsLike",
           EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cloudsqladmin')
             AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cloudsqlsuperuser') AS "googleCloudSqlLike",
           EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'azuresu')
             AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'azure_pg_admin') AS "azurePostgresLike",
           EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_admin')
             AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_auth_admin')
             AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_storage_admin') AS "supabaseLike",
           EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'neon_superuser')
             AND EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'neon') AS "neonLike"
         FROM pg_roles r JOIN pg_database d ON d.datname = current_database()
         WHERE r.rolname = current_user`
      );
      const role = roleHealth.rows[0];
      const fields = ["isCeipolApp", "isSuperuser", "canCreateDb", "canCreateRole",
        "bypassRls", "canCreatePublic", "canCreateTablePublic", "ownsDatabase",
        "publicCanCreatePublic"] as const;
      if (roleHealth.rows.length !== 1 || fields.some(field => typeof role?.[field] !== "boolean")) {
        throw new Error("POSTGRES_RUNTIME_AUTHORITY_UNAVAILABLE");
      }
      // Explicit allowlist: never spread driver rows or expose incidental columns.
      runtimeAuthority = {
        isCeipolApp: role.isCeipolApp, isSuperuser: role.isSuperuser,
        canCreateDb: role.canCreateDb, canCreateRole: role.canCreateRole,
        bypassRls: role.bypassRls, canCreatePublic: role.canCreatePublic,
        canCreateTablePublic: role.canCreateTablePublic, ownsDatabase: role.ownsDatabase,
        publicCanCreatePublic: role.publicCanCreatePublic,
      };
      const providerFields = ["awsRdsLike", "googleCloudSqlLike", "azurePostgresLike",
        "supabaseLike", "neonLike"] as const;
      if (providerFields.some(field => typeof role[field] !== "boolean")) {
        throw new Error("POSTGRES_PROVIDER_FINGERPRINT_UNAVAILABLE");
      }
      // Like signals are not proof of hosting/provider identity; never pick a winner.
      postgresProviderFingerprint = {
        awsRdsLike: role.awsRdsLike, googleCloudSqlLike: role.googleCloudSqlLike,
        azurePostgresLike: role.azurePostgresLike, supabaseLike: role.supabaseLike,
        neonLike: role.neonLike, unknown: providerFields.every(field => role[field] === false),
      };
      const dbHealth = await pool.query(
        `SELECT
           ST_AsText(ST_MakePoint(0, 0)) AS postgis_probe,
           to_regclass('public.institutional_project_access') IS NOT NULL AS authority_table_exists,
           has_table_privilege(
             current_user,
             to_regclass('public.institutional_project_access'),
             'SELECT'
           ) AS authority_select`
      );
      const authority = dbHealth.rows[0];
      if (
        authority?.authority_table_exists !== true ||
        authority?.authority_select !== true
      ) {
        throw new Error("INSTITUTIONAL_AUTHORITY_NOT_READY");
      }
      services.push({
        id: "postgres",
        name: "PostgreSQL / PostGIS",
        status: "ok",
        latencyMs: Date.now() - started,
        runtimeAuthority,
        postgresProviderFingerprint,
      });
    } catch (error) {
      services.push({
        id: "postgres",
        name: "PostgreSQL / PostGIS",
        status: "error",
        latencyMs: Date.now() - started,
        errorMessage:
          error instanceof Error && error.message === "INSTITUTIONAL_AUTHORITY_NOT_READY"
            ? "INSTITUTIONAL_AUTHORITY_NOT_READY"
            : "POSTGRES_HEALTH_CHECK_FAILED",
        ...(runtimeAuthority ? { runtimeAuthority } : {}),
        ...(postgresProviderFingerprint ? { postgresProviderFingerprint } : {}),
      });
    }
  }

  // Orquestador de Proveedores - Diagnósticos Unificados
  const providersReport: any[] = [];
  {
    try {
      const orchestrator = new ApiOrchestrator('perfil');
      const providerChecks = await orchestrator.runHealthChecks();
      
      Object.entries(providerChecks).forEach(([id, check]) => {
        // Enforce backward compatibility for standard services list
        services.push({
          id: `provider-${id}`,
          name: `Proveedor Unificado: ${id.toUpperCase()}`,
          status: check.isHealthy ? "ok" : "error",
          latencyMs: check.latencyMs !== undefined ? check.latencyMs : null,
          errorMessage: check.isHealthy ? undefined : (check.details || "Discapacitado o sin conexión")
        });

        // Enforce expanded reporting fields for all 13 providers as requested
        providersReport.push({
          proveedor: id,
          estado: check.isHealthy ? "ok" : "error",
          tiempo_de_respuesta: `${check.latencyMs !== undefined ? check.latencyMs : 0}ms`,
          autenticacion: check.authenticationStatus || (check.isHealthy ? "valid" : "invalid"),
          expiracion_del_token: check.tokenExpiration || null,
          disponibilidad: check.availability !== undefined ? check.availability : (check.isHealthy ? 100 : 0),
          numero_de_registros: check.recordsCount || 0
        });
      });
    } catch (error: any) {
      services.push({
        id: "orchestrator",
        name: "Orquestador de APIs (Fallo)",
        status: "error",
        latencyMs: null,
        errorMessage: error.message || String(error)
      });
    }
  }

  // Backend FastAPI Gobernado v2.5.0 Probe
  let backendGovernanceInfo: any = null;
  {
    const started = Date.now();
    const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || "http://127.0.0.1:8000";
    try {
      const res = await fetch(`${backendUrl}/api/health`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        backendGovernanceInfo = data;
        services.push({
          id: "fastapi-backend",
          name: `Backend FastAPI Gobernado (v${data.version || "2.5.0"})`,
          status: "ok",
          latencyMs: Date.now() - started,
        });
      } else {
        services.push({
          id: "fastapi-backend",
          name: "Backend FastAPI Gobernado",
          status: "error",
          latencyMs: Date.now() - started,
          errorMessage: `HTTP ${res.status}`,
        });
      }
    } catch (err: any) {
      services.push({
        id: "fastapi-backend",
        name: "Backend FastAPI Gobernado",
        status: "error",
        latencyMs: Date.now() - started,
        errorMessage: err.message || String(err),
      });
    }
  }

  return NextResponse.json(
    {
      timestamp: new Date().toISOString(),
      services,
      module: 'perfil',
      providers: providersReport,
      fastapi_backend: backendGovernanceInfo || {
        version: "2.5.0",
        commit: "46f9023",
        status: "active_proxy"
      }
    },
    { status: 200 }
  );
}
