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


## 7. Addendum — G-01, F-07 y F-09 (2026-12-06)

### Evidencia primaria incorporada

| evidence_id | afirmación atómica | estado | fuente / versión | blob SHA | localizador y límite |
|---|---|---|---|---|---|
| E-G01-01 | El proxy aplica gate de sesión central a prefijos ROOT y Studio; excluye otras rutas y hace bypass temprano para world-vector. | OBSERVED | `src/proxy.ts`, commit `068cd3f` | `cbe27d3c470c6586099d72dccd1e22510389e065` | líneas 196–229, 304. No prueba guards de cada handler. |
| E-G01-02 | La cookie Neon se emite con HttpOnly, Secure condicionado a producción, SameSite=Lax, Path=/ y Max-Age de siete días; Domain no se configura. | OBSERVED | `src/runtime/supabase/server.ts`, commit `068cd3f` | `048422411e95c0afc7fc347cff0deb15c3c9da76` | líneas 42–87. Al no existir Domain, es host-only. |
| E-G01-03 | El cliente y servidor Supabase no fijan cookieOptions/Domain propios; los atributos de cookie se delegan a @supabase/ssr. | OBSERVED | `src/runtime/supabase/client.ts`, `server.ts`, commit `068cd3f` | `152de6844a4991443ae3dac50c2df6c85e162e14`; `048422411e95c0afc7fc347cff0deb15c3c9da76` | client línea 12; server líneas 303–324. No atribuir valores concretos de SameSite/Secure/HttpOnly sin inspeccionar la versión de librería en runtime. |
| E-G01-04 | Los callbacks alternativos conservan `next` y el callback valida destino same-origin antes de redirigir. | OBSERVED | commit `34beb007dfffa6668ccc2be375bd8a5cfc36ed8d` | AlternativeSignIn `b9b5d007e836ab8a11b8d63901df6acf387b0a96`; AuthCallbackSurface `2731e583f02dfc9c80cf9152d2fe1f8254b40716`; LoginSurface `abac33eb8aaddc2aea0b2f0bd805e0b3bc566e49` | AlternativeSignIn líneas 9–29, 56–73; AuthCallbackSurface líneas 6–77. CI run `47718147866`. |
| E-F07-01 | La ruta antigua de suscripción comprobaba sólo `profile.role === 'root'` antes de actualizar `module_access`. | OBSERVED | `src/app/api/subscription/route.ts`, commit `8eeb091353043d148652b24e6ae1994d6800ef51` | `934ea3ea335957bdef074297bd3abba58e064ace` | Líneas 35–56 en la versión inspeccionada. Permitía que un perfil root heredado intentara asignar `full_access`. |
| E-F07-02 | La ruta final exige `requireFounder()`, usa escritura de servicio después del gate, verifica resultado y rechaza flags institucionales/soberanos. | OBSERVED | `src/app/api/subscription/route.ts`, commit `068cd3f` | `cce65ef47eaa87e32ddd5b3131b66cccf7eb7aa3` | GET usa `context.isRoot`; POST líneas 39–78. No prueba RLS/DB en producción. |
| E-F07-03 | La administración institucional exige `requireFounder()`, protege al fundador y fuerza flags soberanos a false para cuentas institucionales. | OBSERVED | `src/lib/auth/institutionalAccountAdministration.ts`, commit `068cd3f` | `752f96969beaee30e4def4de171e6208795ac811` | líneas 23–75, 82–198. |
| E-F07-04 | La resolución de fundador acepta identidad canónica/configurada o perfil explícitamente soberano (role root/system + full_access true, fuera de miembros registrados). | OBSERVED | `src/lib/system/access/founderAuthority.ts`, commit `068cd3f` | `72f772bb77840cf0c0202e31e21ec489b5866dd1` | líneas 78–108. Este camino explica por qué la ruta antigua era material. |
| E-F09-01 | El contrato institucional fija epistemicClass SIMULATED y promotionAllowed false; el validador rechaza autopromoción. | OBSERVED | `src/lib/method-lab/contracts.ts`, commit `068cd3f` | `18a04ab04eac902901f879fc83a3d20ae923493b` | líneas 28–56. Validador de aplicación, no trigger DB. |
| E-F09-02 | Los runners institucionales MIHM y simulation construyen envelopes mediante assertMethodLabRunEnvelope. | OBSERVED | `simulationRun.ts`, `mihmFoundationDiagnosticRun.ts`, commit `068cd3f` | `4e3a093d3bd02ac885c41821a6cf0d9e6fb666f4`; `c5671ab117f91ccc4489722b55c1dad0b96dbe22` | simulationRun línea 124; MIHM runner línea 43. |
| E-F09-03 | La ruta UI Method Lab persiste el run sólo después de assertMethodLabExperimentRun. | OBSERVED | `experimentContract.ts`, `experimentPersistence.ts`, `uiExecution.ts`, commit `068cd3f` | `6bbd9012b44524e2df03059b865a7d83b726d992`; `d61624e161f39dcec743b0923275ef689ed65168`; `7e5ca7907acc8b40136f2cc7b20ba3af38650f39` | experimentContract líneas 188–218; experimentPersistence líneas 382–425; uiExecution líneas 59–165. |
| E-F09-04 | Personal Lab escribe registros privados SIMULATED con promotionAllowed false; no se encontró ruta de promoción canónica asociada a ese registro. | OBSERVED | `cognitiveWorkspace.ts`, commit `068cd3f` | `438449b5fbeb8630b007800d14dfaa9a84607a62` | líneas 347–469. No es el MethodLabRunEnvelope institucional. |

### Actualización de hallazgos

| finding_id | estado de gestión | estado epistemológico | resultado / acción pendiente |
|---|---|---|---|
| FND-002 / G-01 | OPEN; punto de navegador BLOCKED_EXTERNAL | OBSERVED para código; NOT_OBSERVED para runtime | Se corrigió pérdida de `next` en callbacks. Host-only cookies y ausencia de redirect canónico dejan continuidad apex/www sin resolver. |
| FND-004 / F-07 | MITIGATED_IN_CODE; no CLOSED | OBSERVED para el gate de código; NOT_OBSERVED para DB adversarial | La ruta de suscripción ya no acepta sólo role=root, requiere fundador y rechaza flags soberanos. Falta probar RLS/DB y todas las rutas de escritura en producción. |
| FND-009 / F-09 | NO_BYPASS_FOUND_IN_INSPECTED_CALLERS | OBSERVED para callers revisados | No se halló autopromoción de SIMULATED; falta prueba de que ningún trigger/policy o escritura externa a estos callers pueda eludir los contratos. |

### Pruebas CI y límites

| test_id | commit | run / job | resultado observado | limitación |
|---|---|---|---|---|
| T-MIHM-L6 | `8eeb091` | `47716736436` / `146294659543` | SUCCESS; QA MIHM, typecheck y build SUCCESS | CI del contrato; no navegador ni runtime. |
| T-F07-GATE | `567964f` | `47717794515` / `146298076665` | SUCCESS; QA founder-only, typecheck y build SUCCESS | No DB adversarial. |
| T-G01-CALLBACK | `34beb00` | `47718147866` / `146299216898` | SUCCESS; QA callback, typecheck y build SUCCESS | No proveedor externo/navegador. |
| T-F07-WRITE | `9608fbe` | `47718561637` / `146300541463` | SUCCESS; QA, typecheck y build SUCCESS | No confirmación de persistencia en DB de producción. |
| T-F07-NO-SOVEREIGN-FLAGS | `068cd3f` | `47718891961` / `146301595658` | SUCCESS; QA, typecheck y build SUCCESS | No prueba de intento adversarial en producción. |
| T-G01-BROWSER | `068cd3f` | NOT RUN | BLOCKED_EXTERNAL | Requiere navegador y configuración desplegada real. |
| T-F07-RLS / T-F09-DB | `068cd3f` | NOT RUN | NOT_OBSERVED | Requiere pruebas de políticas/triggers y datos de DB. |

No se registra RETURN externo para estas pruebas: son recibos de CI, no resultados de proveedor ni persistencia productiva.


## Actualización de ejecución — 2026-12-06

**Corte de código:** `068cd3f9b92c26a99377b296339d875d7809b368` (rama `main`). Esta actualización complementa la inspección documental original; no reescribe su corte histórico.

| Tramo | Commit de código | SFI Verify run | Job principal | Job Studio | QA focal | Typecheck | Build | Resultado |
|---|---|---:|---:|---:|---|---|---|---|
| Nivel 6 MIHM readback | `8eeb091353043d148652b24e6ae1994d6800ef51` | `47716736436` | `146294659543` | `146294659279` | SUCCESS, paso 13 | SUCCESS | SUCCESS | SUCCESS |
| Gate de autoridad de suscripción | `567964f4cabfbb143788f12a4d19e25448918172` | `47717794515` | `146298076665` | `146298076323` | SUCCESS, paso 12 | SUCCESS | SUCCESS | SUCCESS |
| Continuidad del destino en callbacks | `34beb007dfffa6668ccc2be375bd8a5cfc36ed8d` | `47718147866` | `146299216898` | `146299216658` | SUCCESS, paso 12 | SUCCESS | SUCCESS | SUCCESS |
| Escritura de suscripción verificada | `9608fbe3a624510b2483df269f27b40e94a71702` | `47718561637` | `146300541463` | `146300541231` | SUCCESS, paso 12 | SUCCESS | SUCCESS | SUCCESS |
| Bloqueo de flags soberanos en suscripción | `068cd3f9b92c26a99377b296339d875d7809b368` | `47718891961` | `146301595658` | `146301595311` | SUCCESS, paso 12 | SUCCESS | SUCCESS | SUCCESS |

Todos los runs anteriores terminaron con conclusión `success`. El paso de diagnóstico de typecheck quedó `skipped` porque typecheck no falló; no se contabiliza como fallo.

### Estado al corte

- **Nivel 6 del incidente MIHM:** cerrado para el alcance CI del commit indicado.
- **F-07 / autoridad:** el gate basado sólo en `role === 'root'` de la ruta de suscripción fue sustituido por `requireFounder()`. La escritura usa cliente de servicio sólo después de verificar autoridad y confirma error/ausencia de perfil. Los flags soberanos/institucionales no pueden asignarse desde esa ruta. Estado: mitigado en código y verificado por QA/typecheck/build; no equivale a prueba adversarial de RLS/DB en producción.
- **F-09 / Method Lab:** no se encontró un caller institucional que promueva directamente un run `SIMULATED`. Los dos runners institucionales usan `assertMethodLabRunEnvelope`; el flujo UI usa `assertMethodLabExperimentRun` antes de persistir. El Personal Lab es un flujo privado separado y mantiene `promotionAllowed: false`. No se inspeccionaron triggers/policies DB como control universal.
- **G-01 / autenticación:** el callback de métodos alternativos ahora conserva y valida el destino interno. La continuidad entre apex y www sigue abierta: la cookie Neon es host-only, Supabase no declara Domain en sus wrappers y no hay redirect canónico en `next.config.js`/`vercel.json`. Requiere definir política de host/cookie y prueba real en navegador/despliegue.

**NOT_OBSERVED / BLOCKED_EXTERNAL:** sesión real en navegador, refresh/expiry/logout entre apex y www, configuración efectiva de Vercel y allowlists del proveedor de identidad, persistencia/RLS de producción, pruebas negativas de asignación de privilegios en DB y restauración/RETURN externo. No se afirma que CI haya observado esos comportamientos.

## Addendum — ciclo único de cierre 2026-12-07

Fuente de código: `88c45422c4e6925fdf254f84e0a9342f426662d4`. SFI Verify: run `47753221242` = `SUCCESS`. Inventario estático: artifact ID `16031246041`.

### E-FND-002 — acceso y ciclo de sesión
El operador confirmó acceso real: `OBSERVED`. No se repitió recuperación. Refresh, expiración, logout y continuidad apex/www siguen `NOT_OBSERVED`.

### E-FND-004 — permisos
La migración aplicada en Supabase se sincronizó sin reejecutarla: `20261207035519_revoke_client_access_sfi_proposal_alignment.sql`, blob `96ce918b6c1fe8c428d931185f6b6a799726738a`. La protección de persistencia de `/api/world-vector/today` está en commit `d22adb3ce76bd1c7d4a4c8d6f99f34f478d0aca7`, CI run `47752402574` = `SUCCESS`.

### E-GEO — canonicalización y estado de despliegue
La normalización simétrica de dominio y la aserción del sitemap están corregidas. Run `47753221242` valida QA/typecheck/build. Deployment `dpl_CeSbQwDjEKrhJ6YY5hhvMG47XpWt` sirve el commit `88c45422c4e6925fdf254f84e0a9342f426662d4), pero su última lectura fue `BUILDING`; producción GEO queda `NOT_OBSERVED` hasta `READY` y lectura HTTP posterior.

### E-FND-001 — inventario de superficies
Artefacto estático `sfi-route-api-authority-inventory`, ID `16031246041`, commit `88c45422c4e6925fdf254f84e0a9342f426662d4`: 47 páginas, 421 API routes; 137 señales de guard local, 7 prefijos proxy, 324 sin señal estática, 79 escrituras sin señal estática de guarda, 33 escrituras con señal y 70 superficies con señal de RETURN. Es un inventario de patrones, no una certificación de permisos efectivos. Requiere revisar los 79 casos de escritura y las dependencias indirectas.

### E-MIHM / Atractor
Canon institucional: `Φ_SFI = clamp01((IHG × NTI)/(1+LDI)+ξ)`; no es intercambiable con `Φ_H`, `Φ_S`, `Φ_F` o `Φ_W`. El runtime deriva indicadores desde señales operativas/proxies, no desde una calibración multivariada oficial. Las 44 filas de `sfi_indicator_snapshots` tienen `source_status=failed`; no son base admisible para una lectura empírica Φ_SFI. Atractor: siete dimensiones, una con soporte, seis sin evidencia, cobertura 0.1429, sin umbrales canónicos y snapshot con `evidence_refs=[]`. El soporte de continuidad es un recuento derivado, no una trayectoria individual enlazada en ese snapshot.

### E-MethodLab — modos y poda
`sfi_lab_analyses`: 6 filas, todas `SIMULATED` (3 sociotechnical, 3 MIHM diagnostic). `sfi_institutional_experiments` y tablas de Cognitive Lab inspeccionadas: 0. `prospect_research_runs`: 8, que son descubrimientos de prospectos y no experimentos. `sfi_cognitive_twin_runs`: 639, fuera de Method Lab. La referencia a ~40 experimentos no se reproduce; no se borró ni archivó nada. El carril `SYNTHETIC_TEST` está identificado; P4 está tipado como `LIVE_PROSPECTIVE`; `CALIBRATION_HISTORICAL` no tiene una ejecución demostrada con train/holdout y procedencia completa. Integración de carriles en el contrato general UI: parcial.

### E-38-HYP — outcomes inconclusos
38 outcomes reconciliados con 38 registros de auditoría `sfi_audit_events`:
- 9 `UNFALSIFIABLE_DESIGN_FLAW`.
- 29 `AWAITING_OUTCOME` / `BLOCKED_ASSESSMENT_ENGINE`, pese a observaciones posteriores a T0 en sus ventanas; no hubo evaluador gobernado disponible.
- 0 `CONFIRMED`, 0 `REFUTED`, 0 `PARTIALLY_CONFIRMED`.
- 0 Learning Events nuevos.
No se añadió evidencia inexistente ni se convirtió el estado administrativo en conclusión empírica.

### Estado de despliegue
Production anterior sigue siendo `dpl_EXehA4qmvHPvgLuVLBpj9z51xxXX` (`READY`, commit `81b73b8b3a02afd75be2d150ed3f0ca7314991f3`). Deployment nuevo `dpl_CeSbQwDjEKrhJ6YY5hhvMG47XpWt` (commit `88c45422c4e6925fdf254f84e0a9342f426662d4`) estaba `BUILDING` en la última lectura. No afirmar alias ni HTTP de la nueva versión hasta comprobarlos.


## Addendum — FND-004 / FND-003 cierre de auditoría — 2026-12-07

### FND-004 — revisión individual de las 79 señales de escritura sin guarda estática

**Corte inspeccionado:** commit `576d535c8a654b9b29ca2e6c6ee39bb89990cd85`, inventario CI `sfi-route-api-authority-inventory`, artifact `16033154470`, SHA-256 `ecce28536bfb1f279311384f31d0bf254fa1ae0dcc80b77d98c4bd05b96276e4`. El inventario contiene 421 API routes; 79 tenían señal estática de escritura sin guard local. Se revisaron sus dependencias de autorización y el comportamiento de runtime en el alcance de la auditoría.

| Clasificación final | Rutas | Regla de clasificación |
|---|---:|---|
| `SAFE_PROTECTED_INDIRECT` | 75 | La autoridad se comprueba en helpers de sesión/rol, firma de cron/webhook o control de DB/RLS; el detector estático no ve el gate indirecto |
| `SAFE_INTENTIONAL_PUBLIC_WRITE` | 2 | Contacto y newsletter; escritura pública deliberada, validación de entrada y admisión limitada contra abuso |
| `EXPOSED_WRITE_VULNERABILITY` | 0 | No se confirmó una ruta anónima/no privilegiada que escribiera estado protegido sin autoridad |
| `DEAD_OR_STUB_ROUTE` | 2 | Señal de escritura sin efecto persistente útil en runtime o ruta obsoleta/expirada |
| **Total** | **79** | Las cuatro cubetas son exhaustivas y mutuamente excluyentes |

Rutas que sustentan la cubeta `DEAD_OR_STUB_ROUTE`: `/api/internal/continuity-closure-once` conserva una autorización temporal con expiración fija en 2026-09-25; `/api/studio/implement` ejecuta una cadena exploratoria y devuelve un handoff de campo, pero no persiste la escritura que el patrón estático había señalado. La ruta distinta `/api/internal/closure-once` no se agrupó aquí: exige nonce hash, scope y expiración comprobables en el ciclo.


**Cambios de seguridad:** commit `1c2c4dcaebcece88e1005fa9165f11ceb93e46de` añade admisión protegida contra abuso para los dos formularios públicos; commit `7091871c46eee7ef26c6f949e878bedab1f49344` añade prueba del formato/hash de admisión; commit `576d535c8a654b9b29ca2e6c6ee39bb89990cd85` alinea el nombre de migración aplicada. Migración Supabase `20261207054409_sfi_public_intake_rate_limit_v1` verificada en `supabase_migrations.schema_migrations`.

**Verificación:** SFI Verify run `47759175936`, job `146429386551`, conclusión `SUCCESS`. QA focal “Verify API write authority and public intake rate admission” = SUCCESS; typecheck = SUCCESS; build = SUCCESS. La misma ejecución generó y subió el inventario (pasos 97–98). Production: deployment `dpl_Bh2EBZVpS1Xk1kTAruyEBJp17p8p`, `READY`, alias apex/www, commit de código `6ddfea1c56b235348de83631d423f403433f48da`.

**Límite:** la cubeta SAFE_PROTECTED_INDIRECT confirma los gates encontrados para estas rutas, no una certificación universal de todas las políticas RLS, credenciales de servicio, configuraciones externas o combinaciones de runtime. No se registraron vulnerabilidades confirmadas; tampoco se afirma que el análisis estático por sí solo pruebe seguridad.

### FND-003 — readjudicación histórica del batch `3d91e901-c930-44d2-a22b-006b99bde66a`

**Regla aplicada:** las 29 hipótesis son legacy y ninguna tiene `testContract` moderno computable. La evaluación se limitó a sus señales congeladas en T0 y a observaciones de dominio posteriores a T0 dentro de la ventana original. No se fabricó un contrato retroactivo ni se convirtió una observación genérica en evidencia de otro dominio.

**Cobertura temporal y de dominio (consulta Supabase ejecutada):** 29/29 tienen observaciones genéricas; 29/29 tienen observaciones cuyo `affected_systems` intersecta el dominio declarado; 0/29 carecen de observaciones de dominio. Total recuperado en la consulta: 26,463 observaciones genéricas, 19,787 observaciones de dominio y 19,802 lecturas de fricción asociadas. Por tanto, ninguna hipótesis se etiquetó como `INSUFFICIENT_DOMAIN_OBSERVATIONS` sólo por ausencia de datos: la falta de una respuesta evaluadora válida no equivale a falta de observaciones.

**Resultados persistidos y auditados:** 27/29 hipótesis tienen un nuevo outcome de la versión `legacy-frozen-signal-adjudication+domain-friction-audit-v2` y un evento `WORLD_HYPOTHESIS_OUTCOME_HISTORICAL_READJUDICATED`. Distribución de esas 27:

| Outcome legacy | Hipótesis |
|---|---:|
| `VALIDATED` | 4 |
| `PARTIALLY_VALIDATED` | 3 |
| `CONTRADICTED` | 8 |
| `INCONCLUSIVE` con evidencia enlazada | 12 |
| **Readjudicadas** | **27** |

Los 27 eventos contienen 161 referencias a `source_observations` y 161 referencias a `world_friction_readings`. La consulta a `world_learning_events` devuelve 0 para este batch. Es el límite explícito del adjudicador legacy: no genera Learning Events ni acuña un `testContract` retrospectivo. No se traducen automáticamente estos outcomes a `CONFIRMED`/`REFUTED`, porque el evaluador usa una taxonomía legacy distinta.

**Dos hipótesis no readjudicadas:** `e8058914-224c-4633-9457-c50ae9627b01` y `edb4c046-2e0c-4435-bf3c-60c498acdcad`. El modelo devolvió una respuesta que no pasó el parser JSON en los intentos individuales y agrupados; los workflows reportaron `legacy_assessment_invalid`, `writesPerformed=false`, cero audit events y cero Learning Events para esos intentos. Sus filas de outcome anteriores siguen como `INCONCLUSIVE` con `evidence_ids=[]`, evaluadas el 2026-12-07 06:03:53 UTC; no son resultados de esta readjudicación. La consulta de dominio recupera 785 observaciones y 785 lecturas de fricción para la primera, y 400 observaciones y 400 lecturas para la segunda. Permanecen sin una nueva adjudicación válida: no son refutadas, confirmadas ni “sin observaciones”.

**Consultas SQL de control ejecutadas en Supabase** (proyecto `nwrmbkgsnrhdscnsyoko`):

```sql
-- Cobertura de observaciones por ventana original y dominio declarado.
WITH targets AS (
  SELECT DISTINCT h.id, h.cutoff_at, h.validation_starts_at,
         h.validation_ends_at,
         ARRAY(SELECT jsonb_array_elements_text(
           CASE WHEN jsonb_typeof(h.predicted_trajectory->'affectedSystems')='array'
                THEN h.predicted_trajectory->'affectedSystems'
                ELSE '[]'::jsonb END)) AS systems
  FROM public.sfi_audit_events a
  JOIN public.world_hypotheses h ON h.id::text = a.target_id
  WHERE a.action = 'WORLD_HYPOTHESIS_OUTCOME_RECONCILIATION'
    AND a.context->>'batch_id' = '3d91e901-c930-44d2-a22b-006b99bde66a'
    AND a.after_state->>'classification' = 'BLOCKED_ASSESSMENT_ENGINE'
), counts AS (
  SELECT t.id,
    (SELECT COUNT(*) FROM public.world_source_observations s
      WHERE s.fetched_at > t.cutoff_at
        AND s.fetched_at >= t.validation_starts_at
        AND s.fetched_at <= t.validation_ends_at) AS generic_n,
    (SELECT COUNT(*) FROM public.world_source_observations s
      WHERE s.fetched_at > t.cutoff_at
        AND s.fetched_at >= t.validation_starts_at
        AND s.fetched_at <= t.validation_ends_at
        AND s.affected_systems && t.systems) AS domain_n,
    (SELECT COUNT(*) FROM public.world_source_observations s
      JOIN public.world_friction_readings f ON f.observation_id = s.id
      WHERE s.fetched_at > t.cutoff_at
        AND s.fetched_at >= t.validation_starts_at
        AND s.fetched_at <= t.validation_ends_at
        AND s.affected_systems && t.systems) AS friction_n
  FROM targets t
)
SELECT COUNT(*) AS total,
       COUNT(*) FILTER (WHERE generic_n > 0) AS with_generic,
       COUNT(*) FILTER (WHERE domain_n > 0) AS with_domain,
       COUNT(*) FILTER (WHERE domain_n = 0) AS without_domain,
       COUNT(*) FILTER (WHERE friction_n > 0) AS with_friction,
       COUNT(*) FILTER (WHERE friction_n = 0) AS without_friction,
       SUM(generic_n) AS generic_observations,
       SUM(domain_n) AS domain_observations,
       SUM(friction_n) AS friction_readings
FROM counts;

-- Eventos de readjudicación, referencias de evidencia y Learning Events.
SELECT COUNT(*) AS events, COUNT(DISTINCT target_id) AS hypotheses,
       SUM(jsonb_array_length(COALESCE(context->'sourceObservationIds','[]'::jsonb))) AS source_ids,
       SUM(jsonb_array_length(COALESCE(context->'frictionReadingIds','[]'::jsonb))) AS friction_ids
FROM public.sfi_audit_events
WHERE action = 'WORLD_HYPOTHESIS_OUTCOME_HISTORICAL_READJUDICATED'
  AND context->>'batchId' = '3d91e901-c930-44d2-a22b-006b99bde66a';

SELECT COUNT(*) AS learning_events
FROM public.world_learning_events
WHERE hypothesis_id IN (
  SELECT DISTINCT h.id
  FROM public.sfi_audit_events a
  JOIN public.world_hypotheses h ON h.id::text = a.target_id
  WHERE a.action = 'WORLD_HYPOTHESIS_OUTCOME_RECONCILIATION'
    AND a.context->>'batch_id' = '3d91e901-c930-44d2-a22b-006b99bde66a'
    AND a.after_state->>'classification' = 'BLOCKED_ASSESSMENT_ENGINE'
);
```

**Estado:** 27 resultados históricos nuevos persistidos y auditados; 2 bloqueados por salida inválida del evaluador; 0 Learning Events por política legacy. No se cierra FND-003 como calibración completa de 29/29.
