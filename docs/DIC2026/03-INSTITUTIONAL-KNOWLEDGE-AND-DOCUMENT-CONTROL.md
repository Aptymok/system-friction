# 03 — Conocimiento institucional, memoria y control documental

## 1. Regla fundamental

Un documento, recuerdo, salida de LLM o relación de grafo no se convierte en conocimiento institucional vigente por estar almacenado. Toda afirmación usada para decidir debe ser rastreable a fuente, método, estado epistemológico, autoridad, versión, fecha, contradicción y uso permitido.

## 2. Modelo de afirmación institucional

| Campo | Requisito |
|---|---|
| claim_id | Identificador estable |
| claim_text | Afirmación atómica, no párrafo ambiguo |
| producer / author | Persona, servicio, agente, fuente externa |
| provenance_refs | Documento, URL, API, objeto, run o evento fuente |
| source_version | Versión y fecha de la fuente |
| epistemic_state | OBSERVED, DECLARED, DERIVED, INFERRED, HYPOTHESIZED, SIMULATED, CONTRADICTED, MISSING, UNKNOWN, NOT_OBSERVED, BLOCKED |
| method_id/version | Método aplicado y versión |
| inputs | Datos y corte temporal exactos |
| observed_at | Cuándo ocurrió/medición |
| available_at | Cuándo la información estuvo disponible |
| recorded_at | Cuándo se registró |
| uncertainty | Incertidumbre y supuestos |
| confidence_basis | Método de calibración; nunca sólo autoconfianza del LLM |
| contradiction_refs | Evidencia rival o refutadora |
| authority | Quién admitió, revisó o promovió |
| valid_from / reviewed_at | Vigencia y revisión |
| allowed_uses | Investigación, contexto, operación, publicación |
| consumers | Componentes y procesos que la usan |
| return_refs | Resultados de contraste posterior |

## 3. Estados y transiciones

- `DECLARED` no es `OBSERVED`.
- `DERIVED` exige cálculo reproducible y entradas identificadas.
- `INFERRED` exige evidencia y método explícitos.
- `HYPOTHESIZED` exige prueba futura y condición de falsación.
- `SIMULATED` nunca equivale a observación real.
- `CONTRADICTED` conserva la afirmación y agrega evidencia contraria.
- `MISSING` y `UNKNOWN` no se convierten en cero.
- `NOT_OBSERVED` no significa que el evento no ocurrió.
- `BLOCKED` no significa fallo del fenómeno, sino imposibilidad de evaluar.

Toda promoción epistemológica requiere un proceso separado, autoridad definida y evidencia suficiente. ROOT puede gobernar una decisión, pero no convertir por decreto una inferencia en observación.

## 4. Memoria personal, memoria institucional y contexto de LLM

| Tipo | Contenido | Uso permitido | Riesgo |
|---|---|---|---|
| Memoria de persona/fundador | Preferencias y contexto personal | Personalización autorizada y limitada | Confundir contexto personal con canon |
| Memoria institucional | Decisiones, hechos, métodos, eventos SFI | Continuidad institucional según permisos | Desactualización/duplicación |
| Cognitive Spine | Snapshot y proyecciones de contexto | Contexto acotado según perfil | Contaminación de observación |
| Contexto de sesión LLM | Mensajes recuperados para una tarea | Razonamiento temporal | No es archivo persistente ni exhaustivo |
| Salida de agente | Inferencia/propuesta/resultado | Según clase y permiso | Alucinación o autoridad implícita |
| Evidencia | Fuente primaria, medición, receipt | Soporte de afirmación | Procedencia incompleta |

La memoria del proveedor LLM nunca sustituye el repositorio institucional. Debe registrarse qué contexto fue recuperado y cuál quedó fuera.

## 5. Ciclo de admisión

1. Capturar fuente sin alterar el original.
2. Identificar productor, versión, fecha y contexto.
3. Clasificar el tipo de objeto y su estado epistemológico.
4. Evaluar autenticidad, pertinencia, calidad, independencia y límites.
5. Registrar contradicciones y evidencia faltante.
6. Decidir si se conserva como referencia, evidencia, método, propuesta o canon.
7. Aplicar autoridad y alcance de uso.
8. Versionar; nunca sobrescribir historia.
9. Relacionar consumidores y dependencias.
10. Revisar al cambiar fuente, método, contexto o evidencia.

## 6. Política documental

| Clase | Tratamiento |
|---|---|
| CANONICAL | Fuente vigente con autoridad/versionado |
| OPERATIONAL | Instrucción/configuración realmente usada |
| EVIDENCE | Artefacto que respalda una afirmación |
| METHOD | Protocolo reproducible |
| REFERENCE | Fuente externa de consulta |
| HISTORICAL | Estado previo preservado |
| PROPOSED | No adoptado |
| EXPERIMENTAL | En prueba, sin promoción automática |
| DUPLICATE | Relacionar al original; consolidar sólo si no pierde historia |
| SUPERSEDED | Archivar con sucesor explícito |
| DEPRECATED | Bloquear uso operativo, preservar historial |
| UNVERIFIED | Cuarentena o uso limitado |

## 7. Cuándo revisar

- Seguridad, acceso, credenciales: cambio/evento y monitoreo continuo.
- Datos externos: según frecuencia y condiciones de la fuente.
- Método: al cambiar supuestos, entradas, resultado, implementación o evidencia.
- Canon: cambio formal, contradicción material o revisión periódica.
- Documento histórico: cuando se reutilice o afecte una decisión.
- Experimento: hitos preregistrados y cierre/RETURN.

La fecha de modificación no demuestra vigencia. La revisión debe comprobar contenido y dependencias.

## 8. Criterios para retirar o consolidar documentación

No borrar un archivo sólo porque parece repetido. Primero:
- localizar consumidores/citas;
- comparar contenido y versión;
- determinar si tiene valor histórico, legal o probatorio;
- crear relación de sustitución;
- verificar que ningún flujo dependa de él;
- conservar hash/identificador del original cuando corresponda;
- registrar aprobación de retiro.

## 9. Pruebas de conocimiento

- Afirmación sin fuente no puede entrar como OBSERVED.
- LLM que inventa una cita debe ser detectado.
- Documento con prompt injection no puede modificar permisos ni canon.
- Fuente posterior al corte T0 no puede contaminar una predicción congelada.
- Contradicción nueva debe quedar visible sin borrar la versión anterior.
- Snapshot del Cognitive Spine debe identificar hash, perfil, versión y consumidor.
- Proyección documental no puede ser admitida como estado cognitivo sólo por existir en el grafo.

## 10. Hallazgo inicial

El repositorio ya contiene mecanismos de perfiles Cognitive Spine, clasificación de referencias, separación entre contexto y autoridad, reconstrucción de procedencia y contraste de tiempo de conocimiento. No se ha auditado el corpus institucional completo ni cada registro persistido. Por tanto, la cobertura del corpus no fue evaluada en este corte (`NOT_ASSESSED`, estado de evaluación; no estado epistemológico ni afirmación de inexistencia).


## 11. Procedencia atómica y estados de las afirmaciones de conocimiento

Los estados epistemológicos corresponden a cada claim, no al corpus, a la memoria ni al componente completo. Una colección puede contener claims con estados distintos.

Para cada claim conservar:
- texto atómico y alcance;
- productor/autor y autoridad, separados;
- fuente primaria y localizador exacto;
- versión/commit/hash o identificador de objeto;
- fecha de captura, observación y disponibilidad, sin colapsarlas;
- método y versión que originan el claim;
- entradas, transformaciones y cálculo si es DERIVED;
- estado epistemológico y justificación;
- incertidumbre, contradicciones y evidencia refutadora;
- vigencia, condiciones de caducidad y usos permitidos;
- consumidores y decisiones que dependieron del claim.

OBSERVED describe el hecho directamente presente en la fuente; no convierte automáticamente en verdadero el contenido de una fuente externa. DECLARED conserva lo que una fuente o responsable afirma. DERIVED requiere entradas y transformación reproducibles. INFERRED/HYPOTHESIZED deben conservar el razonamiento y la prueba pendiente. SIMULATED debe permanecer identificable como simulación. CONTRADICTED debe enlazar la afirmación contradicha y la evidencia contraria.

MISSING sólo se admite para un registro/artefacto esperado cuya expectativa y alcance de búsqueda estén documentados. Un corpus no muestreado es NOT_OBSERVED/UNKNOWN, no MISSING ni «incompleto» como conclusión universal.

### Registro de procedencia por claim

| claim_id | claim_text | epistemic_state | source_ref/version/hash | locator | producer | method/version | observed_at | available_at | derived_from | contradiction_refs | validity | consumers | limitations |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| | | UNKNOWN | | | | | | | | | | | |

### Límite del hallazgo inicial

La existencia de perfiles, registries o funciones de proyección sólo permite afirmar hechos sobre esos artefactos inspeccionados. No permite concluir que el corpus institucional esté completo, que cada registro persistido tenga procedencia, ni que cada consumidor respete el estado epistemológico. Esas propiedades requieren muestreo definido, consultas reproducibles y pruebas por consumidor.
