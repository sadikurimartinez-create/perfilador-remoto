# ADR-PERF-06: Fase 6 — Difusión Controlada y Entrega a Tomadores de Decisiones

> Regla operativa vigente (28/12/2026): la [adenda de seis etapas y producto automático](ADENDA-SEIS-ETAPAS-PRODUCTO-AUTOMATICO.md) sustituye para Perfilador los requisitos de revisión analítica duplicada, plan adicional, evaluación 4x4 manual y aceptación previa del análisis para generar. Los antecedentes, fuentes, permisos y contratos nativos WA-5 se conservan. La retroalimentación queda para una fase posterior.


- **Estado:** Propuesto para validación
- **Depende de:** `ADR-PERF-00`, `ADR-PERF-01`, `ADR-PERF-05`
- **Fase del Ciclo de Inteligencia:** 6. Difusión (*Dissemination & Influencing Decision-Makers*)
- **Propósito:** Asegurar que los productos del Perfilador lleguen de forma oportuna, segura y en el formato adecuado al tomador de decisiones correcto, protegiendo las fuentes sensibles y garantizando trazabilidad de quién recibió el informe.

---

## 1. Contexto y problema actual

Actualmente, el Perfilador exporta un archivo genérico con la leyenda *Confidencial*, sin distinguir si el destinatario es un mando policial operativo, un área de prevención social o una dependencia municipal (Servicios Públicos, Movilidad). Tampoco aplica reglas de sanitización diferenciada ni registra formalmente a quién se entregó el producto o bajo qué restricciones de manejo.

---

## 2. Decisión arquitectónica

Toda salida aprobada del Perfilador deberá pasar por un **Control de Difusión (`DISSEMINATION_CONTROL_V1`)** que define **quién recibe qué versión**, bajo qué **código de manejo** y con qué **nivel de sanitización**.

### 2.1. Códigos de Manejo Obligatorios (Estándar 1–5)
Cada Informe Ejecutivo-Operativo y su Anexo Técnico deben portar en portada y pie de página su clasificación de acceso acompañada de un **Código de Manejo**:

| Código | Regla de Difusión | Uso típico en SSPE–CEIPOL |
|---|---|---|
| **1** | Difusión autorizada dentro de corporaciones de seguridad pública estatal y municipal. | Operativos conjuntos, C5i, mandos policiales. |
| **2** | Difusión autorizada a otras dependencias gubernamentales no policiales (versión sanitizada). | Servicios Públicos, Movilidad, Reglamentos, Educación. |
| **3** | Difusión autorizada a instancias federales o interinstitucionales bajo convenio. | Mesas de coordinación estatal/federal. |
| **4** | Uso exclusivo dentro de la unidad emisora (CEIPOL / Dirección de Inteligencia). | Expedientes sensibles en curso o con fuentes protegidas. |
| **5** | Difusión condicionada (requiere autorización expresa del titular y condiciones específicas). | Casos críticos, alto impacto o datos personales sensibles. |

*Regla de herencia:* Si un expediente contiene un solo insumo con restricción **Código 4**, el documento completo hereda esa restricción salvo que se genere una **Versión Sanitizada**.

### 2.2. Sanitización Automática por Audiencia
El Perfilador debe permitir generar dos modalidades de entrega a partir del mismo expediente cerrado:
1. **Entrega Interna Policial (Códigos 1 / 4):** Incluye el Informe Ejecutivo-Operativo completo (8–12 páginas) y, bajo solicitud de auditoría o supervisión, el Anexo Técnico de Trazabilidad.
2. **Extracto Interinstitucional Sanitizado (Código 2):** Cuando las recomendaciones involucren a actores externos (ej. alumbrado público, balizamiento peatonal, inspección municipal de vía pública), la plataforma genera un **oficio/ficha ejecutiva de 1 a 2 páginas** que conserva el hallazgo urbano, el mapa limpio y la acción solicitada, pero **suprime automáticamente** datos personales, registros C5i sensibles, referencias de pandillas y fuentes internas.

### 2.3. Formatos de Difusión Oportuna
Para influir realmente en la decisión (y no quedar archivado), el módulo de Difusión soportará tres salidas rápidas desde el mismo `EXPLOITATION_OUTPUT_V1`:
- **Informe Ejecutivo-Operativo (PDF/DOCX, 8–12 págs.):** Documento formal de decisión.
- **Ficha de Briefing Ejecutivo (1 página / 3–5 láminas):** Resumen de *Dictamen + Mapa 1 + 3 Acciones Prioritarias* listo para junta de mando o presentación oral de 5 minutos.
- **Extracto Interinstitucional Sanitizado (1–2 págs.):** Listo para gestión con dependencias municipales o planteles.

### 2.4. Bitácora de Control de Difusión
Cada descarga o envío oficial registra automáticamente en base de datos:
- Folio y versión del expediente (`<FOLIO>-v.X`).
- Modalidad entregada (`EJECUTIVO` / `BRIEFING` / `SANITIZADO` / `ANEXO_TECNICO`).
- Destinatario (área/cargo), código de manejo asignado, usuario que autoriza y fecha/hora.

---

## 3. Reglas de Gobernanza y Doctrina Invisible
- La difusión prioriza la **oportunidad** (*timeliness*): un informe excelente que llega después de la junta de mando o fuera de la ventana operativa pierde valor de inteligencia.
- El Anexo Técnico **nunca** se difunde por defecto a mandos operativos ni a dependencias externas; queda resguardado para control interno y auditoría.

---

## 4. Criterio de aceptación (para CODEX)
- El flujo de exportación exige seleccionar `audiencia_destino` y `codigo_manejo (1–5)` antes de liberar el archivo.
- El sistema debe poder generar la **Ficha de Briefing (1 página)** y el **Extracto Sanitizado (sin datos C5i/PII/Pandillas)** sin re-ejecutar el análisis de IA.
- Toda liberación queda asentada en la tabla de auditoría de difusión del expediente.