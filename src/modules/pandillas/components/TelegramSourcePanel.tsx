export function TelegramSourcePanel({data}:{data:any}){
 const messages=data.messages??[],acquisition=data.acquisition;
 return <section className="rounded border p-3 space-y-2"><h4 className="font-semibold">Telegram · Mensajes recibidos por el bot</h4>
  {['DISABLED','NOT_CONFIGURED'].includes(acquisition?.status??'')&&<p>Pendiente de habilitación y validación de recepción. No se ejecutó el barrido de Telegram.</p>}
  <p>Adquisición: {acquisition?.status??'FAILED'} · {messages.length} mensajes candidatos. {data.error??''}</p>
  <p>Solo grupos y canales de los que el bot recibe updates. No es una búsqueda global ni una hemeroteca. Las menciones de la colonia sin coordenadas no acreditan ubicación dentro del radio.</p>
  {acquisition&&<p>Updates recibidos: {acquisition.updatesReceived} · Mensajes válidos: {acquisition.validMessages} · Repetidos: {acquisition.duplicates} · Fuera del círculo: {acquisition.outsideExcluded??0}. {acquisition.queueMayHaveMore?'La ventana llegó a 100 updates; puede haber más sin consultar.':''}</p>}
  <details><summary>Mensajes y procedencia</summary>{messages.map((m:any)=><article key={m.id} className="my-2"><p>{m.chat} · {m.fecha} · {m.sourceReference}</p><p>{m.texto}</p>{m.sourceUrl?<a className="underline" href={m.sourceUrl} target="_blank" rel="noopener noreferrer">Ver mensaje público</a>:<p>Sin enlace público disponible.</p>}<p>{m.circleStatus}</p></article>)}</details>
 </section>;
}
