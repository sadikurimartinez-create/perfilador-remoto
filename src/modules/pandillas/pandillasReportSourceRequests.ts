import {googleWebCriteriaFromReportPlan,type GoogleWebReportCriteria} from '@/lib/googleWebCriteria';
import {rssCriteriaFromReportPlan,type RssReportCriteria} from '@/lib/rssReportCriteria';
import {buildReportAcquisitionRequirements,type ReportAcquisitionRequirement} from './pandillasReportAcquisitionPlan';
import {parsePandillasReportPlan,parseReportIncidenceOffences,type ReportSourceId} from './pandillasReportPlan';

type RequestBase = {
  schemaVersion:'PANDILLAS_REPORT_SOURCE_REQUEST_V1';
  requirement:ReportAcquisitionRequirement;
  allowAdditionalFactors:boolean;
  /** A criterion is not an acquired event, approved territory or execution permit. */
  acquisitionStatus:'NOT_EXECUTED';
};
export type ReportSourceRequest = RequestBase & (
  | {source:'google';binding:'GOOGLE_WEB_REPORT_CRITERIA_V1';criteria:GoogleWebReportCriteria}
  | {source:'rss';binding:'RSS_REPORT_CRITERIA_V1';criteria:RssReportCriteria}
  | {source:'denue'|'scince';binding:'INEGI_DENUE_CIRCLE_V1'|'INEGI_SCINCE_CIRCLE_V1';criteria:{instruction:string;periodMeaning:'DATASET_REFERENCE_YEAR_NOT_EVENT_FILTER'}}
  | {source:'places';binding:'GOOGLE_PLACES_CIRCLE_V1';criteria:{instruction:string;periodMeaning:'REVIEW_PUBLICATION_WHEN_KNOWN'}}
  | {source:'streetview';binding:'STREET_VIEW_ROAD_BATCH_V1';criteria:{instruction:string;maximumSamples:4;periodMeaning:'CAPTURE_MONTH_WHEN_AVAILABLE'}}
  | {source:'incidence';binding:'CRIME_INCIDENCE_POSTGIS_CIRCLE_V1';criteria:{offences:string[];from:string;to:string;instruction:string;periodMeaning:'SOURCE_RECORD_DATE'}}
  | {source:'dossier';binding:'DOSSIER_FIELD_INVENTORY_V1';criteria:{instruction:string;periodMeaning:'UNDATED_LEGACY_FIELDS_NOT_EVENT_FILTER'}}
  | {source:'documents';binding:'DOCUMENT_TEXT_EXTRACTION_V1';criteria:{instruction:string;periodMeaning:'DOCUMENT_DATE_NOT_ESTABLISHED_NO_EVENT_FILTER'}}
  | {source:Exclude<ReportSourceId,'google'|'rss'|'denue'|'scince'|'places'|'streetview'|'incidence'|'dossier'|'documents'>;binding:'SOURCE_ADAPTER_BINDING_PENDING';criteria:null}
);

/** Single deterministic compilation used by preparation and future dispatch.
 * Contains criteria only: no tokens, names, inferred coordinates or provider calls.
 * Pending adapters are explicit and cannot masquerade as executable requests.
 */
export function buildReportSourceRequests(value:unknown):ReportSourceRequest[] {
  const plan=parsePandillasReportPlan(value);
  return buildReportAcquisitionRequirements(plan).map(requirement=>{
    const base:RequestBase={schemaVersion:'PANDILLAS_REPORT_SOURCE_REQUEST_V1',requirement,
      allowAdditionalFactors:plan.allowAdditionalFactors,acquisitionStatus:'NOT_EXECUTED'};
    if(requirement.source==='google')return {...base,source:'google',binding:'GOOGLE_WEB_REPORT_CRITERIA_V1',
      criteria:googleWebCriteriaFromReportPlan(plan)};
    if(requirement.source==='rss')return {...base,source:'rss',binding:'RSS_REPORT_CRITERIA_V1',
      criteria:rssCriteriaFromReportPlan(plan)};
    if(requirement.source==='denue'||requirement.source==='scince')return {...base,source:requirement.source,
      binding:requirement.source==='denue'?'INEGI_DENUE_CIRCLE_V1':'INEGI_SCINCE_CIRCLE_V1',
      criteria:{instruction:plan.sourceInstructions[requirement.source]??'',periodMeaning:'DATASET_REFERENCE_YEAR_NOT_EVENT_FILTER'}};
    if(requirement.source==='places')return {...base,source:'places',binding:'GOOGLE_PLACES_CIRCLE_V1',criteria:{instruction:plan.sourceInstructions.places??'',periodMeaning:'REVIEW_PUBLICATION_WHEN_KNOWN'}};
    if(requirement.source==='streetview')return {...base,source:'streetview',binding:'STREET_VIEW_ROAD_BATCH_V1',criteria:{instruction:plan.sourceInstructions.streetview??'',maximumSamples:4,periodMeaning:'CAPTURE_MONTH_WHEN_AVAILABLE'}};
    if(requirement.source==='incidence')return {...base,source:'incidence',binding:'CRIME_INCIDENCE_POSTGIS_CIRCLE_V1',criteria:{offences:parseReportIncidenceOffences(plan.incidenceOffences),from:plan.startDate,to:plan.endDate,instruction:plan.sourceInstructions.incidence??'',periodMeaning:'SOURCE_RECORD_DATE'}};
    if(requirement.source==='dossier')return {...base,source:'dossier',binding:'DOSSIER_FIELD_INVENTORY_V1',criteria:{instruction:plan.sourceInstructions.dossier??'',periodMeaning:'UNDATED_LEGACY_FIELDS_NOT_EVENT_FILTER'}};
    if(requirement.source==='documents')return {...base,source:'documents',binding:'DOCUMENT_TEXT_EXTRACTION_V1',criteria:{instruction:plan.sourceInstructions.documents??'',periodMeaning:'DOCUMENT_DATE_NOT_ESTABLISHED_NO_EVENT_FILTER'}};
    return {...base,source:requirement.source,binding:'SOURCE_ADAPTER_BINDING_PENDING',criteria:null};
  });
}
