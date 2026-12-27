# Auditoría de barridos, contraste y productos de geointeligencia

Fecha: 27 de diciembre de 2026. Alcance: SCINCE, DENUE, OSINT e incidencia; ciclo documental canónico, productos PDF/Word y respaldo técnico. Se conserva la información y no se crean decisiones humanas en expedientes reales.

## Hallazgos corregidos

1. **Capa admitida ignorada.** El juicio canónico podía superar el contrato limpio utilizando solo campo aunque hubiera otras capas admitidas. Ahora se exige cobertura de las capas admitidas y una premisa de contraste entre capas. Los límites y contradicciones son resultados válidos; no se fuerza corroboración.
2. **Cifra prestada de otra fuente.** La comprobación numérica reunía todas las cifras en un único conjunto. Un valor censal podía presentarse como un conteo DENUE. Premisas, rivales y supuestos ahora se comprueban contra sus propias referencias; el dictamen contra el respaldo de las referencias utilizadas en sus premisas. La comprobación no sustituye la valoración semántica y humana.
3. **Revisión acotada interrumpida.** Un primer borrador con un lente sin premisas suficientes se descartaba antes de la segunda revisión. La frontera privada ahora valida estructura, enumeraciones, capacidad y seguridad; la segunda pasada y la admisión final conservan todas las exigencias analíticas. No aumenta el presupuesto de solicitudes ni se guarda un borrador inválido.
4. **Diagnóstico de campo envuelto como error de proveedor.** Los rechazos precisos del análisis tras una respuesta HTTP 200 se conservan al atravesar el transporte. Los errores reales de red, autorización o facturación mantienen su identidad.
5. **Respaldo técnico incompleto.** La vista compacta SCINCE ya no imprimía los indicadores crudos, pero el ZIP no retenía expresamente todo el contexto nativo utilizado. Ahora conserva SCINCE, DENUE, incidencia, OSINT e inventario documental completos. No se agranda el anexo impreso con tablas crudas.
6. **Desbordamiento de portada.** La incorporación con el área canónica vigente reveló que el mapa grande podía dejar fuera la metodología y bloquear el PDF de líneas y polígonos. La portada reserva espacio para la tabla completa y sus límites, conservando el bloqueo ante un desbordamiento real.
7. **Falso positivo de salud.** Geocoding podía informar disponibilidad basándose solo en HTTP 200. Ahora comprueba el estado interno de Google y la forma de los resultados, con diagnóstico acotado sin claves ni mensajes privados.

## Los 41 fallos y las comprobaciones adicionales

La línea base ampliada arrojó 41 pruebas fallidas y una suite que no podía cargar `server-only`. No eran 41 incidencias productivas distintas. Se corrigieron expectativas obsoletas y fixtures para reflejar contratos vigentes, y se repararon las omisiones productivas descritas arriba:

- SCINCE: configuración canónica, firma vigente del resolver, transporte compacto, almacenamiento comprimido, incorporación humana, lectura posterior y respaldo íntegro. La contención se verifica con GEOS/PROJ reales en memoria; no se hace pasar SQL simulado por una consulta PostGIS desplegada.
- OSINT: las pruebas aisladas ya no esperan el espaciado real de GDELT durante cada caso. Una prueba separada comprueba el intervalo y `Retry-After` con reloj inyectado. No se elimina la espera en producción.
- X y Telegram: fixtures con identificadores, fechas y tipos de chat válidos; no se relajan normalizadores ni se admiten chats privados.
- DENUE: respuestas nativas mediante `Response`, sin sustituir fallos por resultados vacíos.
- Convergencia: aprobar coincidencias individuales no acredita aceptación humana de todo el producto.
- Cableado: las pruebas antiguas de Pandillas aportan el ámbito territorial requerido y aíslan proveedores ajenos al comportamiento comprobado.

El consolidado de resultados se conserva en `C:/Dev/GEOINT-FINAL-AUDIT-20261227/verification-summary.json`; incluye los resultados más recientes por suite, no la suma repetida de todas las ejecuciones.

Resultado: **42 suites, 842 pruebas aprobadas, cero fallos**. Una integración PostGIS local queda omitida por falta de conexión productiva local; se identifica expresamente y no se presenta como aprobada. El sondeo SCINCE ejecutado por el servidor de producción se registra por separado. TypeScript finaliza sin errores.

## Comprobación de fuentes y límites de la evidencia

| Fuente | Evidencia obtenida | Límite que debe conservar el producto |
|---|---|---|
| SCINCE | Consulta ejecutada por producción: 21 unidades en el ámbito público de diagnóstico. Expediente real: snapshot compacto con 184 unidades y 181 observaciones. | Censo 2020; unidades fuente completas, partes exteriores y faltantes explícitos. No es población actual ni estimación de habitantes de cada intersección. |
| DENUE | Consulta nativa ejecutada por producción sin error. Contexto guardado del expediente: 835 establecimientos y radio canónico de 615 m. | Actividad económica registrada; no afluencia, licencias, vigilancia efectiva ni causalidad delictiva. |
| Incidencia | Contrato real del expediente: 1,183 registros agregados, archivo 2016-01-14 a 2026-06-20, consulta guardada de 2026-12-03. Pruebas del adaptador espacial y orquestación. | No se acreditó una nueva consulta productiva de incidencia en esta auditoría. El periodo conservado no demuestra cobertura hasta hoy ni hechos en puntos individuales. |
| OSINT | Producción: RSS parcial con tres artículos; GDELT Context con cinco resultados; otros conectores con estados explícitos. | GDELT Doc respondió 429 y Geo 404; algunos RSS 403/429. X/Telegram deshabilitados y Reddit sin OAuth. El expediente de prueba no tiene un CIFA vigente guardado; no se inventa uno a partir del diagnóstico público. |

Google AI Studio respondió HTTP 200 a la comprobación de créditos. Google Places presentó `AUTH_ERROR`; el diagnóstico disponible no permite atribuirlo a facturación. No se eluden restricciones de acceso ni se da por corregida una configuración externa sin evidencia.

La exportación de variables de Vercel devuelve valores sensibles enmascarados. Los intentos locales de consulta con esas variables **no constituyen una prueba del estado productivo**. Las consultas efectivamente ejecutadas por los endpoints de producción se registran por separado en `live-health.json`.

## Documentos Fundamentales y siete fases

Se verificaron las huellas de los ocho documentos del manifiesto fundamental. La correspondencia institucional de siete fases conserva las funciones doctrinales de evaluación y cotejo; no se afirma que todos los libros utilicen idénticos nombres o idéntico número de fases.

| Fase institucional | Control comprobado |
|---|---|
| Planeación | Objetivo y encargo confirmados, ámbito, periodo, destinatario y plan de fuentes vinculados. |
| Recopilación | Referencias nativas, cobertura, evaluación 4×4, manejo y exclusiones; la ausencia de fuente es una brecha. |
| Análisis | Cifras por referencia, contraste de capas y lentes con premisas elegibles; no inventar independencia. |
| Explotación | Hecho/premisa, inferencia y límite; hipótesis rivales, supuesto sensible y refutación; probabilidad separada de confianza. |
| Producto | Ejecutivo operativo de 8–12 páginas, doctrina invisible sin citas académicas; anexo separado, fotografías y gráficas con trazabilidad y datos completos. |
| Difusión | Versión, clasificación, destinatario, manejo, certificación/emisión, integridad, ticket breve, registro de descarga y revocación. |
| Retroalimentación | Evaluación vinculada a una entrega real, acciones y brechas, evidencia de cumplimiento y nuevo ciclo sin sobreescribir el anterior. |

Las pruebas verifican que no se inventen una difusión, un impacto o una aceptación. En el expediente real no hay un ciclo canónico aceptado ni registros de entrega/retroalimentación; una prueba privada de generación no completa esos actos institucionales. El analista y el supervisor deben realizar las decisiones correspondientes.

## Verificación documental y conservación

La prueba utiliza las fuentes congeladas del expediente real AO-241126-01-Per, contrasta su geometría normalizada con la lectura actual e incorpora el inventario documental actual de ocho imágenes. La última respuesta real del modelo, sin reescritura manual, supera los controles finales: tres cruces analíticos, dos rivales y tres acciones. La revalidación no consume solicitudes adicionales y sigue marcada **pendiente de revisión humana**.

La prueba de renderizado usa una vía privada explícita de QA para esa propuesta pendiente; no es una generación institucional admitida, certificada, emitida o publicada. Los controles productivos de aceptación no se omiten. Los artefactos, conteos de páginas, cobertura visual, respaldo y revisión de exportación se conservan en `C:/Dev/GEOINT-FINAL-AUDIT-20261227/real-case-complete/`.

Resultado físico: ejecutivo de **8 páginas** y anexo de **17**, tanto en PDF como en Microsoft Word 16.0. Se verificaron ocho imágenes con sus contextos completos, quince gráficas y un ZIP de 11,834,108 bytes que conserva, entre otros insumos, las 184 unidades SCINCE y los 835 establecimientos DENUE. Se revisaron visualmente las 50 páginas de las cuatro representaciones. La comprobación de exportación no encontró exposición de los cuatro valores de credenciales de descarga presentes en las fuentes de prueba.

La ausencia de desbordamiento y la conservación de imágenes no certifican por sí solas la calidad de cada juicio. Las descripciones del analista sobre movilidad o iluminación siguen requiriendo distinguir declaración, observación y medición; el producto de QA permanece pendiente. No se declara comprobada la actualidad de un aforo o de condiciones nocturnas mediante una fotografía estática.

No se modifican el colector WA, el cliente WA-5 protegido, su prueba, el script de preparación de minería ni el baseline protegido. No se incluyen archivos de entorno, credenciales, originales del expediente o libros fundamentales en el commit ni en el despliegue. Las migraciones de incidencia permanecen desactivadas por defecto.
