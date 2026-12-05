import { NextRequest, NextResponse } from "next/server";
import { buildWa5Tasking, wa5Client, type Wa5Tasking } from "@/services/wa5Client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface IncomingGroupSummary {
  id?: string;
  alias?: string;
  groupRef?: string;
  status?: string;
  municipio?: string;
  colonia?: string;
  tags?: string[];
  observeText?: boolean;
  observeImages?: boolean;
}

function buildGroupSyncTasking(_groups: IncomingGroupSummary[]): Wa5Tasking {
  const now = new Date();
  const dateTo = now.toISOString().slice(0, 10);
  const dateFrom = "2015-01-01";

  return buildWa5Tasking({
    schema: "INTELLIGENCE_TASKING_V1",
    tasking_id: `wa-grupos-sync-${dateTo.replace(/-/g, "")}`,
    scope_tags: [],
    date_from: dateFrom,
    date_to: dateTo,
    municipio_key: null,
    colonia: null,
    event_keywords: [],
    include_pending: true,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as { groups?: unknown };
    const groups = Array.isArray(body?.groups) ? (body.groups as IncomingGroupSummary[]) : [];

    let tasking: Wa5Tasking;
    try {
      tasking = buildGroupSyncTasking(groups);
    } catch {
      return NextResponse.json(
        {
          ok: false,
          status: "TASKING_UNAVAILABLE",
          message: "No fue posible construir el encargo (INTELLIGENCE_TASKING_V1) para los grupos seleccionados.",
          gaps: [{ code: "TASKING_UNAVAILABLE", message: "Parámetros de tarea inválidos para consulta WA-5." }],
          evidence: [],
          technicalAnnexRef: null,
          checkedAt: new Date().toISOString(),
        },
        { status: 200 }
      );
    }

    const result = await wa5Client(tasking);
    const checkedAt = new Date().toISOString();

    if (result.status !== "AVAILABLE") {
      const primaryGap = result.intelligence_gaps[0];
      return NextResponse.json(
        {
          ok: false,
          status: result.status,
          code: primaryGap?.code ?? result.status,
          message:
            primaryGap?.message ??
            "Revisión completada con brecha de enlace operativa; la falta de respuesta no implica ausencia de hechos.",
          gaps: result.intelligence_gaps,
          evidence: [],
          technicalAnnexRef: null,
          checkedAt,
        },
        { status: 200 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        status: "AVAILABLE",
        message: "Enlace operativo WA-5 verificado y sincronizado.",
        gaps: result.docA.intelligence_gaps,
        evidence: result.docA.curated_evidence,
        technicalAnnexRef: result.docA.technical_annex_ref,
        includedReportIds: result.technicalAnnex.included_report_ids,
        checkedAt,
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        status: "API_UNAVAILABLE",
        code: "API_UNAVAILABLE",
        message: "No se incorporaron reportes WA en esta ejecución. La indisponibilidad no demuestra ausencia de antecedentes.",
        gaps: [{ code: "API_UNAVAILABLE", message: "Error interno al consultar el enlace operativo WA-5." }],
        evidence: [],
        technicalAnnexRef: null,
        checkedAt: new Date().toISOString(),
      },
      { status: 200 }
    );
  }
}