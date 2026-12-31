# Hallazgos de WhatsApp: selección de imágenes del integrante

Solicitud: retirar la carga local de fotografías en Hallazgos, permitir varias imágenes del mismo mensaje y de los mensajes adyacentes, reutilizar las etiquetas del dossier y considerar expresamente las riñas campales sin inventar afiliación ni antagonismo.

Se conserva la ficha compartida, sus fotografías anteriores, roles por pandilla, campos de captura, filtros de decisiones y avance de revisión. La galería del hallazgo incorporado es de consulta; la carga ordinaria sigue disponible en el dossier. Ninguna selección genera una asociación documental EXACT, reconocimiento facial, certificación ni incorporación automática.

La selección abre un diálogo de etiqueta y confirmación por imagen. Los contextos se verifican en servidor y se vinculan a usuario, hallazgo, versión y fuente. El plan y la auditoría conservan etiquetas y procedencia; modificaciones o retiros de fuentes conocidos bloquean la aplicación. El límite de proximidad es cinco minutos por hora de origen, seis mensajes de imagen consecutivos por dirección y mismo grupo. Un texto intermedio corta la secuencia; el orden de mensajes simultáneos se identifica como incierto. Las horas de cada imagen se conservan y se muestran con segundos en America/Mexico_City.

Se guardó contexto histórico, mediante SELECT en PostgreSQL y creaciones de instantáneas ausentes en Firestore, para 227 hallazgos: 202 ventanas, 1 855 mensajes y 1 307 referencias de medios. No hubo escrituras en el colector, fichas, decisiones ni cursores. El worker conserva el contexto de sus siguientes lotes dentro de la transacción de recibo. El script de recuperación ejecuta simulación por defecto y se detiene ante límites o conflictos.

Verificación del 30 de diciembre local / 31 de diciembre UTC:

- 8 suites, 136 pruebas aprobadas, ninguna omitida. Incluyen transacciones en Firestore emulado aislado, fuentes históricas, concurrencia, revocación entre comparación e incorporación, permisos, galería compartida, etiquetas, derivación de WebP a JPEG sin alterar el original y reintentos parciales.
- TypeScript: `tsc --noEmit --incremental false`, código 0, fuera de OneDrive.
- Chrome con servicios simulados: sin inputs de archivo en Hallazgos; selección de tres imágenes, etiquetas frente/izquierda/derecha y confirmación individual; fallo del perfil derecho, reintento exclusivo y una incorporación; tres filtros de decisión y captura principal sin guardar conservada.
- Fuentes reales, solo lectura: tres hallazgos con 6, 2 y 5 candidatos, incluyendo imágenes de otros mensajes. Descarga autorizada de una imagen adyacente por caso: HTTP 200, 195 660 / 284 293 / 282 975 bytes y SHA-256 registrados. No se decidieron identidades ni se incorporaron personas durante esta comprobación.
- Google AI Studio, Gemini 3.8 Flash: HTTP 200 con el prompt nuevo y mensaje exclusivamente sintético. Citas validadas y categoría enfrentamiento para riña campal; ningún integrante inventado. Esta prueba no se presenta como una llamada Vertex AI.
- La prueba local Vertex AI recibió 403 `IAM_PERMISSION_DENIED` para `aiplatform.endpoints.predict` en una configuración local antigua; no se modificaron permisos ni se atribuyó a facturación. Lectura del worker productivo: barrido del 30 de diciembre finalizado, 755 mensajes, 81 hallazgos y modelo Gemini 3.8 Flash. Las credenciales sensibles productivas no se exportaron; Vercel devolvió marcadores reservados.

Evidencias detalladas privadas en `C:/Dev/PANDILLAS-WA-EVIDENCE/`: `final-tests.json`, `final-browser.log`, `final-types.log`, `backfill-applied.log`, `real-context-proof.json`, `studio-proof.json` y `live-status.json`. No se incluyen en la exportación los archivos privados, credenciales, `.env.local` ni cambios ajenos. Los archivos protegidos de WA-5 permanecen intactos y no se habilitan migraciones de incidencia.

Este registro acredita implementación y comprobaciones previas a publicación; el ID y estado del despliegue se registran en la evidencia de entrega una vez verificados.

El primer candidato fue detenido por el control GDELT: una de 234 referencias de un índice oficial tenía una URL insegura, lo que invalidaba también las referencias independientes. El lector ahora excluye esa referencia, conserva su ID y SHA-256 sin divulgar la URL, y comunica el contador y la cobertura parcial. Los catálogos enteramente inseguros, JSON inválido, IDs duplicados y pares de archivos incompletos siguen bloqueados. La verificación nativa real volvió a pasar sin consultas BigQuery de pago. Se actualizó el manifiesto de 129 fuentes del contrato de clasificación para reflejar este criterio de lectura; no se desactivó la comprobación de publicación.
