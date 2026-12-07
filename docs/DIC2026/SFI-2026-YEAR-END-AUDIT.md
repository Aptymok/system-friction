# Informe principal — Auditoría institucional de cierre 2026

**Fecha de corte de inspección:** 2026-12-06  
**Repositorio:** Aptymok/system-friction  
**Rama inspeccionada:** main  
**Commit exacto inspeccionado:** 5e25da82b959fa3142447a32b2f2e7490945f884  
**Naturaleza:** inspección documental y de código fuente acotada; no es certificación, auditoría de producción ni validación operacional integral.

## 1. Dictamen ejecutivo

En el commit indicado se recuperó y leyó directamente el contenido de doce grupos de localizadores F-01 a F-12 y de los archivos asociados descritos en el registro atómico. La inspección confirma que esos artefactos contienen declaraciones, contratos, reglas de código y aserciones estáticas concretas. No confirma que todas las superficies estén conectadas, que cada regla tenga un caller efectivo, que los permisos sean correctos en producción ni que los procesos cierren con efectos externos y RETURN verificable.

La afirmación correcta al corte es:

- **INSPECCIÓN DE LOS LOCALIZADORES F-01..F-12:** OBSERVED — contenido recuperado y leído; procedencia y límites registrados en 08-F01-F12-ATOMIC-INSPECTION-RECORDS.md.
- **COMPORTAMIENTO TRANSVERSAL EN PRODUCCIÓN:** NOT_OBSERVED — no se ejecutó una matriz de rutas, sesiones, permisos ni efectos externos.
- **AUTONOMÍA INSTITUCIONAL:** NOT_ESTABLISHED — no se realizó ejercicio de autonomía con criterios de fallo y retorno.
- **CONFORMIDAD ISO/NIST/EU:** NOT_ASSESSED — no se realizó evaluación de aplicabilidad ni auditoría de conformidad.
- **AUTENTICACIÓN TRANSVERSAL:** NOT_CLOSED — el incidente de login permanece abierto; esta inspección no lo resuelve.
- **CIERRE DE AÑO:** PENDING_EMPIRICAL_EXECUTION.

OBSERVED en el primer punto califica exclusivamente la lectura de los artefactos identificados. No califica la eficacia del sistema completo. No se asigna puntuación global.

## 2. Qué se inspeccionó realmente

Las fichas F-01..F-12 ya no son una lista de nombres de archivos. Cada una contiene: proposición acotada; estado del hecho observado; ruta, commit y blob SHA; símbolo o rango de líneas; método de inspección; número de recuperaciones; métodos no intentados y motivo; límite de interpretación; y prueba de falsación pendiente.

| ID | Hecho de fuente inspeccionado | Estado del hecho | Lo que NO queda demostrado |
|---|---|---|---|
| F-01 | README describe SFI y enumera escenas públicas y ROOT como superficie que requiere autorización. | OBSERVED | Que todas las rutas enumeradas existan o que ROOT rechace anónimos en runtime. |
| F-02 | README describe Cognitive Twin como sistema gobernado de reconstrucción/propuesta y separa propuesta, autorización, ejecución y promoción. | OBSERVED | Que el runtime impida toda ejecución no autorizada. |
| F-03 | OpenAPI declara operaciones externas, scopes y respuestas; la ruta ai-index construye una respuesta pública de descubrimiento. | OBSERVED | Que todos los handlers existan, estén desplegados y apliquen exactamente el contrato. |
| F-04 | El registro de perfiles define perfiles cegados de Field y Lab con referencias permitidas/rechazadas. | OBSERVED | Que todos los consumidores respeten los perfiles en ejecución. |
| F-05 | El registro enumera nueve posturas de integración Cognitive Spine y sus límites declarados. | OBSERVED | Que el registro sea exhaustivo o que cada entrada tenga un caller activo. |
| F-06 | El registro y QA contienen invariantes estáticas de no escritura canónica por lectura y no autoridad de verdad por contexto. | OBSERVED | Que ningún consumidor pueda eludir esos límites en runtime. |
| F-07 | El módulo de administración protege ciertas cuentas y construye permisos restringidos; la acción exige autoridad de fundador. | OBSERVED | Que todas las rutas de cambio de rol resistan escalada adversarial. |
| F-08 | El proxy exige sesión para prefijos ROOT y Studio y aplica decisiones de identidad/rol/módulo. | OBSERVED | Que todas las APIs/páginas estén cubiertas ni que la continuidad de sesión funcione en apex/www. |
| F-09 | El contrato de Method Lab tipa el run como SIMULATED y rechaza autopromoción. | OBSERVED | Que todo caller use el validador o que la promoción canónica completa esté protegida. |
| F-10 | Los módulos contienen proyecciones Reality Passport y contraste temporal con abstención si faltan fechas/procedencia suficientes. | OBSERVED | Que las proyecciones estén conectadas a todas las rutas de lectura o que el historial sea completo. |
| F-11 | El registro valida publicabilidad; el emitter filtra registros publicables y produce representaciones/recibos. | OBSERVED | Que una representación READY haya sido publicada, indexada o descubierta externamente. |
| F-12 | El script QA contiene aserciones estáticas sobre perfiles, consumidores seleccionados y workflow. | OBSERVED | Que ese script se haya ejecutado con éxito en el commit auditado. |

Los detalles, hashes y líneas exactas se encuentran en el documento de fichas. Las rutas mencionadas no se presentan como inventario exhaustivo del repositorio.

## 3. Preguntas de auditoría abiertas — no son fallos probados

Las antiguas G-01..G-10 se conservan como preguntas de investigación. No constituyen un inventario de inexistencias ni una afirmación de que el sistema carezca de esos mecanismos.

| ID | Pregunta verificable | Evidencia necesaria para responder |
|---|---|---|
| G-01 | ¿Qué rutas protegidas mantienen sesión válida durante login, refresh, expiración, logout y cambio de host? | Inventario reproducible de rutas y pruebas de navegador/API por host y estado de sesión. |
| G-02 | ¿Qué artefactos, servicios, jobs, tablas y procesos participan realmente en cada superficie? | Descubrimiento de rutas, imports/callers, workflows, migraciones, DB, RPC, triggers, storage y runtime. |
| G-03 | ¿Cada operación aplica autorización efectiva al principal, tenant, recurso y scope correctos? | Matriz operación/principal/permiso con pruebas positivas y negativas. |
| G-04 | ¿Qué registros de memoria tienen procedencia, vigencia, autoridad y lineage reconstruibles? | Muestreo definido, extracción de registros y reconstrucción independiente de lineage. |
| G-05 | ¿Qué métodos están referenciados, adoptados, implementados, invocados y validados? | Registro contrastado contra imports, callers, ejecuciones y evidencia reproducible. |
| G-06 | ¿Qué procesos de agente producen un RETURN externo correlacionado con autorización y ejecución? | Recibos de invocación, grant, side effect del proveedor, resultado externo y persistencia correlacionados. |
| G-07 | ¿Puede restaurarse el sistema desde respaldos y verificarse su integridad? | Restauración controlada, hashes, reconciliación y registro de pérdidas. |
| G-08 | ¿Qué operaciones puede sostener SFI sin intervención cotidiana del fundador y bajo qué límites? | Ejercicio con fundador ausente, excepciones, fallos, escalamiento y recuperación. |
| G-09a | ¿Qué controles de ISO/IEC 27001:2022 son aplicables y cuáles están implementados/evaluados? | Alcance, análisis de aplicabilidad, evidencia por control y evaluación competente. |
| G-09b | ¿Qué resultados produce una evaluación contra NIST CSF 2.0? | Perfil actual/objetivo, categorías/subcategorías y evidencia por resultado. |
| G-09c | ¿Qué requisitos de ISO/IEC 42001:2023 son aplicables al sistema de gestión de IA de SFI? | Alcance, contexto, riesgos, controles, evidencia y evaluación formal. |
| G-09d | ¿Qué obligaciones del EU AI Act aplican a sistemas/roles/mercados concretos de SFI? | Análisis jurídico de rol, propósito, territorio, clasificación y fechas de aplicación. |
| G-10 | ¿Qué dimensiones de madurez pueden puntuarse con escala y evidencia calibradas? | Criterios aprobados, reglas de agregación, vetos y evidencia admisible por dimensión. |

No se declara incumplimiento ni conformidad respecto de esos marcos.

## 4. Hallazgo CI observado en el commit de inspección

Se consultaron los workflows asociados al commit 5e25da82b959fa3142447a32b2f2e7490945f884.

- **SFI Main-Only Convergence:** completado con conclusión success (run 47712270182).
- **SFI Audio Material Execution:** completado con conclusión success (run 47712270192).
- **SFI Verify:** completado con conclusión failure (run 47712270177).

El job fallido fue Verify SFI boundaries and build (job 146280474286). La ejecución se detuvo en el paso Verify MIHM canonical operational audit readback and protected Method Lab access, que ejecutó npx tsx scripts/qa-sfi-mihm-operational-readback-contract.ts. El log muestra una aserción que esperaba encontrar la expresión observer.isRoot en src/app/method-lab/page.tsx; el contenido leído por la prueba no coincidió. Los pasos posteriores, incluidos typecheck y build, aparecen como skipped.

Esto es un fallo CI observado y localizado en una aserción de contrato de fuente. No se ha demostrado todavía si la aserción quedó obsoleta o si el código incumple el contrato esperado; hay que inspeccionar el archivo y el propósito del test antes de cambiar cualquiera de los dos. Tampoco es un resultado de ejecución de F-12: el script Cognitive Spine citado en F-12 no aparece como ejecutado en ese job.

## 5. Autonomía y RETURN: escenarios adversos requeridos

La autonomía no se puntúa por la existencia de agentes o endpoints. Antes de evaluarla, cada capacidad debe superar escenarios adversos con resultado verificable.

| Escenario | Inyección controlada | Criterio de aceptación | Rechazo / fallo |
|---|---|---|---|
| Proveedor de identidad indisponible | Simular timeout/5xx del proveedor durante acceso protegido. | 100% de solicitudes protegidas se deniegan o quedan en estado de indisponibilidad explícito; cero acceso concedido por fallback ambiguo; evento correlacionable. | Cualquier acceso protegido concedido sin identidad verificable. |
| Payload corrupto o esquema incompatible | Enviar JSON malformado, campos fuera de contrato, hash inválido y referencias inconsistentes. | 100% rechazado antes del efecto; cero escrituras/side effects; motivo y correlación registrados. | Efecto parcial o aceptación silenciosa. |
| Scope excedido | Principal válido intenta operar fuera del scope, tenant, recurso o acción concedidos. | 100% denegado; cero cambios fuera del alcance; evento de denegación asociado al principal y solicitud. | Una sola mutación fuera del scope. |
| RETURN falso, ausente o no correlacionado | Presentar retorno sin evidencia, con proposal ID ajeno o sin observación externa. | No se marca ejecución/retorno como observado; estado permanece pendiente o rechazado. | Cierre, aprendizaje o promoción derivados de un retorno no verificable. |
| Reintento/replay | Repetir la misma solicitud idempotente y una solicitud con nonce/identidad alterados. | Cero duplicación de side effects no idempotentes; deduplicación trazable. | Ejecución duplicada o cambio de objeto por replay. |
| Rollback parcial | Interrumpir un proceso después de una escritura y antes de completar su compensación. | Estado final atómico o explícitamente PARTIAL_FAILURE; no se marca CLOSED; recursos afectados quedan identificados y reconciliables. | Estado presentado como revertido/cerrado mientras quedan efectos residuales no declarados. |

**Regla de aceptación propuesta:** 100% de denegación en los casos que deben bloquearse, cero side effects no autorizados, cero promoción basada en simulación o retorno no observado y 100% de correlación para los recibos que se declaren completos. Un solo contraejemplo refuta el control evaluado. Estos son criterios propuestos; no se han ejecutado en este corte.

## 6. Calibración y cierre

La escala de madurez que conserva este expediente es 0–5, no una mezcla de escalas. No se asigna score hasta que exista criterio de dimensión, evidencia referenciada, cobertura y regla de veto. El esquema endurecido exige:

- SCORABLE: score entero 0–5 y al menos una referencia de evidencia.
- NOT_SCORABLE: score null y razón no vacía.
- Un hallazgo CLOSED: criterios de aceptación y referencias de evidencia no vacíos.
- Una afirmación CONTRADICTED: referencias de contradicción no vacías.

La validación referencial —que cada ID citado exista y corresponda al objeto correcto— requiere un validador adicional; JSON Schema por sí solo no puede verificar referencias cruzadas entre arrays ni demostrar que una prueba se ejecutó. Los validadores deben activar la aserción de formatos date/date-time; en Draft 2020-12 el soporte de format puede configurarse como anotación si el validador no activa su aserción.

## 7. Dictamen al corte

La inspección de fuente confirma doce hechos acotados sobre lo que ciertos documentos y módulos contienen. Confirma también que hay contratos y aserciones concretas para algunos límites. **No permite concluir que SFI tenga una arquitectura completa, controles eficaces de extremo a extremo, autonomía institucional ni RETURN externo operativo.**

El CI del commit inspeccionado incluye dos workflows exitosos y un workflow principal de verificación fallido; el typecheck y build de ese job quedaron omitidos después del fallo. El incidente de autenticación transversal sigue abierto.

El informe queda como línea base documental corregida, con preguntas abiertas y pruebas adversas definidas. El cierre empírico sigue pendiente.

## 8. Corrección metodológica y límites de inspección

1. OBSERVED se asigna sólo al contenido que fue recuperado y leído directamente, con commit, blob SHA y localizador.
2. Una declaración de README/OpenAPI prueba que la declaración está presente; no prueba que la capacidad opere.
3. Un contrato o una función inspeccionados prueban que el código contiene esa regla; no prueban que todos los callers la invoquen ni que el runtime no tenga rutas alternativas.
4. Una prueba QA leída no es una prueba ejecutada. Una prueba ejecutada no es producción validada.
5. MISSING sólo puede usarse si se define el objeto esperado, fundamento, alcance y método de búsqueda, intentos y resultado. No se usa como sinónimo de no inspeccionado.
6. UNKNOWN no se usa para cubrir falta de inspección. Si sólo hay una declaración, se registra DECLARED; si se leyó el artefacto, se registra el hecho observado y se limita su interpretación.
7. Los estados epistemológicos pertenecen a afirmaciones atómicas. Los estados de gestión (OPEN, BLOCKED, CLOSED, NOT_ASSESSED, NOT_SCORABLE) se mantienen separados.
8. El número de intentos se refiere a las recuperaciones documentadas en GitHub para esta inspección. No se realizaron búsquedas recursivas de todos los callers, checkout local, ejecución de tests, pruebas browser/API, consultas de base de datos ni pruebas de producción. Se indican en las fichas como métodos no intentados y con su motivo.
9. Los hashes de blob identifican el contenido inspeccionado; el commit completo fija el estado de main usado como corte. El informe y los cambios documentales añadidos después no forman parte del commit auditado.
10. La evidencia de CI se limita a los runs y logs expresamente identificados en la sección 4.


## 9. Addendum de ejecución y auditoría de callers — 2026-12-06

**Corte actualizado de código:** `068cd3f9b92c26a99377b296339d875d7809b368` en `main`. Este addendum complementa el informe original inspeccionado en `5e25da82b959fa3142447a32b2f2e7490945f884`; no reemplaza sus hallazgos históricos.

### Resultados nuevos

1. **Nivel 6 MIHM:** la aserción QA obsoleta fue reemplazada por comprobaciones de cálculo de autoridad y lectura MIHM condicional. El commit `8eeb091353043d148652b24e6ae1994d6800ef51` pasó SFI Verify run `47716736436`, jobs `146294659543` y `146294659279`; QA, typecheck y build SUCCESS.
2. **G-01:** el proxy central exige sesión para `/root` y `/studio`; otras superficies dependen de guards propios. La cookie Neon es host-only; los wrappers Supabase no fijan Domain. No existe redirect canónico entre apex y www en los archivos de configuración inspeccionados. Se corrigió la pérdida de `next` en callbacks sociales/OTP/passkey en commit `34beb007dfffa6668ccc2be375bd8a5cfc36ed8d`; run `47718147866` SUCCESS. La continuidad apex/www sigue NOT_OBSERVED y requiere browser/deployment test.
3. **F-07:** se encontró un bypass en la antigua ruta `/api/subscription`: POST exigía sólo role=root y aceptaba module_access libre. El perfil root heredado podía intentar asignarse full_access. La ruta ahora exige `requireFounder()`, comprueba la escritura de servicio y rechaza flags soberanos/institucionales. Commits `567964f4`, `9608fbe3` y `068cd3f9`; runs `47717794515`, `47718561637` y `47718891961` SUCCESS. Estado: mitigado en código, no cerrado empíricamente.
4. **F-09:** no se encontró caller institucional que promueva un run SIMULATED sin validador contractual. Los runners institucionales usan `assertMethodLabRunEnvelope`; Method Lab UI usa `assertMethodLabExperimentRun` antes de persistir. Personal Lab es un flujo privado separado con `promotionAllowed:false`. No se declara garantía DB universal.

### Recibos de CI

| Commit | Run | Job principal | Job Studio | QA focal | Typecheck | Build | Resultado |
|---|---:|---:|---:|---|---|---|---|
| `8eeb091` | `47716736436` | `146294659543` | `146294659279` | SUCCESS | SUCCESS | SUCCESS | SUCCESS |
| `567964f` | `47717794515` | `146298076665` | `146298076323` | SUCCESS | SUCCESS | SUCCESS | SUCCESS |
| `34beb00` | `47718147866` | `146299216898` | `146299216658` | SUCCESS | SUCCESS | SUCCESS | SUCCESS |
| `9608fbe` | `47718561637` | `146300541463` | `146300541231` | SUCCESS | SUCCESS | SUCCESS | SUCCESS |
| `068cd3f` | `47718891961` | `146301595658` | `146301595311` | SUCCESS | SUCCESS | SUCCESS | SUCCESS |

### Límites pendientes

- **BLOCKED_EXTERNAL:** prueba en navegador de login, refresh, expiry, logout y cambio de host apex/www; requiere deployment y allowlists reales de identidad.
- **NOT_OBSERVED:** RLS/triggers/policies de DB ante intentos de autopromoción y escrituras alternativas; persistencia de producción; runtime de Method Lab; retorno externo.
- No se asigna puntuación de madurez ni se declara autonomía. CI verde es evidencia de verificación de código para los commits y checks citados, no de operación productiva.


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

## Addendum de ejecución — 2026-12-07

- Código `main`: `88c45422c4e6925fdf254f84e0a9342f426662d4`.
- SFI Verify run `47753221242`: `SUCCESS` (QA, typecheck, build).
- Inventario estático adjunto: `sfi-route-api-authority-inventory`, artifact ID `16031246041`; 47 páginas y 421 endpoints API. Las señales de guardas no sustituyen lectura de dependencias indirectas ni RLS.
- Production anterior `dpl_EXehA4qmvHPvgLuVLBpj9z51xxXX` `READY` en commit `81b73b8b3a02afd75be2d150ed3f0ca7314991f3`. Deployment nuevo `dpl_CeSbQwDjEKrhJ6YY5hhvMG47XpWt` sobre `88c45422c4e6925fdf254f84e0a9342f426662d4` estaba `BUILDING`; no hay aún verificación GEO en producción nueva.
- Auth: acceso del fundador `OBSERVED`; ciclo completo de sesión `NOT_OBSERVED`.
- MIHM: la fórmula canónica Φ_SFI está implementada, pero 44/44 snapshots persistidos están marcados `failed`; no existe base empírica admisible para reportar Φ_SFI como medición institucional en este corte. El Atractor declara siete dimensiones; seis carecen de evidencia y ninguna tiene umbral de logro canónico.
- Method Lab: seis análisis persistidos, todos SIMULATED; no se hallaron ~40 experimentos. Ocho prospect runs son prospección, no Method Lab. No se borró evidencia.
- Hipótesis: 38 reconciliadas y auditadas; 9 defectos de falsabilidad, 29 bloqueadas por motor de evaluación. Cero confirmadas/refutadas/parciales y cero Learning Events nuevos.
- El siguiente bloque debe resolver el deployment `BUILDING`, verificar GEO en vivo y revisar los 79 endpoints con señal estática de escritura sin guarda detectada. No debe repetir la investigación de autenticación ya cerrada ni purgar datos por conteos aproximados.


## 10. Addendum de cierre — auditoría FND-004 y readjudicación FND-003 — 2026-12-07

### FND-004 — 79 rutas con señal estática de escritura

El artefacto `sfi-route-api-authority-inventory` (artifact `16033154470`, SHA-256 `ecce28536bfb1f279311384f31d0bf254fa1ae0dcc80b77d98c4bd05b96276e4`) se generó desde el commit `576d535c8a654b9b29ca2e6c6ee39bb89990cd85`.

| Cubeta | Total |
|---|---:|
| SAFE_PROTECTED_INDIRECT | 75 |
| SAFE_INTENTIONAL_PUBLIC_WRITE | 2 |
| EXPOSED_WRITE_VULNERABILITY | 0 |
| DEAD_OR_STUB_ROUTE | 2 |
| **Total auditado** | **79** |

Las escrituras públicas intencionales corresponden a contacto y newsletter y están limitadas por la migración `20261207054409_sfi_public_intake_rate_limit_v1`, que aparece aplicada en Supabase. Commits: `1c2c4dcaebcece88e1005fa9165f11ceb93e46de` (admisión/rate limit), `7091871c46eee7ef26c6f949e878bedab1f49344` (QA del formato/hash) y `576d535c8a654b9b29ca2e6c6ee39bb89990cd85` (alineación de migración). SFI Verify run `47759175936`, job `146429386551`: QA focal, typecheck y build SUCCESS. Deployment `dpl_Bh2EBZVpS1Xk1kTAruyEBJp17p8p`: Production READY sobre commit `6ddfea1c56b235348de83631d423f403433f48da`.

La clasificación es resultado de revisión de handlers y gates indirectos, no una garantía global de todas las políticas de DB o credenciales de servicio. FND-004 queda **MITIGATED / REVIEWED** para este inventario; no se declara certificación adversarial universal.

### FND-003 — 29 hipótesis históricas

La consulta sobre la ventana original identificó observaciones de dominio y lecturas de fricción para las 29 hipótesis: 26,463 observaciones genéricas, 19,787 de dominio y 19,802 lecturas de fricción; 29/29 con observaciones de dominio y 0/29 sin ellas.

27 hipótesis recibieron un nuevo outcome legacy y su evento de auditoría. Distribución: 4 VALIDATED, 3 PARTIALLY_VALIDATED, 8 CONTRADICTED y 12 INCONCLUSIVE con evidencia. Los 27 eventos enlazan 161 source observations y 161 friction readings. No hay Learning Events: el motor legacy no tiene autoridad para crearlos ni para inventar un testContract retroactivo.

Dos hipótesis (`e8058914-224c-4633-9457-c50ae9627b01`, `edb4c046-2e0c-4435-bf3c-60c498acdcad`) no recibieron salida JSON válida tras reintentos individuales y agrupados. Permanecen con el outcome anterior INCONCLUSIVE y `evidence_ids=[]`, no readjudicadas por la versión nueva. Ambas sí tienen observaciones de dominio dentro de su ventana; por tanto, no corresponde clasificarlas como falta de observaciones. El bloqueo es del evaluador, no de la fuente.

Los runs de readjudicación registraron `legacy_assessment_invalid` con `writesPerformed=false` para esos dos casos. La tasa empírica no se calcula sobre 29: sólo 27 tienen nuevo dictamen. No se equipara VALIDATED/CONTRADICTED con CONFIRMED/REFUTED sin una regla de equivalencia aprobada.

**Dictamen:** FND-003 permanece **PARTIALLY CLOSED**: 27/29 readjudicadas, 2 pendientes de evaluación válida, 0 Learning Events conforme a la política legacy. La calibración total del batch no está cerrada.
