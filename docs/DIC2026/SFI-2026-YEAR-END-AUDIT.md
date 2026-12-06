# Informe principal — Auditoría institucional de cierre 2026

**Fecha de corte:** 2026-12-06  
**Objeto:** System Friction Institute (SFI), repositorio `Aptymok/system-friction`  
**Alcance inspeccionado en esta primera línea base:** documentación raíz, contratos y registros de Cognitive Spine, perfiles de integración, código de proxy y autorización, administración de cuentas institucionales, Method Lab, Reality Chain / conocimiento-tiempo, registros de investigación y descubrimiento canónico localizados en `main`.  
**Alcance no ejecutado:** auditoría completa de todas las rutas, APIs, migraciones, proveedores, bases de datos, secretos, despliegues, logs, pruebas de navegador, restauración y operaciones externas.

## 1. Dictamen ejecutivo

SFI contiene una arquitectura institucional explícita para observación, evidencia, inferencia, autoridad, ejecución, retorno y memoria. El repositorio documenta separación entre frontend y backend, un Cognitive Twin gobernado, una API externa con scopes, un Cognitive Spine con perfiles por superficie, controles epistemológicos, contratos de Method Lab y mecanismos de gobernanza.

**Esto demuestra existencia documental y de código en áreas concretas. No demuestra por sí solo que SFI opere de forma integral, segura, persistente o autónoma en producción.**

El resultado de esta auditoría de línea base es:

`BASELINE_DOCUMENTAL = OBSERVED`  
`AUTONOMÍA_INSTITUCIONAL = NOT_ESTABLISHED`  
`CONFORMIDAD_ISO_NIST_EU = NOT_ASSESSED`  
`AUTENTICACIÓN_TRANSVERSAL = NOT_CLOSED`  
`CIERRE_DE_AÑO = PENDIENTE_DE_EJECUCIÓN_EMPÍRICA`

No se asigna puntuación global. No hay evidencia suficiente para puntuar de forma responsable todas las dimensiones.

## 2. Localizadores iniciales de inspección (no equivalen a validación operacional)

| ID | Afirmación a verificar | Localizador citado en la línea base | Alcance que debe comprobarse |
|---|---|---|---|
| F-01 | Existe una declaración institucional y arquitectura de escenas públicas y ROOT protegido | `README.md` | Arquitectura declarada; rutas deben contrastarse con runtime |
| F-02 | Se documenta un Cognitive Twin como sistema de reconstrucción y propuesta, no autoridad decisoria automática | `README.md` | Límite de autoridad declarado |
| F-03 | Se documenta API externa con manifest, observe, propose, execute y lab, credenciales Bearer con scopes | `README.md`, `public/openapi.json`, `src/app/ai-index.json/route.ts` | Contrato/capacidad documentados; uso real y seguridad pendientes |
| F-04 | Existe un registro de perfiles Cognitive Spine y perfiles cegados para Field y Lab | `src/core/cognitive-spine/profiles/registry.ts` | Perfiles presentes en código |
| F-05 | Existe registro de integración Cognitive Spine por superficie, con posturas de consumo y límites | `src/core/cognitive-spine/surfaceIntegrationRegistry.ts` | Mapa declarado en código; cada conexión requiere prueba runtime |
| F-06 | Se declara que ROOT, Studio, Runtime y otros consumidores no obtienen autoridad de verdad por leer el Spine | perfiles y registro de integración | Límite epistemológico declarado e implementado en contratos seleccionados |
| F-07 | Existe control de acceso institucional que restringe observer/operator y evita asignar autoridad soberana por ese flujo | `src/lib/auth/institutionalAccountAdministration.ts` | Regla presente en código; prueba adversarial integral pendiente |
| F-08 | Existe separación de autenticación/guardas en proxy para ROOT y Studio, y validación de identidad verificada | `src/proxy.ts` | Código presente; no prueba continuidad de sesión en todas las superficies |
| F-09 | Existe contrato Method Lab que impide autopromoción de una ejecución experimental | `src/lib/method-lab/contracts.ts` | Límite de promoción presente en contrato |
| F-10 | Existe reconstrucción de Reality Chain y contraste de tiempo de conocimiento | `src/lib/graph/realityChainProjection.ts`, `src/lib/graph/knowledgeTimeContrast.ts` | Módulos localizados; cobertura y operación deben verificarse |
| F-11 | Existe un registro canónico de objetos y lógica de publicación/discovery | `src/lib/discovery/canonicalObjectRegistry.ts`, `discoveryEmitter.ts` | Registro de publicación presente; completitud institucional no demostrada |
| F-12 | Existe QA específica de perfiles e integraciones Cognitive Spine | `scripts/cognitive-spine/qa-cognitive-spine-integrated.ts` | Prueba de contrato localizada; resultado CI del corte debe anexarse |

## 3. Qué no está demostrado

| ID | Afirmación que no puede hacerse | Estado | Qué falta para demostrarla |
|---|---|---|---|
| G-01 | Todas las superficies protegidas comparten una sesión estable | NOT_OBSERVED | Matriz de rutas, pruebas browser/API, sesión válida/expirada, host apex/www |
| G-02 | Todos los componentes están inventariados y conectados | UNKNOWN | Inventario derivado de rutas, imports, APIs, DB, jobs y runtime |
| G-03 | Todos los permisos son consistentes en todas las rutas y APIs | NOT_OBSERVED | Matriz efectiva y pruebas negativas por operación |
| G-04 | Toda memoria institucional tiene procedencia, vigencia y autoridad | NOT_OBSERVED | Muestreo de registros reales y reconstrucción de lineage |
| G-05 | Todo método usado está registrado y validado | NOT_OBSERVED | Escaneo de consumidores y registro de método/versión/evidencia |
| G-06 | Los procesos de agente cierran con RETURN externo verificable | NOT_OBSERVED | Correlación de invocación, autorización, ejecución, proveedor y resultado |
| G-07 | SFI puede recuperarse de pérdida o corrupción | NOT_OBSERVED | Restauración real desde backup y verificación de integridad |
| G-08 | SFI puede operar sin intervención cotidiana del fundador | NOT_ESTABLISHED | Ejercicio de autonomía con fundador ausente y excepciones registradas |
| G-09 | SFI cumple ISO 27001, NIST CSF, ISO 42001 o EU AI Act | NOT_ASSESSED | Alcance, aplicabilidad, SoA, evaluación formal y auditoría independiente según corresponda |
| G-10 | La puntuación de madurez/autonomía es conocida | UNKNOWN | Evidencia por dimensión, escala calibrada y vetos |

## 4. Hallazgos críticos de arquitectura que deben observarse juntos

1. **Identidad y autoridad:** `src/proxy.ts` protege directamente prefijos ROOT y Studio; otras superficies pueden aplicar guardas en páginas, layouts o APIs. Por eso no basta con probar el proxy. Hay que enumerar cada endpoint y superficie y probar su autorización efectiva.
2. **Cognitive Spine:** los perfiles determinan qué contexto puede consumirse, pero la presencia de un perfil no prueba que cada consumidor lo materialice correctamente ni que el snapshot persistido coincida con el utilizado.
3. **Memoria y epistemología:** los tipos de referencia incluyen eventos, evidencia, hipótesis, memoria, decisiones, contradicciones, freezes y preguntas. La clasificación del objeto debe conservarse a través de las proyecciones; la asociación no puede elevar su estado epistemológico.
4. **Method Lab:** ejecución experimental, resultado simulado, retorno externo y promoción canónica son etapas diferentes. La ejecución no puede autopromoverse.
5. **Discovery y publicación:** el registro canónico gobierna proyecciones públicas; un objeto publicado no implica que toda su afirmación científica esté validada.
6. **Agentes y Gateway:** capacidad, credencial, scope, autorización, ejecución y retorno deben correlacionarse. La disponibilidad de un endpoint no demuestra que el grant esté correctamente aplicado.
7. **Documentación:** la documentación canónica debe apuntar a los propietarios reales de cada contrato y no copiar el mismo contenido en múltiples documentos.

## 5. Cómo obtener lo que falta

Cada brecha debe convertirse en un trabajo de evidencia, no en una afirmación de progreso:

- Identificar el objeto exacto que falta (ruta, permiso, tabla, evento, método, backup, contrato).
- Identificar su propietario y fuente de verdad.
- Identificar dependencias previas y autoridad necesaria.
- Definir prueba positiva, prueba negativa y criterio de aceptación.
- Ejecutar en entorno controlado con datos no sensibles.
- Conservar recibo, versión, fecha, resultado y limitaciones.
- Repetir en producción sólo con autorización y plan seguro.
- Registrar RETURN y relación con los hallazgos que desbloquea.

El detalle está en los registros de componentes, controles, conocimiento, métodos, autonomía y evidencia de este directorio.

## 6. Reglas de conclusión

No declarar:
- "autónomo" por tener agentes;
- "seguro" por tener autenticación;
- "validado" por tener pruebas unitarias;
- "conocimiento" por tener documentos;
- "persistido" por recibir una respuesta exitosa;
- "cumplimiento" por mapear controles a estándares;
- "aprendizaje" por producir una inferencia nueva.

La auditoría sólo se cierra cuando todos los hallazgos tienen estado, evidencia o explicación de bloqueo, impacto, responsable/autoridad y tratamiento. Las brechas aceptadas no se ocultan: permanecen como riesgo residual aprobado, con vencimiento y dueño.

## 7. Dictamen al corte

**SFI presenta arquitectura y controles parciales observables en el repositorio. Su operación transversal, seguridad integral, gobierno completo del conocimiento y autonomía institucional no están demostrados por la evidencia inspeccionada.**

El presente informe es el dictamen documental inicial del corte 2026-12-06, no una certificación ni el resultado de pruebas operativas que todavía no se han ejecutado. Debe actualizarse con los recibos de las pruebas, no reemplazarse silenciosamente.


## 8. Corrección metodológica: alcance de las afirmaciones y procedencia

Este apartado prevalece sobre cualquier formulación anterior de este informe que pueda interpretarse como estado global de un componente o como ausencia demostrada.

### 8.1 Naturaleza de los hallazgos F-01 a F-12

Las filas F-01 a F-12 son localizadores iniciales de inspección procedentes del corte documental. No deben reutilizarse como evidencia suficiente sin completar, para cada afirmación, la ruta exacta, commit, blob/hash cuando esté disponible, símbolo o sección, contenido observado y método de inspección. La mención de una ruta en la tabla no sustituye la lectura y registro de su contenido.

Las afirmaciones de existencia documental deben registrarse como DECLARED cuando sólo se encontró una declaración documental. Las afirmaciones sobre código pueden registrarse como OBSERVED únicamente cuando el archivo y el contenido fueron inspeccionados directamente en el commit identificado. Las afirmaciones sobre comportamiento en producción requieren evidencia de runtime independiente.

### 8.2 Naturaleza de G-01 a G-10

G-01 a G-10 expresan propiedades que la auditoría inicial no demostró. No constituyen declaraciones de que los mecanismos correspondientes no existan. Reescribir cada una como una pregunta verificable con:
- afirmación exacta que se quiere comprobar;
- objeto esperado y fundamento de expectativa;
- alcance de búsqueda;
- procedimiento reproducible;
- evidencia obtenida;
- estado epistemológico atómico;
- impacto y criterio de aceptación.

En particular, «inventario incompleto», «corpus no auditado», «operación no demostrada» y «conformidad no evaluada» describen límites de la auditoría, no inexistencia del objeto.

### 8.3 Estados diferentes

NOT_ESTABLISHED, NOT_CLOSED, NOT_ASSESSED, OPEN y PENDING son estados de conclusión o gestión del hallazgo, no estados epistemológicos. No deben sustituir OBSERVED, DECLARED, UNKNOWN, NOT_OBSERVED o BLOCKED en una afirmación. La autonomía y conformidad permanecen sin demostración hasta reunir evidencia de sus criterios; esto no equivale a afirmar que ninguna capacidad operativa exista.

### 8.4 Registro atómico

Cada fila de hallazgo debe descomponerse cuando contenga varias afirmaciones. Por ejemplo, «todas las superficies comparten sesión estable» exige pruebas por superficie, ruta, método de autenticación, estado de sesión y rol; un único estado global no es válido. Las conclusiones agregadas sólo se derivan después de conservar los resultados atómicos y su cobertura.

El dictamen del corte es una conclusión limitada al alcance inspeccionado. No debe ampliarse a todo SFI ni a producción sin nuevas observaciones.
