# Auditoría del ciclo de inteligencia y del anexo de Perfilador

## Dictamen

**Actualización del 26 de diciembre de 2026:** la rama de trabajo incorpora la [adenda de conciliación, difusión y retroalimentación](ADENDA-CIERRE-CICLO-CONTROLADO.md). Los hallazgos de abajo documentan la línea base publicada; no deben leerse como la descripción de los nuevos componentes locales. Las pruebas locales no sustituyen su validación productiva. La comprobación conectada quedó bloqueada por HTTP 402 (`RESOURCE_EXHAUSTED`, créditos de prepago de AI Studio agotados); no se inició publicación. No se declara cerrado el cumplimiento operativo de las siete fases.

La presentación y la trazabilidad han mejorado, pero **no se acredita todavía conformidad integral de las siete fases**. Generar un PDF correcto no demuestra evaluación de todos los insumos, aceptación del análisis, difusión autorizada ni impacto operativo. Las dos rutas de análisis existentes requieren conciliación; no se recomienda construir un tercer motor.

Alcance: código publicado en `5d6b14b` y ajuste posterior del anexo de consulta en esta rama. Se revisaron los ADR-PERF-00 a 08, los ocho Documentos Fundamentales y los componentes/rutas citados abajo. Se contrastó la maqueta con el expediente materializado `AO-241126-01-Per`, sin cambiar sus registros o decisiones. El análisis usado en esa prueba sigue pendiente de revisión humana; no es una nueva emisión oficial ni una admisión productiva fresca.

[ADR-PERF-00](adr_perf_00_marco_doctrinal_maestro.md) figura validado. Los ADR 01 y 03–08 figuran propuestos; ADR 02 declara expresamente que es una propuesta nueva con aprobación pendiente. Se leyó también la adenda de conciliación documental de diciembre del repositorio original: distingue autorización técnica, ratificación normativa y aceptación institucional. Ninguna prueba automática cambia esos estados. La recomendación histórica de no liberar del corte del 10 de diciembre describe aquel corte; no acredita el estado del código actual ni sustituye esta auditoría.

## Hallazgos por fase

| Fase | Evidencia en el código | Resultado y omisión concreta |
| --- | --- | --- |
| 1. Planeación | `IntelligenceTaskingPanel`, `institutionalIntelligenceTasking`, contrato V2 con objetivo/geografía/versiones, destinatario y plan por fuente | Existe captura y confirmación humana. La ruta V1 exige encargo vigente. La generación general no exige el mismo paquete limpio y encargo que V1: no se debe afirmar que ambas cumplen el mismo circuito. |
| 2. Recopilación | Lectores por fuente, `institutionalMultisourceCuration`, `sourceCurationPipeline` | Existen preservación, evaluación y custodia en el circuito V1. En el circuito general, `CURRENT`/`PERSISTED` describe disponibilidad; no equivale a evaluación humana A/B/C/X y 1–4 de cada afirmación. Falta cobertura equivalente comprobada en todos los conectores del circuito general. |
| 3. Análisis/depuración | `analyticalSiftingGate`, `cleanAnalyticalBundle`, lectores C5i/INEGI/contextuales; `preparePerfiladorMultimodalSweep` | El gate V1 concilia adquiridos/admitidos/excluidos y evaluación. La síntesis multimodal usa otro control de referencias. Se encontró una omisión específica: `scinceIncorporation` podía contar como soporte censal factual. **Corregida**: sus recibos quedan como procedencia, conservados y excluidos del contraste factual. |
| 4. Explotación | `executeInstitutionalIntelligenceExploitation`, `institutionalExploitationPrompt`; en general `PERFILADOR_GEOINT_PRODUCT_V1` y `operationalJudgment` | Hay dos contratos. V1 separa confianza/probabilidad, premisas, rivales, supuestos y acciones. El general tiene relaciones, límites, rivales y acciones, pero no es `EXPLOITATION_OUTPUT_V1` ni contiene una probabilidad estructurada separada con razón de no estimabilidad. No se acredita automáticamente el requisito común de ADR-PERF-05 §5. |
| 5. Producto | `rebuildAuthorizedInstitutionalPackage`, proyección ejecutiva, renderer Word, conversión PDF y recibo de bytes | A tiene guardia física de 8–12 páginas, fotos y gráficas. B era completo pero excesivo por duplicaciones. **Corregido** mediante consulta compacta y datos íntegros descargables. Los productos doctrinales WA5 tienen su aceptación/renderer propio; no se deben unir contratos cambiando únicamente una etiqueta. |
| 6. Difusión | Clasificación revisada, identidad/versionado, descarga autorizada e integridad; paquete WA5 con audiencia y manejo | Son controles reales, pero no constituyen por sí solos `DISSEMINATION_CONTROL_V1` universal. No se encontró en la ruta general el registro completo de destinatario, autorizador, modalidad, código de manejo heredado y versión sanitizada/briefing derivados del mismo análisis aceptado. READ al expediente tampoco acredita por sí solo un permiso específico de custodia de B. |
| 7. Retroalimentación | Revisión/devolución administrativa y avisos de seguimiento | No se encontró `FEEDBACK_EVALUATION_V1` productivo ni cierre del ciclo con decisión del mando, ejecución, brechas comprobadas y cortes comparables 15/30/60 días. Los comentarios administrativos no sustituyen esa evaluación. No se inventó una decisión o impacto para completar el formato. |

## Aplicación de los ocho fundamentos

Los fundamentos son reglas de trabajo, no pruebas del caso ni citas para imprimir en A. Su identidad se conserva en [el manifiesto documental](fundamental-corpus-manifest.json); las obras no se publican dentro del despliegue.

| Fundamento revisado | Regla que debe materializarse | Comprobación o deuda detectada |
| --- | --- | --- |
| Manual UNODC | La decisión dirige el acopio; fuente y dato se evalúan por separado; la inteligencia no es prueba judicial | Encargo y evaluación V1 existen. Falta demostrar el mismo contrato en la ruta general y cerrar difusión/retroalimentación. |
| ICD 203 | Calidad de fuentes, actualidad, distinción entre hechos/supuestos/juicios, incertidumbre explícita | Referencias y límites se controlan; la validación de estructura no demuestra verdad semántica ni independencia. Confianza no debe convertirse en probabilidad. |
| Heuer | Buscar refutación y explicaciones rivales, evitar confirmación selectiva | La propuesta incorpora rivales y señal que cambiaría el juicio. Su revisión humana debe contrastar premisas concretas, no aprobar por presencia de campos. |
| Ratcliffe | Producto dirigido al decisor, influencia en decisiones y evaluación de resultados | El destinatario está en el encargo; faltan los registros de decisión e impacto del ciclo productivo general. |
| Wilson/Kelling | Distinguir deterioro observable, percepción y control informal | Una foto puede documentar una condición; no prueba aumento delictivo, vigilancia existente ni peligrosidad de personas o colonias. |
| Jennings/Beaudry-Cyr | Considerar esfuerzo, oportunidad, detección y beneficio sobre premisas documentadas | Las acciones deben explicar qué mecanismo intentan modificar y cómo se comprobará; el giro económico no demuestra por sí solo oportunidad delictiva. |
| Summers | Prevención específica, proporcional y comprobable | Se exigen lugar, horario o brecha, responsable propuesto, finalidad y métrica. No se obliga a recomendar despliegue policial si solo hay sustento para verificar condiciones urbanas. |
| Paulsen | Evitar determinismo espacial y confundir correlación con causalidad | Se prohíbe ubicar delitos agregados en puntos inventados. Proximidad, población o presencia comercial no explican por sí solas el delito. |

## Errores de interpretación que deben evitarse

1. Un inventario de datos no es análisis; un formulario completo tampoco demuestra el mecanismo territorial. Cada juicio necesita premisas pertinentes, límite y efecto concreto sobre la decisión.
2. Una fecha de incorporación no demuestra una condición territorial. Un snapshot censal conserva su año y universo; no representa automáticamente la actualidad del lugar.
3. Conteo no equivale a densidad; DENUE no acredita aforo, licencias, horarios, visibilidad ni vigilancia natural. Una fotografía estática no prueba desplazamiento de peatones, flujo constante o persistencia del obstáculo.
4. El borrador histórico usado para probar la maquetación contiene interpretaciones que requieren contraste humano, entre ellas una referencia administrativa de censo y lenguaje sobre densidad/vigilancia/flujo. No se reetiquetó ese borrador como analíticamente aceptado. El cierre del recibo censal en nuevas propuestas evita una vía concreta de falso soporte; las reglas de texto no sustituyen revisión analítica.
5. Ausencia, error de API, falta de evaluación o falta de coordenadas son brechas distintas. Ninguna demuestra ausencia de hechos. No se dibujan centroides o calor a partir de agregados sin localizaciones verificadas.
6. «8–12 páginas» no autoriza relleno ni omitir una limitación. «Sin límite» para B no exige repetir el texto de A o imprimir cada hash. Los datos completos deben seguir siendo accesibles y estar vinculados al mismo folio/versión.
7. Dos respuestas HTTP 200 del modelo y una revisión automática no son aceptación humana, exactitud demostrada ni certificación institucional. Descargar tampoco equivale a difundir oficialmente.

## Orden de cierre de las omisiones

**Prioridad 1 — conciliar los circuitos existentes.** Reutilizar tasking, gate limpio, evaluaciones y explotación V1 para la síntesis general, o formalizar un adaptador versionado que demuestre equivalencia de campos, fuentes, exclusiones, premisas y autoridad. Criterio: mismo análisis aceptado y mismo gate para A/B; una referencia administrativa no puede satisfacer un contraste factual. No cambiar contratos V1 silenciosamente ni admitir propuestas pendientes como evidencia.

**Prioridad 2 — aceptación analítica de caso real.** Preparar una propuesta nueva con fuentes evaluadas, revisar sus rivales y supuestos, comprobar por capa los soportes citados y aceptar expresamente la edición correspondiente. Verificar PDF y Word con fuentes/visuales reales y conservar las limitaciones. La prueba técnica de lectura histórica no sustituye esta aceptación.

**Prioridad 3 — difusión y custodia.** Completar la ficha de audiencia/manejo heredado, permisos de B y registro de entrega. Briefing y extracto sanitizado deben derivar del análisis aceptado sin volver a pedir a la IA que lo reinvente. Preparar una versión no autoriza enviarla a terceros.

**Prioridad 4 — cerrar el ciclo.** Registrar lectura/utilidad/oportunidad, decisiones adoptadas o descartadas, acciones realmente ejecutadas, cierre de brechas, línea base y comparación posterior. Una disminución temporal no prueba efecto causal de la intervención. Nuevo ciclo implica versión nueva, sin reabrir para editar un informe ya emitido.

Estos puntos son resultados de la auditoría, no capacidades declaradas como terminadas en este ajuste editorial. La publicación del código del anexo no certifica la conformidad total del sistema ni emite un producto sin el analista.

## Correcciones adicionales comprobadas

La comparación exacta del respaldo detectó que volver a reservar una URL ya exportada añadía texto al marcador de credencial. Se hizo idempotente esa transformación: una segunda exportación conserva el mismo localizador reservado y no altera los datos analíticos. El original bajo custodia permanece intacto.

El ZIP nuevo se excluye expresamente de las referencias que pueden certificarse o publicarse como documento. Se incorpora al paquete completo y a su control de integridad; no puede sustituir al PDF/Word en una decisión humana.

## Validación de esta entrega

El registro técnico local conserva los logs de pruebas, revisión de tipos, comparación de apartados completos, igualdad de ZIP/Word, conteos y examen físico del expediente. El resultado final de páginas y despliegue se incorpora tras la inspección. El expediente original, sus informes emitidos y sus decisiones permanecen intactos.
