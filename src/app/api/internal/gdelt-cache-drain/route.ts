import {timingSafeEqual} from 'node:crypto';
import {NextResponse} from 'next/server';
import {drainFundedGdeltJobs} from '@/lib/gdeltSourceCache';

export const runtime='nodejs';
export const maxDuration=60;
/** Only drains results of existing funded jobs. No new paid jobs or analysis. */
export async function GET(request:Request){
  const secret=process.env.CRON_SECRET;
  const supplied=Buffer.from(request.headers.get('authorization')??'');
  const expected=Buffer.from('Bearer '+(secret??''));
  if(!secret||supplied.length!==expected.length||!timingSafeEqual(supplied,expected)){
    return NextResponse.json({error:'No autorizado.'},{status:401,headers:{'Cache-Control':'no-store'}});
  }
  try{return NextResponse.json(await drainFundedGdeltJobs(),{headers:{'Cache-Control':'no-store'}});}
  catch{return NextResponse.json({error:'No se completó la recepción. El avance se conserva.'},{status:503,headers:{'Cache-Control':'no-store'}});}
}
