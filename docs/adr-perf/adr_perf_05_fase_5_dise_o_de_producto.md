# ADR-PERF-05: Fase 5 — Diseño de Producto, Estándar Gráfico y Salida Dual

> Regla operativa vigente (28/12/2026): la [adenda de seis etapas y producto automático](ADENDA-SEIS-ETAPAS-PRODUCTO-AUTOMATICO.md) sustituye para Perfilador los requisitos de revisión analítica duplicada, plan adicional, evaluación 4x4 manual y aceptación previa del análisis para generar. Los antecedentes, fuentes, permisos y contratos nativos WA-5 se conservan. La retroalimentación queda para una fase posterior.


- **Estado:** Propuesto para validación
- **Depende de:** `ADR-PERF-00`, `ADR-PERF-01`, `ADR-PERF-02`, `ADR-PERF-03`, `ADR-PERF-04`
- **Fase del Ciclo de Inteligencia:** 5. Diseño de Producto (*Presentation of Results & Visual Intelligence*)
- **Propósito:** Definir la estructura fija, el presupuesto de extensión (8 a 12 páginas) y las reglas estrictas de cartografía, gráficos e imágenes para que el **Informe Ejecutivo-Operativo** sea un instrumento limpio, visual y accionable para la toma de decisiones, enviando toda la carga técnica al **Anexo de Trazabilidad**.

---

## 1. Contexto y problemas gráficos actuales

Los informes actuales del Perfilador fallan en la comunicación visual por cuatro vicios concretos:
1. **Mapas saturados ("puntean demasiado"):** Se vuelcan decenas de pines crudos (DENUE, incidencia, nodos) que tapan la traza vial y vuelven ilegible el territorio.
2. **Gráficas interminables y genéricas:** Se imprimen barras repetitivas de población por sexo, vivienda con agua/drenaje/luz y listados largos de giros comerciales que no aportan nada a la decisión operativa.
3. **SCINCE y DENUE mal aprovechados:** O se vuelcan tablas censales completas de 2 páginas que nadie lee, o se omiten por completo en el borrador corto, sin traducirlos a indicadores de vulnerabilidad urbana.
4. **Extensión descontrolada:** O 32 páginas infladas con JSON, hashes y textos repetidos tres veces, o 5 páginas defensivas sin gráficos ni sustancia.

---

## 2. Decisión arquitectónica: Salida Dual Obligatoria

Todo expediente cerrado genera **dos documentos independientes** vinculados por el mismo folio y versión:

1. **Documento A — Informe Ejecutivo-Operativo (`<FOLIO>-ejecutivo.pdf/.docx`):**
   - **Extensión estricta:** **8 a 12 páginas** (nunca menos de 7 ni más de 13).
   - **Estructura:** **Pirámide invertida** (el dictamen, nivel de confianza y prioridad operativa aparecen desde la página 1).
   - **Prohibiciones absolutas:** Cero bloques JSON, cero rutas de código fuente, cero tablas de hashes SHA-256, cero listas de archivos CSV, cero citas académicas y cero repetición de descripciones fotográficas.
2. **Documento B — Anexo Técnico de Trazabilidad (`<FOLIO>-anexo-tecnico.pdf`):**
   - **Extensión:** Libre (según volumen del expediente).
   - **Contenido:** Inventario completo de CSVs del C5i y sus SHA-256, bitácoras de cobertura OSINT, registros excluidos en Fase 3 (`CORRUPT_DATE`, `NO_COORDS`, `OUT_OF_SCOPE`), tablas censales íntegras de SCINCE/DENUE, fichas completas de fotografías descartadas y metadatos técnicos.

---

## 3. Reglas estrictas de Cartografía, Gráficos e Imágenes (Documento A)

### 3.1. Cartografía Operativa (adiós al exceso de pines)
- **Máximo 2 mapas en todo el informe ejecutivo:**
  1. **Mapa 1 — Síntesis Geotáctica (obligatorio, página 2 o 3):** Muestra únicamente la unidad de estudio (polígono/corredor), **máximo 5 nodos críticos numerados** (ej. plantel, cruce conflictivo, obstrucción) y, si hay incidencia C5i relevante, **clústeres o mapa de calor**, nunca una nube de pines individuales superpuestos.
  2. **Mapa 2 — Entorno Urbano y Riesgo (opcional, solo si aporta valor):** Muestra exclusivamente el déficit crítico detectado (ej. manzanas sin alumbrado o sin paso peatonal) frente a las rutas peatonales.
- **Prohibido puntear el DENUE completo:** Los establecimientos DENUE **no se grafican como pines individuales** en el mapa ejecutivo; solo se marca un punto si corresponde a un nodo crítico específico vinculado al Objeto del Informe.

### 3.2. Gráficos de Datos (máximo 3 a 4 en todo el informe)
Cada gráfico debe responder a una pregunta operativa (*"qué"* y *"y qué"*) y llevar un titular analítico (ej. *"El 68% de los incidentes se concentra entre 16:00 y 20:00 h"* en lugar de *"Gráfica 1. Incidencia"*):
1. **Incidencia Delictiva (C5i):** Máximo **1 bloque gráfico compuesto** (Top 5 delitos relevantes + distribución por franja horaria/día, resaltando la *Ventana Temporal Crítica* de la Fase 1). Si no hay datos válidos tras Fase 3, se omite el gráfico y se indica en una línea.
2. **SCINCE (Entorno Urbano y Vulnerabilidad):** **Prohibido volcar tablas censales completas.** Se sustituye por una **Tarjeta de Indicadores Clave de Vulnerabilidad** (máximo 6 métricas filtradas al Objeto del Informe, ej.: *0/12 manzanas con paso peatonal*, *10/12 con alumbrado incompleto*, *554 menores de 0–14 años*, *18 viviendas deshabitadas*).
3. **DENUE (Actividad Económica):** **Prohibido listar los 40 giros uno por uno.** Se sintetiza en **1 gráfico compacto o tabla de 3 categorías operativas**:
   - *Atractores de afluencia* (comercios de alto flujo en horario crítico).
   - *Generadores de fricción vial/peatonal* (talleres, carga/descarga, invasión de banqueta).
   - *Comercio barrial de vigilancia natural* (locales con visibilidad hacia la calle).

### 3.3. Evidencia Fotográfica y Street View
- **Máximo 4 a 6 fotografías *in situ*** en el cuerpo ejecutivo (1 por nodo crítico relevante), presentadas en **cuadrícula limpia de 2 columnas**.
- **Regla de no repetición:** Cada fotografía aparece **una sola vez** en el informe con una ficha breve de máximo **3 a 4 líneas**: *Nodo/Ubicación + Hallazgo observable + Implicación operativa*.
- **Street View (Comparación temporal):** Solo se incluye en el Informe Ejecutivo si demuestra un cambio físico relevante o confirma una vulnerabilidad estructural. Si el ángulo o distancia impide comparar, se omite del cuerpo principal y pasa al Anexo Técnico.

---

## 4. Estructura y Presupuesto de Páginas (8 a 12 páginas)

| Sección | Páginas | Contenido obligatorio (Pirámide Invertida) |
|---|---|---|
| **1. Portada Ejecutiva y Ficha de Control** | Pág. 1 | Encabezado institucional, folio, versión, clasificación, código de manejo, **Objeto del Informe** (máx. 6 líneas), **Dictamen Ejecutivo** (respuesta directa + Nivel de Confianza) y **3 acciones prioritarias**. |
| **2. Panorama Territorial y Cartografía** | Págs. 2–3 | Mapa 1 (Síntesis Geotáctica limpia) + Lectura territorial integrada (nodos, rutas críticas y bordes). |
| **3. Indicadores Operativos (C5i, SCINCE y DENUE)** | Págs. 4–5 | Bloque gráfico C5i (delito + horario crítico) + Tarjeta de Vulnerabilidad SCINCE (máx. 6 métricas) + Síntesis operativa DENUE (3 categorías). |
| **4. Evidencia Visual de Nodos Críticos** | Págs. 6–7 | Cuadrícula de 4–6 fotos *in situ* (1 por nodo) con pie analítico de 3–4 líneas y, solo si aplica, 1 contraste temporal válido de Street View. |
| **5. Cruce Analítico y Evaluación de Escenarios** | Págs. 8–9 | Premisas factuales → Inferencias operativas (bajo Doctrina Invisible), síntesis de hipótesis evaluadas (por qué se sostiene el dictamen principal frente a alternativas) y supuestos clave. |
| **6. Plan de Acción y Cierre de Brechas** | Págs. 10–12 | Tabla de **Recomendaciones Accionables** (Despliegue Policial, Prevención Situacional, Coordinación Interinstitucional) con responsable sugerido, horario y métrica + **Tabla de Brechas de Información** (2–4 verificaciones puntuales en campo) + referencia al Anexo Técnico. |

---

## 5. Criterio de aceptación (para CODEX)

- El generador de PDF/DOCX debe producir siempre ambos archivos (`ejecutivo` y `anexo-tecnico`) desde el mismo `EXPLOITATION_OUTPUT_V1` y `ANALYTICAL_SIFTING_GATE_V1`.
- El motor de mapas debe aplicar agregación/clúster automático y limitar a **máximo 5 marcadores numerados** en el Mapa 1 ejecutivo.
- El validador previo a exportación debe rechazar el Documento A si supera las 13 páginas, si contiene cadenas de JSON/SHA-256 o si repite la misma descripción fotográfica más de una vez.