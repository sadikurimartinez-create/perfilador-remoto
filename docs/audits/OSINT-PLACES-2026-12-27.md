# Adquisición OSINT y comentarios de Google Places

Se conserva el Objeto de Estudio humano, las fuentes, decisiones y expedientes existentes. Las comprobaciones del expediente real se realizaron en lectura; no se crearon decisiones ni admisiones institucionales.

## Causas y corrección

La ruta de Places utilizaba Nearby Search Legacy, deshabilitada en el proyecto de Google. Places API New tampoco estaba habilitada y la clave del servidor no incluía `places.googleapis.com` entre sus API autorizadas. Se habilitó únicamente ese servicio y se agregó al alcance de la clave, conservando las restricciones anteriores y sin rotarla. La adquisición ahora utiliza búsqueda y detalles nativos de Places API New.

El plan productivo CIFA omitía Google Places. Ahora lo incluye una vez por barrido, sin repetir una adquisición geográfica por cada variante léxica. El círculo utiliza el centro y radio canónicos de la geografía. Se conservan identificadores, georreferencias, atribuciones, enlaces, fechas y comentarios de cada negocio devuelto.

El análisis anterior no exigía un objetivo ni una evaluación por comentario. La adquisición aplica ahora un cribado independiente de pertinencia antes del contraste. La relación exige soporte literal del comentario y del objetivo; el soporte no verificable queda incierto. Las reseñas pertinentes se contrastan con referencias documentales existentes y límites explícitos. Las demás se conservan. No se acredita independencia ni una confirmación institucional por proximidad, opiniones o repetición. Cada resultado queda pendiente de revisión humana.

La cobertura del proveedor permanece explícita: máximo veinte negocios por búsqueda y hasta cinco comentarios por negocio, seleccionados por Google. Un detalle fallido o alcanzar el límite genera cobertura parcial. No se declara un inventario exhaustivo.

## Verificación real

- Expediente `5b9c5188-8397-4a96-a834-f2e1813943a7`, radio canónico de 615 m: veinte negocios, 95 comentarios, cero fallos de detalles y cero omisiones de comentarios recibidos.
- Recorrido productivo `acquireCifaSources`: análisis de 95/95 comentarios, objetivo vinculado, revisión humana pendiente y versión del expediente sin cambios.
- El contraste utilizó referencias disponibles de campo, DENUE e incidencia. Las capas ausentes o desactualizadas se mantienen como brechas; esta prueba no certifica fuentes que no estuvieran disponibles.
- Google AI Studio respondió HTTP 200, sin bloqueo de facturación en la comprobación previa a publicación.
- RSS regional devolvió cuatro artículos reales con cobertura parcial; GDELT Context devolvió un registro real. GDELT Documentos respondió HTTP 429 y GEO HTTP 404. No se sustituye ninguna de esas respuestas por resultados vacíos o coordenadas inferidas.
- La consulta específica del expediente —Guadalupe Peralta y variables de iluminación, accesibilidad, movilidad o prevención— también recorrió los conectores productivos: RSS y GDELT Context no devolvieron coincidencias pertinentes, y Documentos mantuvo HTTP 429. Se conservan alcance, filtros y brechas; los resultados positivos de la prueba regional no se presentan como hallazgos del expediente.
- Regresión consolidada: 45 suites, 848 pruebas aprobadas, cero fallos y una prueba de PostGIS local omitida. TypeScript terminó con código cero. Se verificaron las restricciones de atribución, soporte literal, cobertura de comentarios, separación de propuestas y contratos documentales.

El reintento de GDELT tiene presupuesto acotado y respeta la separación entre solicitudes. Una segunda espera demasiado corta ya no oculta el HTTP 429 original como un timeout local. El fallo del endpoint GEO se conserva como indisponibilidad externa.

La adenda de contraste documenta el tratamiento de reseñas. La doctrina invisible, el presupuesto del borrador documental canónico, la evaluación humana, el manejo y la difusión controlada permanecen vigentes. Los nuevos barridos incorporan este recorrido; los históricos no se reescriben.
