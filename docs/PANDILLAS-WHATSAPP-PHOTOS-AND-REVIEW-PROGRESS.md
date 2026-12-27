# Fotografías y avance de revisión de hallazgos

Implementación autorizada el 26 de diciembre de 2026. Complementa el [inventario de captura](PANDILLAS-WHATSAPP-FIELD-INVENTORY.md) y la [ficha compartida](pandillas-shared-members.md). No cambia las reglas de asociación documental y certificación del [ADR-027](ADR-027-PANDILLAS-PHOTO-EVIDENCE-PERSISTENCE.md).

## Captura desde el hallazgo

Al revisar un integrante, el analista puede seleccionar fotografías JPG/PNG de su equipo o agregar una imagen del mensaje a la ficha, asignándole una categoría: frente, perfil izquierdo, perfil derecho, cuerpo completo, imagen general, objetos relacionados, tatuajes o señas particulares. Se conserva el archivo original; no hay reconocimiento facial, identificación automática ni una nueva extracción de IA.

La selección muestra las fotografías y permite quitarlas. Cambiarla invalida la comparación anterior y exige confirmar otra vez. La comparación indica cuántas fotografías se cargarán. El servidor solo admite ese contador manual para integrantes; no permite a la IA proponer `fotografiaUrl` ni modificar identidades, permisos o controles documentales. Es posible revisar únicamente fotografías sobre una ficha existente o un alta con nombre confirmado.

Primero se guarda la incorporación mediante el plan versionado e idempotente existente. Después se resuelve en el servidor la identidad estable del integrante realmente guardado y se cargan los binarios al mismo canal privado `gang-gallery` que utiliza el dossier. No se adivina su posición en el array ni se acepta del navegador una ruta de almacenamiento. La galería vuelve a autorizar al actor, la membresía y su custodia; las fichas vinculadas utilizan su origen canónico compartido.

La selección manual de una fotografía de frente usa el comportamiento existente de la galería: la última incorporada será la de presentación, y las anteriores permanecen guardadas. No crea ni sustituye una selección documental EXACT, una asociación R4, una certificación o una identidad institucional por sí sola.

Ficha/decisión y archivos tienen confirmaciones separadas, como en la captura principal de Pandillas. Si falla un archivo, se informa su nombre y se muestra una sección de fotografías pendientes dentro del mismo módulo. El reintento envía solo los archivos sin confirmación; no vuelve a incorporar al integrante. Una respuesta HTTP 200 sin recibo válido de la galería tampoco se toma como éxito. Las repeticiones inciertas usan la deduplicación por integrante, categoría y contenido del servidor. No se permite iniciar otra incorporación mientras exista esa cola pendiente.

Los archivos pendientes permanecen en la memoria de la pantalla, incluso al volver a la captura sin desmontarla. Debe terminarse o reintentarse esa cola antes de recargar o cerrar la página. Una recarga puede requerir volver a seleccionar los archivos no confirmados; los originales del mensaje, los archivos locales de origen y las cargas ya guardadas no se eliminan. Desde el filtro Incorporado puede abrirse la galería completa del integrante y agregar archivos posteriores en esa misma pantalla.

## Bandeja y filtros

Después de una respuesta confirmada de Incorporar, Descartar o Dejar pendiente, se retira la ventana activa y el hallazgo de la lista que se estaba procesando. Se conserva el registro, la fuente y la auditoría; solo cambia su estado. Para consultarlo de nuevo se utiliza su filtro correspondiente. Una exclusión local y una generación de consulta impiden que una actualización automática anterior a la decisión lo vuelva a insertar. Cambiar de filtro cierra el detalle anterior y consulta el nuevo estado.

## Barra de avance

La barra delgada expresa **hallazgos con decisión guardada / total de hallazgos de toda la bandeja**. Se muestran también Por revisar, Pendiente de confirmar, Descartado e Incorporado. Dejar pendiente cuenta como decisión y sigue apareciendo como pendiente de confirmación; no se presenta como incorporación ni corroboración del reporte. Las cargas de fotos pendientes se señalan por separado.

El denominador incluye las páginas no visibles y no cambia al filtrar. Se obtienen cuatro agregados por estado en una transacción de solo lectura, con la misma instantánea. No se recorren todos los documentos en el navegador ni se añaden índices compuestos. La consulta conserva sesión, autorización de catálogo, caché privada y revalidación de acceso. Si no hay una medición disponible, la barra permanece indeterminada, sin inventar un cero confirmado.

## Verificación

* 6 suites y 115 pruebas aprobadas, sin pruebas omitidas. Incluyen transacciones reales en un emulador Firestore aislado en `127.0.0.1:8795`, separado de producción; ficha compartida y roles; filtros; contador que supera los 25 registros; destino estable y rechazo de identidades ambiguas; sesión, origen, límites de archivos, reintentos y recibos incompletos.
* Prueba de Chrome con servicios simulados: captura de Pandillas sin guardar conservada; misma pantalla; imágenes del mensaje y ambos perfiles locales; fallo del perfil derecho y reintento de ese archivo únicamente; una sola incorporación; filtros de los tres estados; rechazo de una respuesta de consulta atrasada. La galería compartida se verifica además con sus pruebas de servicio existentes.
* Lectura administrativa de producción el 27 de diciembre a las 02:46 UTC, sin escrituras: 354 hallazgos, 313 con decisión, 41 por revisar; 65 pendientes de confirmar, 241 descartados y 7 incorporados. Los agregados de la misma instantánea funcionaron. No se incorporaron personas ni se tomaron decisiones reales durante las pruebas.

Evidencia técnica local: `C:/Dev/PANDILLAS-HALLAZGOS-AUDIT-20261226/`, con resultados de Jest, navegador, tipos, agregados productivos y publicación. No se migran datos ni se habilita `INCIDENCE_RELEASE_MIGRATIONS`.
