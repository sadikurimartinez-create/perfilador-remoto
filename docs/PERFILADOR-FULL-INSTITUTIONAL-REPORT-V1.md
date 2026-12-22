# Perfilador: entrega institucional completa

Estado: corrección funcional autorizada por el usuario. No constituye una nueva certificación institucional ni modifica decisiones PPC. Reutiliza el motor documental existente.

## Incumplimiento reproducido

La entrega predeterminada de Perfilador aplicaba `OPERATIONAL_EXECUTIVE_V1`: presupuesto de caracteres, cuatro visuales como máximo y selección únicamente de imágenes citadas por los párrafos conservados. Era posible entregar tres páginas sin hallazgos seleccionados aunque el respaldo contuviera fotografías, análisis y gráficas admitidos. La existencia de archivos válidos no acreditaba completitud analítica.

## Contrato de corrección

`FULL_INSTITUTIONAL_V1` conserva el paquete `DUAL_DOCUMENT_V1`: informe principal completo y anexo técnico separado. El principal integra los capítulos, las observaciones y hallazgos admitidos, las fotografías, cuadros y gráficas descriptivas del respaldo. No se aplica el límite de páginas del ejecutivo. Los paquetes anteriores son inmutables y permanecen descargables; no se reutilizan como si cumplieran el contrato nuevo.

La normalización editorial elimina únicamente párrafos exactamente repetidos. Las versiones humanas firmadas, las fuentes originales y el historial permanecen intactos en el registro y el respaldo. El objetivo conserva su función y las hipótesis siguen siendo opcionales conforme a la adenda V2.

Las lecturas cuantitativas se calculan exclusivamente sobre agregados admitidos. Conservan universo, fechas seleccionadas, consulta, faltantes y unidades. No se reconstruyen incidentes individuales, no se atribuyen horas reales a `00:00`, no se confunden máximos del catálogo con el periodo analítico ni diferencias de cobertura con tendencias. Las observaciones incorporadas, las propuestas y las conclusiones humanas se presentan con su propio estado.

Cada fotografía y gráfica admitida debe encontrarse físicamente en Word y PDF. Si falta el recurso, se identifica su tipo e ID y se detiene esa generación, conservando los datos y la captura. No se bloquea una decisión analítica humana por una puntuación automática. Una fuente no adquirida o no admitida se declara como faltante, nunca como inexistencia del fenómeno.

## Matriz de trazabilidad normativa

| Marco existente | Aplicación verificable |
| --- | --- |
| ADR-020.33 F2–F3 | Reutilizar entradas admitidas y narrativas vinculadas; no sustituirlas por frases de unas pocas reglas ni producir confirmaciones humanas automáticas. |
| ADR-020.33 F4–F5 | Integrar visuales, cuadros y desarrollo en el documento principal; cotejar IDs físicos y paridad Word/PDF. |
| ADR-020.33 F6–F7 / ADR-024 | Generación distinta de certificación y publicación institucional; estados y revisión PPC conservados. |
| ADR-011 / ADR-021.3 | Fotografías y capturas mantienen identidad, fuente, fecha, soporte y trazabilidad; no crean geometría automáticamente. |
| ADR-022 | Agregados y temporalidad seleccionada verificables; campos de fecha/hora de fuente no se presentan como hechos corroborados. |
| ADR-026 | DENUE se conserva como contexto económico; ninguna actividad o proximidad se convierte automáticamente en riesgo. Su estado documental de preimplementación no acredita por sí mismo una certificación. |
| Adenda ADR-020.31 V2 | Objetivo humano rector, hipótesis opcionales y preservación de versiones anteriores. |
| Directorio Maestro / QA final | Validar un producto real utilizable, no declarar calidad sólo por compilación o pruebas sintéticas. |

## Verificación y conservación

### Síntesis GEOINT integrada

La búsqueda multimodal previa a Incidencia no sustituye la integración final. Se reutiliza el mismo motor y el contexto ordenado existente en la etapa `report`, después de SCINCE, DENUE, Multimodal, Incidencia, Pandillas y CIFA. No hay un segundo motor ni nuevas adquisiciones externas. La preparación es local, se mantienen el presupuesto de dos solicitudes de modelo, las reservas de concurrencia y la caché ligada a los insumos.

El modelo recibe la geometría canónica completa y distingue expresamente el radio contextual. El producto `PERFILADOR_GEOINT_PRODUCT_V1` contiene respuesta al objetivo, relaciones espaciales o temporales con referencias concretas, vacíos documentados, limitaciones y comprobaciones verificables. El parser rechaza geometrías ajenas, fuentes inexistentes, relaciones sin las referencias exigidas, campos inventados y cifras ausentes de las referencias citadas. Estos controles comprueban consistencia formal, no la verdad o suficiencia sustantiva de una interpretación. Dos referencias no acreditan independencia; las interpretaciones siguen requiriendo revisión humana.

La solicitud incorpora `responseSchema` además de `responseMimeType`; el modo JSON aislado no impone el contrato. Se usa el subconjunto admitido por Vertex, con campos requeridos, orden, tipos y enumeraciones acotadas. Las comprobaciones cruzadas de fuentes, cifras y geografía permanecen en servidor. Referencia de implementación: [salida estructurada de Google](https://docs.cloud.google.com/gemini/platform/models/capabilities/control-generated-output?hl=en). Un rechazo del parser bloquea la candidata y puede conservarse como diagnóstico QA privado, sin admitir el texto al expediente.

El nuevo panel se presenta antes del generador, dentro de la misma pantalla. La propuesta se guarda pendiente, sin aprobarla ni incorporarla automáticamente. Sólo la acción expresa de revisión y las verificaciones de vigencia existentes permiten que el contenido pase al informe. Los análisis anteriores permanecen conservados; cuando no pueden usarse, el documento indica referencia, etapa, motivo y acción concreta. Un rechazo HTTP 402 se informa como pago requerido y no se describe como una interrupción ordinaria reintentable.

Las pruebas de composición deben cubrir fuente y documentos inmutados, fotografías y gráficas físicamente incorporadas, narrativa completa, objetivo sin hipótesis, errores concretos y acceso protegido. El expediente real se verifica sobre su respaldo materializado y recursos originales, contrastando huellas y ambos formatos. Una reproducción histórica se identifica como tal; no sustituye una admisión actual de fuentes ni una decisión de clasificación del analista.

El respaldo Word conserva el mismo JSON canónico y formato ZIP. En servidor usa la compresión nativa ya existente, con reutilización acotada de valores compartidos para evitar procesar copias redundantes. No se elimina ningún campo ni se altera el contenido descomprimido.

La comprobación de publicación `PERFILADOR_VERIFY_GEOINT_PROJECT_ID` está desactivada por defecto. Sólo en una versión candidata y para el expediente expresamente autorizado lee el contexto final y las fotografías originales, comprueba vigencia antes y después de la llamada real al proveedor configurado y valida el contrato GEOINT. Emplea como máximo dos solicitudes y no ejecuta búsquedas externas, modifica fichas ni crea decisiones humanas. Conserva el resultado como artefacto QA privado, sin token público y separado del expediente; su validez formal no equivale a aprobación analítica. Un fallo impide completar el build de la candidata. La promoción del dominio requiere además revisar el contenido real y los dos formatos documentales.
