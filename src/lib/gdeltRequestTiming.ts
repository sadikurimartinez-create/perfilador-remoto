/** Reserve start slots across GDELT branches in the same runtime. */
export function createGdeltRequestGate(deps={now:()=>Date.now(),wait:(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms))}) {
  let next=0;
  return async(deadline:number)=>{
    const now=deps.now(),slot=Math.max(now,next);
    if(slot>=deadline)return false;
    next=slot+5100;
    if(slot>now)await deps.wait(slot-now);
    return deps.now()<deadline;
  };
}
export const waitForGdeltSlot=createGdeltRequestGate();
export async function waitForPublicRetry(milliseconds:number){await new Promise<void>(resolve=>setTimeout(resolve,milliseconds));}
export function publicRetryDelay(raw:unknown,minimum:number,now=Date.now()) {
  if(typeof raw!=='string'&&typeof raw!=='number')return minimum;
  const seconds=Number(raw),date=typeof raw==='string'?Date.parse(raw):NaN;
  const delay=Number.isFinite(seconds)&&seconds>=0?seconds*1000:Number.isFinite(date)?Math.max(0,date-now):minimum;
  return Math.max(minimum,delay);
}
