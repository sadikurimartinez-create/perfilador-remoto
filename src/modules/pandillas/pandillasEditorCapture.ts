import type {GangEntity,GangMember} from './pandillas.mapper';
import {executiveDraftCapture} from './pandillasExecutiveEditor';

/** A form submits edited fields without discarding fields owned by other sections. */
export function gangEditorCapture(baseline:GangEntity|null,captured:GangEntity,draft:GangEntity|null):GangEntity{
 if(baseline&&(baseline.id!==captured.id||baseline.projectId!==captured.projectId))throw Error('EDITOR_IDENTITY_CHANGED');
 const merged=baseline?{...baseline,...captured}:captured;
 if(baseline&&Object.hasOwn(baseline,'resumenInteligencia'))merged.resumenInteligencia=baseline.resumenInteligencia;
 return executiveDraftCapture(merged,draft);
}

/** Explicit empty/undefined draft values clear optional fields, rather than reviving the old value. */
export function memberEditorCapture(baseline:GangMember|undefined,draft:Partial<GangMember>):Partial<GangMember>{
 return {...baseline,...draft};
}
