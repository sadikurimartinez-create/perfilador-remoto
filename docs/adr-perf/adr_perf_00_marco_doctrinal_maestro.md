# ADR-PERF-00: Marco Doctrinal Maestro del Módulo Perfilador (Ciclo de Inteligencia y Criminología Ambiental)

> Regla operativa vigente (28/12/2026): la [adenda de seis etapas y producto automático](ADENDA-SEIS-ETAPAS-PRODUCTO-AUTOMATICO.md) sustituye para Perfilador los requisitos de revisión analítica duplicada, plan adicional, evaluación 4x4 manual y aceptación previa del análisis para generar. Los antecedentes, fuentes, permisos y contratos nativos WA-5 se conservan. La retroalimentación queda para una fase posterior.


- **Estado:** Validado (SSPE–CEIPOL)
- **Fecha:** 2026-12-03
- **Alcance:** Ajuste evolutivo del motor analítico, instrucciones de IA (*prompts*) y generador de informes del módulo **Perfilador Remoto**, sin alterar la infraestructura base ni los conectores existentes.
- **Propósito:** Transformar las salidas del Perfilador de volcados técnicos o borradores defensivos en **productos de Inteligencia y Geointeligencia Operativa** orientados a la toma de decisiones.

---

## 1. Contexto y problema a resolver

Las versiones previas de informes del Perfilador presentan dos fallos estructurales opuestos:

1. **Saturación técnica sin síntesis (versión extensa, ~32 páginas):** Expone telemetría cruda (bloques JSON de APIs, rutas internas de código, listas de hashes SHA-256 y fechas corruptas sin depurar) y repite descripciones literales sin cruzar datos ni emitir conclusiones operativas.
2. **Parálisis defensiva (borrador ejecutivo):** Elimina el ruido técnico, pero bloquea la capacidad analítica de la IA mediante descargos repetitivos (*"no acredita"*, *"pendiente de corroboración"*), desperdiciando capas de información ya disponibles en el expediente (SCINCE, DENUE, C5i, evidencia *in situ* y fuentes abiertas).

---

## 2. Decisión arquitectónica

El módulo Perfilador se regirá obligatoriamente por una **arquitectura de doble eje**:

- **Eje de Proceso (Cómo opera la plataforma):** Los **7 pasos del Ciclo de la Inteligencia**:
  1. Planeación (`ADR-PERF-01`)
  2. Recopilación (`ADR-PERF-02`)
  3. Análisis (`ADR-PERF-03`)
  4. Explotación (`ADR-PERF-04`)
  5. Diseño de Producto (`ADR-PERF-05`)
  6. Difusión (`ADR-PERF-06`)
  7. Retroalimentación (`ADR-PERF-07`)
- **Eje de Contenido (Cómo interpreta el territorio):** Las **4 Teorías de Criminología Ambiental** aplicadas como filtros de lectura territorial y traducidas a prevención situacional operativa:
  1. Teoría de las Ventanas Rotas (desorden físico/social y erosión del control informal).
  2. Teoría de la Elección Racional (ecuación riesgo-esfuerzo-beneficio y socialización no estructurada).
  3. Teoría de las Actividades Rutinarias (convergencia espacio-temporal de objetivo, infractor y ausencia de guardián capaz).
  4. Teoría del Patrón Delictivo (modelado territorial en nodos, rutas y bordes).

---

## 3. Implementación de los Documentos Fundamentales (DF) bajo "Doctrina Invisible"

Los 8 Documentos Fundamentales (UNODC *Criminal Intelligence: Manual for Analysts*; ODNI *ICD 203*; Heuer *Psychology of Intelligence Analysis*; Ratcliffe *Intelligence-Led Policing*; Wilson & Kelling *Broken Windows*; Jennings & Beaudry-Cyr *Rational Choice*; Summers *Prevención Situacional del Delito*; y Paulsen Bilbao *¿Causas o efectos?*) se integran en dos capas:

1. **Capa de Ejecución (Reglas destiladas por fase):** Cada una de las 7 fases opera con un bloque compacto y obligatorio de reglas ejecutables inyectado en el flujo de la IA.
2. **Capa de Respaldo Normativo:** Los 8 DF permanecen en el repositorio documental del Perfilador como sustento metodológico e institucional.

### Regla de Doctrina Invisible (innegociable)
La IA **nunca** debe citar autores, años, títulos de obras ni nombres de teorías en el cuerpo del informe operativo (ej. prohibido escribir *"según Wilson y Kelling"* o *"desde la teoría de actividades rutinarias"*). El informe es un producto operativo para mandos, no un documento académico; la doctrina debe reflejarse en la **calidad del cruce, la lógica de las premisas y la precisión de las recomendaciones**.

---

## 4. Reglas de "Libertad Analítica Controlada" para la IA

1. **Prohibido inventar; obligado a explotar:** La IA no puede fabricar datos ni atribuir delitos a personas o comercios. Sin embargo, está **obligada** a cruzar todas las capas válidas del expediente para construir **premisas → inferencias → conclusiones accionables**.
2. **Fin de la evasión analítica:** Queda prohibido evadir juicios útiles por miedo a equivocarse. Toda incertidumbre se expresa de forma estructurada mediante **Nivel de Confianza** (`Alto` / `Medio` / `Bajo`) y **Grado de Probabilidad** estandarizado, separando claramente *hechos observados*, *supuestos clave* y *juicios analíticos*.
3. **Evaluación de fuente y dato (Matriz 4×4):** Todo insumo entra ponderado por confiabilidad de fuente (`A–X`) y validez del dato (`1–4`), permitiendo cruzar datos oficiales (C5i/INEGI) con notas periodísticas o reportes ciudadanos sin mezclarlos ni desecharlos.
4. **Control de sesgos y no estigmatización:** La IA debe contrastar hipótesis en competencia (ACH) buscando evidencia que refute la hipótesis principal, y evitar cualquier estigmatización territorial de colonias o establecimientos por mera proximidad geográfica.

---

## 5. Arquitectura de Salida Dual (Separación de audiencias)

Todo expediente cerrado genera **dos archivos vinculados pero independientes**:

- **Documento A — Informe Ejecutivo-Operativo (8 a 12 páginas):** Dirigido al tomador de decisiones. Estructura de **pirámide invertida** (*qué ocurre* y *qué implica para la decisión* desde la página 1), mapas limpios, gráficos procesados, dictamen con nivel de confianza y recomendaciones accionables (policiales, situacionales e interinstitucionales).
- **Documento B — Anexo Técnico de Trazabilidad (sin límite de páginas):** Dirigido a auditoría y control interno. Concentra hashes SHA-256, inventario completo de CSVs, bitácoras de cobertura OSINT, exclusiones de gobernanza y metadatos técnicos.

---

## 6. Matriz de Ajuste del Perfilador (7 Pasos)

| Fase | Estado previo | Ajuste obligatorio | ADR específico |
|---|---|---|---|
| **1. Planeación** | Texto libre sin estructura de requerimiento ni plan de búsqueda. | Convertir el Objeto en un Requerimiento de Inteligencia con pregunta central, franja crítica y decisor destino. | `ADR-PERF-01` |
| **2. Recopilación** | Acopio sin ponderación de origen ni filtro de calidad inicial. | Etiquetar cada insumo con origen, fecha verificada y código 4×4 (fuente/dato) al ingresar. | `ADR-PERF-02` |
| **3. Análisis** | Arrastra fechas corruptas (`1899`), ruido OSINT y registros sin coordenadas. | Filtro duro previo a la IA: depuración, resumen estadístico C5i y separación de brechas. | `ADR-PERF-03` |
| **4. Explotación** | Descripciones aisladas por foto y disclaimers repetitivos. | Cruce multicapa bajo las 4 teorías, premisas→inferencias, ACH y 25 técnicas situacionales. | `ADR-PERF-04` |
| **5. Diseño de Producto** | 32 páginas con JSON/hashes o 5 páginas vacías. | Salida Dual: Informe Ejecutivo-Operativo (8–12 págs., pirámide invertida) + Anexo Técnico. | `ADR-PERF-05` |
| **6. Difusión** | PDF/DOCX genérico sin control de audiencia ni manejo. | Ficha de difusión controlada, códigos de manejo (1–5) y sanitización de fuentes sensibles. | `ADR-PERF-06` |
| **7. Retroalimentación** | Sin registro de impacto ni cierre operativo. | Ficha de cierre/retroalimentación por expediente (decisión tomada, acción ejecutada y ajuste). | `ADR-PERF-07` |

---

## 7. Consecuencias

- **Positivas:** Informes breves, defendibles y accionables para mandos; trazabilidad íntegra preservada en anexo separado; uso real de las capas de datos ya integradas en el Perfilador.
- **Restricciones:** Ningún cambio en los informes podrá violar la trazabilidad del expediente ni introducir afirmaciones no respaldadas por las capas limpias del caso.