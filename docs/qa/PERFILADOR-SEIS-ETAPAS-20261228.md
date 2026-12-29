# Perfilador: retiro de la revisión analítica duplicada

Decisión del usuario: generación desde los módulos habituales completos, con planeación, recopilación, explotación, análisis, diseño y difusión. Retroalimentación e impacto fuera del flujo activo. Rige la [adenda vigente](../adr-perf/ADENDA-SEIS-ETAPAS-PRODUCTO-AUTOMATICO.md).

## Cambio efectivo

- Se elimina el componente de revisión analítica y sus acciones de aceptación general. Sus comandos de escritura devuelven `ANALYTICAL_REVIEW_RETIRED`; las rutas devuelven HTTP 410. Las consultas y descargas históricas autorizadas permanecen disponibles.
- El análisis automático lee los módulos guardados, el encargo original y todas las imágenes actuales de sus colecciones originales. Conserva en el diseño y respaldo las capturas históricas y los originales. No inicia nuevos barridos ni consultas pagadas BigQuery.
- El generador comparte un resultado de explotación y análisis para PDF y Word, ligado a las huellas de insumos y contrato. Una reserva evita duplicar solicitudes concurrentes; no se crean aceptaciones, evaluaciones humanas ni certificaciones ficticias.
- Los pendientes se devuelven como campos concretos y se resaltan en rojo. Se conserva la captura local. Se separan las peticiones de análisis y clasificación para no sumar sus plazos en una sola solicitud.
- El cruce incorpora las referencias RSS nativas y las capturas originales de CIFA, incluidos comentarios de negocios. Las interpretaciones previas de máquina, registros excluidos, simulaciones, metadatos y límites mantienen funciones distintas de la observación. Las páginas nuevas de custodia CIFA llevan huella de integridad.
- La clasificación de acceso, los permisos y las responsabilidades de difusión siguen vigentes. El protocolo nativo congelado WA-5 conserva sus controles originales; no recibe una segunda aceptación analítica general.

## Verificaciones registradas

La batería principal pasó 170 pruebas en 12 suites: producto automático, reserva concurrente, conservación, retiro de comandos, frontera institucional, clasificación, doctrina, fuente WA-5 y renderizadores Word/PDF. Las pruebas adicionales cubren imágenes en documentos, custodia nativa CIFA y rechazo de propuestas como corroboración factual. El navegador comprobó preparación, reintento, cancelación por cambio de expediente, señalamiento rojo del apartado y conservación del texto sin guardar. Los resultados y registros detallados quedan fuera del repositorio, en el directorio privado de auditoría.

Una lectura real del expediente `5b9c5188-8397-4a96-a834-f2e1813943a7` confirmó 29 referencias RSS en el contexto final y ocho imágenes en el inventario, sin cambios en la raíz, decisiones humanas ni consultas BigQuery pagadas. La comprobación local de vigencia SCINCE recibió PostgreSQL `42P01`: falta el catálogo en esa base local. Ese resultado no prueba un fallo en producción y no se sustituye por un estado `CURRENT` inventado.

La conexión de Google AI Studio respondió HTTP 200 el 28 de diciembre de 2026 a las 19:47:41 UTC. No se observaron bloqueos de facturación en esa comprobación.

La comprobación conectada de Vercel confirmó posteriormente SCINCE `CURRENT` y las 29 referencias RSS. La prueba con sesión institucional encontró que el cruce de Pandillas del expediente conservaba intactos su recibo, evidencia y ámbito, y las tres referencias seguían activas; la huella del catálogo general había cambiado. La validación estricta descartaba esa consulta ya incorporada por ediciones posteriores del catálogo. El Perfilador ahora puede usarla expresamente como consulta documental fechada: no afirma actualidad, no incorpora referencias retiradas, no cambia permisos ni modifica las decisiones originales. Su advertencia tiene espacio reservado en el ejecutivo; no queda solamente en el respaldo. La política del contexto final se aísla del caché de los módulos anteriores para no invalidar la base de adquisición CIFA. También se corrige la fecha visible del historial: utiliza la fecha de generación original cuando falta `timestamp`, con segundos en `America/Mexico_City`.

## Condición de publicación

La prueba con sesión real superó el requisito de Pandillas y encontró un segundo bloqueo de capacidad antes de emitir el informe. La reproducción local con las fuentes guardadas midió 420 618 bytes frente a un máximo de 393 216. La representación agrupada V2 redujo el contexto a 317 373 bytes; la reconstrucción comprobó igualdad de los 2441 registros, sin pérdidas ni cambios de rol. Una preparación de sólo lectura verificó la integridad de las cuatro imágenes actuales y midió 390 571 bytes en la solicitud completa tras reservar correctamente sus instrucciones finales. Esa prueba no invocó modelos ni escribió decisiones; no sustituye la verificación final de PDF y Word desde la sesión institucional.

El chequeo opcional `PERFILADOR_VERIFY_RSS_PROJECT_ID` verifica el catálogo real y el cruce de las referencias nativas durante la construcción candidata. No sustituye la generación del expediente real desde una sesión autorizada: la admisión de los datos censales compactos también exige una concesión institucional de datos auténtica, que una identidad técnica de QA no puede fabricar. Antes de promover el dominio deben comprobarse el análisis, las fotografías y las gráficas en sus Word y PDF reales. La prueba del motor con un expediente de ensayo se registra como tal y no como una emisión del expediente real.

Los documentos fundamentales originales permanecen intactos; la vigencia y prevalencia operativa se actualizan mediante adendas versionadas y el directorio maestro. `ADR-000` y `MAN-002` sólo están disponibles por sus referencias de catálogo, por lo que no se afirma haber releído sus originales ausentes. Las fuentes disponibles mantienen sus huellas comprobables.
