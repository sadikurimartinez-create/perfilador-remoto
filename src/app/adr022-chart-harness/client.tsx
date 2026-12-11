"use client";

import { useEffect, useState } from "react";
import { buildCrimeIncidenceInstitutionalVisualSpecifications } from "@/utils/crimeIncidenceInstitutionalVisualProducer";
import { materializeCrimeIncidenceInstitutionalCharts } from "@/utils/crimeIncidenceInstitutionalChartMaterializer";

declare global {
  interface Window {
    __ADR022_CHART_HARNESS__?: unknown;
  }
}

export default function Adr022ChartHarnessClient() {
  const [result, setResult] = useState<unknown>({ status: "RUNNING" });

  useEffect(() => {
    void (async () => {
      try {
        const projection = {
          metrics: {
            frequency: {
              totalRecords: 5,
              byIncidentType: [
                { value: "ROBO", count: 3 },
                { value: "DAÑO EN LAS COSAS", count: 2 },
              ],
            },
            percentage: {
              byIncidentType: [
                { value: "ROBO", percentage: 60 },
                { value: "DAÑO EN LAS COSAS", percentage: 40 },
              ],
            },
            distribution: {
              byOccurredDate: [
                { value: "2026-09-24", count: 1 },
                { value: "2026-09-25", count: 2 },
                { value: "2026-09-26", count: 2 },
              ],
            },
          },
          datasetReference: { datasetId: "incidencia_estadistica" },
          sourceQuery: null,
          limitations: [],
          lineage: { dataset: "incidencia_estadistica" },
        } as any;
        const specifications = buildCrimeIncidenceInstitutionalVisualSpecifications(projection);
        const assets = await materializeCrimeIncidenceInstitutionalCharts(specifications.charts);
        const value = {
          status: "PASS",
          specifications: specifications.charts.map((item) => ({
            visualId: item.metadata.visualId,
            chartType: item.chartType,
            kind: item.kind,
            points: item.data.length,
          })),
          assets: assets.map((item) => ({
            ...item,
            dataUrlLength: item.dataUrl.length,
          })),
        };
        window.__ADR022_CHART_HARNESS__ = value;
        setResult(value);
      } catch (error) {
        const value = {
          status: "FAIL",
          error: error instanceof Error ? error.message : String(error),
        };
        window.__ADR022_CHART_HARNESS__ = value;
        setResult(value);
      }
    })();
  }, []);

  return <pre id="result">{JSON.stringify(result, null, 2)}</pre>;
}



