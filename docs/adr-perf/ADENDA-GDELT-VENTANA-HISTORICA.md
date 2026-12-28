# Adenda de aplicación: ventana histórica GDELT

Fecha: 2026-12-28. Complementa ADR-PERF-08 y la adenda de contraste y respaldo; no modifica la doctrina, las decisiones humanas ni el protocolo WA-5.

## Periodo y alcance

Los nuevos barridos CIFA heredan para GDELT el periodo de observación de la versión **vigente y confirmada** del encargo de inteligencia. Cada fecha local se convierte por separado usando la zona confirmada. El inicio es inclusivo y el límite final es la medianoche local siguiente al último día, exclusiva. Se conserva la referencia, versión y huella del encargo; una modificación del periodo invalida el barrido anterior sin eliminarlo.

La vía temporal Web Legacy 2026 y la última partición GKG permanecen como diagnósticos explícitamente parciales. No sustituyen el periodo histórico solicitado. Los nuevos barridos usan las tablas oficiales `gdelt-bq.gdeltv2.webngrams` y `gdelt-bq.gdeltv2.gkg_partitioned`. La primera contiene Web NGrams 3.0 desde 2020; una ventana anterior o todavía futura se detiene como brecha, sin recortarla silenciosamente.

El recorrido mantiene **todo** el intervalo solicitado. GKG intenta consultar el periodo entero cuando cabe en los límites por trabajo y en el saldo mensual; si no cabe, se divide antes de generar cargos. NGrams recorre bloques diarios UTC, respetando las horas exactas de los límites del estudio en el primer y último bloque. Sólo se acredita el periodo completo cuando terminan todos los bloques y se reciben todas sus páginas. Hasta entonces se conserva el intervalo completo como pendiente; ni una primera página, ni cero resultados, ni un bloqueo de acceso/budget significan cobertura completa. Incluso al terminar, el inventario de noticias sigue siendo parcial: GDELT no acredita exhaustividad de todos los medios o hechos.

## Semántica y trazabilidad

- NGrams 3.0 obtiene del propio archivo las variantes originales de una semilla por frase de la consulta y del ancla geográfica. Busca los términos en contextos nativos y aplica la consulta booleana a sus coincidencias por documento y tiempo; las coincidencias se reúnen por URL y tiempo nativo, sin concatenar textos para inventar frases o reconstruir artículos. Esta consulta de contextos **no equivale a texto completo**.
- GKG busca campos de metadatos por separado. Sus coordenadas representan menciones y centroides del nomenclátor, nunca puntos verificados del evento. No se convierte en una recuperación de GEO API.
- La fecha nativa es del índice; `publishedAt` permanece sin verificar. Las fechas de adquisición, índice y evento conservan papeles distintos. No se asigna la hora actual como publicación desconocida.
- Cada página conserva registros, referencias, huella de respuesta, consulta, tabla, trabajo, periodo y cursor. Los registros inválidos se conservan en cuarentena y no son evidencia admitida. Las menciones inválidas permanecen en sus metadatos nativos.
- Los resultados siguen pendientes de revisión humana. No se fabrican ponderaciones 4×4, admisión, contraste, clasificación, difusión o retroalimentación. El cuerpo operativo conserva la Doctrina Invisible y las reglas editoriales existentes.

## Continuidad y gasto

Se separan adquisición y análisis. El modo predeterminado `LOCAL_ONLY` lee el acervo persistente del expediente: **no construye un cliente BigQuery ni inicia trabajos**. Si falta cobertura, se registra la brecha y se permite analizar los antecedentes disponibles; no se bloquea todo el análisis esperando miles de particiones.

«Actualizar acervo GDELT» es la única acción interactiva que permite `UPDATE_MISSING`. Se calcula la unión de los intervalos faltantes y se reutiliza el trabajo ya iniciado. Las consultas complementarias compatibles se agrupan con OR para no escanear el mismo periodo por cada formulación de la IA. Una consulta demasiado grande se procesa por su alcance individual sin un bucle de adquisición.

El acervo usa identidad semántica normalizada de consulta, ubicación, protocolo y periodo, independiente del ID del barrido analítico. Se conservan consultas sin coincidencias. Se pueden reutilizar consultas más amplias o combinar alternativas solamente cuando se prueba su cobertura; un cambio de objetivo no presume que el acervo contenga información que nunca se buscó. GKG permite refiltrar sus metadatos completos guardados; NGrams requiere términos capturados suficientes. La comprobación no rellena huecos entre mínimos y máximos.

Las páginas originales y la cuarentena se guardan por separado con huellas verificables. La proyección analítica recibe referencias y hechos pertinentes, sin copiar repetidamente el índice nativo completo. Los duplicados se conservan en el respaldo y no se cuentan como corroboración independiente. `sourceFetchedAt` conserva la adquisición original; `cacheReadAt` indica solamente cuándo se leyó. Un resultado analítico ya terminado con el mismo contexto, alcance, periodo y versión del acervo se devuelve sin repetir planificación, adquisición o análisis de IA.

Las adquisiciones conservan su cursor fuera del barrido analítico y aplican comparación transaccional para soportar varios analistas. Cambiar el objetivo no borra los hechos públicos ya adquiridos. Un receptor protegido por `CRON_SECRET` recupera únicamente resultados de trabajos previamente financiados: su cliente prohíbe cualquier POST. Este receptor no inicia nuevas consultas, no reanuda nuevas particiones por sí mismo ni ejecuta IA. El acceso institucional y el estado vigente del expediente siguen comprobándose en el flujo interactivo.

La ejecución de pago queda **desactivada por defecto** hasta configurar `GDELT_HISTORY_MAX_BYTES_PER_QUERY` y la política financiera global autorizada. El usuario autorizó posteriormente un máximo compartido de **US$10 por mes**. El servidor reserva el costo máximo de cada trabajo en una transacción común para todos los expedientes y analistas; no es un límite por barrido. La reserva precede al POST de pago y BigQuery recibe `maximumBytesBilled`. El presupuesto no se puede elevar desde el navegador.

El control trabaja en microdólares enteros, sin deducir la franquicia gratuita compartida. La tarifa US verificada es US$6.25/TiB; se reserva a US$7.50/TiB para dejar margen. Al completar el trabajo se concilia con sus bytes facturados. Una respuesta de red incierta conserva la reserva; una repetición del mismo trabajo no duplica el cargo. Los trabajos que pueden cruzar el mes reservan capacidad en ambos periodos, liberando el siguiente cuando se acredita terminación en el mismo mes. Un rechazo confirmado sin creación de trabajo libera su reserva.

El mes financiero sigue `America/Los_Angeles`, distinto de la zona del estudio. El gasto conocido anterior a la activación se incorpora al saldo inicial. Un saldo agotado pausa el recorrido hasta el siguiente mes; una cuota diaria agotada lo pausa hasta su reinicio, con cursor y fecha visibles. El presupuesto aplica a las consultas de estos conectores mediante el adaptador controlado en el proyecto aprobado `perfil-remoto`, región US: SQL de lectura de las dos tablas públicas autorizadas, sin ML, exportaciones ni aprovisionamiento de recursos.

La cuota de uso de BigQuery a nivel proyecto es una barrera adicional. Google la describe como aproximada: **no sustituye** la reserva mensual y el máximo de bytes por trabajo. Los presupuestos de avisos tampoco constituyen por sí solos un corte exacto de gasto. El límite de la aplicación se aplica aunque haya consultas concurrentes de varios analistas.

Esta entrega no amplía permisos IAM ni reutiliza credenciales de Firebase para BigQuery. Se requiere una identidad de Google Cloud con acceso a los conjuntos públicos y autorización para crear trabajos en el proyecto de facturación. Un 403 de permisos no se presenta como adeudo ni se convierte en una búsqueda sin datos.

## Estado de validación

Inicialmente el usuario eligió preparar sin consultas de pago y después autorizó BigQuery con el tope mensual de US$10. Se verificaron estimaciones gratuitas y una prueba real acotada de ambos conectores sobre el expediente, con el presupuesto global activo. Cada bloque probado conservó explícitamente los rangos ya consultados y pendientes y la huella del documento principal permaneció idéntica. La evidencia distingue pruebas parciales, consulta completa GKG y barrido NGrams pendiente; no presenta la preparación ni una muestra como recuperación histórica completa. El estado de publicación y los resultados finales figuran en la auditoría de esta entrega.

Referencias técnicas de implementación (respaldo, no citas académicas en el informe operativo):

- [Búsqueda histórica oficial 2020–presente](https://blog.gdeltproject.org/historical-2020-present-custom-search-thematic-scanning-using-web-ngrams-3-0/).
- [Formato Web NGrams 3.0](https://blog.gdeltproject.org/announcing-the-new-web-news-ngrams-3-0-dataset/).
- [Tablas particionadas oficiales](https://blog.gdeltproject.org/announcing-partitioned-gdelt-bigquery-tables/).

- [Cuotas personalizadas y sus límites de precisión](https://docs.cloud.google.com/bigquery/docs/custom-quotas).
