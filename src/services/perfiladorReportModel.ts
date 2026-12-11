import 'server-only';
import {GEMINI_MODEL,GEMINI_FALLBACK_MODEL} from '@/lib/geminiEnv';
const model=(value:string)=>{const name=value.trim().replace(/^models\//,'');if(!/^[A-Za-z0-9_.-]+$/.test(name))throw Error('PERFILADOR_REPORT_MODEL_INVALID');return name;};
/** Report chapters use the connected Perfilador analysis model by default.
 * The shared model configuration of other modules remains unchanged. */
export const PERFILADOR_REPORT_MODEL=model(process.env.PERFILADOR_REPORT_MODEL?.trim()||process.env.PERFILADOR_CONTEXT_MODEL?.trim()||'gemini-3.1-flash-lite');
export const PERFILADOR_REPORT_FALLBACK_MODEL=model(process.env.PERFILADOR_REPORT_FALLBACK_MODEL?.trim()||(GEMINI_MODEL!==PERFILADOR_REPORT_MODEL?GEMINI_MODEL:GEMINI_FALLBACK_MODEL));
