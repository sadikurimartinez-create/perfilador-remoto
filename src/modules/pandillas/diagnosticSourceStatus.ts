/** Literal public codes only: never expose SQL messages, hosts or credentials. */
export function diagnosticIncidenceFailureReason(error:unknown):string {
 const value=error as {code?:unknown;message?:unknown}|null;
 const sql=value?.code;
 if(sql==='42P01')return 'INCIDENCE_SCHEMA_NOT_INSTALLED';
 if(sql==='42703')return 'INCIDENCE_SCHEMA_INCOMPATIBLE';
 if(sql==='42501')return 'INCIDENCE_SOURCE_ACCESS_DENIED';
 if(sql==='57014')return 'INCIDENCE_QUERY_TIMEOUT';
 if(value?.message==='INCIDENCE_CROSS_DATASET_UNAVAILABLE')return 'INCIDENCE_NO_VERIFIED_DATASET_FOR_PERIOD';
 if(value?.message==='DATABASE_CONFIGURATION_REJECTED')return 'INCIDENCE_DATABASE_CONFIG_INVALID';
 return 'INCIDENCE_VERIFIED_SOURCE_UNAVAILABLE';
}
export function diagnosticRinasFailureReason(error:unknown):string{return diagnosticIncidenceFailureReason(error).replace(/^INCIDENCE_/,'RINAS_');}
const messages:Record<string,string>={
 RINAS_SCHEMA_NOT_INSTALLED:'La fuente de reportes operativos de riñas todavía no está instalada en la base consultada.',
 RINAS_SCHEMA_INCOMPATIBLE:'La estructura de la fuente de riñas requiere actualización.',
 RINAS_SOURCE_ACCESS_DENIED:'La cuenta del sistema no tiene permiso para consultar los reportes de riñas.',
 RINAS_QUERY_TIMEOUT:'La consulta de reportes de riñas superó el tiempo permitido.',
 RINAS_DATABASE_CONFIG_INVALID:'La conexión a la fuente de riñas requiere corrección.',
 RINAS_NO_VERIFIED_DATASET_FOR_PERIOD:'No hay un archivo de reportes de riñas admitido con cobertura del periodo solicitado.',
 RINAS_VERIFIED_SOURCE_UNAVAILABLE:'No se pudo consultar la fuente de reportes de riñas. No equivale a cero eventos.',
 SCINCE_DATABASE_NOT_CONFIGURED:'La conexión al archivo censal no está configurada.',
 SCINCE_DATABASE_CONFIG_INVALID:'La configuración de conexión al archivo censal requiere corrección.',
 SCINCE_SCHEMA_NOT_INSTALLED:'Las tablas del archivo censal no están instaladas en la base consultada.',
 SCINCE_SCHEMA_INCOMPATIBLE:'La estructura del archivo censal requiere actualización.',
 SCINCE_SOURCE_ACCESS_DENIED:'La cuenta del sistema no tiene permiso para consultar el archivo censal.',
 SCINCE_DATASET_NOT_READY:'No hay un conjunto censal importado y verificado disponible.',
 SCINCE_NORMALIZATION_NOT_READY:'El conjunto censal no cuenta con una normalización verificada disponible.',
 SCINCE_TERRITORY_NO_CENSUS_UNITS:'No se encontraron unidades censales para el polígono seleccionado.',
 SCINCE_CANONICAL_DATA_UNAVAILABLE:'No se pudo obtener contexto censal verificable. La causa requiere revisión técnica.',
 SCINCE_NORMALIZED_PROFILE_REQUIRED:'Los datos disponibles no incluyen el perfil censal normalizado requerido.',
 SCINCE_QUERY_TIMEOUT:'La consulta censal superó el tiempo permitido.',
 MULTIUNIT_QUERY_LIMIT_EXCEEDED:'El polígono excede la cantidad de unidades censales admitidas por consulta.',
 INCIDENCE_SCHEMA_NOT_INSTALLED:'Las tablas de incidencia no están instaladas en la base consultada.',
 INCIDENCE_SCHEMA_INCOMPATIBLE:'La estructura de las tablas de incidencia requiere actualización.',
 INCIDENCE_SOURCE_ACCESS_DENIED:'La cuenta del sistema no tiene permiso para consultar la incidencia.',
 INCIDENCE_QUERY_TIMEOUT:'La consulta de incidencia superó el tiempo permitido.',
 INCIDENCE_DATABASE_CONFIG_INVALID:'La conexión a la base de incidencia no está configurada correctamente.',
 INCIDENCE_NO_VERIFIED_DATASET_FOR_PERIOD:'No hay un conjunto de incidencia verificado con cobertura del periodo solicitado.',
 INCIDENCE_VERIFIED_SOURCE_UNAVAILABLE:'No se pudo consultar la fuente verificada de incidencia. No equivale a cero eventos.',
};
export function diagnosticSourceMessage(reason:string):string{return messages[reason]??reason;}
