import type {TaskingState} from '@/types/intelligenceTasking';
import type {CifaSearchWindow} from '@/utils/cifaSearchScope';

export type GdeltStudyWindow=CifaSearchWindow & {
  policy:'GDELT_CONFIRMED_STUDY_WINDOW_V1'; endExclusive:true;
  timezone:string; dateFrom:string; dateTo:string; calendarDays:number;
  taskingId:string; taskingVersion:number; taskingSha256:string;
};
const calendarDate=(s:string)=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s))throw Error('GDELT_STUDY_DATE_INVALID');
  const n=Date.parse(s+'T00:00:00Z');
  if(!Number.isFinite(n)||new Date(n).toISOString().slice(0,10)!==s)throw Error('GDELT_STUDY_DATE_INVALID');
  return n;
};
/** Resolve each local midnight independently: a local calendar day need not be 24h. */
export function gdeltLocalMidnight(date:string,timezone:string){
  const target=calendarDate(date),format=new Intl.DateTimeFormat('en-CA',{
    timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit',
    hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23',
  });
  let guess=target;
  for(let i=0;i<6;i++){
    const p=Object.fromEntries(format.formatToParts(new Date(guess)).map(v=>[v.type,v.value]));
    const local=Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second);
    if(local===target)return new Date(guess).toISOString();
    guess+=target-local;
  }
  throw Error('GDELT_STUDY_LOCAL_MIDNIGHT_UNRESOLVED');
}
/** Only a validated, current, human-confirmed tasking supplies a study period. */
export function resolveGdeltStudyWindow(state:TaskingState):GdeltStudyWindow|null {
  if(state.status!=='CURRENT'||!state.current)return null;
  const t=state.current,p=t.payload,start=calendarDate(p.observation_period.date_from),end=calendarDate(p.observation_period.date_to);
  if(end<start)throw Error('GDELT_STUDY_DATE_INVALID');
  return {policy:'GDELT_CONFIRMED_STUDY_WINDOW_V1',
    from:gdeltLocalMidnight(p.observation_period.date_from,p.timezone),
    to:gdeltLocalMidnight(new Date(end+86400000).toISOString().slice(0,10),p.timezone),
    endExclusive:true,timezone:p.timezone,dateFrom:p.observation_period.date_from,dateTo:p.observation_period.date_to,
    calendarDays:(end-start)/86400000+1,taskingId:t.id,taskingVersion:t.version,taskingSha256:t.content_sha256};
}
