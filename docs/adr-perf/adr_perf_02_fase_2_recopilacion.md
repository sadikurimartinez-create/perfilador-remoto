# ADR-PERF-02 — Recopilación dirigida, preservación y evaluación de insumos

> Regla operativa vigente (28/12/2026): la [adenda de seis etapas y producto automático](ADENDA-SEIS-ETAPAS-PRODUCTO-AUTOMATICO.md) sustituye para Perfilador los requisitos de revisión analítica duplicada, plan adicional, evaluación 4x4 manual y aceptación previa del análisis para generar. Los antecedentes, fuentes, permisos y contratos nativos WA-5 se conservan. La retroalimentación queda para una fase posterior.


- Estado: PROPUESTO_PARA_VALIDACION_FASE_1; no implementado por esta entrega.
- Fecha: 2026-12-04; zona de referencia: America/Mexico_City.
- Origen: redacción nueva para cubrir la dependencia ausente; no recuperación de un ADR aprobado.
- Autoridad de elaboración: autorización del responsable del repositorio para ejecutar exclusivamente la Fase 1 documental.
- Dependencias: ADR-PERF-00, ADR-PERF-01, ADR-PERF-08; acceso, custodia, clasificación y certificación institucionales existentes.
- Aprobación institucional: PENDIENTE. La autorización de elaborar no equivale a ratificar.
- Conciliación aplicable: [adenda de Fase 1](../docs/adr-perf-phase1-20261204/ADENDA-CONCILIACION-NORMATIVA.md).
- Contratos documentales: [CONTRATOS-RECTORES](../docs/adr-perf-phase1-20261204/CONTRATOS-RECTORES.md).
- Implementación futura: fases de implementación 3, 4 y 5; no habilitadas por este archivo.

## 1. Problema y decisión propuesta

La familia ADR-PERF referencia un contrato de recopilación que no estaba en la carpeta normativa. Debe distinguirse adquisición autorizada, calidad del registro, revisión humana, evaluación analítica y permiso de difusión. Un conector exitoso no demuestra un hecho; un conector vacío no demuestra ausencia de hechos.

Se propone COLLECTION_CAPTURE_CONTRACT_V1: adquisición dirigida por un tasking confirmado, preservación del original, cobertura verificable, evaluación independiente y entrega a la compuerta de curación. No reemplaza conectores, cambia geometrías, concede permisos ni habilita una IA nueva.

## 2. Entrada y límites de autorización

1. Cada ejecución queda ligada a project_id, tasking_id, tasking_version y geografía canónica con su revisión.
2. Se comprueban sesión, acceso al expediente, permiso de acción, READ de fuentes custodias y restricciones de propósito antes de adquirir datos.
3. La ventana de fechas del análisis y la franja horaria crítica son dimensiones distintas. No se impone 13:00–19:00 como horario universal.
4. La búsqueda usa anclas territoriales verificadas. En expedientes de Aguascalientes se conserva esa ancla junto con municipio/colonia/vialidad disponible; nunca se asigna una localidad por defecto a una geografía no verificada.
5. El plan de recopilación identifica fuentes prioritarias, propósito, filtros, evidencia de campo requerida y límites esperados. Las sugerencias de IA requieren confirmación humana y no se convierten en hallazgos.
6. Una brecha en una fuente admite adquisición y análisis parciales de las demás si el tasking y los permisos esenciales son válidos.
7. Cambiar tasking o revisión geográfica invalida la reutilización automática de resultados; conserva el resultado anterior como histórico.

## 3. Preservación del original y cobertura

- Originales de texto, imágenes, CSV y metadatos se conservan en el repositorio autorizado; ninguna limpieza sobrescribe original_text, imágenes ni sus hashes.
- Las transformaciones producen registros derivados con referencia estable al original y a la ejecución de origen.
- Se conserva por ejecución: proveedor/dataset y revisión, consulta solicitada, filtros efectivamente aplicados, fecha de adquisición, cobertura espacial/temporal, paginación o límites conocidos, estado y exclusiones.
- Fechas distintas se registran separadamente: hecho, publicación, captura, adquisición, referencia estadística y revisión. Si una no se conoce, no se rellena con otra.
- EXIF es metadato de captura sujeto a comprobación; su presencia no acredita autenticidad o ubicación actual del contenido. Su ausencia genera una brecha.
- NO_DATA, FAILED, NOT_CONFIGURED y UNAVAILABLE son estados de adquisición/cobertura. No son evidencias positivas ni equivalen a ausencia de antecedentes.
- No se descargan datos ajenos a los permisos y al alcance. Para WA, la lista blanca debe aplicarse en el colector antes de medios o historial; el adaptador Perfilador no puede certificar por sí solo ese control remoto.

## 4. Evaluación independiente

Cada unidad informativa o afirmación recibe evaluación separada de:
- Confiabilidad de fuente: A, B, C o X.
- Validez del dato: 1, 2, 3 o 4.
- Manejo: 1, 2, 3, 4 o 5, con audiencia/condiciones.
- Estado de revisión humana: conservación literal del origen y estado institucional local separado.

La evaluación conserva evaluador, momento, razón, referencias de corroboración y versión. No se calcula validez desde handling_code, reputación de grupo, estado HTTP, presencia de EXIF o carácter oficial del organismo. X4 expresa imposibilidad de evaluar/corroborar, no falsedad. Los códigos base del ADR-PERF-08 son propuestas sujetas al significado de la afirmación y a la adenda; no validaciones automáticas de eventos.

Si falta evaluación, se conserva el registro y se marca EVALUATION_PENDING. Una propuesta X4 no se da por ratificada sin responsable; ningún registro sin evaluación se presenta como confirmado.

## 5. Reglas de entrega por fuente

| Fuente | Recopilación y evaluación | Entrega a curación y respaldo |
| --- | --- | --- |
| C5i/incidencia | Archivo/revisión, naturaleza del registro, filtros y fechas originales; llamada/incidente no equivale a delito judicializado. | Referencias para deduplicación y agregación; originales y anomalías al respaldo autorizado. |
| SCINCE | Unidades censales únicas, nivel, año, variables, supresiones y manzanas completas/parciales. | Valores disponibles sin convertir faltantes en cero ni prorratear por superficie; tabla íntegra en respaldo. |
| DENUE | Identidad de establecimiento, SCIAN, coordenadas admitidas y referencia de vigencia. | Universo conservado; clasificación operativa propuesta no acredita afluencia, obstrucción ni horarios de operación. |
| OSINT | Consulta, ancla, ventanas solicitada/efectiva, URL/referencia, fecha y procedencia original/replicada. | Publicaciones para contraste y cobertura resumida; errores/respuestas técnicas depurados de secretos al respaldo. |
| Campo/Street View | Original, fecha declarada/verificada, EXIF disponible, nodo/tramo y comparabilidad. | Observables separados de interpretación; geometría y cambios no se deducen de encuadres incompatibles. |
| Pandillas | Acceso a cada custodio y referencia documental/espacial vigente. | Sin coordenadas: NO_COORDS, detalle al respaldo y una brecha en A; no geometría ni influencia inventadas. |
| WA | Tasking proyectado al contrato del puente, filtros y estados de revisión del origen. | Solo elegibles revisados a explotación por defecto; A/B separados; confiabilidad heredada no sustituye validez 1–4. |

## 6. Frontera de salida

La recopilación produce un sobre de captura para SOURCE_CURATION_PIPELINE_V1. No entrega directamente respuestas crudas a la IA de explotación. ANALYTICAL_SIFTING_GATE_V1 determina admisión analítica, admisión espacial, exclusiones y brechas.

Los identificadores técnicos, inventarios, hashes, cuerpos de API y errores completos permanecen en el respaldo privado, excluyendo siempre secretos, cookies, tokens y sesiones. La preservación de trazabilidad no autoriza copiar indiscriminadamente datos sensibles al Documento B.

## 7. Criterios de aceptación futuros

- CAP-01: ejecución sin permiso de fuente es rechazada antes de lectura o llamada al proveedor.
- CAP-02: tasking, geografía y revisión cambian: el resultado anterior no se reutiliza como vigente.
- CAP-03: original y hash permanecen idénticos tras limpieza; derivaciones son rastreables.
- CAP-04: fechas/cobertura desconocidas siguen desconocidas; no se fabrican valores.
- CAP-05: estados sin resultados/fallo producen brecha, nunca conclusión de ausencia.
- CAP-06: confiabilidad, validez, revisión y manejo se prueban como ejes distintos.
- CAP-07: registros no espaciales no generan coordenadas ni áreas de influencia.
- CAP-08: ninguna respuesta de proveedor entra sin curador al paquete de explotación.
- CAP-09: errores, respaldos y exportaciones excluyen secretos y respetan custodia.
- CAP-10: adaptadores legacy continúan funcionando mediante proyecciones versionadas; no se cambia el contrato WA externo unilateralmente.

## 8. Punto de control

Este ADR queda pendiente de aprobación junto con la adenda y los contratos. No se implementa código, no se migran datos ni se inicia la siguiente fase por incorporarlo al inventario.
