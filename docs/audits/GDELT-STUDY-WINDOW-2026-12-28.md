# GDELT: periodo histórico, gasto y reutilización del acervo

## Hallazgo

La versión anterior consultaba una única partición reciente y la declaraba parcial. Eso comprobaba disponibilidad, pero no podía verificar el periodo histórico del estudio. El archivo temporal 2026 tampoco cubre 2024. La nueva ruta usa el histórico oficial y mantiene las rutas recientes como diagnósticos diferentes.

## Expediente real y verificación sin cargos

Se leyó el expediente `5b9c5188-8397-4a96-a834-f2e1813943a7`, Guadalupe Peralta. Su encargo confirmado `tasking-v1` estaba `CURRENT`: del 2024-01-01 al 2026-12-01, ambos días incluidos, en `America/Mexico_City`. Son **1066 días locales**; la consulta SQL va desde `2024-01-01T06:00:00.000Z` hasta `2026-12-02T06:00:00.000Z`, con fin exclusivo.

Las tres solicitudes oficiales de estimación gratuita respondieron HTTP 200: diccionario NGrams, consulta de metadatos GKG y validación de consulta NGrams con variantes de ejemplo. Estas variantes sólo se emplearon para validar/estimar SQL, no se declaran como vocabulario histórico recuperado.

Evidencia local: `C:/Dev/GDELT-WINDOW-20261228/real-case-free-verification.json`. Fecha UTC: 2026-12-28T01:55:31.131Z. Trabajos de pago enviados: **0**. Bytes facturados: **0**. La huella del documento raíz antes y después fue idéntica. No se escribieron datos en el expediente ni decisiones humanas.

La cuenta de servicio local de ingestión de Drive carece de `bigquery.jobs.create`; se usó la identidad operadora ya autorizada exclusivamente para estimaciones gratuitas. No se otorgaron roles, no se modificaron identidades y no se exportaron credenciales. No se observó un bloqueo de facturación en estas comprobaciones; un éxito de estimación gratuita no demuestra que una consulta de pago esté habilitada.

## Autorización posterior y control mensual

Después de las estimaciones gratuitas, el usuario autorizó pagos con un máximo de **US$10 por mes**. La facturación de `perfil-remoto` ya estaba habilitada. Se configuró una política financiera global con reserva previa, conciliación de bytes y saldo compartido entre analistas y expedientes. La prueba histórica inicial de GKG y NGrams terminó un primer bloque sin modificar el expediente y sin marcar los restantes como consultados. Se incorporó al saldo el diagnóstico anterior: el costo comprometido, calculado con margen a US$7.50/TiB, era US$0.023998 al terminar esas pruebas.

La protección mensual es del adaptador de la aplicación; la cuota diaria del proveedor es complementaria y aproximada. Google no ofrece spend caps de Cloud Billing para BigQuery entre los servicios elegibles consultados en esta fecha. La cuenta factura en MXN; por ello no se presenta un presupuesto de alertas en USD como si se hubiera creado un corte exacto del servicio. El control propio registra USD, limita cada trabajo y no asume créditos gratuitos disponibles.

Evidencias locales: `monthly-policy-verification.json`, `bigquery-monthly-guard.json`, `billing-pilot.json`, `real-segment-verification.json` y `real-gkg-full-window-verification.json`, en `C:/Dev/GDELT-WINDOW-20261228/`. Cada archivo declara si la comprobación abarca una muestra o el periodo completo; no se mezclan sus alcances.

## Verificación y publicación pendientes

La verificación productiva de identidad usa variables sensibles que Vercel no permite descargar; no se sustituyen por los placeholders `[SENSITIVE]`, no se adivina la cuenta y no se conceden roles a una identidad inferida. La comprobación real del conector usa la identidad operadora autorizada, con el mismo control financiero. La activación en Vercel y la publicación requieren sus verificaciones de ejecución correspondientes.

NGrams conserva su recorrido completo como objetivo y puede pausarse al agotar el saldo. Una cuota o un presupuesto agotado no se convierten en resultados vacíos ni en ausencia de hechos. No se publica una afirmación de cobertura completa de NGrams mientras queden bloques pendientes.

Las pruebas automatizadas cubren límites locales/DST, periodo completo, SQL parametrizado, conservación de semántica, idempotencia, paginación, presupuesto, cuarentena, permisos revocados, concurrencia y no alteración de la captura. Sus resultados finales se documentan en la evidencia de la sesión; no se sustituyen con una afirmación de recuperación real de noticias.

## Verificación completa GKG y corrección del costo por consulta

GKG terminó la consulta de todo el periodo confirmado con el trabajo `perfilador_gdelt_004f455817d9a5134db6a6c706ca5d48c6a63f847943aacbf7a05f5f548f2506`: 453,587,763,200 bytes facturados y cero coincidencias para la consulta específica del estudio. Su valor de referencia, antes de franquicias, es US$2.578348; no es el importe de una factura. Cero coincidencias en metadatos no acredita ausencia de noticias o hechos. NGrams no terminó toda la ventana; no se atribuye al nuevo protocolo una muestra antigua de semántica diferente.

Al cuestionar el usuario el costo de repetir cada búsqueda se detuvieron las nuevas consultas de pago. Se incorporó el trabajo GKG ya terminado al acervo permanente verificando su estado DONE, SQL y bytes mediante **un GET gratuito**. Luego se ejecutaron dos consultas locales y una actualización explícita sobre el mismo periodo y alcance: las tres devolvieron cobertura GKG ya adquirida y no llamaron al proveedor ni al ejecutor de pago. `sourceFetchedAt` permaneció en `2026-12-28T02:45:59.078Z`; cada lectura tuvo su propio `cacheReadAt`. La huella del documento principal permaneció `2f65e22fc0c632d9db999f6b474917e1f159816cf288f028f77ffd8fe60d1c0b`.

Evidencia: `C:/Dev/GDELT-WINDOW-20261228/real-cache-reuse-verification.json`. Nuevas consultas de pago durante esta verificación: **0**. El total mensual comprometido con margen conservador de las pruebas previas permanecía US$3.118016, por debajo de US$10. El límite aplica al adaptador GDELT de la aplicación, no a trabajos ajenos ejecutados directamente en Google Cloud ni a servicios distintos.

El nuevo modo predeterminado es local. La actualización explícita calcula sólo periodos o alcances no cubiertos, conserva búsquedas vacías y no cambia la fecha original de adquisición por la de lectura. Cambiar el objetivo reutiliza los datos que prueben cobertura suficiente y declara cualquier información faltante. Los informes mantienen las reglas de revisión humana y de no exhaustividad.

## Pruebas finales del ajuste de reutilización

La ejecución amplia incluyó 53 suites: 947 pruebas aprobadas, una omitida y un timeout en una prueba antigua de admisión DOCX. Se repitieron esa suite y las cinco suites del nuevo conector con un límite de 30 segundos por caso, sin cambiar las aserciones ni los archivos antiguos: 131/131 aprobadas. Al combinar los resultados más recientes por suite quedaron **951 aprobadas, una omitida y cero fallidas**. Una comprobación adicional del cierre del navegador aprobó 10/10 casos y añadió la protección del archivado ya financiado con permisos vigentes, sin continuar el análisis cancelado. El detalle permanece en `verification-summary.json`; no se presenta como una única ejecución limpia.

Los casos comprueban consulta local sin construir cliente externo, reutilización de resultados vacíos, refiltrado de metadatos, intervalos faltantes, normalización semántica, cobertura de alternativas, rechazo de ampliaciones injustificadas, integridad de páginas, recuperación de trabajos financiados exclusivamente mediante GET, autorización del receptor, repetición de análisis sin nuevas llamadas de IA y reserva mensual compartida/concurrente. Una repetición reconoce los formatos equivalentes de timestamps que devuelve BigQuery para el mismo trabajo.

El build valida la identidad productiva y el presupuesto mediante una estimación gratuita sintética, sin información del expediente y sin ejecutar consultas de pago. El proyecto BigQuery se fija mediante `GDELT_BQ_PROJECT_ID`, separado de la configuración compartida de IA. La habilitación productiva sólo se considera verificada cuando ese control pasa en el entorno real; un fallo conserva la versión productiva anterior.
