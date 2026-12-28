# ADR-PERF-01: Fase 1 — Planeación y Definición del Objeto del Informe

> Regla operativa vigente (28/12/2026): la [adenda de seis etapas y producto automático](ADENDA-SEIS-ETAPAS-PRODUCTO-AUTOMATICO.md) sustituye para Perfilador los requisitos de revisión analítica duplicada, plan adicional, evaluación 4x4 manual y aceptación previa del análisis para generar. Los antecedentes, fuentes, permisos y contratos nativos WA-5 se conservan. La retroalimentación queda para una fase posterior.


- **Estado:** Propuesto para validación
- **Depende de:** `ADR-PERF-00`
- **Fase del Ciclo de Inteligencia:** 1. Planeación (*Direction / Tasking*)
- **Propósito:** Garantizar que cada expediente del Perfilador inicie con un **Requerimiento de Inteligencia** claro, acotado y orientado a una decisión real, evitando recopilaciones dispersas e informes genéricos.

---

## 1. Contexto y problema actual

Actualmente, el Perfilador captura un campo único de texto libre llamado *Objetivo del análisis*. Aunque orienta de forma general el expediente, no obliga a precisar **qué decisión operativa se busca apoyar**, **quién es el tomador de decisiones**, ni **qué franja horaria o fenómeno específico** debe priorizarse. Como resultado, las fases posteriores (OSINT, C5i, SCINCE, DENUE) disparan consultas genéricas que producen ruido y obligan al mando a leer datos irrelevantes.

---

## 2. Decisión arquitectónica

El **Objeto del Informe** se mantiene como eje rector de la Fase 1, pero se estructura internamente en un **Contrato de Requerimiento de Inteligencia (`INTELLIGENCE_TASKING_V1`)** que la plataforma utiliza para guiar automáticamente la Recopilación, el Análisis y la Explotación.

### 2.1. Campos obligatorios del Objeto del Informe
Sin complicar la captura del analista, el formulario de Planeación debe estructurar (o asistir con IA para extraer) cinco elementos:

1. **Pregunta Central de Decisión:** ¿Qué necesita saber o decidir el mando? (Ej.: *¿Qué factores de riesgo operan en la salida vespertina del plantel y qué medidas preventivas/policiales deben desplegarse?*).
2. **Unidad Geográfica Rectora:** Polígono, corredor o punto de interés + radio contextual definido (ya existente en Perfilador).
3. **Ventana Temporal Crítica:** Días y franjas horarias relevantes para el problema (ej. *lunes a viernes, 14:00–18:00 h*), para que C5i y la observación de campo se crucen contra ese horario y no contra promedios vacíos.
4. **Tomador de Decisiones (Audiencia Destino):** Selección de perfil(es) que accionarán el informe:
   - Mando Policial Operativo (patrullaje, vigilancia focalizada, disrupción).
   - Prevención del Delito / Proximidad Social.
   - Autoridad Municipal / Servicios Públicos (alumbrado, movilidad, vía pública).
   - Dirección Estratégica / Política Criminal.
5. **Nivel de Producto Esperado:** Táctico-Operativo (acción inmediata en campo) o Estratégico-Territorial (diagnóstico de mediano plazo y coordinación interinstitucional).

---

## 3. Regla operativa para la IA en Fase 1 (Asistente de Planeación)

Al registrarse el Objeto del Informe, la IA ejecuta una **validación de requerimiento** antes de disparar búsquedas:

1. **Detección de ambigüedad:** Si el Objeto es demasiado amplio (ej. *"Analizar seguridad en la colonia X"*), la IA propone al analista acotarlo en 1–2 preguntas concretas y una ventana horaria.
2. **Generación del Plan de Búsqueda Acotado (*Collection Plan*):** A partir del Objeto, la IA define automáticamente:
   - Qué **capas internas** son prioritarias (C5i filtrado por delitos y horarios afines, SCINCE de entorno urbano, DENUE por giros relevantes, Pandillas).
   - Qué **evidencia *in situ*** conviene solicitar (ej. alumbrado, obstrucciones peatonales, puntos de reunión, visibilidad al ocaso).
   - Qué **consultas OSINT** son pertinentes (acotadas a calle/colonia/municipio y fenómeno del Objeto, prohibiendo búsquedas abiertas que atraigan contenido viral ajeno).
3. **Definición de Hipótesis Iniciales de Trabajo (2 a 3):** La IA formula internamente hipótesis preliminares en competencia (incluyendo siempre una hipótesis nula o alternativa) que serán puestas a prueba en la Fase 4, evitando sesgos de confirmación desde el inicio.

---

## 4. Reglas de Gobernanza y Doctrina Invisible

- El Objeto del Informe y su versión (`v1`, `v2`, etc.) conservan autoría y marca de tiempo para trazabilidad.
- El Objeto **orienta la búsqueda y el análisis**, pero nunca se presenta como hallazgo ni conclusión predeterminada.
- En el Informe Ejecutivo-Operativo (Fase 5), la Planeación se sintetiza en un bloque breve de **máximo 6 líneas** en la página 1 (*Objeto, ámbito territorial, ventana crítica y audiencia*), sin lenguaje académico ni jerga de metodología.

---

## 5. Criterio de aceptación (para CODEX)

- El expediente no puede pasar a Explotación sin tener registrados: Pregunta Central, Geografía Rectora y Audiencia Destino.
- Las consultas automáticas a C5i y OSINT deben heredar los filtros territoriales, temáticos y temporales definidos en `INTELLIGENCE_TASKING_V1`.