# 06 — Registro de evidencia, hallazgos y RETURN

Este documento es el registro de trabajo. No rellenar con supuestos. Crear una fila por evidencia, hallazgo, prueba y retorno.

## 1. Registro de evidencia

| evidence_id | claim/control | source URI/path | source version/hash | producer | captured_at | observed_at | available_at | epistemic state | method/version | limitations | integrity check |
|---|---|---|---|---|---|---|---|---|---|---|---|
| E-BASE-001 | Arquitectura y escenas declaradas | `README.md` | blob visible en main | repositorio | 2026-12-06 | n/a | 2026-12-06 | DECLARED | lectura documental | No prueba runtime | Git blob |
| E-BASE-002 | Perfiles Cognitive Spine | `src/core/cognitive-spine/profiles/registry.ts` | blob visible en main | código | 2026-12-06 | n/a | 2026-12-06 | OBSERVED | inspección estática | No prueba consumo runtime | Git blob |
| E-BASE-003 | Integraciones Cognitive Spine | `src/core/cognitive-spine/surfaceIntegrationRegistry.ts` | blob visible en main | código | 2026-12-06 | n/a | 2026-12-06 | DECLARED | contrato de integración | Requiere verificación por consumidor | Git blob |
| E-BASE-004 | Guardas de sesión ROOT/Studio | `src/proxy.ts` | blob visible en main | código | 2026-12-06 | n/a | 2026-12-06 | OBSERVED | inspección estática | Otras superficies tienen guardas propias por investigar | Git blob |
| E-BASE-005 | Restricción de autoridad institucional | `src/lib/auth/institutionalAccountAdministration.ts` | blob visible en main | código | 2026-12-06 | n/a | 2026-12-06 | OBSERVED | inspección estática | Requiere test de rutas alternativas | Git blob |
| E-BASE-006 | Límite de autopromoción Method Lab | `src/lib/method-lab/contracts.ts` | blob visible en main | código | 2026-12-06 | n/a | 2026-12-06 | OBSERVED | inspección estática | Cobertura de transición pendiente | Git blob |
| E-BASE-007 | Reality Chain / knowledge time | `src/lib/graph/realityChainProjection.ts`, `knowledgeTimeContrast.ts` | blob visible en main | código | 2026-12-06 | n/a | 2026-12-06 | OBSERVED | inspección estática | Prueba con datos reales pendiente | Git blob |
| E-BASE-008 | Convergencia experimental y retorno | `docs/research/SFI-THREE-EXPERIMENTS-CONVERGENCE.md` | blob visible en main | documentación | 2026-12-06 | n/a | 2026-12-06 | DECLARED | lectura documental | No sustituye resultados independientes | Git blob |

## 2. Registro de hallazgos

| finding_id | description | severity | status | evidence_refs | affected_components | dependency | required_action | owner/authority | acceptance | due/review |
|---|---|---|---|---|---|---|---|---|---|---|
| FND-001 | Inventario transversal de rutas, APIs y guardas no concluido | High | OPEN | E-BASE-004 | Auth, ROOT, Studio, Field, Lab, Observatory | repo + DB + runtime access | Enumerar y probar ruta×rol | asignar | Todas las superficies tienen owner y pruebas | |
| FND-002 | Sesión transversal no probada en navegador y API | Critical | OPEN | E-BASE-004 | Auth y superficies protegidas | proveedores y despliegue | E2E login/refresh/logout/expiry/host | asignar | Suite completa y producción observada | |
| FND-003 | Corpus de memoria institucional no auditado | High | OPEN | E-BASE-002, E-BASE-003 | Cognitive, Spine, Memory, Studio, Lab | DB/library/records | Muestreo y lineage completo | asignar | claims seleccionadas reconstruibles | |
| FND-004 | Mapa de permisos integral no probado | Critical | OPEN | E-BASE-005 | ROOT, APIs, Gateway, Agents | perfiles/grants/RLS | pruebas positivas/negativas | asignar | cero escalada no autorizada | |
| FND-005 | Operación y retorno de agentes no demostrados transversalmente | High | OPEN | E-BASE-008 | Agents, Gateway, Lab | tool providers | correlación end-to-end | asignar | receipt y resultado independiente | |
| FND-006 | Backup/restore no observado | Critical | OPEN | none | DB, storage, evidence | proveedores/backup | restore drill | asignar | integridad y RPO/RTO observados | |
| FND-007 | Conformidad de estándares no evaluada | High | OPEN | none | organización completa | scope/legal/SoA | aplicabilidad y gap assessment | asignar | informe de evaluación | |

## 3. Registro de prueba

| test_id | control | environment | commit/deployment | principal/role | setup | expected | observed | result | artifact | limitations | retest |
|---|---|---|---|---|---|---|---|---|---|---|---|
| | | | | | | | | NOT_OBSERVED | | | |

## 4. Registro de RETURN

| return_id | action/run | authorized_by | execution_receipt | external_observation | persistence_receipt | outcome | contradiction | learning_candidate | promotion_authority |
|---|---|---|---|---|---|---|---|---|---|
| | | | | | | UNKNOWN | | | |

## 5. Cierre de hallazgo

Un hallazgo sólo puede cerrarse con:
- evidencia primaria;
- criterio de aceptación satisfecho;
- prueba repetible;
- impacto residual;
- dependencias comprobadas;
- aprobación cuando corresponda;
- relación con controles y componentes afectados.

Un mensaje de éxito de Action no equivale a persistencia. Una ejecución no equivale a resultado externo. Una respuesta de API no equivale a verificación independiente.


## 6. Corrección de procedencia y estados del registro inicial

Las filas E-BASE-001 a E-BASE-008 son referencias de línea base heredadas. La expresión «blob visible en main» no es una versión/hash inmutable suficiente. Antes de usar una fila como evidencia de cierre, completar commit exacto, blob SHA, ruta, símbolo/líneas, método de captura y limitaciones. Si esos datos no se recuperan, la fila funciona como localizador y no como evidencia primaria completa.

Los estados de las filas de evidencia son epistemológicos; los estados de hallazgo (OPEN, IN_PROGRESS, BLOCKED, MITIGATED, CLOSED) son de gestión. Mantenerlos en campos separados. NOT_OBSERVED debe ser un estado válido para registrar pruebas no ejecutadas; no sustituirlo por UNKNOWN cuando se sabe que la prueba no se ejecutó.

Los hallazgos FND-001 a FND-007 son temas de investigación/gestión. Su redacción no prueba ausencia de implementación. En particular, «none» en evidence_refs significa que no se adjuntó evidencia al registro inicial, no que el objeto no exista.

### Campos obligatorios ampliados

| evidence_id | atomic_claim | epistemic_state | source_system | repository/commit | path/object_id | blob/hash | locator | captured_by/method | captured_at | observed_at | available_at | scope | exclusions | integrity_ref | limitations |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| | | UNKNOWN | | | | | | | | | | | | | |

| finding_id | atomic_claim | lifecycle_status | epistemic_state | evidence_refs | search_scope | search_method | impact | owner | authority | acceptance_criteria | residual_risk |
|---|---|---|---|---|---|---|---|---|---|---|---|

### Reglas para registrar pruebas y RETURN

Una prueba debe identificar el requisito exacto, versión de implementación, entorno, caller, principal, configuración, datos/fixtures, comando o procedimiento, resultado esperado, resultado observado, salida íntegra y limitaciones. Una prueba localizada pero no ejecutada queda NOT_OBSERVED.

RETURN debe enlazar con el run/action original mediante identificador correlacionable y distinguir:
- recibo de invocación;
- resultado de ejecución;
- resultado del proveedor/fuente externa;
- confirmación de persistencia;
- contraste independiente;
- aprendizaje candidato y autoridad de promoción.

No completar un RETURN con una respuesta textual del agente sin recibo y fuente de contraste.
