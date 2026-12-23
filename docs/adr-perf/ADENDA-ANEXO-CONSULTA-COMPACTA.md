# Anexo de consulta y respaldo completo

Estado: ajuste editorial autorizado por el responsable del proyecto en esta sesión. No ratifica los ADR propuestos ni aprueba un informe concreto.

Aplica a nuevas generaciones generales de Perfilador (`Per`, sin `reportScope`). Los paquetes anteriores permanecen inmutables y descargables.

## Decisión

Se mantienen los documentos independientes A y B, en Word y PDF, con el mismo folio y versión. A conserva su perfil de 8–12 páginas. B adopta el discriminador `CONSULTATION_WITH_COMPLETE_BACKING_V1`.

El anexo de consulta contiene índice y localizadores, estado documental, ámbito cartográfico, catálogo fotográfico, distribuciones completas y límites. Evita una segunda portada, la repetición de párrafos del ejecutivo, el inventario de hashes en papel y las tablas que duplican las mismas distribuciones gráficas.

El respaldo de B conserva **todos los apartados del modelo original**, fichas completas, contextualizaciones, instrucciones, tablas, CSV, exclusiones y metadatos. Se entrega como `Datos completos ZIP`, con índice, archivos de texto, tablas CSV y `institutional-trace.json`. El mismo archivo ZIP se integra en el Word. El PDF conserva su trazabilidad nativa completa. No se sustituye el anexo legible por un JSON.

La reducción es una proyección editorial determinista; no ejecuta IA, no reescribe conclusiones, no altera decisiones ni elimina registros. No se reduce la tipografía del cuerpo para cumplir un número de páginas. No se impone un máximo a B: su extensión depende de la evidencia. Se conserva cada gráfica y soporte visual requerido, con sus universos, categorías y notas.

## Conciliación con los documentos rectores

[ADR-PERF-00, §5](adr_perf_00_marco_doctrinal_maestro.md) y [ADR-PERF-05, §2](adr_perf_05_fase_5_dise_o_de_producto.md) distinguen audiencias y exigen trazabilidad completa. La solicitud expresa del usuario de compactar el anexo se aplica separando la vista de consulta de los datos íntegros de B. No se interpreta «sin límite» como obligación de imprimir cada hash ni «respaldo completo» como permiso para exportar credenciales.

El límite de 8–12 páginas corresponde exclusivamente a A. Este ajuste no altera los estados normativos de los ADR, la clasificación, la revisión humana, la certificación ni los permisos existentes. Tampoco acredita por sí mismo conformidad de las siete fases; véase la [auditoría del ciclo](AUDITORIA-CICLO-INFORMES-Y-ANEXO.md).

## Integridad y compatibilidad

- La generación compacta no puede declararse completa sin su ZIP distinto, almacenado y con hash, además de los cuatro artefactos Word/PDF.
- El recibo privado del servidor incluye el quinto hash. Un paquete aportado por el cliente no puede sustituirlo.
- Se produce una vez el ZIP; los bytes descargables y los integrados en Word son idénticos.
- La descarga comprueba de nuevo autorización al expediente, manifiesto completo, tamaño y hash. El archivo se entrega desde almacenamiento con enlace de cinco minutos y caché privada.
- No se adjunta B ni el ZIP a la descarga de A. Sus accesos son explícitos en el historial.
- La reutilización exige el perfil nuevo; una edición antigua no se presenta como si tuviera el anexo compacto. El historial conserva sus bytes originales.
- Las exportaciones reservan tokens/credenciales; el JSON conserva los valores analíticos originales. Los CSV neutralizan fórmulas de hoja de cálculo sin cambiar el respaldo JSON.

## Evidencia de aceptación

Pruebas funcionales: generación real de los renderers, permanencia de apartados y tablas, presencia física de imágenes, ZIP idéntico al integrado, rechazo de paquetes sin respaldo y descarga autorizada con control de integridad. La comprobación del expediente materializado se documenta aparte: no se convierte una propuesta pendiente de revisión en un producto institucional aceptado.
