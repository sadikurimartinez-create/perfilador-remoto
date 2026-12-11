/** Fixed operational codes only. Never log exception messages, URLs, SQL or credentials. */
export function authFailureDiagnostic(error:unknown){
 const e=error as {code?:unknown;message?:unknown};
 if(typeof e?.code==='string'&&['28P01','28000','3D000','42P01','42703','42501','53300','57P01','57014','ECONNREFUSED','ECONNRESET','ETIMEDOUT','ENOTFOUND','EAI_AGAIN','UNABLE_TO_VERIFY_LEAF_SIGNATURE','SELF_SIGNED_CERT_IN_CHAIN','CERT_HAS_EXPIRED'].includes(e.code))return e.code;
 if(typeof e?.message==='string'&&['DATABASE_CONFIGURATION_REJECTED','SESSION_SECRET_NOT_CONFIGURED'].includes(e.message))return e.message;
 if(typeof e?.message==='string'&&/connection timeout|timeout expired/i.test(e.message))return 'DATABASE_CONNECTION_TIMEOUT';
 return 'AUTH_BACKEND_UNAVAILABLE';
}
