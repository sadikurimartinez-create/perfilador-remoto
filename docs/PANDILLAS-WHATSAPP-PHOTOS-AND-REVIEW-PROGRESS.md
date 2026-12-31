# Fotografías y avance de revisión de hallazgos

Implementación autorizada el 26 de diciembre de 2026. Complementa el [inventario de captura](PANDILLAS-WHATSAPP-FIELD-INVENTORY.md) y la [ficha compartida](pandillas-shared-members.md). No cambia las reglas de asociación documental y certificación del [ADR-027](ADR-027-PANDILLAS-PHOTO-EVIDENCE-PERSISTENCE.md).

## Selección de imágenes de WhatsApp desde el hallazgo

Al revisar un posible integrante, Hallazgos ofrece imágenes del mensaje original y candidatas de los mensajes de imagen consecutivos anteriores y posteriores del mismo grupo. No presenta campos para cargar fotografías del equipo. Los controles de captura de los demás datos permanecen iguales; la carga ordinaria de archivos continúa en el dossier.

Cada selección abre un diálogo para elegir una etiqueta y confirmar que la imagen corresponde a la persona o a sus objetos y contexto. Las ocho etiquetas fotográficas se derivan directamente de `memberGalleryKinds`, con sus textos exactos. No se admite asignar dos etiquetas contradictorias al mismo archivo en una misma incorporación. Puede cambiarse su etiqueta o quitar la selección antes de comparar. La proximidad no identifica caras ni prueba afiliación.

La búsqueda contextual utiliza la hora original de envío, hasta cinco minutos a cada lado y seis mensajes consecutivos de imagen por dirección; un mensaje de texto intermedio corta la secuencia. No cruza grupos. El orden de mensajes con igual hora se presenta como pendiente de confirmar. Todas las imágenes conservan su propia hora de recepción y origen, mostradas con segundos en `America/Mexico_City`. Hasta 80 imágenes y diez por etiqueta, conforme a la capacidad de la galería. Los textos extensos se muestran como extractos señalados; el mensaje íntegro permanece en su fuente y archivo de contexto.

Cambiar una selección invalida la comparación anterior y exige confirmar otra vez. La comparación indica cantidad, etiquetas e identificadores de origen. El servidor verifica un contexto privado, vinculado al analista, hallazgo, versión y fuente, que vence a los 30 minutos. El navegador no autoriza imágenes mediante URL, ID de otro grupo ni un contador arbitrario. Se mantiene la compatibilidad del contador anterior para clientes anteriores. La IA no propone `fotografiaUrl` ni modifica identidades, permisos o controles documentales. Es posible revisar únicamente fotografías sobre una ficha existente o un alta con nombre confirmado.

Primero se guarda la incorporación mediante el plan versionado e idempotente existente. El plan y la auditoría conservan el origen y las etiquetas; las ediciones o retiros conocidos de una fuente bloquean su incorporación. Después se resuelve en el servidor la identidad estable del integrante realmente guardado y se cargan los binarios al mismo canal privado `gang-gallery` que utiliza el dossier. Se genera una copia JPEG compatible con la galería (orientación, fondo blanco y lado máximo de 2400 píxeles); el original de WhatsApp permanece intacto. No se acepta del navegador una ruta de almacenamiento. La galería vuelve a autorizar al actor, la membresía y su custodia; las fichas vinculadas utilizan su origen canónico compartido.

La selección manual de una fotografía de frente usa el comportamiento existente de la galería: la última incorporada será la de presentación, y las anteriores permanecen guardadas. No crea ni sustituye una selección documental EXACT, una asociación R4, una certificación o una identidad institucional por sí sola.

Ficha/decisión y archivos tienen confirmaciones separadas, como en la captura principal de Pandillas. Si falla un archivo, se informa su nombre y se muestra una sección de fotografías pendientes dentro del mismo módulo. El reintento envía solo los archivos sin confirmación; no vuelve a incorporar al integrante. Una respuesta HTTP 200 sin recibo válido de la galería tampoco se toma como éxito. Las repeticiones inciertas usan la deduplicación por integrante, categoría y contenido del servidor. No se permite iniciar otra incorporación mientras exista esa cola pendiente.

Los archivos pendientes permanecen en la memoria de la pantalla, incluso al volver a la captura sin desmontarla. Debe terminarse o reintentarse esa cola antes de recargar o cerrar la página. Una recarga puede requerir volver a seleccionar las imágenes no confirmadas; los originales y las cargas confirmadas se conservan. Desde Incorporado se consulta la galería y la procedencia de las imágenes seleccionadas en la misma pantalla. La carga posterior desde el equipo se realiza en el dossier.

## Contexto histórico y barridos

El worker archiva los mensajes de cada lote en `pandillasWaMessageContext/{groupId}/messages`, dentro de la misma transacción de su recibo. Incluye mensajes de imagen sin hallazgo y no cambia reconocimientos, cursores ni la extracción de un original por llamada. La consulta por intervalo utiliza un índice simple; no recorre todos los mensajes en el navegador. El puente existente aporta los últimos 50 mensajes de cada grupo como complemento; no se presenta como cobertura histórica íntegra.

El script `scripts/pandillas-whatsapp-photo-context-backfill.cjs` permite completar las ventanas de hallazgos anteriores con consultas SQL de solo lectura en la VM y creaciones de contexto, sin sobrescribir instantáneas existentes ni modificar fichas, recibos o el colector. Requiere conexiones explícitas y ejecuta simulación por defecto. Se detiene ante conflictos o límites, y no publica datos ni credenciales.

La extracción incluye explícitamente riñas campales, peleas colectivas, trifulcas y batallas campales como `EVENTO / enfrentamiento`. Conserva los nombres de pandillas y el antagonismo solo cuando están escritos en la fuente. En los demás casos indica que faltan por confirmar; una riña no demuestra pertenencia. Las citas y categorías siguen su validación literal antes de proponer al analista.

## Bandeja y filtros

Después de una respuesta confirmada de Incorporar, Descartar o Dejar pendiente, se retira la ventana activa y el hallazgo de la lista que se estaba procesando. Se conserva el registro, la fuente y la auditoría; solo cambia su estado. Para consultarlo de nuevo se utiliza su filtro correspondiente. Una exclusión local y una generación de consulta impiden que una actualización automática anterior a la decisión lo vuelva a insertar. Cambiar de filtro cierra el detalle anterior y consulta el nuevo estado.

## Barra de avance

La barra delgada expresa **hallazgos con decisión guardada / total de hallazgos de toda la bandeja**. Se muestran también Por revisar, Pendiente de confirmar, Descartado e Incorporado. Dejar pendiente cuenta como decisión y sigue apareciendo como pendiente de confirmación; no se presenta como incorporación ni corroboración del reporte. Las cargas de fotos pendientes se señalan por separado.

El denominador incluye las páginas no visibles y no cambia al filtrar. Se obtienen cuatro agregados por estado en una transacción de solo lectura, con la misma instantánea. No se recorren todos los documentos en el navegador ni se añaden índices compuestos. La consulta conserva sesión, autorización de catálogo, caché privada y revalidación de acceso. Si no hay una medición disponible, la barra permanece indeterminada, sin inventar un cero confirmado.

## Verificación de la versión anterior (26–27 de diciembre)

* 6 suites y 115 pruebas aprobadas, sin pruebas omitidas. Incluyen transacciones reales en un emulador Firestore aislado en `127.0.0.1:8795`, separado de producción; ficha compartida y roles; filtros; contador que supera los 25 registros; destino estable y rechazo de identidades ambiguas; sesión, origen, límites de archivos, reintentos y recibos incompletos.
* Prueba de Chrome con servicios simulados: captura de Pandillas sin guardar conservada; misma pantalla; imágenes del mensaje y ambos perfiles locales; fallo del perfil derecho y reintento de ese archivo únicamente; una sola incorporación; filtros de los tres estados; rechazo de una respuesta de consulta atrasada. La galería compartida se verifica además con sus pruebas de servicio existentes.
* Lectura administrativa de producción el 27 de diciembre a las 02:46 UTC, sin escrituras: 354 hallazgos, 313 con decisión, 41 por revisar; 65 pendientes de confirmar, 241 descartados y 7 incorporados. Los agregados de la misma instantánea funcionaron. No se incorporaron personas ni se tomaron decisiones reales durante las pruebas.

Evidencia técnica local: `C:/Dev/PANDILLAS-HALLAZGOS-AUDIT-20261226/`, con resultados de Jest, navegador, tipos, agregados productivos y publicación. No se migran datos ni se habilita `INCIDENCE_RELEASE_MIGRATIONS`.
