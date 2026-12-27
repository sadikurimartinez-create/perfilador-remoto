# Auditoría de cobertura y productos de Geointeligencia

Fecha de referencia: 26 de diciembre de 2026, America/Mexico_City. Rama de trabajo: `codex/perfilador-complete-visual-coverage`, base `2cd261988ec031b44dd20c3dd00f3a1e39420614`. Evidencia local: `C:/Dev/PERFILADOR-VISUAL-AUDIT-20261226/`. No es certificación institucional ni autoriza difusión.

## Hallazgos y correcciones

1. El ejecutivo seleccionaba hasta seis fotografías, pero el anexo compacto no imprimía todas sus contextualizaciones. Se conserva la selección ejecutiva y se imprime la galería documental completa, sin recortar sus textos.
2. Las capturas históricas sustituidas quedaban fuera del insumo corriente. Ahora cuentan con inventario documental separado, etiqueta de sustitución y exclusión de su promoción analítica automática. En el expediente de prueba la lectura directa encontró ocho capturas: cuatro vigentes y cuatro históricas; la reproducción anterior contenía solo las cuatro vigentes.
3. La deduplicación por imagen podía eliminar una ficha distinta con contexto propio. Se concilia por identidad del registro y se conservan capturas distintas aunque compartan píxeles.
4. La síntesis común limitaba la selección a seis imágenes y no asignaba vínculo visual a documentos de imagen. Ahora ambas colecciones usan el lector existente, con control de ámbito, integridad, revisión y vigencia. El límite se expresa como tamaño de solicitud, con rechazo explícito y sin omitir elementos.
5. El anexo remitía a metadatos o resúmenes de adjuntos. Se transportan originales documentales verificados en el ZIP y se integra el mismo ZIP en B Word y B PDF. Se preservan los originales, contextos y permisos.

## Documentos fundamentales consultados

Se verificaron los SHA-256 de los ocho originales contra `fundamental-corpus-manifest.json`. No se sustituyeron por una búsqueda web ni por documentos de título parecido. La evidencia de lectura, páginas y huellas está en `foundations/source-verification.json`; los textos de trabajo permanecen fuera del repositorio y del despliegue.

El archivo denominado `Criminal_Intelligence_for_Analysts.pdf` contiene en las páginas PDF 17–21 el desarrollo de tasking, recopilación, evaluación, organización, integración/análisis, difusión y reevaluación. La evaluación separa confiabilidad de la fuente y calidad de la información; organizar datos no equivale a analizarlos; una inferencia debe contrastarse, y la reevaluación atraviesa el proceso. Sus rótulos no son idénticos a las siete fases institucionales. La conciliación correcta conserva sus funciones y no inventa una coincidencia literal de nombres.

ICD-203 exige objetividad, oportunidad, calidad y amplitud de fuentes, explicación de incertidumbre, distinción entre información y supuestos, alternativas e implicación para el destinatario. El texto de inteligencia orientada a la actuación vincula interpretación, influencia en decisiones y evaluación de impacto. El de psicología del análisis exige vigilar supuestos y sesgos, y considerar explicaciones que debiliten el juicio. Los textos de criminología ambiental, oportunidad y prevención orientan mecanismos y verificaciones; no acreditan hechos del expediente ni peligrosidad por pobreza, edad, comercio o proximidad.

Estas exigencias se ejecutan mediante instrucciones doctrinales y validadores, nunca como citas, bibliografía académica o nombres de teorías en el ejecutivo. La evidencia local no acredita por sí sola la eficacia de una intervención territorial.

## Conciliación de las siete fases

| Fase institucional | Función fundamental y conexión comprobada | Alcance de la conclusión |
|---|---|---|
| 1. Planeación | Objetivo humano, decisión, ámbito, ventana temporal, audiencia y nivel; encargo confirmado y versiones; filtros heredados por las fuentes. | Contratos y pruebas; el objetivo y plan reales requieren confirmación humana vigente. |
| 2. Recopilación | Captura preservada, fuentes disponibles y brechas, evaluación 4×4 separada, referencias originales, ámbito temporal/espacial/temático y organización. El inventario completo no promueve datos rechazados. | Control técnico comprobado; seleccionar una referencia no demuestra corroboración independiente. |
| 3. Análisis | Gate común, exclusiones contabilizadas, periodo/universo explícitos, cruce de capas admitidas, premisas, alternativas y supuestos. Datos agregados no se localizan como hechos individuales ni se convierten en horas precisas de un cruce. | Validadores y caso técnico; no se certifica la calidad universal de cada expediente ni se inventa cobertura faltante. |
| 4. Explotación | `EXPLOITATION_OUTPUT_V1`: dictamen, confianza distinta de probabilidad, relaciones territoriales con soporte, refutación, acciones proporcionales, responsable propuesto, lugar, horario/pendiente y métrica, brechas verificables. | Propuesta conectada de IA comprobada; aceptación del supervisor pendiente en la prueba real, sin simularla. |
| 5. Producto | A de 8–12 páginas, pirámide invertida, mapa limpio, selección visual y gráficas; B completo, contextos, exclusiones, inventario, originales y trazabilidad, PDF/Word de la misma versión. | Renderizado real, pruebas de cobertura y paridad. La evidencia física final se registra fuera del repositorio. |
| 6. Difusión | Paquete exacto aceptado/certificado/publicado; destinatario, propósito, manejo, condiciones, caducidad, revocación y bitácora. Briefing y extracto urbano parten del juicio aprobado y mapa almacenado, sin llamar de nuevo a IA. B y ZIP tienen acceso explícito. | Contratos y pruebas. La prueba técnica no creó entregas oficiales ni suplanta autorización del titular o revisión de identificadores indirectos. |
| 7. Retroalimentación | Utilidad, oportunidad, claridad, decisiones por acción, evidencia de cierre de brechas, cortes comparables de 15/30/60 días y siguiente ciclo versionado, sin cambiar el juicio original. | Flujos probados; todavía hacen falta decisiones y observaciones reales para acreditar influencia o impacto. |

## Revisión de módulos e interconexiones

Se siguieron los catorce pasos registrados en `perfiladorWorkflow.ts`. La revisión cubre contratos, ensamblado, autorización y pruebas automatizadas; no equivale a haber realizado capturas productivas nuevas en cada pantalla con cada rol.

| Módulos | Conexión y controles revisados |
|---|---|
| Geografía y Reloj | Referencias rectoras y reconciliación con nodos/entidades; punto, corredor y polígono; estado vigente e histórico diferenciado. El reloj no acredita por sí solo hechos en un horario. |
| Captura adicional y Álbum | Persistencia, original, contexto, ubicación disponible, revisión, inventario, análisis visual y galería B. Bajas respetadas; edición del contexto invalida la huella de fuente. |
| Objetivo | Planeación versionada, geografía y radio vigentes, audiencia y decisión; hipótesis opcionales en captura, contraste analítico conservado. |
| SCINCE | Snapshot admitido y vigente, unidades y año fuente, limitaciones de intersección; no estimar población exacta/actual de una fracción territorial. |
| DENUE | Directorio y revisión contextual/analítica; ninguna presencia comercial acredita aforo, horario, licencia, vigilancia ni causa delictiva. |
| Mapa | Geografía canónica y mapa ejecutivo limpio; no nube de establecimientos ni invención de nodos críticos o localizaciones desde agregados. |
| Multimodal | Lectura autorizada de fotos y documentos de imagen, derivado etiquetado, integridad y comprobación de vigencia antes de aceptar la propuesta. |
| Incidencia | Contrato compartido y ámbito vigente; agregados por periodo y dimensiones disponibles, controles de números y distinción entre contexto y evento. La ausencia de hora o coordenada no se suple con IA. |
| Pandillas y CIFA | Referencias revisadas y vinculadas al objetivo/ámbito; exclusión por desactualización o cobertura; sin atribuir culpabilidad ni mezclar menciones sin coordenadas con hechos espaciales. |
| Informe y dictámenes guardados | Generación del servidor, revisión humana, paquete inmutable, paridad Word/PDF, historial, certificación y acceso; cambio de código editorial invalida cachés mediante el contrato de clasificación. |

## Evidencia y límites pendientes

Las pruebas nuevas ejercen 18 imágenes y contextos íntegros en las tres geografías, dos registros con iguales píxeles, texto largo que fluye entre páginas, capturas históricas, bajas, propiedad, originales idénticos por hash, conservación de datos y rechazo de recursos ausentes. La síntesis común se prueba con nueve imágenes, incluida una de documentos. El ZIP original se compara byte por byte con los integrados en Word y PDF.

El conjunto ampliado inicial examinó 36 suites y 575 pruebas. Se reprodujeron en una exportación limpia del commit base **18 fallos previos** de dos suites: seis aserciones antiguas de UI y doce de integración SCINCE/contrato histórico, algunas con mocks que omiten la clase de error ya existente en producción. No se contabilizan como aprobados ni se ocultan. Dos expectativas de deduplicación se actualizaron para exigir la conservación de registros distintos solicitada en este ajuste. Las comprobaciones finales y su conciliación constan en el directorio de evidencia.

Permanece pendiente actualizar esas suites antiguas contra el contrato actual y sustituir comprobaciones literales de código por pruebas de comportamiento. También falta demostrar en operación una entrega real al mando, su oportunidad y decisiones, y cortes comparables posteriores; las pruebas no crean esos actos. El tablero de retroalimentación existente resume el expediente: no se acreditó un consolidado institucional mensual/trimestral entre expedientes, previsto en ADR-PERF-07 §2.2.

ADR-PERF-00 mantiene su estado validado; los ADR de fases conservan su estado propuesto/pediente de validación institucional. Esta implementación no los ratifica. La conclusión es conformidad técnica de los recorridos ejercidos, con las salvedades documentadas; **no conformidad universal certificada de todos los expedientes ni eficacia territorial demostrada**.

## Cierre técnico de la verificación

El caso de control `AO-241126-01-Per` incluye las ocho capturas leídas directamente de almacenamiento: cuatro vigentes y cuatro históricas. Las ocho imágenes y todos los tokens de sus contextos se comprobaron en el anexo PDF, el XML Word y el PDF exportado por Microsoft Word 16.0. A tiene ocho páginas y B diecisiete en ambos motores; se inspeccionaron visualmente sus cincuenta páginas renderizadas. B conserva quince gráficas, además de los cuatro cuadros de síntesis seleccionados para A. Los hashes de los documentos no cambiaron durante la revisión de Word.

La prueba combina el inventario visual actual con una reproducción de las fuentes analíticas almacenadas y una propuesta conectada de IA pendiente de revisión humana. No creó aceptaciones, certificaciones, entregas ni escrituras en el expediente. El aumento de B respecto de la edición compacta anterior corresponde a las contextualizaciones íntegras y las cuatro capturas históricas recuperadas para el documento, no a relleno ni repetición del ejecutivo.

Después de la conciliación de expectativas y la prueba adicional de soportes de seguimiento: **576 pruebas examinadas, 558 aprobadas, 18 fallos previos reproducidos en el commit base y cero regresiones nuevas**. El conjunto no se declara totalmente verde. TypeScript terminó con código 0. Google AI Studio respondió HTTP 200 antes de preparar la publicación. Los resultados detallados están en `verification-summary.json`, `google-credit-check.json` y `real-case-complete/physical-coverage-proof.json` del directorio de evidencia local.

La compilación del primer candidato detectó una importación exclusiva del servidor alcanzable desde el ensamblador compartido con el navegador. Se corrigió inyectando el lector de originales desde la ruta API; el ensamblador compartido recibe solo su contrato de tipos y rechaza adjuntos si falta la dependencia del servidor. Las cuatro suites de comprobación posterior aprobaron 50 pruebas, incluida la entrega del original y el mismo ZIP en PDF/Word. Ese candidato rechazado no se promovió al dominio de producción.
