# Perfilador — preparación y clasificación del informe

Corrección del flujo compartido, bajo las reglas existentes de procedencia, P5, revisión humana y emisión institucional. No se cambian permisos, clasificación automática, geometría, fuentes ni datos guardados.

## Causa y corrección

Una observación confirmada puede describir como «fotografía» una captura de Street View. La resolución visual encontraba la imagen por su referencia exacta, pero la descartaba por tener `streetViewMetadata`. P5 la consideraba una cita no resuelta y detenía el modelo antes de solicitar clasificación con IA.

La referencia fotográfica genérica ahora admite esa captura exacta y conserva su procedencia. Una referencia explícita a Street View sigue exigiendo ese origen. Las imágenes sin vínculo, ausentes o no admitidas siguen sujetas a los controles existentes.

La reserva de preparación ya no incrementa el contador de IA. El contador se incrementa atómicamente al admitir la solicitud al modelo, después de construir y verificar el insumo. Se conservan exclusión concurrente, caché, recuperación de respuestas recibidas y límite de solicitudes reales.

Los registros antiguos cuyo fallo fue `REPORT_MODELS_*` se reconcilian conservadoramente con los insumos preparados persistidos. No se borran auditorías ni se descuentan solicitudes reales. La transición usa `AI_REQUEST_ADMISSION_V2`; el historial anterior permanece disponible.

## Diagnóstico y control humano

La API devuelve fase de preparación, código seguro, apartado de revisión y referencia de correlación. Los detalles internos de la etapa sólo se registran mediante códigos fijos; no se publican párrafos, imágenes, identificadores de fuente ni stacks.

La ventana distingue «Reintentar preparación» de «Reintentar revisión de IA». Permite regresar al apartado indicado dentro de la misma pantalla, conserva la captura y mantiene desactivada la confirmación hasta recibir una propuesta válida. La clasificación final continúa requiriendo decisión humana.

El manifiesto de clasificación se actualiza con `node scripts/generate-document-classification-contract.cjs` para vincular la caché con las fuentes exactas del documento vigente. Los informes históricos no se regeneran.
