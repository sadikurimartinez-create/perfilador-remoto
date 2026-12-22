/** Public failure descriptions use status categories only, never provider text,
 * credentials, project identifiers, source content or model output. */
export function perfiladorAiFailure(error:unknown):{code:string;error:string}|null {
 const value=error as {message?:unknown;attempts?:unknown};
 if(value?.message!=='GOOGLE_AI_UNAVAILABLE')return null;
 const attempts=Array.isArray(value.attempts)?value.attempts:[];
 const denied=attempts.some(a=>a?.httpStatus===401||a?.httpStatus===403);
 const unavailable=attempts.some(a=>[408,429,500,502,503,504].includes(a?.httpStatus)||a?.category==='NETWORK_OR_TIMEOUT');
 const suffix=' Los datos guardados se conservan. No se confirmó un análisis de IA.';
 if(attempts.some(a=>a?.httpStatus===402))return {code:'PERFILADOR_AI_PAYMENT_REQUIRED',error:'El proveedor de IA rechazó la solicitud con HTTP 402 (pago requerido). El administrador debe verificar la facturación o habilitación de la conexión antes de reintentar.'+suffix};
 if(denied)return {code:'PERFILADOR_AI_CONNECTION_DENIED',error:(unavailable?'El proveedor principal de IA no está disponible y la conexión de respaldo no tiene autorización.':'La conexión de IA no tiene autorización.')+' El administrador debe revisar los permisos de la conexión.'+suffix};
 if(attempts.some(a=>a?.category==='CONNECTION_UNAVAILABLE'))return {code:'PERFILADOR_AI_CONNECTION_UNAVAILABLE',error:'No se pudo habilitar la conexión de respaldo de IA. El administrador debe revisar su configuración.'+suffix};
 if(unavailable)return {code:'PERFILADOR_AI_PROVIDER_UNAVAILABLE',error:'El proveedor de IA está temporalmente sin servicio o sin capacidad. Intenta más tarde.'+suffix};
 if(attempts.some(a=>a?.category==='INVALID_RESPONSE'))return {code:'PERFILADOR_AI_RESPONSE_INVALID',error:'La respuesta de IA no pasó la validación del módulo. Puedes reintentar.'+suffix};
 return {code:'PERFILADOR_AI_UNAVAILABLE',error:'No se completó la conexión de IA.'+suffix};
}
