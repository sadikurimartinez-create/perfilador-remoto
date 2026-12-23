# Auditoría de la cadena GEOINT del Perfilador

Fecha: 2026-12-23. Estado: auditoría técnica y corrección en curso; no constituye certificación institucional ni autorización automática de publicación.

## Autoridad contrastada

Se contrastaron ADR-000, el Manual de Gobernanza Operacional y Analítica y el Manual de Gobernanza Algorítmica con sus originales disponibles en la copia principal de trabajo. Las tres huellas binarias coinciden con `perfiladorGovernanceSources.ts`. Dos originales no están versionados en este worktree; su ausencia aquí no demuestra que su contenido sea inválido ni autoriza reconstruirlo. No se incorporan esos binarios privados al despliegue.

Se revisaron además el Directorio Maestro operativo V2, la adenda de objetivo e hipótesis opcionales, ADR-010, ADR-013 y su implementación posterior ADR-020.33 F1–F7, ADR-024 mediante su implementación y pruebas, ADR-022.31 y los límites de ADR-026. Los documentos marcados como preimplementación no se presentan como certificaciones de runtime. La adenda V2 conserva las hipótesis como opcionales; no se inventan para completar el producto.

## Hallazgos y tratamiento

| Hallazgo | Evidencia y efecto | Tratamiento / estado |
| --- | --- | --- |
| Documento principal excesivamente recortado | La proyección operativa imponía un presupuesto de páginas y visuales que dejaba fuera fotografías y gráficas del expediente. | Corregido con los renderers existentes. Reproducción histórica real: cuatro fotografías, quince paneles, PDF principal de 42 páginas y paridad Word/PDF. No equivale a nueva admisión productiva. |
| Integración ejecutada antes de las últimas fuentes | La búsqueda multimodal precedía a Incidencia, Pandillas y CIFA. No podía sustituir una síntesis final de todo el expediente. | Se reutiliza el mismo motor en la etapa `report`; preparación local, sin nuevas adquisiciones externas. |
| Alcance territorial confundido | La narrativa anterior denominaba círculo rector al ámbito de un expediente con polígono. | Se suministra la geometría canónica completa; el radio queda expresamente contextual. Se mantienen las verificaciones de vigencia y concurrencia. |
| Formato solicitado sólo por texto | El JSON de respuesta no estaba gobernado por el mismo esquema que exigía el parser. | Se envía `responseSchema`. Los límites de cardinalidad permanecen en servidor: su combinación anidada produjo un rechazo HTTP 400 en la gramática del proveedor. No se suprimen validaciones para aceptar la respuesta. |
| Identificadores conocidos pero poco explicables | Una cita R sin su localizador real no permite al analista reconstruir el soporte. El contexto compacto resultó difícil de citar correctamente en pruebas reales. | Se resuelven R a registros de origen y se añade una guía documental legible, acotada y expresamente no exhaustiva. Todas las entradas originales siguen en el contexto compacto; no se reemplazan por la guía. |
| Cifras desacopladas de sus categorías | Una respuesta real cambió el significado asociado a una cifra existente. Una lista de números permitidos no comprueba el vínculo categoría–valor–periodo–territorio. | Las cifras y categorías se incorporan por el generador descriptivo determinista ya existente. La IA produce interpretación cualitativa y referencias; no vuelve a redactar las cantidades ni recalcula porcentajes. Falta cerrar su prueba real final. |
| Respuesta al objetivo sin citas propias | Exigir que una cifra del objetivo apareciera en una relación fotográfica mezclaba dos funciones distintas. | El objetivo recibe `objectiveSourceIds` verificables. Las relaciones conservan sus propias referencias. La trazabilidad de una respuesta no depende de inventar una correlación. |
| Antecedente narrado convertido en registro oficial | Se observó una atribución a un proveedor que no quedaba acreditada por la contextualización de la fotografía. | Se distinguen imagen, metadatos, declaración del analista y fuentes documentales. La semántica final requiere revisión PPC; una cita conocida no prueba por sí misma que la frase sea fiel a ella. |
| Propuestas pendientes y fuentes excluidas presentes en el contexto | Conocer un identificador no acredita su admisión como respaldo positivo. | El parser impide usar referencias expresamente excluidas o propuestas pendientes identificadas como soporte positivo. Pueden señalar un vacío de información. Los originales permanecen conservados. |
| Fecha futura clasificada como actual | El cálculo anterior limitaba las edades negativas a cero. También podía prevalecer una etiqueta `CURRENT` sobre una fecha futura. | Corregido: fecha futura o inválida da `UNKNOWN`; la compatibilidad usa la fecha de generación para ser reproducible. No se alteran timestamps ni registros históricos. Pruebas de regresión aprobadas. |
| Confundir diversidad de familias con independencia probada | El motor vigente tiene reglas explícitas de independencia por familias. Dos nombres o referencias no prueban independencia sustantiva en cada caso. | Límite metodológico, no se declara un defecto contractual resuelto. Se conservan las reglas certificadas; las dependencias y la revisión PPC deben permanecer visibles. No se crea otro grafo ni un índice nuevo. |
| Déficit de datos confundido con ausencia del fenómeno | Una fuente no consultada, desactualizada o sin soporte no prueba que no existan hechos, cambios o agrupaciones. | Se mantienen estados y motivos de exclusión. La síntesis debe formular el vacío y una comprobación verificable, sin convertirlo en conclusión negativa. |
| Éxito técnico confundido con calidad o aprobación | HTTP 200, JSON válido, compilación y una puntuación no demuestran pertinencia, veracidad o suficiencia. | Se requieren pruebas reales, revisión del producto y paridad documental. La propuesta permanece pendiente; `certified` no cambia automáticamente. |
| Trazabilidad incompleta de la política vigente | El registro de fuentes no incluía la adenda funcional V2 ni el Directorio Maestro operativo. | Se incorporan sus huellas y se versiona la política de asistencia para las nuevas ejecuciones. Las ejecuciones históricas mantienen su versión original. |
| Caché ligada sólo a entradas y protocolo | Un cambio de instrucciones, esquema o composición podía no cambiar una clave de reutilización. | La clave incorpora etapa, contrato vigente, prompt, esquema y lecturas cuantitativas. La restauración, revisión y admisión final comprueban el contrato; el resultado anterior se conserva como histórico. |
| Autoalimentación de la síntesis final | La lectura de antecedentes multimodales no distinguía inicialmente el análisis previo de la síntesis `report`. Con entradas iguales, un resultado podía convertirse en su propio antecedente e invalidarse. | Se separan las etapas con un guard común. La prueba comprueba la exclusión del resultado final aun cuando los fingerprints de entradas coincidan. |
| Pruebas históricas desfasadas | Había aserciones sobre nombres de estado o textos de una interfaz sustituida que no comprobaban el contrato vigente. | Se verifican comportamientos: una puntuación no aprueba la IA y una adquisición no disponible no se vuelve un hecho publicable por una bandera de aprobación. Se conservan los controles de contenido ficticio. |

Las referencias Markdown de la política explicitan su normalización UTF-8/LF; los DOCX usan bytes binarios originales. Se conserva la versión de política en las ejecuciones históricas. Esta normalización permite reproducir las huellas entre Windows y la exportación Git, sin alterar los documentos rectores.

## Límites que siguen requiriendo valoración analítica

- Una fotografía diurna no acredita iluminación nocturna, recurrencia, afluencia permanente ni autorización de uso del espacio. Una fecha desconocida no se completa por inferencia.
- El censo conserva su fecha y unidades fuente. No se convierte en población actual exacta dentro del punto, corredor o polígono.
- DENUE describe registros económicos de su ámbito de consulta. Composición por actividad, densidad espacial, afluencia y peligrosidad son conceptos diferentes. No se asigna riesgo por giro o proximidad.
- Los años de incidencia no son comparables automáticamente si tienen diferente cobertura o periodos parciales. La envolvente temporal no demuestra continuidad; 00:00 y ausencia de hora conservan sus advertencias.
- Una coincidencia espacial no demuestra simultaneidad, causalidad, pertenencia, culpabilidad o corroboración independiente. El nuevo producto es una propuesta narrativa, no un mapa analítico aceptado ni un motor nuevo de riesgo.
- Los vacíos y contradicciones deben explicarse respecto del objetivo. No se exige una hipótesis ficticia ni se considera confirmada una interpretación sólo porque varios módulos repitan la misma fuente.
- La validación formal comprueba estructura, referencias y estados. No prueba automáticamente la fidelidad de toda afirmación en lenguaje natural. La revisión PPC sigue siendo sustantiva.

## Criterios para cerrar esta entrega

1. Una respuesta real de la conexión productiva cumple el contrato y su contenido se contrasta con los insumos, sin aprobarla automáticamente.
2. Los cuadros cuantitativos mantienen sus categorías, valores, periodo, ámbito y referencias de origen; el texto de IA no puede sustituirlos.
3. La prueba negativa rechaza referencias desconocidas, geometría ajena, entradas excluidas, métricas redactadas por IA y confirmaciones humanas inventadas.
4. Word y PDF incorporan físicamente fotografías, mapas y gráficas requeridos, con fuentes, límites y paridad; se conservan originales y versiones históricas.
5. Se comprueba el flujo autenticado y la generación real antes de promover el dominio. Una reproducción histórica por sí sola no prueba esa admisión.
6. Los permisos, clasificación, revisión humana, reserva de concurrencia y presupuesto de hasta dos solicitudes permanecen vigentes. Un problema analítico no se convierte en un bloqueo por IDS del informe existente: ADR-010 sigue siendo gobernanza de apoyo. Los errores técnicos de integridad y acceso conservan sus controles.

No se declara que todos estos criterios estén cerrados mientras la prueba real de la síntesis final siga pendiente. Tampoco se interpreta el fallo de una candidata como un cambio de la versión pública: las candidatas se crean sin promover el dominio.
