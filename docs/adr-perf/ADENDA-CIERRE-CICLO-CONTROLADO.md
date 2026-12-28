# Adenda técnica: conciliación, difusión y retroalimentación

> Regla operativa vigente (28/12/2026): la [adenda de seis etapas y producto automático](ADENDA-SEIS-ETAPAS-PRODUCTO-AUTOMATICO.md) sustituye para Perfilador los requisitos de revisión analítica duplicada, plan adicional, evaluación 4x4 manual y aceptación previa del análisis para generar. Los antecedentes, fuentes, permisos y contratos nativos WA-5 se conservan. La retroalimentación queda para una fase posterior.


Fecha: 26 de diciembre de 2026. Estado: implementación autorizada por el usuario, pendiente de validación integral conectada y publicación. Esta adenda no cambia la ratificación institucional de los ADR-PERF propuestos.

## Contratos y conservación

Se reutilizan los contratos existentes de evaluación, curación, gate y explotación: `SOURCE_EVALUATION_V1`, `SOURCE_CURATION_PIPELINE_V1`, `ANALYTICAL_SIFTING_GATE_V1`, `CLEAN_ANALYTICAL_BUNDLE_PROFILE_V1` y `EXPLOITATION_OUTPUT_V1`. Los conectores conservan su autoridad; el análisis general y WA5 no se hacen equivalentes mediante una etiqueta.

`PERFILADOR_ANALYTICAL_CONCILIATION_V1` declara dos adaptaciones:

* `DOCUMENTARY_REFERENCES`: selección y evaluación humana de vistas literales de insumos persistidos. Sus adquiridos/admitidos/excluidos cuentan referencias, nunca incidentes, habitantes o establecimientos. Las cifras, fotografías y coberturas nativas siguen en sus apartados y respaldo completos. Un agregado sin ubicaciones individuales no adquiere coordenadas ni hora de ocurrencia. La fecha de adquisición tampoco se presenta como fecha del hecho. Una toma diurna o estática no acredita iluminación nocturna, flujo o persistencia.
* `NATIVE_SOURCE_UNITS`: importa la salida WA5 aceptada, con el gate nativo, su encargo, evaluaciones, contadores, registro y respaldo bajo custodia. No vuelve a ejecutar IA, no repondera las fuentes ni reconstruye registros ausentes. El alcance y el plan deben coincidir; si difieren, se bloquea la conciliación.

Los recibos administrativos, fuentes excluidas, propuestas de otros modelos y metadatos no se admiten como hechos. Los registros documentales extensos conservan todas sus partes y su vínculo con el original. Un cambio de fuentes, imágenes, objetivo, geografía o encargo invalida la vigencia del análisis, sin borrar la versión anterior. Los manejos desconocidos quedan restringidos a 4; las restricciones declaradas de origen se heredan. No hay independencia acreditada por defecto ni confianza alta automática.

`PERFILADOR_INTELLIGENCE_CYCLE_V1` guarda estados y versiones en un espacio de servidor separado. Cada transición conserva la instantánea anterior y una bitácora atómica. Ninguna operación modifica las fotografías, campos o informes del expediente original. Las reglas actuales de Firestore deniegan las escrituras de clientes en estos nuevos espacios; solo las rutas con sesión y permiso institucional los administran.

Un encargo V2 puede tener un plan vacío, como permite la simplificación previa. Para usar fuentes en un nuevo ciclo se ofrece `PERFILADOR_CYCLE_SOURCE_PLAN_V1`: el analista revisa y confirma un plan propio, con la pregunta, decisión, filtros, audiencia y geografía heredados. Se valida con el contrato V2 y se conservan el encargo original y la cadena de planes. No se añade una hipótesis obligatoria ni un nuevo campo C5i; incidencia utiliza su resumen persistido. Los ciclos y el seguimiento pueden operar sobre una captura cerrada accesible; nunca desarchivan ni modifican el expediente emitido.

La propuesta usa las instrucciones de Doctrina Invisible y el validador canónico compartido. La revisión del modelo y la eventual aceptación de un supervisor son actos distintos. El supervisor consulta premisas, límites, rivales, refutación, supuestos, probabilidad, confianza y soportes antes de aceptar. Los valores numéricos factuales nuevos deben existir en las referencias admitidas; las metas propuestas de una acción no se confunden con mediciones realizadas. Las salvaguardas de estructura no demuestran verdad semántica: sigue siendo obligatoria la revisión humana.

## Documento A y respaldo B

La generación nueva de Perfilador requiere el análisis aceptado vigente. A selecciona literalmente esa salida, con los datos descriptivos, fotografías y gráficos nativos. Las síntesis anteriores no compiten con el juicio aceptado en A; se conservan en B. La extensión física de A sigue siendo de 8–12 páginas. B conserva la vista de consulta compacta y el ZIP íntegro, incluido el respaldo analítico y nativo WA5 cuando corresponde. El código de manejo y la audiencia se imprimen; B conserva custodia 4 o 5 aunque la audiencia de A sea más amplia.

Los paquetes históricos y sus bytes permanecen consultables. El antiguo generador WA5 puede leer paquetes existentes; las nuevas ediciones continúan hacia el generador unificado, sin una tercera salida oficial paralela. La aceptación analítica no certifica ni emite documentos.

La revisión institucional nueva de Perfilador conserva la instantánea exacta de insumo/modelo junto a sus sellos. Se prepara en un objeto GZIP privado, sin tokens de descarga, y su referencia/versionado se confirma atómicamente con el paquete. Se verifican contenido, tamaño, pertenencia al expediente y huellas antes de decidir. El límite es de 128 MiB de contenido y 16 MiB comprimidos: un exceso bloquea la operación, no trunca información. La lectura histórica del formato inline anterior sigue disponible. El identificador del modelo usado para certificar deriva del sello real de esa edición; nunca se acepta una identidad de modelo inventada en el navegador. Publicación y revocaciones requieren un supervisor también en la frontera común, no solo en los botones nuevos.

## Difusión controlada

`DISSEMINATION_CONTROL_V1` vincula edición y huellas, análisis aceptado, modalidad, destinatario por área/cargo/finalidad, clasificación, manejo, condiciones, autorizador real, fecha y vigencia. La ruta vuelve a comprobar la certificación y la emisión vigentes del artefacto exacto. Los botones del panel reutilizan los servicios institucionales existentes para solicitar, certificar y emitir, mediante decisiones humanas separadas sobre la instantánea guardada.

Modalidades: ejecutivo, briefing de una página, extracto interinstitucional revisado y anexo bajo custodia. Los derivados breves reutilizan texto aceptado y el mapa rector limpio; no llaman a IA. El extracto solo admite contenido urbano sustentado por campo/Street View, excluye soportes de incidencia, Pandillas y WA y requiere revisión expresa del documento y mapa. La sanitización automática no acredita anonimización suficiente; el supervisor debe revisar identificadores indirectos y ámbito. Si no hay soporte independiente o el producto no cabe, se bloquea en vez de inventar contenido.

El manejo 5 requiere Super Admin y condiciones explícitas. Los manejos son audiencias categóricas, no una escala numérica. La consulta de B exige supervisión y motivo. Las descargas para revisión se distinguen de entregas oficiales. Cada descarga oficial registra usuario, destinatario, autorizador, edición, modalidad y artefacto. Los enlaces de entrega duran 60 segundos; una revocación impide emitir nuevos enlaces, pero no puede retirar archivos ya descargados ni un enlace firmado durante su breve vigencia. No se envían mensajes ni documentos a terceros automáticamente.

## Retroalimentación, impacto y siguiente ciclo

`FEEDBACK_EVALUATION_V1` conserva respuesta al objetivo, oportunidad, claridad, decisión y motivo por cada recomendación, comprobación de cada brecha y soportes realmente guardados. La evidencia nueva se agrega a un espacio separado; no sustituye archivos originales. Una declaración o un documento adjunto no se presenta como una verificación automática de su contenido.

Los cortes de 15/30/60 días comprueban tiempo real desde la entrega y fechas en `America/Mexico_City`. La línea base debe preceder a la entrega; el periodo posterior debe seguirla. Solo se comparan duraciones iguales, mismo ámbito/indicador y cobertura declarada comparable. Un denominador cero produce porcentaje no evaluable. El resultado está etiquetado como declaración del analista con referencias documentales; nunca atribuye causalidad. Se registran límites y posible desplazamiento.

Continuar, cerrar, abrir un nuevo ciclo o escalar modifica el estado operativo del ciclo. Abrir una versión conserva el dictamen previo, las brechas cerradas y la retroalimentación declarada. La IA recibe ese historial como contexto por contrastar; solo los soportes actualmente admitidos pueden fundamentar un juicio nuevo. Escalar no cambia por sí solo el nivel del encargo ni produce una aprobación estratégica.

El tablero consulta cortes mensuales/trimestrales únicamente de expedientes autorizados y con rol supervisor. Muestra denominadores, accionabilidad, oportunidad, claridad, cierre de brechas y lecciones; las evaluaciones repetidas no inflan el número de ciclos. La paginación incompleta se señala expresamente.

## Fundamentos y límites de liberación

Se mantienen las ocho reglas del [manifiesto fundamental](fundamental-corpus-manifest.json) y su cruce de control en la [auditoría](AUDITORIA-CICLO-INFORMES-Y-ANEXO.md): decisión y evaluación separada de fuente/dato; calidad e incertidumbre; refutación; influencia y evaluación; deterioro sin determinismo; oportunidad sustentada; intervención proporcional; límites de inferencia espacial. No se imprimen obras, autores, teorías ni citas académicas en el producto operativo. Los fundamentos no aportan pruebas del caso.

La preparación local de código no acredita cumplimiento operativo completo. Requiere pruebas, revisión física de los dos formatos y una propuesta conectada del expediente antes de publicar. La aceptación del caso, certificación, emisión y evaluación de impacto son decisiones posteriores de los responsables reales; las pruebas sintéticas no las crean.

## Bloqueo conectado observado

La comprobación del 26 de diciembre, 14:47 UTC, en `generativelanguage.googleapis.com`, modelo configurado `gemini-3.5-flash`, devolvió HTTP **402**, `RESOURCE_EXHAUSTED`: **“Your prepayment credits are depleted.”** No se inició despliegue ni se registró análisis, aceptación, certificación, emisión o impacto en el caso real. El diagnóstico mínimo posterior no envió datos del expediente.

Es un bloqueo de créditos de prepago en Google AI Studio. Se distingue del fallo de Preview automático de Vercel del commit de base: faltaba `PLATFORM_OPERATOR_ROLES`; producción anterior continuaba READY. La solución propuesta cancela explícitamente Preview sin esa configuración, manteniendo los probes de producción y de Preview configurados. No se trasladan credenciales productivas ni se omiten las guardias de liberación. La publicación permanece pendiente hasta recuperar la conexión y completar la verificación real.

Actualización del mismo día, 19:55 UTC: la solicitud mínima respondió HTTP 200 y generó texto. La prueba posterior con fuentes del expediente obtuvo una propuesta nueva y revisión automática dentro del presupuesto de dos solicitudes. La conexión recuperada no equivale a aceptación institucional. La comprobación documental se realiza como maqueta privada de una propuesta pendiente y fuentes reales materializadas, sin crear aceptación, certificación, emisión ni modificaciones del expediente.

La comprobación conectada detectó dos problemas técnicos adicionales. Se transmite ahora el esquema estructurado con los valores del contrato: `PROPOSED`/`INSUFFICIENT` y probabilidad separada de confianza. El primer borrador privado conserva la validación estructural; los señalamientos de alcance se entregan a la segunda revisión y el resultado final vuelve a pasar todos los controles semánticos antes de persistirse. Estos controles incluyen rivales condicionales, recomendaciones y límites de fotografías estáticas, iluminación y agregados. No se permite guardar un borrador semánticamente rechazado. El rótulo C5I no es una cantidad de cinco y la representación mexicana `1,183` puede corresponder al entero nativo `1183`; esa equivalencia no autoriza redondeos, cantidades nuevas ni reinterpretación de decimales. Las fuentes originales no se modifican.
