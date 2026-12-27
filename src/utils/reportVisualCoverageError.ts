export class InstitutionalReportVisualCoverageError extends Error{
  constructor(readonly fields:Array<{field:'photograph'|'chart'|'attachment';itemId:string;code:'ASSET_UNAVAILABLE'}>,options?:ErrorOptions){super('REPORT_VISUAL_COVERAGE_INCOMPLETE',options);}
}
