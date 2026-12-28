# ADR-PERF-08: Contrato Transversal de Barrido, Curación y Normalización por Fuente

> Regla operativa vigente (28/12/2026): la [adenda de seis etapas y producto automático](ADENDA-SEIS-ETAPAS-PRODUCTO-AUTOMATICO.md) sustituye para Perfilador los requisitos de revisión analítica duplicada, plan adicional, evaluación 4x4 manual y aceptación previa del análisis para generar. Los antecedentes, fuentes, permisos y contratos nativos WA-5 se conservan. La retroalimentación queda para una fase posterior.


- **Estado:** Propuesto para validación (SSPE–CEIPOL)
- **Fecha:** 2026-12-03
- **Depende de:** `ADR-PERF-00`, `ADR-PERF-01`, `ADR-PERF-02`, `ADR-PERF-03`, `ADR-PERF-05`, `ADR-PERF-06`
- **Alcance:** Capa intermedia determinista de barrido, limpieza, ponderación 4×4 y ruteo dual para todas las fuentes conectadas al módulo **Perfilador Remoto**, sin reescribir los conectores base existentes.
- **Propósito:** Garantizar que ningún insumo crudo, corrupto o irrelevante llegue a la IA de Explotación (Fase 4) ni al Informe Ejecutivo-Operativo (Documento A), manteniendo el 100% de la trazabilidad en el Anexo Técnico (Documento B).

---

## 1. Arquitectura de la Capa de Curación (`SOURCE_CURATION_PIPELINE_V1`)

Entre los conectores de Recopilación (Fase 2) y el Motor de Explotación (Fase 4) se inserta un *pipeline* determinista que procesa cada fuente en cuatro pasos obligatorios:

1. **Barrido dirigido:** Hereda automáticamente la geometría rectora, el radio contextual, la ventana temporal crítica y el ámbito temático definidos en `INTELLIGENCE_TASKING_V1` (Fase 1).
2. **Saneamiento duro:** Elimina duplicados, cuarentena registros con fechas corruptas o sin coordenadas y descarta ruido fuera de alcance.
3. **Ponderación 4×4 y manejo:** Asigna o hereda el código de confiabilidad/validez (`A–X` / `1–4`) y el código de manejo (`1–5`).
4. **Ruteo Dual:** Separa cada resultado en dos salidas:
   - **Paquete Limpio (`Doc A` / IA):** Datos agregados, indicadores diagnósticos y evidencia depurada.
   - **Paquete de Trazabilidad (`Doc B` / Anexo Técnico):** Hashes SHA-256, listas de CSV, logs de APIs, registros cuarentenados y tablas censales completas.

> **Regla de no destrucción:** Ningún registro descartado en curación se elimina de la base de datos; se etiqueta con su código de exclusión (`CORRUPT_DATE`, `NO_COORDS`, `OUT_OF_SCOPE`, `DUPLICATE`, `API_UNAVAILABLE`) y se conserva en el Anexo Técnico.

---

## 2. Reglas de Barrido y Curación por Fuente

### 2.1. Incidencia Delictiva (C5i / 911)
- **Barrido:** Consulta espacial estricta sobre la unidad geográfica rectora y su radio contextual, filtrando tipos delictivos afines al Objeto del Informe.
- **Limpieza obligatoria:**
  - Cuarentenar fechas fuera de rango operativo (`< 2015-01-01` o `> fecha_actual`, eliminando errores de serie Excel como `1899-06-14`).
  - Cuarentenar registros sin coordenadas válidas.
  - Deduplicar registros traslapados entre archivos CSV distintos mediante llave compuesta (`folio/fecha/hora/tipo/coordenadas`).
- **Ponderación base 4×4:** `A2` o `B2` (registro oficial de llamada/incidente; no equivale a delito judicializado).
- **Salida a IA / Doc A:** Resumen agregado (total válido, Top 5 delitos, serie anual, distribución por día y **concentración en la ventana horaria crítica**) + insumos para **1 bloque gráfico compuesto** y clúster/mapa de calor.
- **Salida a Doc B (Anexo Técnico):** Listado completo de archivos CSV consultados, hashes SHA-256, JSON de filtros y conteo de registros excluidos por fecha/coordenada.

### 2.2. INEGI SCINCE (Censo y Entorno Urbano)
- **Barrido:** Intersección espacial con las manzanas del área contextual, registrando cuántas están completas y cuántas parcialmente intersectadas.
- **Limpieza obligatoria:** Prohibido volcar las 20+ variables censales en bruto al cuerpo ejecutivo. Seleccionar automáticamente solo los **indicadores diagnósticos** vinculados al Objeto del Informe (ej. población vulnerable 0–14 años o adultos mayores, viviendas deshabitadas, alumbrado público por manzana, pasos peatonales, banquetas).
- **Ponderación base 4×4:** `A1` (fuente estadística oficial, consignando siempre el año censal `2020`).
- **Salida a IA / Doc A:** **Tarjeta de Vulnerabilidad Urbana** con máximo **6 a 8 métricas clave** listas para cruce situacional.
- **Salida a Doc B (Anexo Técnico):** Tablas censales completas, desglose de manzanas y fórmulas de estimación de crecimiento poblacional.

### 2.3. INEGI DENUE (Actividad Económica)
- **Barrido:** Conteo y extracción de unidades económicas dentro del corredor/radio contextual.
- **Limpieza obligatoria:** Agrupar los establecimientos en **3 categorías operativas** según su interacción con el entorno:
  1. *Atractores de afluencia* (comercios de alto flujo en horario crítico).
  2. *Generadores de fricción vial/peatonal* (talleres, carga/descarga, invasión de banqueta).
  3. *Comercio barrial de vigilancia natural* (locales con visibilidad directa a la calle).
- **Salvaguarda ética:** Aplicar regla de no estigmatización (proximidad geográfica nunca implica participación delictiva).
- **Ponderación base 4×4:** `A2` (directorio oficial sujeto a vigencia de operación en campo).
- **Salida a IA / Doc A:** Síntesis en las 3 categorías + Top 5 giros. **Prohibido puntear el DENUE completo en el mapa ejecutivo** (solo se marca un punto si corresponde a un nodo crítico específico).
- **Salida a Doc B (Anexo Técnico):** Inventario íntegro de los establecimientos y sus claves SCIAN.

### 2.4. OSINT (Medios, Redes Sociales, YouTube, RSS)
- **Barrido:** Toda consulta automática debe llevar **ancla geográfica obligatoria** (`Aguascalientes` + colonia/vialidad/municipio) y términos temáticos derivados del Objeto del Informe.
- **Limpieza obligatoria:**
  - Descartar automáticamente resultados con estado `NO_DATA`, `FAILED`, `NOT_CONFIGURED` o `UNAVAILABLE`.
  - **Filtro de relevancia semántica y territorial:** Descartar videos virales ajenos, notas de otras entidades o publicaciones sin vínculo verificable con el sector/fenómeno (`OUT_OF_SCOPE`).
- **Ponderación base 4×4:** Prensa local consolidada (`B3`/`B4`); boletín oficial (`A1`/`A2`); denuncia ciudadana aislada en redes (`C4`/`X4`).
- **Salida a IA / Doc A:** Únicamente hallazgos pertinentes con fecha, fuente y código 4×4, integrados como antecedentes sujetos a contraste.
- **Salida a Doc B (Anexo Técnico):** Bitácora completa de proveedores, JSON de cobertura, errores de API y resultados descartados.

### 2.5. Evidencia de Campo (Fotografías *In Situ* y Street View)
- **Barrido:** Ingesta de tomas de campo y pares históricos de Street View asociados a los nodos del expediente.
- **Limpieza obligatoria:**
  - Extraer fecha, hora y GPS desde metadatos EXIF cuando existan; si faltan, marcar `capture_date_verified = false` (brecha de campo).
  - Agrupar por **nodo o tramo** para evitar repetir descripciones en múltiples secciones.
  - En comparaciones con Street View, validar si ángulo y distancia son comparables; si no lo son, marcar como `LIMITED_COMPARISON`.
- **Ponderación base 4×4:** Fotografía *in situ* verificada (`A1`); *in situ* sin EXIF (`B2`); Street View histórico (`B2` con fecha de captura).
- **Salida a IA / Doc A:** Máximo **4 a 6 fotografías clave** (1 por nodo crítico) en cuadrícula limpia, más contraste Street View solo si demuestra cambio físico relevante.
- **Salida a Doc B (Anexo Técnico):** Inventario total de tomas, hashes, metadatos EXIF y comparativas con ángulos incompatibles.

### 2.6. Módulo de Pandillas
- **Barrido:** Cruce espacial contra la geometría rectora y bordes de influencia cercanos.
- **Limpieza obligatoria:** Excluir del mapa cualquier registro sin coordenadas válidas (`NO_COORDS`), evitando ubicarlos por aproximación o nombre de colonia.
- **Ponderación base 4×4:** Según validación interna del módulo (`B2`/`B3` si está corroborado; `C4` si es referencia documental no actualizada).
- **Salida a IA / Doc A:** Solo cruces georreferenciados pertinentes al corredor/bordes. Los registros sin coordenadas se reportan en **una sola línea** dentro de *Brechas de Información*.
- **Salida a Doc B (Anexo Técnico):** Listado completo de referencias omitidas por falta de coordenadas o trazabilidad.

### 2.7. Colector de WhatsApp (WA)
- **Barrido:** Consulta al repositorio de reportes normalizados filtrando por:
  1. `scope_tags` compatibles con el Objeto del Informe.
  2. Ventana temporal pertinente.
  3. Coincidencia territorial/temática (municipio, colonia, evento).
- **Limpieza obligatoria:** Deduplicar reportes reenviados entre grupos y excluir mensajes administrativos o sin contenido operativo.
- **Ponderación base 4×4 y Manejo:** Hereda automáticamente el `source_reliability` (`A–X`) y `handling_code` (`1–5`) configurados en `monitored_groups` (WA-2), conservando la etiqueta de revisión (`PENDING` / `VALIDATED`).
- **Salida a IA / Doc A:** Síntesis operativa de eventos relevantes al sector/horario, aplicando sanitización automática si el `handling_code` restringe la difusión externa.
- **Salida a Doc B (Anexo Técnico):** IDs de mensajes/reportes consultados, grupos de origen y estado de revisión.

---

## 3. Contrato de Salida hacia Fase 4 (`CLEAN_ANALYTICAL_BUNDLE_V1`)

Al concluir la curación de todas las fuentes activas, el *pipeline* entrega a la IA de Explotación un único paquete JSON limpio con cinco secciones:
1. `tasking`: Objeto del Informe, ventana horaria crítica y audiencia (Fase 1).
2. `quantitative_summaries`: Agregados depurados de C5i, Tarjeta SCINCE y 3 categorías DENUE.
3. `curated_evidence[]`: Fotos *in situ* por nodo, OSINT relevante, Pandillas georreferenciadas y reportes WA filtrados (todos con `eval_code_4x4` y `handling_code`).
4. `intelligence_gaps[]`: Brechas detectadas (ej. fotos sin EXIF, registros sin coordenadas, ausencia de datos en franja horaria).
5. `technical_annex_ref`: Puntero al paquete completo de trazabilidad que alimenta el Documento B.

---

## 4. Criterios de Aceptación (para CODEX)

- Ningún bloque JSON de cobertura OSINT, ruta de código fuente, tabla de hashes SHA-256 ni fecha anómala (`< 2015` o futura) puede pasar a `CLEAN_ANALYTICAL_BUNDLE_V1`.
- Cada fuente conectada debe contar con pruebas unitarias que verifiquen su saneamiento, asignación de código `4×4` y separación correcta entre Documento A y Documento B.
- La adición de futuras fuentes al Perfilador deberá implementar esta misma interfaz de curación antes de conectarse al motor de IA.