import {isAnalysisObjective} from '@/types/analysisObjective';
import type {InstitutionalReportInput} from './institutionalReportPublicationContract';
import type {ExecutiveGeointReportModel} from './executiveGeointReportModel';
import {validatedInstitutionalConclusions} from './analyticalNarrativeGovernance';

const sentence=(text:string)=>/[.!?]$/.test(text.trim())?text.trim():text.trim()+'.';
export function availableInstitutionalNarrative(text:string):string{
 return /^(?:(?:interpretaci[oó]n|implicaci[oó]n|acci[oó]n sugerida|fundamento)\s*(?::\s*)?)?no (?:est[aá] )?disponible\b/i.test(text.trim())?'':text;
}
/** Authored publication text only. Quotes and approved conclusions are preserved
 * separately; the stored source is never rewritten. Commercial points of sale
 * must not be transformed into claims of criminal activity. */
export function institutionalAuthoredNarrative(text:string):string{
 const substitutions:Array<[RegExp,string]>=[
  [/\bcontrol territorial\b/gi,'atribución de dominio sobre un área'],
  [/\bplaza criminal\b/gi,'área mencionada en la información analizada'],
  [/\bzona dominada por\b/gi,'zona que la fuente vincula con'],
  [/\bpresencia confirmada de (?:un )?grupo criminal\b/gi,'referencia de la fuente a la presencia de un grupo'],
  [/\blos delincuentes operan\b/gi,'la fuente atribuye actividades a personas'],
 ];
 let output=text;let corrected=false;
 for(const [pattern,replacement]of substitutions){const next=output.replace(pattern,replacement);corrected ||= next!==output;output=next;}
 return corrected?sentence(output)+' Las atribuciones se presentan como referencias de la fuente y requieren corroboración independiente.':output;
}
export function institutionalSentences(values:Array<string|undefined>):string{
 return values.filter((v):v is string=>!!v?.trim()).map(sentence).join(' ');
}

/** Descriptive closure of the existing governed analysis, not an institutional
 * conclusion or a new risk model. Deliberately does not consume SCINCE. */
export function institutionalDescriptiveClosure(input:InstitutionalReportInput,model:ExecutiveGeointReportModel):string[]{
 const analysis=model.multisourceAnalysis.technicalMetadata.governedAnalysis;
 if(!analysis)return [];
 const objective=input.hypothesis?.purposeKind==='ANALYSIS_OBJECTIVE'&&isAnalysisObjective(input.hypothesis.objective,input.projectId)?input.hypothesis.objective:null;
 const temporal=model.findings.find(f=>/comparaci[oó]n temporal/i.test(f.title+' '+f.summary));
 const constrained=temporal&&/(?:impiden determinar|no se aprecian alteraciones|no.*cambios.*verificables)/i.test(temporal.summary);
 const paragraphs=[constrained ? objective
  ?'Balance del análisis: la comparación temporal revisada no permite atribuir las diferencias entre tomas a una transformación física verificable cuando cambian el encuadre y el ángulo. Este resultado delimita lo que las imágenes permiten documentar respecto al objetivo del análisis.'
  :
  'Balance del análisis: la comparación temporal revisada no permite atribuir las diferencias de las tomas a una transformación física verificable cuando cambian el encuadre y el ángulo. Este resultado acota el uso de las imágenes; no demuestra, por sí solo, una modificación del fenómeno planteado en la hipótesis.'
  :model.findings.length
   ?'Balance del análisis: las observaciones incorporadas permiten describir los elementos documentados en las fuentes vinculadas. Su alcance se limita a esos registros y a las condiciones de observación; una coincidencia entre fuentes no establece por sí sola causalidad o responsabilidad.'
   :objective
   ?'Balance del análisis: la documentación incorporada delimita el ámbito de estudio y sus fuentes disponibles. El alcance de esta descripción se limita a esas fuentes; no determina por sí solo que se haya cumplido el objetivo del análisis.'
   :'Balance del análisis: la documentación incorporada delimita el ámbito de estudio y sus fuentes disponibles. Sin hallazgos vinculados, la descripción del entorno no permite resolver por sí sola la hipótesis de trabajo.'
 ];
 const hypothesis=objective?.text||input.hypothesis?.currentHypothesis||'';
 if(input.denuePois?.length&&/comerci|establecimiento/i.test(hypothesis))paragraphs.push(objective?'Lectura del entorno económico: el directorio documenta actividades registradas dentro del área de consulta, sin acreditar sus horarios, afluencia o relaciones de causalidad. Su pertinencia respecto al objetivo debe justificarse con las fuentes vinculadas; cualquier comprobación de campo adicional debe registrar su fecha y alcance.':'Lectura del entorno económico: los establecimientos del directorio documentan actividades presentes en el área contextual, pero no prueban su afluencia ni su funcionamiento en horarios concretos. Para contrastar la relación planteada entre comercio y movilidad se propone observar los accesos y recorridos del corredor en horarios comparables y distinguir los establecimientos del propio corredor de los situados en su entorno.');
 if(/PMI|monitoreo inteligente|cobertura tecnol[oó]gica/i.test(hypothesis))paragraphs.push(objective?'Comprobación de vigilancia: la mención de infraestructura de monitoreo en el objetivo no acredita su operación, campo de visión ni eficacia. Cuando proceda, se propone verificar su ubicación, cobertura y estado operativo con la autoridad responsable, registrando esa comprobación como una nueva fuente.':'Comprobación de vigilancia: la mención de infraestructura de monitoreo en la hipótesis no acredita su operación, campo de visión ni eficacia. Antes de atribuirle una función preventiva en el corredor se propone verificar su ubicación, cobertura y estado operativo con la autoridad responsable; esa comprobación deberá identificarse como una nueva fuente.');
 paragraphs.push(objective?(validatedInstitutionalConclusions(input).length
  ?'Balance respecto al objetivo del análisis: los resultados y sus límites se presentan junto con las conclusiones humanas validadas. Este balance no certifica por sí solo el cumplimiento de la meta ni amplía el grado de certeza de esas conclusiones.'
  :'Balance respecto al objetivo del análisis: los resultados documentados ofrecen elementos para atender la meta establecida, con el alcance y las limitaciones de sus fuentes. No consta una conclusión institucional validada que cierre el análisis. La disponibilidad de fotografías y referencias territoriales no acredita por sí sola un hecho delictivo ni una relación causal.')
  :validatedInstitutionalConclusions(input).length
  ?'Respuesta a la hipótesis: el cierre institucional se expresa en las conclusiones humanas validadas que se reproducen a continuación. Este balance descriptivo no las sustituye ni amplía su grado de certeza.'
  :'Respuesta a la hipótesis: los resultados documentados ofrecen elementos para su contraste, pero no consta una conclusión institucional validada que resuelva el conjunto de la hipótesis. La disponibilidad de fotografías y referencias territoriales no equivale a acreditar un hecho delictivo ni una relación causal.');
 if(constrained)paragraphs.push('Comprobación propuesta: obtener tomas comparables desde el mismo punto, orientación y campo de visión y registrar su fecha de captura. La comparación posterior deberá distinguir los cambios del lugar de las diferencias producidas por la propia toma. Esta propuesta metodológica requiere valoración de la PPC.');
 if(input.osint.length&&input.disclosures.some(d=>/ubicaci[oó]n|coordenadas|coincidencia textual/i.test(d.message||'')))paragraphs.push('Comprobación de fuentes abiertas: verificar la fecha y la correspondencia geográfica de la referencia antes de utilizarla como corroboración territorial. Si no se acredita esa correspondencia, debe conservarse como referencia documental con su limitación, sin trasladar sus afirmaciones al expediente.');
 if(input.exclusions.some(e=>/ANALYSIS/i.test(e.itemType||'')&&/traceability|trazabilidad/i.test(e.reason||'')))paragraphs.push('Recuperación de soporte documental: el análisis excluido debe recuperar su referencia de origen y la constancia de revisión antes de emplearse en el contraste. Su exclusión del cuerpo analítico no se interpreta como ausencia del fenómeno investigado.');
 if(!validatedInstitutionalConclusions(input).length)paragraphs.push(objective?'Cierre propuesto para revisión: precisar qué aspectos del objetivo pueden atenderse con las evidencias vinculadas, qué información falta y qué comprobaciones adicionales requieren valoración humana. Se deberá documentar la persona revisora y la fecha. Las medidas operativas deben sustentarse en ese resultado; este informe no asigna automáticamente una intervención ni una prioridad.':'Cierre propuesto para revisión: registrar qué evidencias apoyan, contradicen o dejan sin resolver la hipótesis, precisar el alcance de cada relación y documentar la persona revisora y la fecha. Las medidas operativas deberán sustentarse en ese resultado; este informe no asigna automáticamente una intervención ni una prioridad.');
 return paragraphs;
}
