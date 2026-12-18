# Pandillas: barrido de WhatsApp con revisión humana

La web conserva propuestas, ejecuciones, recibos y decisiones en colecciones privadas de Firestore (`pandillasWa*`). Las reglas existentes las mantienen inaccesibles desde el SDK del navegador. Las rutas Next autentican la sesión institucional y la política vigente del catálogo. La IA no escribe fichas.

La incorporación se prepara y compara antes de confirmar. El guardado canónico existente conserva fotos, datos desconocidos, domicilios y cronología; sincroniza las fichas compartidas con roles por pandilla. La decisión, sus valores anteriores y posteriores, la evidencia y el guardado de la ficha se confirman en una misma transacción. Un conflicto de versiones rechaza toda la incorporación. Los eventos sin afiliación confirmada se conservan en `pandillasWaEvents`, sin inventar una pandilla.

## Colector

Este directorio contiene las versiones revisables de los archivos que se instalan en `/opt/wa-operational-ingestor`:

- `007_pandillas_review_feed.sql` → `migrations/007_pandillas_review_feed.sql`.
- `008_pandillas_review_lookup.sql` → `migrations/008_pandillas_review_lookup.sql` (índice de búsqueda de ingresos, sin modificar mensajes).
- `pandillas-feed.mjs` y `operations-bridge.mjs` → `src/wa4/`.
- `pandillas-feed.test.mjs` → `test/` (usa las fixtures aisladas existentes).
- `pandillas-review-trigger.mjs` → `scripts/`.

Aplicar la migración con el migrador existente y su registro de checksums; aplicar `007-grants.sql` al rol de servicio ya autorizado. No revocar permisos existentes de fechas ni de WA-5. No modificar `src/wa5/curate.mjs`, `src/wa5/bundle.mjs` ni el colector de mensajes. El feed usa la cuenta HMAC ya configurada; nunca fabrica JID ni envía mensajes.

Los recibos de entrega eliminan la dependencia de las últimas 50 capturas y de un watermark de fecha. Se conservan las horas originales y de recepción. La primera ventana son las últimas 24 horas de ingreso; luego se procesan todos los pendientes de esa ventana en adelante, incluidos commits tardíos. Se reconoce cada mensaje solamente después del guardado durable de su análisis. Las imágenes sin bytes siguen pendientes y las ediciones/revocaciones invalidan propuestas anteriores antes de incorporar.

## Programación

Instalar la plantilla `wa-pandillas-review@.service` y ambos timers en `/etc/systemd/system/`.

- `wa-pandillas-review-daily.timer`: `05:00:00 America/Mexico_City`, persistente y sin retraso aleatorio.
- `wa-pandillas-review-worker.timer`: continúa trabajos pendientes cada minuto. La instancia diaria es independiente de la del trabajador, para encolar la ejecución de las 5:00 aunque haya otro trabajo activo.

Activar los timers después de publicar la ruta nueva. El proceso solo llama al endpoint firmado; no tiene credenciales de Firestore ni del modelo. Reutiliza la clave HMAC existente con un dominio de firma exclusivo, caducidad de dos minutos y protección contra repetición. No crea fichas ni modifica permisos. Los fallos y periodos pendientes se muestran al analista.

Para comprobar o recuperar una ejecución después de corregir una validación, iniciar `wa-pandillas-review@manual.service`. El argumento `--manual` encola una revisión privada con una petición HMAC `RUN` y continúa con `TICK`; los temporizadores conservan su funcionamiento habitual. La firma incluye el modo y no acepta incorporación de fichas. Las fechas explícitas en español se validan como fechas de calendario; los campos sin respaldo se excluyen de la propuesta con advertencia de captura manual, conservando el original y los campos válidos.

`INCIDENCE_RELEASE_MIGRATIONS` permanece en `0`: esta migración aditiva del colector se aplica expresamente y no activa migraciones de Incidencia.

## Pruebas

Las pruebas PostgreSQL usan clusters temporales, no `wa_ingestor_prod`. Las de Firestore requieren `PANDILLAS_WA_TEST_EMULATOR=127.0.0.1:8795` y el proyecto ficticio `demo-wa-review`; no utilizan credenciales de producción. La prueba de Chrome monta el componente real con respuestas sintéticas y red externa bloqueada. Ver también `docs/PANDILLAS-WHATSAPP-FIELD-INVENTORY.md`.
