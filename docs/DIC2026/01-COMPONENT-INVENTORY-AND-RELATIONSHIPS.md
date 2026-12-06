# 01 — Inventario de componentes, constitución y relaciones

**Propósito:** identificar y reconstruir las unidades reales de SFI a partir de evidencia verificable. Este documento no presupone que los nombres funcionales mencionados aquí correspondan a componentes implementados.

**Regla principal:** no se asigna un estado global a un componente. Los estados epistemológicos se asignan a afirmaciones atómicas y cada afirmación debe tener procedencia. Una ruta mencionada no demuestra por sí sola que el archivo exista en el commit auditado; un archivo existente no demuestra que forme parte de una capacidad operativa.

## 1. Distinciones necesarias

| Entidad | Definición de auditoría | Qué se inspecciona |
|---|---|---|
| Sistema | El conjunto delimitado bajo auditoría: SFI. | Alcance, fronteras, objetivos, entornos y dependencias externas. |
| Componente | Unidad funcional identificable por una responsabilidad y límites verificables. Puede atravesar varios módulos y servicios. | Definición, constitución, entradas, salidas, relaciones, autoridad, persistencia y comportamiento. |
| Módulo | Agrupación de código con límites técnicos identificables (directorio, paquete, namespace o unidad equivalente). | Archivos, exports, imports, dependencias, responsabilidad y consumidores. |
| Archivo | Unidad física versionada en el repositorio. | Ruta, contenido, blob/commit, historial, autoría disponible, generación y referencias. |
| Registro | Entrada estructurada de un catálogo o almacenamiento. | Esquema, identificador, origen, valores, versión, persistencia, lectores y escritores. |
| Servicio/API | Capacidad ofrecida mediante una interfaz invocable. | Endpoint/operación, contrato, caller, identidad, autorización, ejecución, respuesta y errores. |
| Proceso/job | Secuencia de pasos ejecutada por una persona o runtime. | Disparador, pasos, entradas, salidas, condiciones, responsable, fallos y evidencia de ejecución. |
| Contrato | Acuerdo técnico o institucional que define comportamiento esperado entre partes. | Fuente normativa, versión, entradas, salidas, restricciones, errores y pruebas de conformidad. |
| Runtime | Entorno e instancia donde una capacidad se ejecuta. | Versión desplegada, configuración efectiva, identidad, dependencias, logs y observaciones. |
| Dato/objeto persistido | Unidad de información guardada por un sistema. | Esquema, origen, escritura, lectura, permisos, retención, versionado y trazabilidad. |

Un componente puede estar constituido por varios módulos, archivos, servicios, registros y procesos. No se debe confundir la etiqueta funcional con su implementación física.

Un archivo aislado prueba únicamente hechos sobre ese archivo. Un módulo localizado prueba hechos sobre ese módulo. Una ruta HTTP localizada prueba que existe un handler en el código inspeccionado; no prueba que el endpoint esté desplegado, accesible o correctamente autorizado.

## 2. Qué debe revisarse de cada componente

La ficha se completa con referencias verificables. Si un campo no se puede determinar, se deja explícitamente sin determinar; no se rellena mediante suposiciones.

| Apartado | Pregunta que debe responderse | Evidencia admisible |
|---|---|---|
| Identidad | ¿Qué nombre utiliza realmente el código o la documentación? ¿Dónde se define? | Declaración en código, registry, contrato o documento con ruta y versión. |
| Función | ¿Qué responsabilidad declara y cuál ejecuta el código? | Definición documental separada de funciones/operaciones implementadas. |
| Constitución física | ¿Qué archivos y módulos lo forman? | Inventario de rutas del commit auditado, contenido y referencias entre archivos. |
| Procedencia | ¿De dónde procede cada archivo/contrato/dato? | Historial Git, commit de introducción/modificación, autor/committer disponible, generador, fuente externa y licencia cuando corresponda. |
| Implementación | ¿Qué lógica existe realmente? | Funciones, clases, tipos, exports, SQL, configuración y código ejecutable localizado. |
| Entradas y variables | ¿Qué recibe, de dónde viene y cómo se valida? | Definición, tipo, unidad, origen, validación, valores permitidos y usos/callers. |
| Transformaciones | ¿Qué operaciones se aplican a las entradas? | Código de transformación, método/version, parámetros y orden de ejecución. |
| Salidas | ¿Qué produce y quién lo consume? | Tipos de retorno, payloads, eventos, archivos, consumidores y contratos. |
| Relaciones | ¿Con qué otras unidades se conecta y cómo? | Imports, llamadas, referencias, eventos, consultas, RPC, HTTP, colas y relaciones de datos observadas. |
| Persistencia | ¿Qué se guarda, dónde y mediante qué operación? | Migraciones, tablas, columnas, triggers, políticas, storage, código de escritura/lectura y evidencia de ejecución. |
| Identidad y autoridad | ¿Quién puede invocarlo y qué permiso habilita cada operación? | Middleware, guards, policies, scopes, grants, roles y pruebas positivas/negativas. |
| Seguridad | ¿Qué frontera protege y qué controles aplica? | Validación, autenticación, autorización, secretos, aislamiento, rate limits, auditoría y pruebas. |
| Límite epistemológico | ¿Cómo distingue datos observados, declarados, derivados o simulados? | Tipos, campos, validadores, contratos y casos de prueba concretos. |
| Observabilidad | ¿Qué deja registrado al ejecutarse? | Logs, traces, métricas, audit events y sus identificadores/correlación. |
| Pruebas | ¿Qué prueba existe y qué propiedad prueba? | Archivo de test, comando, resultado, fixture y límites de cobertura. |
| Runtime/producción | ¿Se ejecutó realmente? ¿Qué versión y configuración? | Deployment/commit, caller real, identidad, timestamp, request/response y log. |
| RETURN | ¿Qué resultado volvió y cómo se contrastó? | Receipt, resultado externo, persistencia, contraste y vínculo con la acción original. |
| Fallos y recuperación | ¿Qué falla, cómo se detecta y qué recuperación existe? | Manejo de errores, timeout, retry, fallback, compensación y pruebas. |
| Dependencias | ¿Qué necesita para operar? | Imports, paquetes, servicios, proveedores, credenciales, infraestructura y contratos externos. |

### Ficha por componente y por operación material

No se acepta una sola ficha genérica para operaciones que tengan callers, permisos o efectos diferentes. Cada operación material debe poder seguirse de forma independiente.

| Campo | Contenido requerido |
|---|---|
| component_name_as_found | Nombre literal encontrado; si no existe nombre canónico, indicarlo. |
| definition_source | Ruta, sección, versión y referencia exacta de la definición. |
| responsibility_claim | Afirmación atómica sobre su responsabilidad. |
| files_and_modules | Rutas físicas y función comprobada de cada una. |
| file_provenance | Commit/historial/autores/generador/fuente disponibles por archivo. |
| entrypoint | Punto de entrada exacto, o UNKNOWN con alcance de búsqueda. |
| callers | Referencias de los consumidores/callers encontrados. |
| inputs | Variable, tipo, origen, validación, unidad y referencia. |
| transformations | Función/método, versión y parámetros. |
| outputs | Tipo, destino, consumidor y referencia. |
| persistence | Tabla/objeto, operación de escritura/lectura y política. |
| identity_authority | Identidad, permiso, scope y ubicación de la comprobación. |
| security_controls | Controles y pruebas referenciados. |
| epistemic_controls | Tipado y tratamiento de estados epistemológicos. |
| runtime_evidence | Entorno, commit, caller, identidad, timestamp y resultado observado. |
| tests | Pruebas, comando y alcance real. |
| return_evidence | Receipt/resultado/contraste asociado, o constancia de que no fue observado. |
| dependencies | Dependencias internas y externas con referencias. |
| failure_modes | Fallos demostrados por código/pruebas/ejecución, separados de hipótesis. |
| atomic_claims | Afirmaciones individuales con estado epistemológico y procedencia. |

## 3. Procedencia y estados epistemológicos atómicos

### 3.1 Registro de procedencia

Toda afirmación factual del inventario debe tener una referencia que permita volver a la fuente original.

Para código:
- repositorio y rama/commit auditado;
- ruta y, cuando sea posible, líneas o símbolo;
- blob SHA cuando esté disponible;
- historial de introducción/modificación y autoría disponible;
- si el archivo es generado, herramienta/fuente generadora y artefacto de origen.

Para documentación:
- repositorio, ruta, versión/commit, sección y autor/responsable cuando conste.

Para datos y runtime:
- sistema de origen, identificador del objeto/evento, timestamp de observación, timestamp de disponibilidad si difiere, entorno, versión desplegada, caller y resultado.

Para fuentes externas:
- organización/fuente, documento o endpoint, versión/fecha, URL o identificador, fecha de consulta y condiciones de acceso.

La autoría Git no demuestra por sí sola quién diseñó o es dueño institucional de una capacidad. Mantener separados autor de commit, responsable técnico declarado y autoridad institucional.

### 3.2 Estados aplicables a afirmaciones, no a componentes

| Estado | Uso permitido |
|---|---|
| OBSERVED | Hecho inspeccionado directamente en fuente, runtime, registro o prueba identificada. Debe citarse el objeto observado. |
| DECLARED | Afirmación expresada en documentación, contrato o por un responsable identificado, todavía no corroborada suficientemente. |
| DERIVED | Resultado reproducible calculado desde entradas y método identificados. |
| INFERRED | Interpretación sustentada por evidencia citada, pero no observada directamente. Explicar el razonamiento. |
| HYPOTHESIZED | Explicación pendiente de contraste. Registrar qué observación la confirmaría o refutaría. |
| SIMULATED | Resultado producido en simulación; identificar entorno, configuración y datos de entrada. |
| CONTRADICTED | Evidencia identificada contradice una afirmación identificada. Citar ambas y describir la contradicción. |
| MISSING | Artefacto/dato esperado no encontrado dentro de un alcance de búsqueda explícito, reproducible y registrado. No significa que no exista fuera de ese alcance. |
| NOT_OBSERVED | La ejecución o el comportamiento no fue observado. No implica inexistencia. |
| BLOCKED | La verificación se intentó, pero una restricción concreta de acceso, dependencia o autoridad impidió completarla. |
| UNKNOWN | No hay información suficiente para determinar el hecho o ni siquiera se ha establecido un objeto esperado verificable. |

No crear estados híbridos como «parcialmente localizado», «código parcial» o «cobertura pendiente» como sustitutos de hechos. Descomponerlos en afirmaciones atómicas.

Ejemplo correcto:
- OBSERVED: el archivo src/example.ts existe en el commit auditado y contiene la función runExample (referencia exacta).
- OBSERVED: runExample importa loadRecord desde src/records.ts (referencia exacta).
- NOT_OBSERVED: no se ejecutó runExample mediante un caller real en producción durante esta auditoría.
- UNKNOWN: no se ha determinado si existe otro caller fuera del alcance inspeccionado.

Ejemplo incorrecto:
- «Example está parcialmente implementado».
- «No existe persistencia» cuando sólo se inspeccionó un archivo.
- «El componente no funciona» cuando sólo falló una prueba estática.

### 3.3 Cuándo se permite declarar MISSING

Antes de buscar debe definirse el objeto esperado y la razón por la que debería existir: contrato, referencia desde un caller, migración, configuración, documentación normativa o requisito explícito.

La evidencia de búsqueda debe registrar:
1. objeto exacto esperado;
2. fundamento de expectativa;
3. repositorio, commit, carpetas y sistemas incluidos;
4. procedimiento/comandos o consultas usados;
5. exclusiones y limitaciones;
6. resultado reproducible.

Si no hay fundamento para esperar el objeto, o el alcance no está definido, usar UNKNOWN o NOT_OBSERVED, no MISSING.

La ausencia en una búsqueda limitada nunca autoriza la afirmación universal «no existe».

## 4. Cómo construir el inventario sin inventar componentes

El inventario comienza con descubrimiento físico, no con una lista conceptual de nombres.

1. Fijar repositorio, commit, rama, submódulos y alcance de auditoría.
2. Enumerar archivos reales del repositorio y clasificar rutas por tipo.
3. Localizar definiciones explícitas de componentes, módulos, registries, contratos y operaciones.
4. Enumerar rutas de aplicación, layouts y route handlers.
5. Enumerar server actions, comandos, cron/jobs, workflows y herramientas MCP.
6. Enumerar imports/exports, referencias, callers y dependencias.
7. Enumerar migraciones, tablas, columnas, índices, RPC, triggers, policies y buckets disponibles en el alcance autorizado.
8. Identificar puntos de entrada y seguir cada operación hasta sus consumidores y persistencia.
9. Agrupar archivos en componentes sólo cuando exista una responsabilidad y relación demostrable. Registrar el criterio de agrupación.
10. Contrastar implementación con pruebas y, cuando sea posible, con runtime/producción de la misma versión.
11. Registrar resultados, límites y fuentes de cada afirmación.

La lista de nombres heredada de documentos anteriores sirve como índice de búsqueda, no como prueba de existencia ni como catálogo canónico. Cada nombre debe resolverse contra evidencia del commit auditado. Si no se encuentra una definición, no se fuerza su existencia: se registra la búsqueda realizada y el resultado con el estado atómico adecuado.

## 5. Relaciones: cómo demostrar cada conexión

No registrar una flecha porque dos conceptos parezcan relacionados. Cada relación debe incluir:
- origen y destino identificados;
- tipo de relación (import, llamada, lectura, escritura, evento, autorización, consumo, proyección, delegación, etc.);
- referencia que demuestra el vínculo;
- dirección y condición de ejecución;
- datos que atraviesan el vínculo;
- identidad/autoridad aplicable;
- si la relación fue sólo localizada estáticamente o ejecutada realmente.

Relaciones que deben investigarse si aparecen en la implementación:
1. Authentication → Authorization → Surface/API → Operation → Audit.
2. Source → Observation → Evidence → Inference → Proposal → Authority → Execution → External result → RETURN → Contrast.
3. Cognitive Spine snapshot → projection profile → consumer → run → provenance del snapshot exacto.
4. Method Lab protocol/version → preregistration/freeze → execution → result classification → independent contrast → governed promotion proposal.
5. Canonical registry → publication disposition → Repository / Timeline / discovery / public MCP.
6. Agent identity → model/tool → credential scope → delegated authority → operation → receipt → return.
7. Document/library object → provenance relation → cognitive admission gate.
8. Founder authority → delegation/grant → bounded operator/observer → revocation and audit.

Estas ocho cadenas son preguntas de investigación, no afirmaciones de que todos sus nodos o vínculos estén implementados.

## 6. Criterio para afirmar integración y operación

- Archivo observado: se comprobó la existencia y contenido del archivo en un commit.
- Módulo observado: se identificaron sus archivos constituyentes y límites técnicos mediante referencias.
- Componente identificado: existe evidencia de su definición y de la agrupación funcional de sus partes.
- Relación localizada: existe referencia estática que conecta origen y destino.
- Operación implementada: existe caller y lógica de ejecución identificables.
- Operación probada: una prueba ejecutó la operación bajo condiciones y fixtures documentados; sólo prueba ese alcance.
- Operación ejercitada en runtime: se invocó el caller real en un entorno identificado con identidad/configuración conocidas y se observó el resultado.
- Persistencia observada: se comprobó la escritura y lectura del objeto persistido, vinculadas a la ejecución.
- Operación contrastada externamente: el resultado se comparó con una fuente o resultado independiente identificado.
- Autonomía demostrada: además de lo anterior, se ejerció el ciclo autorizado sin intervención del fundador, con límites, revocación, manejo de fallos y RETURN verificables.

No promover una capacidad de un nivel al siguiente por inferencia, documentación o test estático.

## 7. Formato mínimo del hallazgo

Cada hallazgo debe contener:
- identificador;
- afirmación atómica;
- estado epistemológico;
- evidencia/procedencia exacta;
- alcance inspeccionado;
- método de obtención;
- limitaciones;
- contradicciones relacionadas;
- siguiente observación necesaria, sólo si el hecho sigue sin determinarse.

## 8. Regla de integridad

La auditoría describe lo que puede demostrar. No completa nombres, componentes, relaciones, propietarios, variables, persistencia ni autoridad por plausibilidad. No convierte «no localizado» en «inexistente», «declarado» en «implementado», «implementado» en «ejercitado», ni «ejercitado» en «validado».

Cada afirmación debe poder rastrearse a su fuente. Cuando no se pueda, se identifica como desconocida o como interpretación, con el alcance y la razón correspondientes.
