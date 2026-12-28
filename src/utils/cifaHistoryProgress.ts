export type CifaHistoryProgress={sourceIndex:number;source:string;revision:number;stage:string;pages:number;count:number;waitMs:number;blocked:string|null;
  completedSegments?:number;totalSegments?:number;retryAt?:string|null;
  diagnostic?:{httpStatus:number|null;reason:string;service:string}|null;estimatedBytes?:number|null;
  window:{dateFrom:string;dateTo:string;calendarDays:number;timezone:string}};
export function cifaHistoryBlockMessage(progress:CifaHistoryProgress){
  const code=progress.blocked??'';
  if(code==='GDELT_HISTORY_MONTHLY_BUDGET_PAUSED')return 'Se agotó el saldo mensual compartido de US$10 para BigQuery. No se inició otra consulta. El recorrido y los registros se conservan para reanudar en el siguiente periodo.';
  if(code==='GDELT_HISTORY_DAILY_QUOTA_PAUSED')return 'Se alcanzó la cuota diaria compartida de BigQuery. El recorrido y los registros se conservan; puedes reanudar después del reinicio de la cuota.';
  if(code==='GDELT_HISTORY_PAID_QUERIES_DISABLED')return 'El histórico está desactivado para evitar cargos. Un administrador debe autorizar y configurar el presupuesto de consulta. El periodo sigue pendiente y el avance se conserva.';
  if(code==='GDELT_HISTORY_BYTE_BUDGET_EXCEEDED')return 'La estimación del histórico supera el presupuesto autorizado. No se inició esta consulta de pago. Se conserva el avance; un administrador debe revisar el presupuesto.';
  if(code==='GDELT_HISTORY_WINDOW_PRECEDES_DATASET')return 'El periodo comienza antes de la disponibilidad de este archivo de GDELT. No se sustituyó por una ventana más corta; se requiere resolver la brecha de cobertura.';
  if(code==='GDELT_HISTORY_WINDOW_NOT_YET_OBSERVABLE')return 'El periodo incluye fechas que aún no pueden observarse. Revisa el periodo confirmado del estudio; no se recortó automáticamente.';
  const detail=progress.diagnostic;
  return 'La consulta histórica quedó detenida y conserva su avance. '+(detail?'BigQuery · '+(detail.httpStatus?'HTTP '+detail.httpStatus+' · ':'')+detail.reason+'. ':'')+'Revisa el acceso, la disponibilidad o el presupuesto antes de reanudar.';
}
export function cifaStepAdvanced(before:{sourceCursor:number;analysisCursor:number;historyProgress?:CifaHistoryProgress|null},after:{sourceCursor:number;analysisCursor:number;historyProgress?:CifaHistoryProgress|null;status:string},acquire:boolean){
  if(after.status==='COMPLETED')return true;
  if((acquire?after.sourceCursor:after.analysisCursor)>(acquire?before.sourceCursor:before.analysisCursor))return true;
  return acquire&&Boolean(after.historyProgress&&!after.historyProgress.blocked&&
    (after.historyProgress.revision>(before.historyProgress?.revision??0)||after.historyProgress.waitMs>0));
}
