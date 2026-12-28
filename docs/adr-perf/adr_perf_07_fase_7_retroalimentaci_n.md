# ADR-PERF-07: Fase 7 — Retroalimentación, Evaluación de Impacto y Mejora Continua

> Regla operativa vigente (28/12/2026): la [adenda de seis etapas y producto automático](ADENDA-SEIS-ETAPAS-PRODUCTO-AUTOMATICO.md) sustituye para Perfilador los requisitos de revisión analítica duplicada, plan adicional, evaluación 4x4 manual y aceptación previa del análisis para generar. Los antecedentes, fuentes, permisos y contratos nativos WA-5 se conservan. La retroalimentación queda para una fase posterior.


- **Estado:** Propuesto para validación
- **Depende de:** `ADR-PERF-00` a `ADR-PERF-06`
- **Fase del Ciclo de Inteligencia:** 7. Retroalimentación (*Feedback, Re-evaluation & Impact Assessment*)
- **Propósito:** Cerrar el ciclo de inteligencia midiendo si el informe influyó en la toma de decisiones y qué impacto real tuvo en el territorio, alimentando la mejora continua de los productos del Perfilador y las reuniones periódicas de revisión.

---

## 1. Contexto y problema actual

Actualmente, el flujo del Perfilador termina en el momento en que se descarga el PDF. No existe un mecanismo institucional dentro de la plataforma para registrar si el mando leyó el informe, qué medidas aprobó o descartó, si se cerraron las brechas de campo ni si el problema territorial disminuyó. Sin retroalimentación, el sistema no aprende y el ciclo de inteligencia queda incompleto.

---

## 2. Decisión arquitectónica

Todo expediente difundido (Fase 6) entra en estado **`EN_SEGUIMIENTO`** y habilita una **Ficha de Retroalimentación y Cierre (`FEEDBACK_EVALUATION_V1`)** sencilla y obligatoria para reuniones periódicas de revisión entre analistas y tomadores de decisiones.

### 2.1. Campos de la Ficha de Retroalimentación (por expediente)
Diseñada para llenarse en menos de 3 minutos tras la junta de mando o al cierre del periodo operativo:

1. **Utilidad y Oportunidad del Producto (Evaluación del Cliente):**
   - ¿Respondió claramente al Objeto del Informe? (`Sí` / `Parcial` / `No`).
   - ¿Llegó a tiempo para la toma de decisiones? (`Oportuno` / `Tardío`).
   - Claridad de mapas, gráficos y recomendaciones (`1 a 5`).
2. **Decisiones y Acciones Adoptadas (Medición de Influencia):**
   - Estado de cada recomendación emitida en Fase 5: `Aprobada y ejecutada` | `Aprobada en proceso` | `Modificada` | `No adoptada` (con motivo breve).
3. **Cierre de Brechas de Información:**
   - Registro de qué verificaciones de campo pendientes (Fase 4/5) fueron cumplidas y si confirmaron o modificaron el dictamen original.
4. **Impacto Territorial Observado (Evaluación de Resultado):**
   - Comparativa breve posterior a la intervención (ej. a 15, 30 o 60 días): reducción de incidentes C5i en la ventana crítica, corrección de fallas urbanas (alumbrado/banquetas), o detección de desplazamiento hacia zonas vecinas.
5. **Acción de Continuidad:**
   - `Cerrar expediente` | `Reabrir nuevo ciclo (v.siguiente)` | `Escalar a análisis estratégico`.

### 2.2. Tablero de Mejora Continua para Reuniones Periódicas
El Perfilador consolidará las fichas de retroalimentación en un resumen mensual/trimestral para las reuniones de revisión entre CEIPOL y mandos, mostrando cuatro indicadores clave:
1. **Tasa de Accionabilidad:** % de informes que derivaron en al menos una decisión operativa o gestión interinstitucional.
2. **Tasa de Cierre de Brechas:** % de verificaciones de campo completadas sobre el total solicitado.
3. **Calidad Percibida por Mandos:** Promedio de utilidad, oportunidad y claridad visual.
4. **Ajustes al Motor Analítico:** Lista de lecciones aprendidas (ej. capas que faltan, filtros OSINT a afinar, tipos de gráficos más útiles) para recalibrar periódicamente las reglas de las Fases 1 a 5.

---

## 3. Reglas de Gobernanza y Control de Sesgos
- La evaluación de retroalimentación se enfoca en **mejorar el proceso y la precisión analítica**, nunca en buscar culpables.
- Si una hipótesis inicial fue refutada por la verificación en campo, se registra explícitamente como aprendizaje positivo del ciclo para evitar sesgos de confirmación en expedientes futuros.

---

## 4. Criterio de aceptación (para CODEX)
- Todo expediente difundido debe mostrar la pestaña o sección **Retroalimentación y Cierre** con el esquema `FEEDBACK_EVALUATION_V1`.
- Al seleccionar `Reabrir nuevo ciclo`, el sistema debe permitir clonar el expediente como nueva versión (`v.N+1`) heredando las brechas cerradas y el historial del dictamen previo para explicar qué cambió.