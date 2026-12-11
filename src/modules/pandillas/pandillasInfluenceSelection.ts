export interface InfluenceChoice{cvegeo:string;municipalityCode:string}
export const INEGI_MUNICIPALITIES=['Aguascalientes','Asientos','Calvillo','Cosío','Jesús María','Pabellón de Arteaga','Rincón de Romos','San José de Gracia','Tepezalá','El Llano','San Francisco de los Romo'];
/** Public nominal names/codes only. Neither geometry nor an authorization grant. */
export const INEGI_MUNICIPALITY_OPTIONS=INEGI_MUNICIPALITIES.map((name,index)=>({code:String(index+1).padStart(3,'0'),name}));
export function parseInfluenceChoice(value:unknown):InfluenceChoice{const v=value as InfluenceChoice;if(!v||Object.keys(v).sort().join()!=='cvegeo,municipalityCode'||typeof v.cvegeo!=='string'||typeof v.municipalityCode!=='string'||!/^01[0-9]{11}$/.test(v.cvegeo)||v.municipalityCode!==v.cvegeo.slice(2,5)||!/^00[1-9]$|^01[01]$/.test(v.municipalityCode)||['0100502450001','0100700010003'].includes(v.cvegeo))throw Error('INFLUENCE_SELECTION_INVALID');return {...v};}
