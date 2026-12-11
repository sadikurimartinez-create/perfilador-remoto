import {searchPerfiladorCircleProviders} from '@/services/perfiladorCircleProviders';
import {perfiladorInterestRadius,perfiladorAnalysisArea} from '@/utils/perfiladorAnalysisArea';
import {cookies} from 'next/headers';
import {authorizeInstitutionalProjectAccess} from '@/services/institutionalProjectAccessService';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {validAuthorizationId} from '@/services/institutionalAuthorizationProjectionService';
import {resolvePerfiladorSweepGeography} from '@/services/perfiladorMultimodalSweep';
import { NextResponse } from "next/server";
import { analyzeBrokenWindowsWithVision } from "@/lib/googleVision";
import { searchPlacesAround } from "@/lib/googlePlaces";
import { searchDenueAround } from "@/lib/denueInegi";
import {
  buildConflictPoints,
  buildIrregularBusinesses
} from "@/lib/environmentProfile";
import { getPool } from "@/lib/db";
import { buildStreetViewUrl } from "@/lib/legacy/googleStreetView";

type PhotoPayload = {
  id: string;
  lat: number | null;
  lng: number | null;
  tipo: string;
  comentario: string;
  imageBase64?: string;
};

type RequestBody = {
  projectId: string;
  photos: PhotoPayload[];
  analysisRadius?: number;
  /** Polígono de análisis trazado manualmente (opcional). */
  analysisPolygon?: { lat: number; lng: number }[];
  /** POIs manuales trazados por el analista (opcional). */
  manualPois?: { lat: number; lng: number; label?: string }[];
};

export async function POST(req: Request) {
  try {
    if(req.headers.get('origin')!==new URL(req.url).origin)return NextResponse.json({error:'Solicitud no permitida.'},{status:403});
    const body = (await req.json()) as RequestBody;
    const access=await authorizeInstitutionalProjectAccess({projectId:body.projectId,sessionToken:(await cookies()).get('ceipol_session')?.value,action:'WRITE'});
    if(!access.allowed)return NextResponse.json({error:'No tienes acceso a este expediente.'},{status:403});
    const canonical=resolvePerfiladorSweepGeography(access.project.canonicalGeography);
    const { photos, analysisPolygon, manualPois } = body;

    if (!Array.isArray(photos) || photos.length === 0 || photos.length > 40) {
      return NextResponse.json(
        { error: "Se requiere un array 'photos' con al menos un elemento." },
        { status: 400 }
      );
    }

    for(const photo of photos){
      if(!validAuthorizationId(photo?.id))return NextResponse.json({error:'Selecciona imágenes guardadas en este expediente.'},{status:400});
      let saved=await getInstitutionalAdminDb().doc('projects/'+access.projectId+'/photos/'+photo.id).get();
      if(!saved.exists)saved=await getInstitutionalAdminDb().doc('projects/'+access.projectId+'/documents/'+photo.id).get();
      const record=saved.data();
      if(!saved.exists||!record||record.deleted||record.lifecycleDeletionPending||record.projectId&&record.projectId!==access.projectId)return NextResponse.json({error:'La imagen no está disponible en este expediente.'},{status:409});
      if(photo.imageBase64&&(typeof photo.imageBase64!=='string'||photo.imageBase64.length>2500000||!/^[A-Za-z0-9+/]+={0,2}$/.test(photo.imageBase64)))return NextResponse.json({error:'Imagen no válida.'},{status:400});
      photo.lat=typeof record.lat==='number'&&Number.isFinite(record.lat)&&Math.abs(record.lat)<=90?record.lat:null;
      photo.lng=typeof record.lng==='number'&&Number.isFinite(record.lng)&&Math.abs(record.lng)<=180?record.lng:null;
      photo.tipo=typeof record.tipo==='string'?record.tipo:'Sin clasificación';
      photo.comentario=typeof record.comentario==='string'?record.comentario:typeof record.context==='string'?record.context:'';
    }
    if(photos.reduce((n,p)=>n+(p.imageBase64?.length||0),0)>8000000)return NextResponse.json({error:'Selecciona menos imágenes para este barrido.'},{status:400});
    const radiusMeters=perfiladorInterestRadius(access.project);
    const centerLat=canonical.center.lat,centerLng=canonical.center.lng;
    const visionPromises = photos.map(async (p) => {
      if (!p.imageBase64)
        return { photoId: p.id, visionLabels: [] as string[], raw: null };
      const result = await analyzeBrokenWindowsWithVision({
        imageBase64: p.imageBase64
      }).catch((err) => {
        console.error(
          "[api/analyze-selection] Vision error detallado para foto",
          p.id,
          err
        );
        return null;
      });
      const labels = result?.etiquetasRelevantes ?? [];
      return {
        photoId: p.id,
        visionLabels: labels,
        raw: result,
        available: result!==null
      };
    });

    const {places:placesResult,denue:denueResult}=await searchPerfiladorCircleProviders(perfiladorAnalysisArea({canonicalGeography:canonical.geography})!);

    // Incidencia histórica en el radio alrededor del clúster de fotos
    let delitosCercanos: any[] = [];
    let historicalAvailable=true;
    try {
      const dbQueryPromise = getPool().query(
        `
        SELECT
          incidente,
          rango_horario,
          ST_Y(geometria::geometry) AS lat,
          ST_X(geometria::geometry) AS lng
        FROM incidencia_estadistica
        WHERE ST_DWithin(
          geometria,
          ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
          $3
        )
      `,
        [centerLng, centerLat, radiusMeters]
      );

      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Timeout en la base de datos (5s)")), 5000)
      );

      const raceResult = await Promise.race([dbQueryPromise, timeoutPromise]) as any;
      delitosCercanos = raceResult.rows || [];
    } catch (err) {
      console.error(
        "[api/analyze-selection] Error en consulta histórica o timeout de DB:",
        err
      );
      historicalAvailable=false;
      delitosCercanos = [];
    }

    const resumenPorDelito = new Map<string, number>();
    const resumenPorRango = new Map<string, number>();

    for (const row of delitosCercanos) {
      const tipo = row.incidente as string;
      const rango = (row.rango_horario as string) ?? "Sin rango definido";
      resumenPorDelito.set(tipo, (resumenPorDelito.get(tipo) ?? 0) + 1);
      resumenPorRango.set(rango, (resumenPorRango.get(rango) ?? 0) + 1);
    }

    const totalDelitos = delitosCercanos.length;

    const resumenTextoDelitos =
      !historicalAvailable ? "La consulta histórica no estuvo disponible; no se interpreta como ausencia de incidentes." : totalDelitos === 0
        ? "En el radio analizado no se registran incidentes históricos en la base de incidencia_estadistica."
        : `En un radio de ${radiusMeters} m alrededor de las evidencias se registran ${totalDelitos} incidentes históricos: ` +
          Array.from(resumenPorDelito.entries())
            .map(([tipo, n]) => `${n} × ${tipo}`)
            .join(", ") +
          ". Los rangos horarios predominantes son: " +
          Array.from(resumenPorRango.entries())
            .map(([rango, n]) => `${n} × ${rango}`)
            .join(", ") +
          ".";

    const perPhotoFindings = await Promise.all(visionPromises);

    const comerciosIrregulares = buildIrregularBusinesses(placesResult, denueResult);
    const atractoresDelito = buildConflictPoints(placesResult, 100);

    const comentariosTexto = photos
      .map((p) => `[${p.tipo}] ${p.comentario || "(sin comentario)"}`)
      .join("\n");
    const visionResumen = perPhotoFindings
      .map((f) => f.visionLabels?.join(", ") ?? "—")
      .join(" | ");
    const irregularesResumen =
      comerciosIrregulares.posiblesIrregulares.length > 0
        ? `Establecimientos con diferencias entre directorios, pendientes de verificación: ${comerciosIrregulares.posiblesIrregulares.map((i) => i.lugarGoogle.nombre).join("; ")}.`
        : "";
    const conflictosResumen =
      atractoresDelito.puntosConflictoEscuelaAlcohol.length > 0
        ? atractoresDelito.resumen
        : "";

    const unifiedProfile = [
      "Perfil ambiental de las evidencias seleccionadas:",
      "Consulta contextual en un radio de "+radiusMeters+" m desde el centro confirmado del expediente; no acredita cobertura completa de toda la geografía.",
      ...(!placesResult?["Google Places no estuvo disponible en esta consulta."]:[]),
      ...(!denueResult?["DENUE no estuvo disponible en esta consulta."]:[]),
      "",
      "Comentarios del investigador:",
      comentariosTexto,
      "",
      "Indicadores Vision (Ventanas Rotas):",
      visionResumen || "Sin datos de visión.",
      "",
      irregularesResumen,
      conflictosResumen,
      "",
      "Estadística histórica de incidencia en el área:",
      resumenTextoDelitos
    ]
      .filter(Boolean)
      .join("\n");

    const heatmapData = photos.filter(p=>p.lat!==null&&p.lng!==null).map((p) => ({
      lat: p.lat,
      lng: p.lng,
      weight: 1
    }));

    const historicalCrimes = delitosCercanos.map((row: any) => ({
      lat: Number(row.lat),
      lng: Number(row.lng),
      tipoDelito: row.incidente as string,
      rangoHorario: (row.rango_horario as string) ?? null
    }));

    const pois = placesResult
      ? [
          ...placesResult.escuelas.map((p) => ({ lat: p.lat, lng: p.lng, name: p.nombre, category: p.categoria })),
          ...placesResult.expendiosAlcohol.map((p) => ({ lat: p.lat, lng: p.lng, name: p.nombre, category: p.categoria })),
          ...placesResult.chatarrerasOTalleres.map((p) => ({ lat: p.lat, lng: p.lng, name: p.nombre, category: p.categoria })),
          ...placesResult.otros.map((p) => ({ lat: p.lat, lng: p.lng, name: p.nombre, category: p.categoria }))
        ]
      : [];

    // Generar lugares de acecho virtuales con imágenes reales de Google Street View dividido en tres categorías tácticas
    // Helper para limitar imágenes entre 2 y 4 de forma segura
    function validateStreetViewCategoryLimit(
      images: Array<{ name: string; observed: string; streetViewUrl: string; lat: number; lng: number }>,
      categoryType: "hideout" | "graffiti" | "denue_interest"
    ) {
      if (images.length === 0) return [];
      if (images.length === 1) {
        const base = images[0];
        const offsetSvUrl = buildStreetViewUrl(base.lat, base.lng, { heading: 180 });
        return [
          {
            ...base,
            streetViewCategory: categoryType,
            streetViewSource: "Google Street View",
            analysisType: "STREET_VIEW"
          },
          {
            ...base,
            name: `${base.name} (Perspectiva de Cobertura)`,
            observed: `${base.observed} Vista de contra-ángulo para cobertura vial de 180 grados.`,
            streetViewUrl: offsetSvUrl || base.streetViewUrl,
            streetViewCategory: categoryType,
            streetViewSource: "Google Street View",
            analysisType: "STREET_VIEW"
          }
        ];
      }
      
      const mapped = images.map(img => ({
        ...img,
        streetViewCategory: categoryType,
        streetViewSource: "Google Street View",
        analysisType: "STREET_VIEW"
      }));
      
      if (mapped.length > 4) {
        return mapped.slice(0, 4);
      }
      return mapped;
    }

    // 1. CATEGORÍA 1: Lugares de acecho o escondite (hideout)
    const hideoutImages: Array<{
      name: string;
      observed: string;
      streetViewUrl: string;
      lat: number;
      lng: number;
    }> = [];

    // 2. CATEGORÍA 2: Grafitis (graffiti)
    const graffitiImages: Array<{
      name: string;
      observed: string;
      streetViewUrl: string;
      lat: number;
      lng: number;
    }> = [];

    // 3. CATEGORÍA 3: Negocios estratégicos DENUE (denue_interest)
    const rawDenueUnits = denueResult?.unidades || [];
    const denueCandidates: any[] = [];

    for (const unit of rawDenueUnits) {
      const nameLower = unit.nombre.toLowerCase();
      const activityLower = (unit.actividad || "").toLowerCase();
      
      let isPriority = false;
      let matchedCategory = "";
      let matchedDesc = "";

      // 1. Bares / Cantinas / Expendios de alcohol
      if (
        nameLower.includes("bar") || nameLower.includes("cantina") || nameLower.includes("expendio") || 
        nameLower.includes("cerveza") || nameLower.includes("licor") || nameLower.includes("depósito") || 
        nameLower.includes("alcohol") || nameLower.includes("bebidas") || nameLower.includes("pub") || 
        nameLower.includes("discoteca") || nameLower.includes("vinatería") || nameLower.includes("modelorama") ||
        activityLower.includes("bar") || activityLower.includes("cantina") || activityLower.includes("alcohol") || 
        activityLower.includes("cerveza") || activityLower.includes("licores")
      ) {
        isPriority = true;
        matchedCategory = "Bares, Cantinas y Expendios de Alcohol";
        matchedDesc = `Establecimiento comercial de venta/consumo de alcohol catalogado en DENUE (${unit.nombre}). Su actividad aporta contexto; no acredita vinculación delictiva.`;
      }
      // 2. Chatarreras / Talleres / Autopartes
      else if (
        nameLower.includes("chatarrera") || nameLower.includes("taller") || nameLower.includes("autopartes") || 
        nameLower.includes("mecánico") || nameLower.includes("deshuesadero") || nameLower.includes("refacciones") || 
        nameLower.includes("vulcanizadora") ||
        activityLower.includes("chatarrera") || activityLower.includes("taller") || activityLower.includes("automotriz") || 
        activityLower.includes("autopartes")
      ) {
        isPriority = true;
        matchedCategory = "Chatarreras, Talleres y Autopartes";
        matchedDesc = `Establecimiento de giros mecánicos o reciclaje registrado en DENUE (${unit.nombre}). Su actividad aporta contexto; no acredita irregularidades.`;
      }
      // 3. Casas de empeño / Préstamos
      else if (
        nameLower.includes("empeño") || nameLower.includes("préstamo") || nameLower.includes("prendario") || 
        nameLower.includes("pawn") || nameLower.includes("crédito") || nameLower.includes("financiera") || 
        nameLower.includes("monte de piedad") ||
        activityLower.includes("empeño") || activityLower.includes("prendario") || activityLower.includes("financiera")
      ) {
        isPriority = true;
        matchedCategory = "Casas de Empeño y Préstamos";
        matchedDesc = `Negocio prendario o de préstamos registrado en DENUE (${unit.nombre}). Punto de interés por flujo de efectivo, empeños o transacciones rápidas.`;
      }
      // 4. Moteles / Hospedaje de paso
      else if (
        nameLower.includes("motel") || nameLower.includes("hotel") || nameLower.includes("hospedaje") || 
        nameLower.includes("alojamiento") || nameLower.includes("posada") ||
        activityLower.includes("hotel") || activityLower.includes("motel") || activityLower.includes("hospedaje")
      ) {
        isPriority = true;
        matchedCategory = "Moteles y Hospedaje de Paso";
        matchedDesc = `Establecimiento de alojamiento/motel registrado en DENUE (${unit.nombre}). Su actividad aporta contexto; no acredita ocultamiento.`;
      }

      if (isPriority) {
        const svUrl = buildStreetViewUrl(unit.lat, unit.lng);
        if (svUrl) {
          denueCandidates.push({
            name: `${unit.nombre} (${matchedCategory})`,
            observed: matchedDesc,
            streetViewUrl: svUrl,
            lat: unit.lat,
            lng: unit.lng
          });
        }
      }
    }

    const denueImages = validateStreetViewCategoryLimit(denueCandidates, "denue_interest");

    // Combinar en flat list para compatibilidad total con PhotoAlbum actual y reportEngine
    // ADR-020.34 C3: productive Street View candidates must be
    // source-grounded. Synthetic hideout/graffiti coordinates are prohibited.
    const tacticalStreetViews = [...denueImages];

    const streetViewCategories = [
      {
        category: "hideout" as const,
        images: hideoutImages
      },
      {
        category: "graffiti" as const,
        images: graffitiImages
      },
      {
        category: "denue_interest" as const,
        images: denueImages
      }
    ];

    const fresh=await authorizeInstitutionalProjectAccess({projectId:body.projectId,sessionToken:(await cookies()).get('ceipol_session')?.value,action:'WRITE'});
    if(!fresh.allowed||resolvePerfiladorSweepGeography(fresh.project.canonicalGeography).fingerprint!==canonical.fingerprint)return NextResponse.json({error:'El expediente cambió durante la consulta. Vuelve a intentarlo.'},{status:409});
    return NextResponse.json(
      {
        sourceAvailability:{historical:historicalAvailable,places:!!placesResult,denue:!!denueResult},
        perPhotoFindings,
        unifiedProfile,
        heatmapData,
        historicalCrimes,
        pois,
        tacticalStreetViews,
        streetViewCategories,
        analysisPolygon: analysisPolygon ?? null,
        manualPois: manualPois ?? [],
        raw: {
          atractoresDelito,
          comerciosIrregulares
        }
      },
      { status: 200,headers:{"Cache-Control":"no-store"} }
    );
  } catch (error) {
    console.error("[api/analyze-selection] Error:", error);
    return NextResponse.json(
      { error: "Error interno al analizar la selección." },
      { status: 500 }
    );
  }
}
