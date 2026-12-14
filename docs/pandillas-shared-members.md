# Ficha de integrante compartida entre pandillas

El formulario permite responder Sí/No a «¿El integrante pertenece a otra pandilla?». Sí habilita una selección del catálogo y un rol obligatorio. Agregar vínculo permite repetir la captura; Guardar cambios en la nube confirma todos los vínculos y las ediciones juntos.

La captura inicial del nombre consulta un catálogo autorizado y busca similitud de caracteres y palabras, sin depender de acentos ni del orden de los apellidos. Presenta hasta 15 sugerencias con fotografía, nombre, roles y pandillas. El analista debe elegir una ficha o declarar que se trata de una persona distinta; no se unen registros por su puntuación de similitud. Elegir una ficha carga sus datos y exige el rol en la pandilla actual. El guardado vuelve a comprobar el origen, su huella y las versiones antes de reutilizar su identidad y galería en la misma transacción. Una respuesta tardía de otra búsqueda no puede cambiar la selección vigente.

Los registros históricos permanecen intactos hasta que el analista los vincula expresamente. No se infieren identidades por nombre ni se fusionan fichas existentes. Una coincidencia de identificador, CURP o galería en el destino detiene la solicitud sin cambios.

`pandillasSharedMembers/{id}` conserva el contenido común, la versión, las membresías con sus roles y la pandilla de custodia de la galería. Los arrays históricos `pandillas/{id}.integrantes` siguen disponibles como proyecciones compatibles, actualizadas atómicamente por el límite de escritura institucional. `rol` y `estatusPandilla` pertenecen a cada membresía; los demás campos capturados son comunes. Las notas de vínculos se generan también en la consulta y los documentos.

Se comprueban permisos de lectura/escritura, custodia activa y versiones de los destinos. Una edición sincronizada incrementa las versiones de todas las pandillas afectadas y de la ficha común; una captura antigua debe recargarse antes de guardar. La auditoría de SAVE identifica los perfiles y las pandillas sincronizadas. No hay migración masiva ni variables de activación adicionales.

Las fotografías y archivos permanecen en su custodia original y se consultan a través del vínculo validado y de los permisos de ambas pandillas. Las nuevas cargas desde cualquier membresía usan esa misma galería. Se conservan los originales, asociaciones revisadas y selecciones documentales; sus huellas de identidad continúan en la misma transacción. La carga binaria mantiene su canal existente: si falla tras guardar la ficha, conserva los archivos pendientes para reintentar.

Las bajas y los traslados exclusivos de una ficha compartida se bloquean para evitar que un flujo antiguo borre sus vínculos. Este cambio no incorpora una operación de desvinculación.

Verificación sin datos reales:

```
node node_modules/jest/bin/jest.js --runInBand --runTestsByPath tests/testPandillasSharedMembers.test.ts tests/testPandillasEditableFieldsPersistence.test.ts tests/testPandillasMemberNameMatch.test.ts
node --test tests/testPandillasSharedMemberFlow.cjs tests/testPandillasMemberNameMatchFlow.cjs
```

La prueba del formulario ejecuta Chrome sin sesión y con la red bloqueada. Las pruebas del servidor usan almacenamiento en memoria y la validación de escrituras del SDK sin hacer commit a Firestore.
