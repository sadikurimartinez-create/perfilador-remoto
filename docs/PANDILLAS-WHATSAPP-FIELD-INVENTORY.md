# Inventario de campos de Pandillas para el barrido WhatsApp

Generado desde las interfaces de captura y contrastado con el formulario. Los datos propuestos permanecen fuera de las fichas hasta una decisión humana.

El catálogo de extracción contiene 49 rutas. Solo admite valores respaldados por citas del mensaje o transcripciones de imagen identificadas como pendientes de confirmación.

No se infieren identidades por fotografías, pertenencia por proximidad, calificaciones de peligrosidad ni coordenadas. Los controles técnicos, permisos, geometrías oficiales y campos calculados se conservan. Las imágenes se incorporan como evidencia adicional; nunca sustituyen automáticamente fotos o galerías.

Un domicilio reportado se añade a `domicilios` sin borrar los anteriores; sustituir este campo cambia el principal y conserva el anterior como adicional. Roles y pertenencias usan la ficha compartida existente. Los eventos pueden conservarse sin pandilla confirmada.

## MemberDomicile

| Campo | Tratamiento |
| --- | --- |
| `captureMode` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `capturedAddress` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `inegiReference` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `id` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `domicilio` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `principal` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `georreferencia` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |

## GangMember

| Campo | Tratamiento |
| --- | --- |
| `sharedProfileId` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `sharedProfileVersion` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `gangMemberships` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `requestedExistingMember` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `requestedGangMemberships` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `memberRecordId` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `galleryIdentityKey` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `previousMemberFingerprint` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `newMemberRecord` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `domicilios` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `blancoPrioritario` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `motivoBlancoPrioritario` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `otraClasificacionPrioritaria` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `domicilioPrivado` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `nombre` | Propuesta con cita; selección y comparación por el analista. |
| `alias` | Propuesta con cita; selección y comparación por el analista. |
| `rol` | Propuesta con cita; selección y comparación por el analista. |
| `edad` | Propuesta con cita; selección y comparación por el analista. |
| `fechaNacimiento` | Propuesta con cita; selección y comparación por el analista. |
| `estadoCivil` | Propuesta con cita; selección y comparación por el analista. |
| `antecedentes` | Propuesta con cita; selección y comparación por el analista. |
| `señasParticulares` | Propuesta con cita; selección y comparación por el analista. |
| `tatuajes` | Propuesta con cita; selección y comparación por el analista. |
| `complexion` | Propuesta con cita; selección y comparación por el analista. |
| `estatura` | Propuesta con cita; selección y comparación por el analista. |
| `vestimentaUsual` | Propuesta con cita; selección y comparación por el analista. |
| `telefonoRedes` | Propuesta con cita; selección y comparación por el analista. |
| `vehiculosAsociados` | Propuesta con cita; selección y comparación por el analista. |
| `sexo` | Propuesta con cita; selección y comparación por el analista. |
| `curp` | Propuesta con cita; selección y comparación por el analista. |
| `domicilioConocido` | Propuesta literal; añade domicilio adicional o cambia el principal por selección expresa, sin borrar domicilios ni coordenadas previas. |
| `telefono` | Propuesta con cita; selección y comparación por el analista. |
| `fotografiaUrl` | El original se conserva; fotografías del barrido son evidencia adicional seleccionada, no identificación facial ni sustitución automática. |
| `detencionesPrevias` | Propuesta con cita; selección y comparación por el analista. |
| `ingresosCentrosInternamiento` | Propuesta con cita; selección y comparación por el analista. |
| `consumoDrogas` | Propuesta con cita; selección y comparación por el analista. |
| `nivelViolencia` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `riesgoCriminogeno` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `peligrosidadCalculada` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `cicatrices` | Propuesta con cita; selección y comparación por el analista. |
| `marcasDistintivas` | Propuesta con cita; selección y comparación por el analista. |
| `lugarTrabajo` | Propuesta con cita; selección y comparación por el analista. |
| `actividadEconomica` | Propuesta con cita; selección y comparación por el analista. |
| `escuela` | Propuesta con cita; selección y comparación por el analista. |
| `estatusPandilla` | Propuesta con cita; selección y comparación por el analista. |
| `georreferencia` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |

## GangRelationship

| Campo | Tratamiento |
| --- | --- |
| `tipo` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `pandillaId` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `pandillaNombre` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `tipoVinculo` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `fechaInicio` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `nivelSeveridad` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |

## GeointeligenciaShape

| Campo | Tratamiento |
| --- | --- |
| `id` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `nombre` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `tipo` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `puntos` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `radio` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `nivelControlTerritorial` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `riskLevel` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `fechaActualizacion` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |

## TimelineEvent

| Campo | Tratamiento |
| --- | --- |
| `id` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `fecha` | Propuesta con cita; selección y comparación por el analista. |
| `titulo` | Propuesta con cita; selección y comparación por el analista. |
| `descripcion` | Propuesta con cita; selección y comparación por el analista. |
| `gravedad` | Propuesta con cita; selección y comparación por el analista. |
| `categoria` | Propuesta con cita; selección y comparación por el analista. |
| `lugar` | Propuesta con cita; selección y comparación por el analista. |

## GraffitiImage

| Campo | Tratamiento |
| --- | --- |
| `id` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `url` | El original se conserva; fotografías del barrido son evidencia adicional seleccionada, no identificación facial ni sustitución automática. |
| `descripcion` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `tipo` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `fechaRegistro` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |

## GangEntity

| Campo | Tratamiento |
| --- | --- |
| `whatsappEvidence` | Referencias de fuente y decisión generadas exclusivamente por el servidor en la misma transacción de incorporación. |
| `informationReservation` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `inegiInfluenceSelection` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `denueSweepArea` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `id` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `projectId` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `pandillasCustody` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `nombre` | Propuesta con cita; selección y comparación por el analista. |
| `aliasConocidos` | Propuesta con cita; selección y comparación por el analista. |
| `fechaRegistro` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `estatus` | Propuesta con cita; selección y comparación por el analista. |
| `zonaInfluencia` | Propuesta con cita; selección y comparación por el analista. |
| `coloniasAsociadas` | Propuesta con cita; selección y comparación por el analista. |
| `municipiosAsociados` | Propuesta con cita; selección y comparación por el analista. |
| `ilicitos` | Propuesta con cita; selección y comparación por el analista. |
| `especificarOtroIlicito` | Propuesta con cita; selección y comparación por el analista. |
| `drogasConsumidas` | Propuesta con cita; selección y comparación por el analista. |
| `modusOperandi` | Propuesta con cita; selección y comparación por el analista. |
| `simbolosIdentificacion` | Propuesta con cita; selección y comparación por el analista. |
| `peligrosidad` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `coordenadas` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `poligono` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `antagonicas` | Propuesta con cita; selección y comparación por el analista. |
| `geometrias` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `relaciones` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `cronologiaEventos` | Propuestas EVENTO; anexar sin borrar la cronología o conservar evento independiente sin atribuir pandilla. |
| `imagenesGrafiti` | El original se conserva; fotografías del barrido son evidencia adicional seleccionada, no identificación facial ni sustitución automática. |
| `integrantes` | Propuestas INTEGRANTE, con búsqueda aproximada de homónimos, vínculo explícito y ficha compartida. |
| `grafitiInfo` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `archivosAnexos` | El original se conserva; fotografías del barrido son evidencia adicional seleccionada, no identificación facial ni sustitución automática. |
| `createdAt` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `updatedAt` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `createdBy` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `updatedBy` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `geoReportId` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `nivelRiesgo` | Control técnico, valoración o estructura: no generado por IA; se conserva y sigue su captura/validación existente. |
| `resumenInteligencia` | Propuesta con cita; selección y comparación por el analista. |

## Subcampos de graffiti

`grafitiInfo.texto`, `grafitiInfo.simbolos` y `grafitiInfo.patrones` admiten citas documentales. `grafitiInfo.imageUrl` conserva su custodia y no es reemplazado por el modelo.

## Cobertura y reanudación

La primera ventana empieza 24 horas antes de activar el flujo. Después se entregan todos los mensajes aún no confirmados de esa ventana inicial en adelante. La selección utiliza el momento de ingreso confirmado al colector, no la fecha del hecho ni un cursor adelantado. Los mensajes tardíos y las imágenes pendientes conservan su turno. Las confirmaciones de entrega se escriben solo después de guardar las propuestas o la constancia de análisis sin hallazgos.
