import {createGdeltRequestGate,publicRetryDelay} from '../src/lib/gdeltRequestTiming';
test('concurrent branches reserve distinct 5.1 second slots without exceeding their deadline',async()=>{
 let now=1000;const waits:number[]=[],gate=createGdeltRequestGate({now:()=>now,wait:async ms=>{waits.push(ms);now+=ms;}});
 expect(await gate(20000)).toBe(true);expect(await gate(20000)).toBe(true);expect(await gate(20000)).toBe(true);expect(waits).toEqual([5100,5100]);expect(await gate(16000)).toBe(false);
});
test('Retry-After is obeyed for seconds and dates and never shortened below the minimum',()=>{expect(publicRetryDelay('10',5100)).toBe(10000);expect(publicRetryDelay('0',5100)).toBe(5100);expect(publicRetryDelay(new Date(20000).toUTCString(),5100,10000)).toBe(10000);expect(publicRetryDelay('invalid',5100)).toBe(5100);});
