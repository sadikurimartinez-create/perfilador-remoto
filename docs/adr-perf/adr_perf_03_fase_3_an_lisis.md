# ADR-PERF-03: Fase 3 — Análisis, Limpieza y Depuración Diagnóstica

> Regla operativa vigente (28/12/2026): la [adenda de seis etapas y producto automático](ADENDA-SEIS-ETAPAS-PRODUCTO-AUTOMATICO.md) sustituye para Perfilador los requisitos de revisión analítica duplicada, plan adicional, evaluación 4x4 manual y aceptación previa del análisis para generar. Los antecedentes, fuentes, permisos y contratos nativos WA-5 se conservan. La retroalimentación queda para una fase posterior.


- **Estado:** Propuesto para validación
- **Depende de:** `ADR-PERF-00`, `ADR-PERF-01`, `ADR-PERF-02`
- **Fase del Ciclo de Inteligencia:** 3. Análisis (*Collation, Sifting & Data Integration*)
- **Propósito:** Limpiar, depurar y estructurar toda la información recopilada **antes** de que la IA redacte conclusiones, conservando únicamente lo que guarda relación real con el Objeto del Informe y separando los vacíos de información.

---

## 1. Contexto y problema actual

En el flujo anterior, el expediente pasaba crudo a la generación del informe, provocando fallos graves:
- Registros de incidencia C5i con fechas corruptas (ej. `1899-06-14` derivadas de celdas vacías en Excel) aparecían como "periodo inicial del estudio".
- Los 76 registros de incidencia C5i se listaban como hashes de archivos CSV en 7 páginas sin calcular **qué delitos ocurrieron, en qué años, en qué horarios ni a qué distancia del objetivo**.
- Resultados irrelevantes de OSINT (ej. videos virales de YouTube ajenos al lugar) y 23 referencias de Pandillas sin coordenadas contaminaban la narrativa principal.

---

## 2. Decisión arquitectónica

Se establece una **Compuerta de Depuración Obligatoria (`ANALYTICAL_SIFTING_GATE_V1`)** entre la Recopilación (Fase 2) y la Explotación (Fase 4). La IA de Explotación **nunca** recibe volcados crudos; recibe únicamente un **Paquete Analítico Limpio** compuesto por tres bloques:

1. **Evidencia Diagnóstica Relevante:** Datos limpios, geolocalizados y vinculados al Objeto del Informe.
2. **Resúmenes Cuantitativos Procesados:** Tablas y series listas para graficar (C5i, SCINCE, DENUE).
3. **Registro de Exclusiones y Brechas (*Intelligence Gaps*):** Lo que se descartó por mala calidad (se va al Anexo Técnico) y lo que falta por verificar en campo.

---

## 3. Reglas duras de limpieza y procesamiento (Ejecución obligatoria)

### 3.1. Depuración de Incidencia Delictiva (C5i)
- **Filtro de fechas válidas:** Descartar automáticamente cualquier fecha fuera de rango operativo (ej. `< 2015-01-01` o `> fecha_actual`, eliminando errores tipo `1899`). Registrar el conteo de registros saneados en el Anexo Técnico.
- **Deduplicación:** Eliminar registros duplicados entre archivos CSV traslapados (ej. dos versiones del mismo año de *Fraude y Extorsión* o *Homicidios*) usando llave compuesta (folio/fecha/hora/tipo/coordenadas).
- **Agregación obligatoria para Explotación:** En lugar de listar nombres de CSV y SHA-256, el sistema debe calcular y entregar a la Fase 4:
  - Total de eventos válidos dentro del polígono/corredor y dentro del radio contextual.
  - Desglose por **tipo de delito** y **tendencia anual** (últimos 3–5 años).
  - Distribución por **franja horaria** (destacando explícitamente la coincidencia con la *Ventana Temporal Crítica* de la Fase 1) y **día de la semana**.

### 3.2. Filtrado de Relevancia y Diagnosticidad (OSINT y Medios)
- **Descarte de ruido:** Todo resultado OSINT sin coincidencia geográfica (colonia, vialidad o municipio) o temática con el Objeto del Informe (ej. videos virales de YouTube, notas de otros estados o de hace >5 años sin vigencia) se clasifica como `IRRELEVANT_NOISE` y se excluye del cuerpo analítico.
- **Valor diagnóstico:** Cada hallazgo que sobrevive el filtro debe etiquetarse según su utilidad para responder la Pregunta Central de la Fase 1 (`ALTA` / `MEDIA` / `BAJA`).

### 3.3. Depuración Espacial y Sociodemográfica (SCINCE, DENUE, Pandillas)
- **Registros sin coordenadas:** Los registros sin georreferencia válida (ej. 23 menciones de pandillas sin coordenadas) no se mezclan con el análisis espacial; se reportan en una sola línea dentro de *Brechas de Información* y su detalle pasa al Anexo Técnico.
- **Selección de variables SCINCE/DENUE pertinentes al Objeto:** No volcar tablas censales genéricas completas en el informe ejecutivo. Priorizar las variables con relación directa al Objeto (ej. en entorno escolar: población de 0–14 años, alumbrado público por manzana, pasos peatonales, viviendas deshabitadas y giros DENUE que generan afluencia u obstrucción en vía pública).

### 3.4. Consolidación de Evidencia Visual
- Agrupar las fotografías *in situ* por **nodo o tramo** (sin repetir la misma descripción tres veces en el informe) y vincularlas con los indicadores urbanos de su misma manzana/cruce.

---

## 4. Regla de Gobernanza y Doctrina Invisible

- Ningún dato excluido en la Fase 3 se borra de la base de datos: todo queda auditable en el **Anexo Técnico de Trazabilidad** con su motivo de exclusión (`CORRUPT_DATE`, `NO_COORDS`, `OUT_OF_SCOPE`, `DUPLICATE`).
- La limpieza elimina la excusa de *"información sucia"* para no analizar: si tras depurar quedan datos parciales, la Fase 3 los entrega claramente etiquetados con su cobertura real para que la Fase 4 emita juicios con el nivel de confianza correspondiente.

---

## 5. Criterio de aceptación (para CODEX)

- Cero fechas anómalas (como `1899`) y cero bloques JSON o rutas de código fuente pueden llegar al *payload* de redacción del Informe Ejecutivo.
- Si el expediente contiene registros C5i válidos, el *payload* hacia la Fase 4 debe incluir obligatoriamente el resumen agregado por delito, año y franja horaria.