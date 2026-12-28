# ADR-PERF-04: Fase 4 — Explotación Analítica y Motor de Inteligencia Criminológica

> Regla operativa vigente (28/12/2026): la [adenda de seis etapas y producto automático](ADENDA-SEIS-ETAPAS-PRODUCTO-AUTOMATICO.md) sustituye para Perfilador los requisitos de revisión analítica duplicada, plan adicional, evaluación 4x4 manual y aceptación previa del análisis para generar. Los antecedentes, fuentes, permisos y contratos nativos WA-5 se conservan. La retroalimentación queda para una fase posterior.


- **Estado:** Propuesto para validación
- **Depende de:** `ADR-PERF-00`, `ADR-PERF-01`, `ADR-PERF-02`, `ADR-PERF-03`
- **Fase del Ciclo de Inteligencia:** 4. Explotación (*Inference Development, Hypothesis Testing & Actionable Synthesis*)
- **Propósito:** Dotar a la IA del Perfilador de un marco de razonamiento estructurado que cruce todas las capas limpias del expediente, aplique internamente las 4 teorías de criminología ambiental, evalúe hipótesis en competencia y genere conclusiones defendibles y recomendaciones operativas concretas, eliminando la parálisis defensiva sin inventar información.

---

## 1. Contexto y problema actual

Actualmente, el Perfilador utiliza la IA como un mero redactor de descripciones aisladas por fotografía y un generador de descargos legales (*"no acredita"*, *"no demuestra"*, *"requiere valoración humana"*). Aunque el expediente ya contiene capas valiosas (incidencia C5i, entorno urbano SCINCE, actividad comercial DENUE, evidencia *in situ* y fuentes abiertas), la IA tiene restringida su capacidad de **cruzarlas** para explicar qué está pasando en el territorio y qué debe hacer el tomador de decisiones.

---

## 2. Decisión arquitectónica

Se implementa el **Motor de Explotación Criminológica (`INTELLIGENCE_EXPLOITATION_ENGINE_V1`)**, que ejecuta una secuencia obligatoria de **5 pasos analíticos** sobre el *Paquete Analítico Limpio* entregado por la Fase 3.

### Paso 1: Cruce Multicapa bajo los 4 Lentes Operativos (Doctrina Invisible)
La IA debe cruzar obligatoriamente las capas disponibles (C5i + SCINCE + DENUE + Fotos *in situ* + Street View + OSINT + Pandillas) a través de cuatro filtros analíticos internos:

1. **Lente de Deterioro y Control Informal (Ventanas Rotas):** Identificar señales de desorden físico o social (viviendas deshabitadas, alumbrado público deficiente, obstrucción de banquetas, deterioro urbano, acumulación de incivilidades) y evaluar cómo erosionan la vigilancia comunitaria y la percepción de orden.
2. **Lente de Oportunidad y Costo-Beneficio (Elección Racional):** Evaluar cómo las condiciones del entorno reducen el riesgo percibido o el esfuerzo del infractor (baja visibilidad al ocaso, puntos ciegos, facilidad de escape, ausencia de supervisión en puntos de reunión juvenil o *socialización no estructurada*).
3. **Lente de Convergencia Espacio-Temporal (Actividades Rutinarias):** Cruzar horarios críticos (ej. entradas/salidas escolares, picos comerciales, ocaso) con la presencia de población vulnerable (menores, peatones, residentes) y la ausencia de guardianes capaces (policía, vigilancia natural, visibilidad).
4. **Lente de Geometría Territorial (Patrón Delictivo):** Traducir el territorio en tres elementos accionables:
   - **Nodos:** Puntos de atracción o generación de conflicto/afluencia (planteles, cruces con riñas, concentraciones comerciales).
   - **Rutas:** Corredores peatonales o vehiculares donde ocurren desplazamientos vulnerables u obstrucciones.
   - **Bordes:** Zonas de transición entre áreas habitacionales, vialidades principales o límites de influencia de grupos/pandillas.

> **Salvaguarda contra estigmatización territorial:** La proximidad geográfica de un comercio, escuela o colonia a un foco de incidencia **nunca** se interpreta como participación delictiva ni etiqueta negativa sobre sus habitantes; se analiza estrictamente como factor de exposición, afluencia o vulnerabilidad del entorno.

---

### Paso 2: Cadena Lógica Premisas → Inferencias
La IA tiene prohibido saltar de datos sueltos a opiniones sin sustento. Todo hallazgo principal debe construirse explícitamente en dos niveles internos:

1. **Premisas Factuales:** Enunciados cortos anclados directamente en el *Paquete Analítico Limpio* (citando su peso `4×4`, ej. `A1` SCINCE/C5i, `B3` medio local, `A1` foto *in situ*).
2. **Inferencias Analíticas:** Conclusiones lógicas derivadas de la combinación de premisas, clasificadas según su naturaleza:
   - **Conclusión operativa:** Explicación sólidamente respaldada por convergencia de capas.
   - **Hipótesis de trabajo:** Explicación plausible que requiere verificación puntual en campo.
   - **Estimación / Predicción:** Proyección acotada de riesgo en franjas horarias o nodos críticos.

Cada inferencia relevante debe responder en lenguaje directo: **qué ocurre, dónde, cuándo, por qué es relevante para el Objeto y qué implica para la decisión**.

---

### Paso 3: Análisis de Hipótesis en Competencia (ACH)
Para evitar sesgos de confirmación o conclusiones simplistas, la IA debe ejecutar internamente un contraste de **2 a 3 hipótesis rivales** antes de cerrar su dictamen:
- **Hipótesis Principal:** La explicación más consistente con la convergencia de capas.
- **Hipótesis Alternativa / Nula:** Explicaciones competidoras (ej. conflicto episódico no recurrente, desplazamiento temporal, subregistro o percepción amplificada sin respaldo en incidencia).
- **Regla de refutación:** La IA debe priorizar la evidencia que **descarta o debilita** hipótesis, no solo la que las confirma.
- **Supuestos clave (*Linchpins*) e Indicadores de cambio:** Declarar explícitamente cuál es el supuesto más sensible del dictamen y qué señal en campo cambiaría la evaluación de riesgo.

---

### Paso 4: Expresión Rigurosa de Incertidumbre y Confianza
Se prohíbe evadir juicios útiles por miedo a errar y se prohíbe usar muletillas defensivas repetitivas (*"no acredita"*, *"podría ser"*) en cada párrafo. Toda incertidumbre se expresa con dos escalas separadas:

1. **Nivel de Confianza en el Juicio** (calidad y convergencia de la base probatoria):
   - **`ALTO`:** Múltiples fuentes independientes y confiables (`A1`/`A2`/`B2`) convergen sin contradicción relevante.
   - **`MEDIO`:** Fuentes confiables con vacíos parciales, fechas no verificadas o dependencia de un supuesto clave.
   - **`BAJO`:** Información fragmentada, de confiabilidad limitada (`C3`/`C4`) o con brechas críticas pendientes de campo.
2. **Grado de Probabilidad del Riesgo/Escenario** (solo cuando se estime ocurrencia):
   - Escala única: *Muy improbable* | *Improbable* | *Equilibrado* | *Probable* | *Muy probable*.
   - **Regla estricta:** Nunca mezclar Nivel de Confianza y Grado de Probabilidad en la misma oración.

---

### Paso 5: Traducción a Recomendaciones Accionables
El producto de la Fase 4 debe concluir obligatoriamente con recomendaciones concretas, proporcionales y viables para la audiencia definida en la Fase 1, organizadas en **cuatro líneas de acción**:

1. **Despliegue Policial Focalizado:** Presencia preventiva, patrullaje dirigido o disuasión en nodos y franjas horarias específicas (evitando patrullaje genérico o aleatorio).
2. **Prevención Situacional del Entorno:** Medidas concretas seleccionadas de las **5 familias situacionales** según el mecanismo requerido:
   - *Aumentar el esfuerzo* (control de accesos, ordenamiento vial/peatonal).
   - *Aumentar el riesgo de detección* (mejora de alumbrado público, poda/despeje visual, vigilancia natural y formal).
   - *Disminuir ganancias* (protección de objetivos vulnerables).
   - *Reducir provocaciones* (gestión de puntos de reunión conflictivos, despeje de aglomeraciones en horarios críticos).
   - *Eliminar excusas* (señalética clara, balizamiento peatonal, regulación de ocupación de vía pública).
3. **Coordinación Interinstitucional:** Acciones dirigidas a actores no policiales (Servicios Públicos, Movilidad, Reglamentos Municipales, Dirección del plantel, Comités Vecinales).
4. **Plan de Cierre de Brechas (*Intelligence Gaps*):** Lista puntual de 2 a 4 verificaciones de campo necesarias para elevar el nivel de confianza (indicando qué verificar, dónde, en qué horario y qué evidencia recabar).

---

## 3. Regla de Doctrina Invisible (Redacción Operativa)

- **Cero lenguaje académico:** La IA **nunca** mencionará en el texto del informe nombres de autores (Wilson, Kelling, Cohen, Felson, Brantingham, Heuer, Ratcliffe, Summers, Paulsen), años de publicación ni nombres formales de teorías (*"Teoría de las Ventanas Rotas"*, *"Actividades Rutinarias"*, *"ACH"*, *"ICD 203"*).
- **Redacción ejecutiva:** El texto resultante debe leerse como un dictamen profesional de Inteligencia Operativa redactado para mandos de seguridad pública.

---

## 4. Criterio de aceptación (para CODEX)

- El *prompt* de Explotación debe recibir únicamente el *Paquete Analítico Limpio* de Fase 3 y devolver un objeto estructurado (`EXPLOITATION_OUTPUT_V1`) con: `dictamen_ejecutivo`, `nivel_confianza`, `premisas_e_inferencias[]`, `hipotesis_evaluadas[]`, `supuestos_clave[]`, `recomendaciones{policial, situacional, interinstitucional}` y `brechas_verificacion[]`.
- Se rechaza automáticamente cualquier salida que contenga citas académicas, bloques JSON crudos o que omita el cruce entre capas disponibles cuando existan datos válidos en el expediente.