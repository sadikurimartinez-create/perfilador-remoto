# RSS: adquisición, cruce y respaldo documental

> Registro histórico de la reparación RSS. La exigencia posterior de selección y aceptación analítica general descrita aquí quedó sustituida por la [adenda de seis etapas](../adr-perf/ADENDA-SEIS-ETAPAS-PRODUCTO-AUTOMATICO.md). Las noticias conservan su clase documental y custodia; el análisis general se prepara automáticamente desde los módulos completos, sin otra revisión manual. Este registro no certifica la nueva versión del generador.

## Problemas comprobados

1. La selección de fuentes regionales comparaba literalmente la etiqueta del lugar. Una etiqueta compuesta que contenía Aguascalientes perdía los editores regionales.
2. El lector CIFA aplicaba una antigüedad móvil de treinta días, aunque el encargo confirmado tuviera otro periodo. Consultar únicamente la portada RSS tampoco recuperaba publicaciones anteriores disponibles mediante la búsqueda nativa del editor.
3. Los resultados adquiridos no tenían un enlace documental propio con el inventario del ciclo final. Un resumen CIFA revisado no podía sustituir la selección y evaluación individual de sus noticias.
4. El envoltorio genérico CIFA reemplazaba la referencia y el momento de recepción nativos. El original completo del RSS no quedaba bajo custodia para el producto posterior.

## Corrección

- Búsqueda en editores registrados y filtro local del ámbito y la consulta original. No se eluden rechazos HTTP.
- Periodo confirmado con cierre exclusivo; publicación, recepción y fecha del hecho se mantienen distintas.
- XML privado e inmutable, páginas documentales con hashes, deduplicación por URL y conservación del historial. Un cambio de ámbito o periodo excluye capturas antiguas sin eliminarlas.
- Fichas RSS pendientes en el inventario posterior; la captura no altera su propia base de planificación CIFA. Plan de fuentes, evaluación 4×4, selección y aceptación continúan siendo decisiones humanas.
- El juicio canónico debe usar todas las capas admitidas y contrastar capas diferentes cuando hay varias. Un contraste puede señalar límites o contradicciones; no presupone corroboración ni causalidad.
- El respaldo de las referencias seleccionadas llega al paquete de la misma edición. El anexo compacto incorpora un localizador visible de RSS, fechas y límites; PDF y Word comparten su representación física.
- El contrato documental cambia para evitar reutilizar una edición anterior como si incluyera esta corrección.

## Evidencia del expediente real

Expediente `5b9c5188-8397-4a96-a834-f2e1813943a7`, encargo vigente del 1 de enero de 2024 al 1 de diciembre de 2026, zona America/Mexico_City.

La adquisición del 28 de diciembre recuperó 29 publicaciones y archivó 12 respuestas nativas. Se consultaron 21 feeds incluyendo búsquedas editoriales; la cobertura es parcial y no constituye una hemeroteca exhaustiva. Las 29 referencias llegaron al contexto documental y al inventario OSINT. Ninguna pasó automáticamente a evidencia confirmada. Se conservaron los datos del expediente: huella raíz antes y después `2f65e22fc0c632d9db999f6b474917e1f159816cf288f028f77ffd8fe60d1c0b`.

La lectura del contexto final confirmó las 29 referencias, diez lecturas cuantitativas y ocho imágenes documentales. La base de planificación CIFA no incluyó su propia captura RSS. No se ejecutaron consultas de pago de BigQuery ni se crearon decisiones humanas.

## Puerta de emisión y publicación

La lectura real encontró cero versiones del ciclo canónico y un plan humano de fuentes vacío. No se debe fabricar una aceptación para conseguir un PDF o Word. La comprobación local de SCINCE tampoco acreditó vigencia: la conexión local carecía del catálogo y la exportación de configuración de producción reservaba el secreto. Esto no demuestra un fallo del catálogo de producción.

El probe opcional `PERFILADOR_VERIFY_RSS_PROJECT_ID` verifica el contexto y la custodia con la identidad y configuración reales del candidato, sin modificar el expediente ni ejecutar modelos o BigQuery. Sus comprobaciones técnicas no sustituyen la evaluación humana ni la aceptación del juicio final.

La promoción a la dirección pública queda condicionada a verificar PDF y Word del expediente con sus decisiones auténticas. Una prueba de composición sintética o una propuesta pendiente no equivale a una edición real aceptada.
