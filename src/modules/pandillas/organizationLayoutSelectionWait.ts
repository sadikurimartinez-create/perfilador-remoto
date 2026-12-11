import type {SimulatedSelection} from './organizationLayoutSimulationService';
/** Bounded local correlation wait; no transport, retries or authority inference. */
export async function waitForOrganizationSelection(reference:()=>Readonly<SimulatedSelection>|undefined,isCurrent:()=>boolean,timeoutMs=5000):Promise<Readonly<SimulatedSelection>|undefined>{
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>5000)throw Error('INVALID_WAIT');
 const deadline=Date.now()+timeoutMs;
 while(isCurrent()){
  const value=reference();if(value)return value;
  if(Date.now()>=deadline)return undefined;
  await new Promise<void>(resolve=>setTimeout(resolve,25));
 }
 return undefined;
}
