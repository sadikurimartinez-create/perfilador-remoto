// Allow the server's 180-second planning window, including response transfer.
export async function withAnalysisRequestTimeout<T>(work:(signal:AbortSignal)=>Promise<T>, timeoutMs=210000):Promise<T>{
  const controller=new AbortController();
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
    return await Promise.race([work(controller.signal),new Promise<never>((_,reject)=>{
      timer=setTimeout(()=>{
        reject(new Error('La solicitud superó el tiempo de espera. Puedes volver a preparar el resumen para consultar o reanudar los avances guardados.'));
        controller.abort();
      },timeoutMs);
    })]);
  }finally{if(timer!==undefined)clearTimeout(timer);}
}
