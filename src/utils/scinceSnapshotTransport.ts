import {createScinceCompactSnapshotV2} from './scinceCompactSnapshot';
import type {ScinceCompactSnapshotInput} from '../types/scinceCompactSnapshot';
export const SCINCE_SNAPSHOT_MAXIMUM_BYTES=800000;
/** Keep every source row. Pinned references are verified against the durable SQL
 * release at admission; they never replace census values with generated data. */
export function createScinceTransportSnapshot(input:ScinceCompactSnapshotInput,allowPinnedReferences:boolean){
 let snapshot=createScinceCompactSnapshotV2(input);
 if(allowPinnedReferences&&snapshot.encodingVersion==='SCINCE_RAW_COLUMN_VECTOR_V1'&&Buffer.byteLength(JSON.stringify(snapshot),'utf8')>SCINCE_SNAPSHOT_MAXIMUM_BYTES)snapshot=createScinceCompactSnapshotV2({...input,encodingVersion:'SCINCE_PINNED_ROW_REFERENCES_V1'});
 if(Buffer.byteLength(JSON.stringify(snapshot),'utf8')>SCINCE_SNAPSHOT_MAXIMUM_BYTES)throw Error('SCINCE_SNAPSHOT_PAYLOAD_LIMIT');
 return snapshot;
}
