# Continuidad de barridos GDELT

## Diagnóstico

DOC 2.0 respondió HTTP 429 aun después de esperar entre solicitudes, sin `Retry-After`. La URL GEO coincide con la documentación oficial; sus respuestas 404 y fallos de conexión no son resultados vacíos ni falta de configuración de una clave. GDELT no exige una clave para estas API.

El sitio oficial explica la transición de su infraestructura a Spanner y recomienda temporalmente Web NGrams: [Data & Tools](https://blog.gdeltproject.org/data-tools/) y [Web NGrams](https://blog.gdeltproject.org/using-the-new-web-ngrams-dataset-to-find-relevant-coverage/). Para metadatos geográficos se utiliza por separado el [formato nativo GKG 2.1](https://data.gdeltproject.org/documentation/GDELT-Global_Knowledge_Graph_Codebook-V2.1.pdf).

## Cambios

- Nuevos planes CIFA: `gdelt_ngrams` y `gdelt_gkg`, con registro explícito de proveedor y ruta. Las API anteriores quedan disponibles para diagnóstico y recuperación, sin reescribir barridos históricos.
- Web NGrams: coincidencias booleanas y ancla geográfica dentro del mismo documento, catálogo nativo de título y URL, frases de hasta cuatro palabras y ausencia de reconstrucción del artículo. No se unen histogramas de documentos distintos ni se inventa el orden de frases.
- GKG: metadatos, tipo de lugar, coordenadas del nomenclátor y referencias de menciones. No se devuelve una geometría de evento ni se atribuyen hechos a los lugares mencionados. La búsqueda de metadatos no equivale a una búsqueda de texto completo.
- Capturas acotadas por tamaño, plazo y número de resultados; validación de archivo, huella y ZIP; exclusiones y límites contabilizados. Cobertura parcial por partición, no hemeroteca completa ni cobertura histórica de un día.
- Fechas de índice, adquisición y publicación separadas. Las etiquetas de partición adelantadas se conservan sin convertirlas en fechas verificadas de publicación u ocurrencia.
- HTTP 429: pausa creciente desde cinco minutos y respeto de un `Retry-After` mayor. GEO 404: recuperación tras una hora por runtime. No se cambia IP, dominio, protocolo o identidad para eludir límites. Estas pausas no constituyen coordinación global entre instancias.
- El panel conserva HTTP, motivo y próxima comprobación; muestra hora de cobertura del índice en `America/Mexico_City`.

## Pruebas reales

La prueba pública `Mexico` recuperó veinte referencias de NGrams entre 42 coincidencias y nueve documentos GKG con menciones geográficas. Sirve como comprobación del conector, no como evidencia del expediente. En una comprobación posterior, con nuevas particiones, se recuperaron cuatro referencias NGrams y seis documentos GKG. Los contadores distinguen documentos inválidos de menciones sin coordenadas válidas, sin descartar por esa causa el documento completo. Los lugares de esos documentos pueden estar en varios países y no se presentan como puntos dentro del área de estudio.

La consulta específica del expediente `5b9c5188-8397-4a96-a834-f2e1813943a7` —Guadalupe Peralta e iluminación, accesibilidad, movilidad o prevención— ejecutó ambos conectores productivos. No encontró coincidencias en las particiones procesadas: ambas capturas conservaron estado parcial, archivos y límites. La versión del expediente permaneció sin cambios y no se crearon decisiones humanas.

Verificación: 47 suites aprobadas, 861 pruebas aprobadas, cero fallos y una prueba local de PostGIS omitida; TypeScript terminó con código cero. Se cubrieron ancla geográfica, separación entre documentos, frases no reconstruibles, corrupción, integridad de archivos, fechas, cobertura, espera y recuperación. La adenda de contraste mantiene admisión, evaluación y doctrina invisible; no modifica el presupuesto del borrador documental ni el protocolo congelado WA-5.
