import type {DiagnosticSupplements} from './polygonDiagnosticSupplements';

/** Continue only a confirmed batch that advanced the same finite sampling plan. */
export function polygonStreetViewCanContinue(before:DiagnosticSupplements,after:DiagnosticSupplements,cvegeo:string):boolean{
 const previous=before.items.find(i=>i.cvegeo===cvegeo&&i.source==='STREETVIEW');
 const current=after.items.find(i=>i.cvegeo===cvegeo&&i.source==='STREETVIEW');
 const plan=current?.data?.streetPlan,old=previous?.data?.streetPlan;
 if(current?.status!=='PARTIAL'||!plan||!Number.isSafeInteger(plan.cursor)||plan.cursor<0||plan.cursor>=plan.points.length)return false;
 if(!old)return plan.cursor>0;
 return current.revision>previous!.revision&&plan.cursor>old.cursor&&
  JSON.stringify(plan.points)===JSON.stringify(old.points);
}
