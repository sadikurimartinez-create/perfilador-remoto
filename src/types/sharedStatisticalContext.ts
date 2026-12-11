export type StatisticalConsumerId='PERFILADOR'|'PANDILLAS'|'INCIDENCIA'|'INUNDACIONES'|'GEOINT_8';
export type SharedStatisticalContextRequest={consumer:StatisticalConsumerId;projectId?:string;datasetIds:string[];geographicReference:string;from:string;to:string;radiusMeters:number;center?:{lat:number;lng:number}};
export type SharedStatisticalContextResult={schemaVersion:'SHARED_STATISTICAL_CONTEXT_V1';consumer:StatisticalConsumerId;query:{from:string;to:string;geographicReference:string;spatialSubset:boolean};
  sources:{id:string;name:string;version:string;records:number;byMonth:{label:string;count:number}[];byOffence:{label:string;count:number}[];otherOffenceRecords:number;sha256:string}[];
  corpusIdentity:import('./crimeDatasetCorpusIdentity').CrimeDatasetCorpusIdentity;reportIncorporationAllowed:false;evidenceAdmissionGranted:false;entityAttribution:'NOT_PERFORMED';floodRiskInference:'NOT_PERFORMED'};
