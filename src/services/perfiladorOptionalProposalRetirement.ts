import 'server-only';

/** Retire only identified optional machine proposals. Never rewrite prose,
 * invent a replacement, remove a required judgment or alter source records.
 * The caller must still validate the result against both source authorities. */
export function retireUnsupportedOptionalProposals(text:string,error:unknown){
 const failure=error as {message?:unknown;issues?:unknown};
 if(failure?.message!=='MULTIMODAL_GEOINT_SCOPE_EXCEEDED'||!Array.isArray(failure.issues)||!failure.issues.length)return null;
 const relations=new Set<number>(),checks=new Set<number>(),observations=new Set<number>();
 const retired:Array<{field:string;reason:string}>=[];
 for(const issue of failure.issues){
  if(typeof issue?.field!=='string'||typeof issue.reason!=='string'||!/^[A-Z_]{1,100}$/.test(issue.reason))return null;
  const relation=/^geointProduct\.relations\.(\d+)\.(?:statement|sourceIds)$/.exec(issue.field),check=/^geointProduct\.checks\.(\d+)\.(?:action|completionEvidence)$/.exec(issue.field),observation=/^observations\.(\d+)$/.exec(issue.field);
  if(relation)relations.add(Number(relation[1]));else if(check)checks.add(Number(check[1]));else if(observation)observations.add(Number(observation[1]));else return null;
  retired.push({field:issue.field,reason:issue.reason});
 }
 let proposal:any;try{proposal=JSON.parse(text.replace(/```json|```/gi,'').trim());}catch{return null;}
 if(!Array.isArray(proposal.geointProduct?.relations)||!Array.isArray(proposal.geointProduct.checks)||!Array.isArray(proposal.observations))return null;
 for(const [indices,rows]of [[relations,proposal.geointProduct.relations],[checks,proposal.geointProduct.checks],[observations,proposal.observations]] as const)if([...indices].some(index=>!Number.isSafeInteger(index)||index<0||index>=rows.length))return null;
 proposal.geointProduct.relations=proposal.geointProduct.relations.filter((_row:unknown,index:number)=>!relations.has(index));
 if(!proposal.geointProduct.relations.length)return null;
 const survivingIds=new Set(proposal.geointProduct.relations.map((row:any)=>row.id));
 proposal.geointProduct.checks=proposal.geointProduct.checks.filter((row:any,index:number)=>!checks.has(index)&&Array.isArray(row.relationIds)&&row.relationIds.every((id:string)=>survivingIds.has(id)));
 proposal.observations=proposal.observations.filter((_row:unknown,index:number)=>!observations.has(index));
 return {text:JSON.stringify(proposal),retired};
}
