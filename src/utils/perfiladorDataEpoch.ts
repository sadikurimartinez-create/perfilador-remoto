export const PERFILADOR_DATA_EPOCH_KEY='eigo_perfilador_data_epoch_v1';
export const PANDILLAS_CUSTODY_ID='pandillas-master-custody-v1';
export type PerfiladorDataEpoch={schema:'PERFILADOR_DATA_RESET_V1';epoch:string;active:boolean;retiredProjectHashes:string[]};
export function currentPerfiladorDataEpoch(){try{return typeof window==='undefined'?'':window.localStorage.getItem(PERFILADOR_DATA_EPOCH_KEY)??'';}catch{return '';}}
export function currentCaseDraft<T extends {dataEpoch?:string;projectId?:string|null}>(row:T|undefined):T|undefined{
 const epoch=currentPerfiladorDataEpoch();return !row||row.projectId===PANDILLAS_CUSTODY_ID||!epoch||row.dataEpoch===epoch?row:undefined;
}
export function validatePerfiladorDataEpoch(value:unknown):PerfiladorDataEpoch{
 const row=value as PerfiladorDataEpoch;
 if(!row||row.schema!=='PERFILADOR_DATA_RESET_V1'||typeof row.epoch!=='string'||row.epoch.length>128||typeof row.active!=='boolean'||!Array.isArray(row.retiredProjectHashes)||row.retiredProjectHashes.length>10000||row.retiredProjectHashes.some(hash=>typeof hash!=='string'||!/^[a-f0-9]{64}$/.test(hash)))throw Error('PERFILADOR_RESET_STATE_INVALID');
 return row;
}
