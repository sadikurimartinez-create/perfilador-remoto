# Perfilador: ejecutivo operativo y anexo técnico íntegro

Estado: corrección funcional autorizada por el usuario. No constituye una nueva certificación institucional ni modifica decisiones PPC. Reutiliza el motor documental existente.

## Incumplimiento reproducido

La entrega predeterminada de Perfilador aplicaba `OPERATIONAL_EXECUTIVE_V1`: presupuesto de caracteres, cuatro visuales como máximo y selección únicamente de imágenes citadas por los párrafos conservados. Era posible entregar tres páginas sin hallazgos seleccionados aunque el respaldo contuviera fotografías, análisis y gráficas admitidos. La existencia de archivos válidos no acreditaba completitud analítica.

## Contrato de corrección

`DOCTRINAL_EXECUTIVE_8_12_V1` aplica ADR-PERF-00: Documento A ejecutivo de 8–12 páginas y Documento B técnico íntegro y separado. Se reutilizan la proyección, los modelos y los renderers existentes. A selecciona texto admitido y fragmentos literales con procedencia, cartografía rectora, hasta seis fotografías y cuatro gráficas deterministas pertinentes. B conserva los apartados completos, todas las distribuciones y las fuentes originales. El material no seleccionado en A no se elimina. Los paquetes anteriores, incluido el ensayo extenso FULL_INSTITUTIONAL_V1, son históricos inmutables y no se reutilizan como si cumplieran el nuevo contrato.

La normalización editorial elimina únicamente párrafos exactamente repetidos. Las versiones humanas firmadas, las fuentes originales y el historial permanecen intactos en el registro y el respaldo. El objetivo conserva su función y las hipótesis siguen siendo opcionales conforme a la adenda V2.

Las lecturas cuantitativas se calculan exclusivamente sobre agregados admitidos. Conservan universo, fechas seleccionadas, consulta, faltantes y unidades. No se reconstruyen incidentes individuales, no se atribuyen horas reales a `00:00`, no se confunden máximos del catálogo con el periodo analítico ni diferencias de cobertura con tendencias. Las observaciones incorporadas, las propuestas y las conclusiones humanas se presentan con su propio estado.

Cada fotografía y gráfica seleccionada debe encontrarse físicamente en Word y PDF del producto correspondiente. Los visuales admitidos completos se conservan en el anexo. Si falta el recurso, se identifica su tipo e ID y se detiene esa generación, conservando los datos y la captura. No se bloquea una decisión analítica humana por una puntuación automática. Una fuente no adquirida o no admitida se declara como faltante, nunca como inexistencia del fenómeno.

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

Las pruebas de composición deben cubrir fuente y documentos inmutados, fotografías y gráficas físicamente incorporadas, narrativa seleccionada con respaldo íntegro, objetivo sin hipótesis, errores concretos y acceso protegido. El expediente real se verifica sobre su respaldo materializado y recursos originales, contrastando huellas y ambos formatos. Una reproducción histórica se identifica como tal; no sustituye una admisión actual de fuentes ni una decisión de clasificación del analista.

El respaldo Word conserva el mismo JSON canónico y formato ZIP. En servidor usa la compresión nativa ya existente, con reutilización acotada de valores compartidos para evitar procesar copias redundantes. No se elimina ningún campo ni se altera el contenido descomprimido.

La comprobación de publicación `PERFILADOR_VERIFY_GEOINT_PROJECT_ID` está desactivada por defecto. Sólo en una versión candidata y para el expediente expresamente autorizado lee el contexto final y las fotografías originales, comprueba vigencia antes y después de la llamada real al proveedor configurado y valida el contrato GEOINT. Emplea como máximo dos solicitudes y no ejecuta búsquedas externas, modifica fichas ni crea decisiones humanas. Conserva el resultado como artefacto QA privado, sin token público y separado del expediente; su validez formal no equivale a aprobación analítica. Un fallo impide completar el build de la candidata. La promoción del dominio requiere además revisar el contenido real y los dos formatos documentales.

## Doctrina Invisible y revisión

Se inyectan reglas destiladas de ADR-PERF-00 y ADR-PERF-04: mecanismos territoriales, cadena de premisas, contraste de explicaciones, confianza separada de probabilidad y acciones proporcionales verificables. La familia normativa se conserva sin alterar sus estados documentales en `docs/adr-perf/`. El inventario de los ocho Documentos Fundamentales registra huellas del corpus local; los libros y los pasajes de diagnóstico permanecen fuera de la exportación. El método no se convierte en evidencia de hechos.

El producto visible no incluye autores, obras, años bibliográficos ni teorías. La síntesis final propone confianza, alternativas, supuesto sensible y hasta tres acciones; no cambia las hipótesis humanas ni sus versiones. Un segundo contraste automático reutiliza los mismos insumos y conserva las etiquetas de cada imagen. Propuesta, recuperación y contraste comparten el máximo total de dos solicitudes. Si la recuperación consume ambas, no se ejecuta una tercera; el estado indica que no hubo segundo contraste. Ninguno de esos estados aprueba la propuesta por el analista.

La reserva conserva el contexto original comprimido antes de invocar el modelo y el éxito incorpora la primera propuesta y el contraste al respaldo privado. La interfaz muestra el estado del contraste sin revelar ese archivo. La aceptación humana, vigencia, clasificación y permisos mantienen sus controles.

La generación comprueba materialmente la extensión PDF de A, la presencia de todos los visuales seleccionados y la paridad con el contenido OOXML. La prueba real debe contrastar también la paginación nativa de Word y revisar las páginas renderizadas antes de promover el dominio; no se afirma que un conteo OOXML equivalga a paginación nativa.

El mapa A se materializa con el mismo generador canónico y escala, sin puntos DENUE ni selección automática de nodos críticos. El mapa contextual completo permanece en B. Los nuevos contenedores PDF y Word reservan tokens y credenciales, manteniendo intactas las fuentes en su custodia.
