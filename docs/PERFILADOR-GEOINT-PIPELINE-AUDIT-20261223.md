# Auditoría de la cadena GEOINT del Perfilador

Fecha: 2026-12-23. Estado: auditoría técnica y corrección en curso; no constituye certificación institucional ni autorización automática de publicación.

## Autoridad contrastada

Se contrastaron ADR-000, el Manual de Gobernanza Operacional y Analítica y el Manual de Gobernanza Algorítmica con sus originales disponibles en la copia principal de trabajo. Las tres huellas binarias coinciden con `perfiladorGovernanceSources.ts`. Dos originales no están versionados en este worktree; su ausencia aquí no demuestra que su contenido sea inválido ni autoriza reconstruirlo. No se incorporan esos binarios privados al despliegue.

Se revisaron además el Directorio Maestro operativo V2, la adenda de objetivo e hipótesis opcionales, ADR-010, ADR-013 y su implementación posterior ADR-020.33 F1–F7, ADR-024 mediante su implementación y pruebas, ADR-022.31 y los límites de ADR-026. Los documentos marcados como preimplementación no se presentan como certificaciones de runtime. La adenda V2 conserva las hipótesis como opcionales; no se inventan para completar el producto.

## Hallazgos y tratamiento

### Rectificación tras localizar la familia ADR-PERF

Se localizaron y leyeron los originales de `ADRs Perfilador Actualizados/` en la copia principal de OneDrive. Esa carpeta no está presente en este worktree. La ausencia en la exportación no autorizaba sustituir sus reglas por un diseño nuevo. No se modificaron los originales normativos.

- `ADR-PERF-00`, sección 3, establece **Doctrina Invisible**: los ocho Documentos Fundamentales sustentan reglas destiladas por fase y permanecen como respaldo normativo. El cuerpo operativo no cita autores, años de publicación, títulos ni nombres de teorías. La propuesta previa de trasladar obra y página al cuerpo del informe se retira; la trazabilidad metodológica se conserva internamente, separada de las referencias a hechos del expediente.
- `ADR-PERF-00`, secciones 4 y 5, exige explotar las capas válidas mediante premisas, inferencias y conclusiones accionables, con incertidumbre explícita, sin inventar ni estigmatizar. Establece Documento A ejecutivo de 8–12 páginas y Documento B técnico separado. El original declara estado Validado (SSPE–CEIPOL); esta auditoría registra lo que dice el archivo, sin emitir una certificación nueva.
- `ADR-PERF-04`, sección 3, desarrolla la prohibición de lenguaje académico y exige redacción para mandos; su encabezado conserva el estado Propuesto para validación. `ADR-PERF-05`, secciones 2 y 3, desarrolla la salida dual y sus límites gráficos y editoriales, también como propuesta. No se altera su estado documental ni se presume una ratificación adicional.
- El PDF histórico reproducido de 42 páginas acredita recuperación de material y paridad, **no cumplimiento del producto ejecutivo**. No debe promoverse como Documento A. Se debe reutilizar la proyección ejecutiva y el anexo existentes, aplicar selección por pertinencia y mantener la evidencia completa en respaldo, sin perder los originales ni duplicar motores.

El cierre de esta entrega queda pendiente de la verificación real de esa reconciliación doctrinal y editorial, además de las comprobaciones técnicas y analíticas siguientes. Un JSON válido, fotografías recuperadas o una compilación exitosa no resuelven esta desviación.

| Hallazgo | Evidencia y efecto | Tratamiento / estado |
| --- | --- | --- |
| Documento principal sin visuales y posterior exceso editorial | El producto inicial omitía material; la reproducción extensa lo recuperó sin aplicar correctamente el presupuesto ejecutivo de ADR-PERF-00. | Pendiente de reconciliación: cuatro fotografías y quince paneles recuperados, con paridad Word/PDF, no justifican un ejecutivo de 42 páginas. Recuperar evidencia y seleccionar el producto operativo son obligaciones distintas; el anexo conserva el detalle. |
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

## Aplicación posterior de la rectificación

- Proyección A de ocho apartados operativos con rango físico PDF 8–12; selección de evidencia y gráficas compactas, sin copiar el anexo al ejecutivo. El modelo completo y los párrafos de origen permanecen en B.
- Reglas de Doctrina Invisible inyectadas en el generador y comprobadas sobre la prosa operativa. No se sustituyen los hechos del caso por referencias doctrinales.
- Juicio final con confianza, alternativas, refutación o brecha, supuesto sensible y acciones proporcionales. El contraste automático conserva las etiquetas IMAGE_n y comparte el presupuesto de dos solicitudes con cualquier recuperación.
- Cifras ejecutivas derivadas de las distribuciones admitidas: principales rubros más resto; franjas con 00:00 y faltantes diferenciados. No se alteran las series completas del anexo.
- Verificación inicial focal: cinco suites, 37 pruebas aprobadas. Este dato no sustituye la prueba del expediente real ni constituye autorización de promoción.

- La ampliación de regresión detectó nueve fallos idénticos en la exportación limpia de bc48fa9: expectativas editoriales antiguas, un patrón sobre texto de código que confundía palabras con generación de coordenadas y expectativas de acciones vacías. Se actualizaron las pruebas para comprobar conservación, reutilización de bytes cartográficos, referencias oficiales sin credenciales y ausencia de recomendaciones inventadas. No se relajó la admisión de fuentes. La ejecución ampliada posterior aprobó 11 suites y 215 pruebas; los casos adicionales de mapa y categorías económicas se verifican en la comprobación final.
- La inspección visual del primer ensayo de 9 páginas detectó puntos DENUE impropios en el mapa A, gráficas demasiado pequeñas y listas de exclusiones ocupando el análisis. No se publicó ese ensayo. Se agregó una proyección cartográfica limpia reutilizando la misma geometría y escala; los avisos completos quedan en B, y el gráfico ejecutivo se compone a tamaño legible.
- Se detectaron tokens de descarga en enlaces históricos del respaldo. La exportación reserva esas credenciales sin modificar fuentes ni imágenes, y conserva la procedencia restante. Se verifica la ausencia de los valores reservados en los nuevos contenedores.

## Contraste semántico de la candidata eb41c44

La candidata quedó READY sin promover el dominio. La prueba Cloud empleó dos solicitudes y el segundo pase devolvió el mismo texto; la forma válida no probó fidelidad. La revisión del contenido detectó intensidad espacial y afluencia sin medición, iluminación actual sin inspección y atribución de licencias a DENUE. Ese producto no se publica como válido.

La corrección conserva la primera salida únicamente como borrador privado. El pase final recibe los campos y motivos concretos detectados por el servidor, en lugar de repetir ciegamente la misma solicitud. El producto entregable mantiene comprobación estricta y presupuesto máximo de dos solicitudes. Si no queda una solicitud para reparar un borrador inválido, la operación falla y conserva contexto y diagnóstico privados; no entrega ese borrador ni solicita una tercera llamada. Los localizadores de linaje se separan del soporte observacional.
