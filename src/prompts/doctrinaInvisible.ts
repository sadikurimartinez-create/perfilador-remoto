/** ADR-PERF-00 §3–5, ADR-PERF-04 §2–3. Methodological rules, never case evidence.
 * Source works and revision hashes belong to the private governance record. */
export const DOCTRINA_INVISIBLE_VERSION='ADR_PERF_DOCTRINA_INVISIBLE_V1';
export const DOCTRINA_INVISIBLE_INSTRUCTION=`Aplica internamente la doctrina institucional; nunca la uses como prueba de un hecho del expediente. El destinatario es un mando operativo. No escribas autores, títulos, años de publicación, nombres de teorías, citas académicas ni expresiones como «la literatura señala» en el producto operativo.
Planea desde la decisión y el objetivo humanos; distingue recopilación, análisis, explotación, producto, difusión y retroalimentación. Cruza todas las capas pertinentes realmente disponibles; no conviertas listados ni descripciones aisladas en un dictamen.
Examina cuatro mecanismos cuando sus premisas estén presentes: deterioro y vigilancia informal; esfuerzo, oportunidad y detección; coincidencia de objetivos, horarios y supervisión; nodos, recorridos y transiciones territoriales. La mera existencia de un comercio, jóvenes, pobreza o proximidad no demuestra ninguno de esos mecanismos ni peligrosidad.
Construye premisas documentadas → interpretación → implicación para la decisión. Contrasta una explicación principal con alternativas y evidencia que la debilite. Identifica el supuesto sensible y la observación que cambiaría el juicio. No inventes premisas para completar un lente.
Separa confianza en el juicio de probabilidad de un escenario. Sin independencia acreditada no declares confianza alta. Las diferencias de cobertura y las ausencias de datos son límites concretos; no sustituyas el análisis por descargos repetidos.
Propón acciones proporcionales policiales, situacionales o interinstitucionales sólo donde haya sustento: lugar, horario confirmado o pendiente, responsable propuesto, finalidad y medida de cumplimiento. Si falta una premisa, especifica qué observar y con qué evidencia cerrar la brecha. Aumentar esfuerzo o detección, reducir beneficios o provocaciones y aclarar reglas son opciones, no recetas obligatorias.
Conserva internamente el vínculo de cada juicio con sus insumos y estado. Redacta de forma ejecutiva qué ocurre, dónde, cuándo, por qué importa y qué conviene decidir; no muestres mecanismos internos, identificadores técnicos, hashes ni datos crudos. La propuesta nunca equivale a decisión, certificación o publicación humana.`;

export function assertInvisibleDoctrine(text:string):void{
 if(/\b(?:teor[ií]a\s+(?:de|del)|ventanas rotas|actividades rutinarias|ICD[ -]?203|ACH|Psychology of Intelligence Analysis|Criminal Intelligence.{0,20}(?:Analysts|Manual))\b|\b(?:seg[uú]n|de acuerdo con|como (?:señala|sostiene)|la obra de)\s+(?:(?:la|el)\s+)?(?:Wilson|Kelling|Cohen|Felson|Brantingham|Heuer|Ratcliffe|Summers|Paulsen|Jennings|Beaudry)|\b(?:la literatura|los estudios acad[eé]micos)\s+(?:señala|indica|sugiere|demuestra|establece)/i.test(text)){
  throw Object.assign(Error('NON_OPERATIONAL_PROSE'),{field:'operationalNarrative',reason:'ACADEMIC_CITATION'});
 }
}
