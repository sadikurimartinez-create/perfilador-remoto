# Cobertura íntegra de fotografías y anexos

Fecha: 26 de diciembre de 2026, America/Mexico_City. Ajuste solicitado por el responsable del proyecto. No constituye ratificación de ADR propuestos ni aceptación de un informe concreto.

## Contrato editorial y documental

El ejecutivo A conserva sus 8–12 páginas, su dictamen desde la primera página y una selección de soportes pertinentes. El anexo B de la misma edición contiene **todas las capturas conservadas**, con contextualización íntegra visible en PDF y Word, sin un máximo editorial de cuatro o seis fotografías. La extensión de B depende del volumen documental; no se rellena ni se reduce tipografía para alcanzar una cantidad de páginas.

El inventario se reconstruye en el servidor desde las fuentes persistidas y autorizadas: fotografías rectoras de punto, corredor o polígono; fotografías independientes; imágenes cargadas como documentos; y soportes del seguimiento. También se conservan las capturas históricas sustituidas, identificadas expresamente. Una baja o eliminación pendiente se respeta y no se revierte. El inventario declarado por un cliente o guardado como atributo auxiliar nunca acredita completitud.

Cada fotografía conserva su identidad, contexto completo, fecha de captura cuando consta, fecha de registro, segundos y zona America/Mexico_City cuando existe hora, función geográfica, ubicación disponible, estado de revisión y límites. Una captura histórica no representa la geografía vigente. Dos registros con los mismos píxeles pueden contener contextos distintos y no se eliminan por compartir una imagen; el espejo del mismo registro sí se concilia.

La galería documental no sustituye la curación. Un elemento pendiente, descartado para uso analítico o histórico puede conservarse bajo custodia documental sin convertirse en premisa, observación corroborada, relación espacial actual ni conclusión de IA. A conserva únicamente la selección analítica admitida.

## Archivos originales y custodia

Los documentos adjuntos y soportes del seguimiento se incorporan como originales inertes en `originales/` dentro de Datos completos ZIP, con índice de nombre original, MIME, tamaño y SHA-256 verificado. Se usa extensión de transporte `.bin`; el índice identifica su formato original. No se ejecutan ni se interpretan macros. El contexto de un adjunto no fotográfico se imprime en B; su documento original se consulta desde ese respaldo, sin confundirlo con una página del informe redactada por IA.

Los bytes del ZIP descargable, del integrado en Word y del adjunto Datos-completos.zip del PDF son idénticos. A no adjunta B ni sus originales. El paquete documental completo eleva la custodia técnica a manejo condicionado 5; no relaja restricciones ni cambia el manejo del ejecutivo. Se mantienen los controles de acceso, revisión humana, certificación, difusión expresa, autorización del código 5 y auditoría existentes.

Los originales fotográficos de campo permanecen en su almacenamiento de origen. PDF y Word utilizan derivados de impresión; no sustituyen ni modifican los originales. Los originales de documentos y del seguimiento incluidos en el ZIP se verifican contra su hash cuando consta y contra la generación concreta del objeto almacenado.

## Integridad y capacidad

Toda captura del inventario necesita un recurso visual materializado y todo adjunto necesita su original recuperable. Si falta, se bloquea la generación y se identifica el registro; no se entrega un informe parcial como completo. Las lecturas se limitan al almacenamiento y proyecto autorizados. Se mantienen límites de memoria y tamaño, que producen un rechazo completo, nunca un recorte silencioso del inventario.

La IA puede examinar más de seis imágenes seleccionadas y evaluadas, incluidas las cargadas como documentos. Se conserva un presupuesto explícito de 12 MiB de derivados visuales por solicitud, además de la validación y el máximo de dos solicitudes del circuito existente. Si no cabe la selección, se informa antes de llamar al modelo; no se declara analizada una imagen que no se envió. La galería completa de B es independiente de esa selección.

Este contrato concilia ADR-PERF-00 §§3–5, ADR-PERF-02, ADR-PERF-03 §3.4, ADR-PERF-05 §§2–3 y ADR-PERF-06 con la adenda de consulta compacta. No modifica decisiones humanas ni migra información existente. Los paquetes históricos conservan sus bytes; la cobertura nueva se obtiene mediante una nueva generación.
