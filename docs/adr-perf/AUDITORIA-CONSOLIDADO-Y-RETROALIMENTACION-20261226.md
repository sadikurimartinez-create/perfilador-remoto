# Cierre técnico del consolidado y la retroalimentación

Fecha de corte de la verificación: 27 de diciembre de 2026, UTC (26 de diciembre en Ciudad de México).

Esta entrega implementa el pendiente de los ADR-PERF-06 y 07 y complementa la [adenda de cierre del ciclo](ADENDA-CIERRE-CICLO-CONTROLADO.md). No cambia su estado de ratificación institucional. No altera la Doctrina Invisible, los siete pasos institucionales del ciclo, el límite de 8–12 páginas de A ni la cobertura documental íntegra de B. El consolidado es una proyección de gestión del ciclo, no otro informe analítico ni una llamada adicional de IA.

## Defectos corregidos

El tablero anterior devolvía una página de hasta 25 expedientes y sus indicadores individuales. No constituía un consolidado global. La nueva consulta recorre todas las páginas del alcance autorizado y calcula el corte completo; la paginación de 20 filas en pantalla es únicamente de presentación. Se ofrecen meses, trimestres y fechas personalizadas en `America/Mexico_City`, con sus límites civiles exactos, incluido el horario de verano histórico. El corte abierto declara su instante de observación.

El denominador de accionabilidad son los ciclos evaluados en el periodo, identificados por expediente y ciclo. Se usa su última ficha verificada registrada en el periodo, sin promediar porcentajes de expedientes. El cierre de brechas muestra brechas cerradas y evaluadas; claridad conserva suma y número de respuestas. Se separan autorizaciones, liberaciones de enlace, ciclos liberados, pendientes de retroalimentación, fichas históricas no verificables y ausencia de evaluación. Los cortes de impacto comparables se deduplican por expediente, ciclo y horizonte de 15/30/60 días, conservando los tres aunque existan fichas posteriores. Ningún cambio descriptivo se presenta como causalidad.

La autorización de una entrega no demuestra su difusión. Antes de guardar retroalimentación, el servidor exige una liberación registrada de esa entrega, paquete, modalidad y ciclo, realizada durante la vigencia de su autorización. Añade a la nueva ficha el ID, instante y huella del registro que la sustenta; el cliente no puede escribir esos campos. El plazo de maduración del impacto comienza en esa liberación, no en la autorización anterior. El vencimiento posterior del enlace de descarga no impide un seguimiento legítimo. La revocación conserva sus controles existentes. Emitir un enlace tampoco acredita recepción ni lectura del destinatario.

El panel indica qué entregas pueden evaluarse. Después de descargar una entrega se utiliza **Actualizar consulta** para refrescar su liberación; esa consulta conserva la captura de retroalimentación del mismo ciclo. El consolidado permanece dentro del panel y no escribe en la captura del expediente.

## Acceso y conservación

El corte requiere sesión ADMIN o SUPER_ADMIN y permiso READ por expediente. Se vuelve a comprobar cada permiso y la identidad supervisora antes de entregar el resultado; una revocación concurrente invalida todo el corte. Las respuestas son privadas y no se almacenan en caché. Las lecciones de manejo 5 permanecen en su expediente: el consolidado informa su cantidad y no difunde su texto.

La consulta limita el trabajo a 2.000 proyectos inspeccionados, 2.000 registros por colección/expediente y 20.000 registros totales. Si excede la capacidad, devuelve un error de campo y ningún indicador parcial. No elimina ni reescribe registros. Los antecedentes sin liberación verificable permanecen guardados y señalados fuera de las tasas verificadas. No hay migración ni reconstrucción ficticia de antecedentes; `INCIDENCE_RELEASE_MIGRATIONS` permanece en 0.

## Pruebas y evidencia

Las 18 pruebas antiguas pertenecían a dos suites (99 pruebas en total). Se actualizaron las expectativas de transporte y presentación y se sustituyeron comprobaciones de ubicación literal de código por pruebas de comportamiento de botones PDF/Word, rechazo seguro, linaje, vinculación exacta del ciclo y admisión SCINCE. La generación de modelos y los contenidos SCINCE admitidos siguen comprobándose, sin desactivar las guardias de producción. Jest transforma JSX solo para poder probar componentes reales; la configuración de producción no cambia.

La batería completa pasó **36/36 suites y 589/589 pruebas**, sin omisiones. Incluye corte de 31 expedientes a través de varias páginas, tasas ponderadas por denominador, conservación de historial, prohibición de acceso, revocación concurrente, capacidad, calendarios, separación autorización/liberación, rechazo de vínculos falsos, secuencia difusión–retroalimentación–nuevo ciclo, maduración del impacto, custodia y conservación de la captura original. Los contratos de clasificación sellan 89 fuentes exactas.

Evidencia local: `C:/Dev/PERFILADOR-CONSOLIDADO-AUDIT-20261226/full-checks.json`, `typecheck.log`, `live-cycle-proof.json` y `google-credit-check.json`. El chequeo mínimo de Google AI Studio respondió HTTP 200 el 27 de diciembre a las 02:10 UTC. No envió fuentes del expediente.

La lectura administrativa del expediente real `5b9c5188-8397-4a96-a834-f2e1813943a7` encontró cero versiones persistidas del nuevo ciclo, cero entregas, cero liberaciones y cero fichas de evaluación. Esa ausencia se conserva: no se simularon aceptación, certificación, emisión, recepción, retroalimentación ni impacto para hacer pasar una auditoría. El recorrido funcional completo se verificó con datos explícitos de prueba. La revisión física de las fotografías y gráficas de PDF/Word del expediente de referencia está documentada en la [auditoría de cobertura](AUDITORIA-COBERTURA-Y-CICLO-20261226.md); esta entrega no cambia sus generadores visuales.

Las comprobaciones técnicas no sustituyen la evaluación del destinatario ni prueban eficacia operativa. Los responsables reales deben realizar y registrar esos actos sobre una edición efectivamente aceptada y emitida.
