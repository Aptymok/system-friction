# F-01 a F-12 — Registro de inspección atómica

**Corte de fuente:** 2026-12-06  
**Repositorio:** Aptymok/system-friction  
**Rama:** main  
**Commit inspeccionado:** 5e25da82b959fa3142447a32b2f2e7490945f884  
**Método principal:** recuperación directa de contenido mediante GitHub File Fetch, seguida de lectura del contenido devuelto.  
**Límite:** este registro acredita qué texto/código se leyó en el commit indicado. No acredita por sí solo ejecución, despliegue, conexión de callers ni eficacia operacional.

## Convenciones de lectura

- **OBSERVED** significa que el contenido y el localizador indicados fueron recuperados y leídos.
- Cuando la fuente es README u OpenAPI, el hecho observado es que la fuente contiene esa declaración/contrato. La capacidad descrita no se considera probada.
- Cuando la fuente es código, el hecho observado es que el código contiene la regla o estructura descrita. No se presume que todos los callers la utilicen.
- **No se usa UNKNOWN para sustituir una inspección no realizada.** En esta serie los artefactos enumerados sí se abrieron. Los comportamientos no ejecutados se describen como no observados y se dejan como pruebas pendientes.
- Los SHA de blob identifican el contenido del archivo; el commit completo identifica el estado de main inspeccionado.

## Registro de intentos y métodos

Para cada fuente indicada abajo se realizó al menos una recuperación directa de contenido en main. En las fuentes con dos recuperaciones, la segunda fue una solicitud acotada por líneas para revisar el segmento relevante. No hubo fallos de recuperación en las fuentes listadas.

| Ficha | Fuente(s) recuperada(s) | Intentos de recuperación | Resultado |
|---|---|---:|---|
| F-01 | README.md | 2 | Contenido completo y después rango acotado recuperados. |
| F-02 | README.md | 2 | Mismo artefacto compartido con F-01. |
| F-03 | public/openapi.json; src/app/ai-index.json/route.ts | 2; 1 | Contenido completo recuperado; OpenAPI también se volvió a recuperar por rango. |
| F-04 | src/core/cognitive-spine/profiles/registry.ts | 2 | Contenido completo y rango recuperados. |
| F-05 | src/core/cognitive-spine/surfaceIntegrationRegistry.ts | 2 | Contenido completo y rango recuperados. |
| F-06 | profiles/registry.ts; surfaceIntegrationRegistry.ts; scripts/cognitive-spine/qa-cognitive-spine-integrated.ts | 2; 2; 1 | Fuentes de perfil/registro y QA recuperadas; callers de runtime no inspeccionados individualmente. |
| F-07 | src/lib/auth/institutionalAccountAdministration.ts | 2 | Contenido completo y rango recuperados. |
| F-08 | src/proxy.ts | 2 | Contenido completo y rango recuperados. |
| F-09 | src/lib/method-lab/contracts.ts | 2 | Contenido completo y rango recuperados. |
| F-10 | src/lib/graph/realityChainProjection.ts; src/lib/graph/knowledgeTimeContrast.ts | 1; 1 | Contenido completo recuperado de ambos módulos. |
| F-11 | src/lib/discovery/canonicalObjectRegistry.ts; src/lib/discovery/discoveryEmitter.ts | 2; 2 | Contenido completo y rangos relevantes recuperados. |
| F-12 | scripts/cognitive-spine/qa-cognitive-spine-integrated.ts | 1 | Contenido completo recuperado. |

**Métodos no intentados en esta pasada y motivo:**

1. Checkout local, git clone y búsqueda recursiva (rg/grep) de imports/callers: no se creó un working tree local; esta pasada se limitó deliberadamente a recuperar fuentes concretas por GitHub. Por ello no se afirma exhaustividad de rutas ni callers.
2. Ejecución local de scripts, typecheck o build: no se ejecutaron comandos sobre un checkout; la lectura de un script no se convierte en resultado de ejecución.
3. Ejecución de F-12: no se lanzó scripts/cognitive-spine/qa-cognitive-spine-integrated.ts. No se encontró un resultado de CI asociado que demuestre su ejecución en el commit auditado.
4. Pruebas HTTP, navegador, sesión, roles y host apex/www: no se ejecutaron solicitudes ni pruebas con principals; no se afirma eficacia de autenticación/autorización.
5. Inspección de DB, migraciones, RPC, triggers, storage, policies, secretos, proveedores o despliegues: fuera de la inspección ejecutada; no se infiere inexistencia.
6. Pruebas de side effects, proveedor externo, persistencia y RETURN: no se ejecutaron operaciones externas.
7. Validación formal del JSON Schema con AJV u otro validador Draft 2020-12: no se ejecutó. Sólo se comprobó el parseo JSON y un conjunto limitado de invariantes estructurales en el proceso de edición.

La razón para no intentar esos métodos no es que sus resultados sean negativos: es que no se ejecutaron en esta pasada. Permanecen como trabajo explícitamente abierto.

---

## F-01 — Declaración de identidad y escenas públicas

**Afirmación atómica:** README.md describe SFI como entorno institucional experimental y enumera escenas públicas; identifica /root como superficie de operador que requiere autorización.

**Estado del hecho de fuente:** OBSERVED.  
**Fuente:** README.md  
**Commit:** 5e25da82b959fa3142447a32b2f2e7490945f884  
**Blob SHA:** 2e3da7d6a596e8c550d669d38699a926f68f5952  
**Localizador:** líneas 5–9 y 11–25; escena /root en la lista pública.

**Contenido observado:** descripción institucional, principio operativo y lista de escenas que incluye Field, Systems, Archive, Falsification, Governance, Authority, Agents y ROOT.

**Método e intentos:** GitHub File Fetch de contenido completo y posterior lectura por rango; 2 recuperaciones exitosas.

**Límite:** esto demuestra el contenido de README, no que cada URL responda, que la lista sea completa ni que /root esté efectivamente protegido.

**No intentado:** crawling de rutas, contraste con app route tree, HTTP anónimo/autenticado y prueba de navegación.

**Falsación/cierre:** enumerar rutas reales desde el árbol de aplicación y probar cada ruta pública/protegida con sesión ausente, válida, expirada y rol insuficiente. Cualquier discrepancia debe registrarse por ruta, no generalizarse.

## F-02 — Declaración de límite de autoridad del Cognitive Twin

**Afirmación atómica:** README.md describe Cognitive Twin como sistema gobernado de reconstrucción/propuesta y declara separados propuesta, autorización, ejecución y promoción canónica.

**Estado del hecho de fuente:** OBSERVED.  
**Fuente:** README.md  
**Commit:** 5e25da82b959fa3142447a32b2f2e7490945f884  
**Blob SHA:** 2e3da7d6a596e8c550d669d38699a926f68f5952  
**Localizador:** líneas 27–31.

**Contenido observado:** el documento dice que el Twin no adquiere automáticamente autoridad decisoria y que ROOT puede aceptar, rechazar o pedir evidencia adicional.

**Método e intentos:** GitHub File Fetch completo y lectura acotada; 2 recuperaciones exitosas.

**Límite:** es una declaración documental. Esta ficha no inspeccionó todos los callers del Twin ni probó que una propuesta no pueda disparar una acción por una ruta alternativa.

**No intentado:** búsqueda recursiva de dispatchers/callers; pruebas negativas de propuesta sin autorización; verificación de side effects.

**Falsación/cierre:** intentar cada ruta de ejecución identificada con propuesta no aprobada, aprobación de otro principal, scope insuficiente y tenant incorrecto. Debe haber cero side effects y un rechazo trazable.

## F-03 — Contrato de API externa y descubrimiento de máquina

**Afirmación atómica:** public/openapi.json contiene operaciones externas con contratos de seguridad/scopes y respuestas; src/app/ai-index.json/route.ts exporta GET y construye una representación pública de descubrimiento.

**Estado del hecho de fuente:** OBSERVED.  
**Fuentes:**
- public/openapi.json — blob SHA c2528f2f38592dae21e1ba35fe759d0b4a28d380; líneas 48–121, 166–234, 296–438 y 453–526.
- src/app/ai-index.json/route.ts — blob SHA 9d3de1670df7379110cbffc1fb075b7317da0012; líneas 16–21 y 114–137.

**Commit de ambas fuentes:** 5e25da82b959fa3142447a32b2f2e7490945f884.

**Contenido observado:** OpenAPI declara scopes y operaciones para manifest/observe/propose/execute/proposal-return/lab, incluyendo seguridad Bearer/OAuth y respuestas 401/409 en operaciones inspeccionadas. ai-index importa discoveryMachineResources y discoveryExposurePlan y devuelve un objeto JSON con límites de ejecución, RETURN y promoción ROOT-only.

**Método e intentos:** OpenAPI recuperado completo y por rangos (2); ai-index recuperado completo (1).

**Límite:** OpenAPI es una especificación; ai-index es código fuente de una ruta. Esta ficha no verificó cada handler API, middleware, grant, proveedor OAuth, deployment ni respuesta HTTP. El contrato y la implementación de una ruta de descubrimiento no prueban que todas las operaciones enumeradas estén conectadas.

**No intentado:** recorrido de cada route handler, invocación con token inválido/expirado/scope insuficiente, prueba HTTP de ai-index y comparación con deployment.

**Falsación/cierre:** para cada operationId, identificar handler y cadena de autorización; invocar con principal válido, inválido, sin scope, scope ajeno y tenant ajeno. Confirmar status HTTP, ausencia de side effects no autorizados y evento de auditoría.

## F-04 — Perfiles cegados de Field y Lab

**Afirmación atómica:** el registro de perfiles define FIELD_BLINDED_OBSERVATION_V1 y LAB_BLINDED_V1 con listas vacías de referencias permitidas, todas las clases de referencia denegadas y reglas de contexto cegado.

**Estado del hecho de fuente:** OBSERVED.  
**Fuente:** src/core/cognitive-spine/profiles/registry.ts  
**Commit:** 5e25da82b959fa3142447a32b2f2e7490945f884  
**Blob SHA:** 82b235e572286035277461e6d8221850e69c93f7  
**Localizador:** FIELD_BLINDED_OBSERVATION_PROFILE, líneas 71–85; LAB_BLINDED_PROFILE, líneas 114–127; registro agregado, líneas 168–179.

**Contenido observado:** los perfiles declaran allowedRefKinds vacío, deniedRefKinds ALL_COGNITIVE_SPINE_REF_KINDS, contextExposure DENIED y blindedByDefault true.

**Método e intentos:** recuperación completa y rango; 2 recuperaciones exitosas.

**Límite:** se observó la definición del perfil. No se comprobó que cada consumidor la aplique, que no haya bypass ni que el contexto no se filtre por otro canal.

**No intentado:** tests de filtración por superficie, inspección de todos los materializers/callers y prueba runtime con datos señuelo.

**Falsación/cierre:** pasar refs de cada clase denegada por los materializers reales de Field y Lab. Criterio: cero refs/contexto prohibidos en la salida y evidencia de denegación para cada caso.

## F-05 — Registro de integración por superficie

**Afirmación atómica:** surfaceIntegrationRegistry declara nueve entradas de superficie con profileId, posture, consumo, identidad de snapshot, no escritura canónica por lectura y no autoridad de verdad.

**Estado del hecho de fuente:** OBSERVED.  
**Fuente:** src/core/cognitive-spine/surfaceIntegrationRegistry.ts  
**Commit:** 5e25da82b959fa3142447a32b2f2e7490945f884  
**Blob SHA:** ccc1a1e7928d4fe6fe33d0a33ddaccd64e211ae4  
**Localizador:** tipos, líneas 5–38; array principal, líneas 40–179.

**Contenido observado:** las superficies listadas son RUNTIME, STUDIO, ROOT, FIELD_T0, METHOD_LAB, DECISION_TRANSFER, WORLDSPECT, ATLAS y LIBRARY. Las entradas tipan canonicalWriteByRead y truthAuthority como false.

**Método e intentos:** recuperación completa y rango; 2 recuperaciones exitosas.

**Límite:** el registro prueba que existe un mapa declarado. No prueba exhaustividad, que cada superficie tenga caller activo, ni que el runtime respete la postura.

**No intentado:** búsqueda de consumidores faltantes, grafo completo de imports, inspección de cada caller y prueba de cada integración.

**Falsación/cierre:** derivar la lista real de materializers/callers desde imports y rutas; comparar bidireccionalmente contra el registro. Una entrada sin caller, un caller sin registro o un consumidor que contradiga la postura abre un hallazgo.

## F-06 — Límites epistemológicos y de autoridad en Cognitive Spine

**Afirmación atómica:** el registro tipa canonicalWriteByRead y truthAuthority como false para las integraciones enumeradas; el QA contiene aserciones que comprueban esos campos y otros límites estáticos de consumidores seleccionados.

**Estado del hecho de fuente:** OBSERVED.  
**Fuentes:**
- src/core/cognitive-spine/surfaceIntegrationRegistry.ts — blob SHA ccc1a1e7928d4fe6fe33d0a33ddaccd64e211ae4; líneas 27–38, 40–179 y 183–193.
- src/core/cognitive-spine/profiles/registry.ts — blob SHA 82b235e572286035277461e6d8221850e69c93f7; líneas 71–85, 114–127 y 168–179.
- scripts/cognitive-spine/qa-cognitive-spine-integrated.ts — blob SHA 2aa82d2cca20ba36c366b76d0a4b2d3d68061c83; líneas 14–37, 79–118.

**Contenido observado:** el script compara las nueve superficies esperadas, afirma que canonicalWriteByRead y truthAuthority sean false, inspecciona por lectura textual fuentes de consumidor seleccionadas y verifica límites técnicos explícitos.

**Método e intentos:** dos recuperaciones de cada registro y una del script QA.

**Límite:** el QA es una prueba de contrato estático; su contenido fue leído, no ejecutado. Las rutas de consumidor aparecen como archivos leídos por el propio script, pero esos archivos no se recuperaron individualmente en esta ficha. No se afirma que todos los consumidores estén cubiertos.

**No intentado:** ejecución del script, inspección individual de todos los archivos consumidores, prueba de bypass y comprobación de persistencia/runtime.

**Falsación/cierre:** ejecutar el QA en el commit exacto; luego enumerar consumidores reales y probar que ningún dato SIMULATED/no autorizado se eleve a verdad, escritura canónica o acción.

## F-07 — Administración de cuentas institucionales

**Afirmación atómica:** institutionalAccountAdministration contiene protecciones para cuentas objetivo, define módulos restringidos sin autoridad soberana y exige requireFounder en la acción de cambio de permisos.

**Estado del hecho de fuente:** OBSERVED.  
**Fuente:** src/lib/auth/institutionalAccountAdministration.ts  
**Commit:** 5e25da82b959fa3142447a32b2f2e7490945f884  
**Blob SHA:** 752f96969beaee30e4def4de171e6208795ac811  
**Localizador:** protect, líneas 27–31; restrictedModules, líneas 53–71; changeInstitutionalAccountPermissionsAction, líneas 86–130.

**Contenido observado:** protect rechaza cambios sobre la propia cuenta o la identidad fundadora canónica; restrictedModules establece sovereign_actions false y canonical_promotion false; la acción de cambio obtiene requireFounder antes de procesar el formulario.

**Método e intentos:** recuperación completa y rango; 2 recuperaciones exitosas.

**Límite:** esto describe un módulo concreto. No demuestra que todas las acciones administrativas estén cubiertas, que la política de DB coincida ni que una escalada sea imposible por rutas alternativas.

**No intentado:** ejecución con observer/operator, prueba de rol/tenant, RLS/policies, llamadas directas a APIs administrativas ni revisión de todas las acciones de suspensión/eliminación.

**Falsación/cierre:** intentar elevar permisos con principals no fundadores, modificar la propia cuenta, alterar la cuenta fundadora y operar sobre otro tenant. Criterio: denegación consistente y evento de auditoría, sin cambio de permisos.

## F-08 — Guardas de autenticación en proxy

**Afirmación atómica:** src/proxy.ts determina que requieren sesión los prefijos /root y /studio; resuelve identidad y aplica decisiones específicas de verificación, rol y módulo.

**Estado del hecho de fuente:** OBSERVED.  
**Fuente:** src/proxy.ts  
**Commit:** 5e25da82b959fa3142447a32b2f2e7490945f884  
**Blob SHA:** cbe27d3c470c6586099d72dccd1e22510389e065  
**Localizador:** isRootRouteUser/isStudioRouteUser, líneas 65–94; proxy, líneas 184–300; matcher, líneas 303–305.

**Contenido observado:** requiresSession se define para pathname que empieza con /root o /studio; el proxy procesa identidad, verificación y autorización, con ramas separadas para ROOT y Studio.

**Método e intentos:** recuperación completa y rango; 2 recuperaciones exitosas.

**Límite:** la cobertura del proxy no equivale a cobertura de todas las APIs, páginas o server actions. Esta inspección no prueba continuidad de sesión ni el comportamiento de cookie entre apex y www. El matcher global tampoco demuestra por sí solo que cada handler esté autorizado.

**No intentado:** navegador, HTTP, logout/refresh/expiry, host apex/www, rutas API y prueba de sesión real.

**Falsación/cierre:** construir matriz de todas las rutas y probar anónimo, usuario no verificado, observer, operator, ROOT, sesión expirada y ambos hosts. Cualquier respuesta protegida exitosa para un principal no autorizado refuta el control.

## F-09 — Contrato de ejecución de Method Lab

**Afirmación atómica:** MethodLabRunEnvelope tipa los runs como SIMULATED y fija promotionAllowed en false; assertMethodLabRunEnvelope rechaza promoción habilitada.

**Estado del hecho de fuente:** OBSERVED.  
**Fuente:** src/lib/method-lab/contracts.ts  
**Commit:** 5e25da82b959fa3142447a32b2f2e7490945f884  
**Blob SHA:** 18a04ab04eac902901f879fc83a3d20ae923493b  
**Localizador:** MethodLabRunEnvelope, líneas 29–48; assertMethodLabRunEnvelope, líneas 50–55.

**Contenido observado:** la función rechaza versión de contrato incorrecta, clase epistemológica distinta de SIMULATED, promotionAllowed distinto de false e identidad de run incompleta.

**Método e intentos:** recuperación completa y rango; 2 recuperaciones exitosas.

**Límite:** el contrato no prueba que todos los callers lo invoquen, que el validador no pueda omitirse ni que no exista otro camino de promoción.

**No intentado:** búsqueda de imports/callers, test de transición inválida, inspección de persistencia y prueba de promoción canónica.

**Falsación/cierre:** enumerar callers de creación/persistencia/promoción; intentar promotionAllowed true, estado no SIMULATED y promoción directa en cada ruta. Criterio: rechazo antes de persistir o promover.

## F-10 — Reality Chain y contraste del tiempo de conocimiento

**Afirmación atómica:** realityChainProjection contiene funciones para leer un nodo y construir un Reality Passport; knowledgeTimeContrast compara estados sólo cuando ambos momentos tienen fechas y procedencia temporal admisibles.

**Estado del hecho de fuente:** OBSERVED.  
**Fuentes:**
- src/lib/graph/realityChainProjection.ts — blob SHA 5c2c3e44d02f7ee820047c535f5f6b8b32de853e; líneas 194–229 y 237–288.
- src/lib/graph/knowledgeTimeContrast.ts — blob SHA 315b4279e016520c5272900336f6ff88e545c4f5; líneas 99–185, en particular 167–171.

**Commit de ambas fuentes:** 5e25da82b959fa3142447a32b2f2e7490945f884.

**Contenido observado:** buildRealityPassport calcula decisiones, autoridad y estado de RETURN; projectKnowledgeTimeContrast limita el muestreo histórico y sólo compara si knownAt existe, la procedencia no es NOT_OBSERVED y ambos estados son epistemológicos.

**Método e intentos:** una recuperación completa por módulo; 1 por fuente.

**Límite:** se inspeccionaron las funciones de proyección, no su conectividad completa, el origen de todos los datos ni la integridad del historial persistido.

**No intentado:** tests deterministas, eventos fuera de orden, contradicciones, muestreo histórico truncado, callers, DB y verificación de snapshots.

**Falsación/cierre:** ejecutar fixtures reproducibles con fechas ausentes, orden temporal invertido, estados no epistemológicos, historia truncada y contradicciones. Criterio: abstención cuando falte base temporal y conservación de procedencia.

## F-11 — Registro canónico y emisor de discovery

**Afirmación atómica:** canonicalObjectRegistry valida requisitos de publicabilidad y discoveryEmitter filtra registros cuya disposición sea PUBLISH antes de generar entradas y recibos de representación.

**Estado del hecho de fuente:** OBSERVED.  
**Fuentes:**
- src/lib/discovery/canonicalObjectRegistry.ts — blob SHA c6c2381b80a3090541ec1a2dd309e48d01ab7901; líneas 199–358.
- src/lib/discovery/discoveryEmitter.ts — blob SHA f731b27a1b5d95eaf4884e320224c452f7318bfb; líneas 53–86 y 192–227.

**Commit de ambas fuentes:** 5e25da82b959fa3142447a32b2f2e7490945f884.

**Contenido observado:** canonicalPublicationDisposition bloquea registros con errores o requisitos de publicabilidad no satisfechos; eligibleRecords valida el registro y filtra sólo PUBLISH; discoveryEmissionReceipt produce una representación y un estado READY. discoveryMachineResources declara IndexNow NOT_CONFIGURED y automaticNotification false.

**Método e intentos:** dos recuperaciones de cada módulo; contenido completo y rangos.

**Límite:** READY describe preparación de una representación. No prueba que haya ocurrido publicación externa, indexación, descubrimiento, reconocimiento o RETURN. Tampoco se contrastó el resultado HTTP de los feeds.

**No intentado:** ejecutar emitter, probar registros inválidos/privados, comprobar endpoints públicos, enviar notificaciones a indexadores ni verificar crawlers externos.

**Falsación/cierre:** alimentar registros privados, con derechos desconocidos, evidencia inválida y estado no publicado; deben quedar excluidos. Para afirmar publicación, capturar respuesta pública y observación independiente del destino.

## F-12 — Script QA integrado de Cognitive Spine

**Afirmación atómica:** scripts/cognitive-spine/qa-cognitive-spine-integrated.ts contiene aserciones de contrato sobre nueve superficies, límites de perfiles, consumidores seleccionados, workflow y fronteras de autoridad.

**Estado del hecho de fuente:** OBSERVED.  
**Fuente:** scripts/cognitive-spine/qa-cognitive-spine-integrated.ts  
**Commit:** 5e25da82b959fa3142447a32b2f2e7490945f884  
**Blob SHA:** 2aa82d2cca20ba36c366b76d0a4b2d3d68061c83  
**Localizador:** mapa expected, líneas 14–24; aserciones de registro, líneas 26–37; lecturas de consumidores y límites, líneas 79–118; salida, líneas 120–137.

**Contenido observado:** el script comprueba nombres/perfiles/posturas, valores canonicalWriteByRead y truthAuthority, existencia de documentos, límites en consumidores seleccionados y nombres de gates en el workflow.

**Método e intentos:** recuperación completa; 1 intento exitoso.

**Ejecución:** NO EJECUTADA en esta inspección. No se afirma PASS. El run SFI Verify 47712270177 falló antes de demostrar la ejecución de este script; el fallo identificado fue otra aserción, descrita en el informe principal.

**No intentado:** comando local, workflow dispatch, rerun de CI o ejecución del script en el commit exacto.

**Falsación/cierre:** ejecutar el comando documentado en checkout limpio del commit; conservar stdout/stderr, exit code, runtime/dependencias y run URL. Un fallo, omisión o dependencia no disponible impide declararlo PASS.

---

## Evidencia CI adicional observada — no sustituye F-12

Para el commit inspeccionado se recuperaron los estados de workflow y el job/log del run SFI Verify:

- Run SFI Main-Only Convergence: 47712270182, conclusión success.
- Run SFI Audio Material Execution: 47712270192, conclusión success.
- Run SFI Verify: 47712270177, conclusión failure.
- Job fallido: 146280474286, Verify SFI boundaries and build.
- Paso fallido: Verify MIHM canonical operational audit readback and protected Method Lab access.
- Comando ejecutado: npx tsx scripts/qa-sfi-mihm-operational-readback-contract.ts.
- Aserción fallida: el script esperaba /observer\.isRoot/ en src/app/method-lab/page.tsx y el contenido no coincidió.
- Pasos posteriores, incluido Typecheck y Build: skipped.

**Interpretación limitada:** hay un fallo CI reproducible en el registro del run. No se concluye todavía si el test es obsoleto o si el código incumple el contrato; requiere inspeccionar la página y el propósito de la aserción. No se modifica ese test ni el flujo de autenticación dentro de esta actualización documental.



## 7. Addendum de callers, autoridad y autenticación — corte 2026-12-06

Este addendum amplía las fichas originales F-07, F-08 y F-09 sin sobrescribir su historia. El código vigente al cierre de inspección es el commit `068cd3f9b92c26a99377b296339d875d7809b368`.

### G-01 — autenticación y continuidad transversal

**OBSERVED — proxy:** `src/proxy.ts` blob `cbe27d3c470c6586099d72dccd1e22510389e065`. El matcher ejecuta el proxy para rutas no estáticas (línea 304). El control central de sesión aplica sólo a prefijos `/root` y `/studio` (líneas 207–208); `/api/world-vector` retorna antes de ese gate (línea 205). `/field`, `/method-lab`, otras APIs, auth/login y rutas públicas no pasan por ese gate central. Algunas tienen guardas de página/handler propias; esto no equivale a una cobertura central exhaustiva. Method Lab page, por ejemplo, exige `canObserveRoot` en líneas 43–49 del blob `273716872f774564db2893bac808d892a85b54d8`.

**OBSERVED — cookies:** `src/runtime/supabase/server.ts` blob `048422411e95c0afc7fc347cff0deb15c3c9da76`. La cookie propia Neon define `HttpOnly=true`, `Secure=(NODE_ENV === production)`, `SameSite=lax`, `Path=/`, siete días de vida; omite `Domain` (líneas 64–75). La eliminación usa los mismos atributos y Max-Age 0 (líneas 78–87). Por tanto, la cookie es host-only. Los wrappers Supabase no configuran `cookieOptions` de dominio; los atributos restantes se delegan a @supabase/ssr. No se atribuyen valores concretos de sus defaults sin inspección de runtime/dependencia.

**OBSERVED — host/redirect:** `server.ts` declara como orígenes Neon confiables apex y www, pero `appOrigin()` usa `NEXT_PUBLIC_APP_URL` validado y, como fallback, apex. `registerAction` usa como fallback www. `next.config.js` blob `72a9c1005287a762b868c768bb2c829f27b10960` y `vercel.json` blob `b7e31e1fe45f96f1af882803b99db738200ef38f` no definen redirect canónico entre ambos hosts. La ausencia de Domain implica que una cookie creada en uno no se envía automáticamente al otro.

**REPARADO — next de callbacks:** commit `34beb007dfffa6668ccc2be375bd8a5cfc36ed8d`. `LoginSurface` pasa el destino a `AlternativeSignIn`; los callbacks social/OTP lo codifican; el callback valida que sea same-origin y lo conserva tras intercambio/activación. SFI Verify run `47718147866` terminó SUCCESS.

**NOT_OBSERVED / BLOCKED_EXTERNAL:** refresh, expiración, logout y navegación entre apex/www en navegador real; redirect URI allowlists y configuración efectiva del proveedor de identidad; configuración de dominios del deployment. No se modificó Domain ni se impuso canonical host porque ello requiere elegir entre ampliar la confianza a todos los subdominios o fijar host único y coordinar callback/PKCE.

### F-07 — autoridad soberana y administración institucional

**OBSERVED:** `institutionalAccountAdministration.ts` blob `752f96969beaee30e4def4de171e6208795ac811` llama `requireFounder()` en las tres acciones de cambio/suspensión/eliminación (líneas 88, 132, 164), protege la cuenta fundadora (línea 28) y fuerza `root/full_access/executor/root_execution/governance_write/sovereign_actions/canonical_promotion` a false en `restrictedModules` (líneas 53–75). La resolución soberana está en `founderAuthority.ts` blob `72f772bb77840cf0c0202e31e21ec489b5866dd1`, líneas 78–108: identidad canónica/configurada o perfil explícito role root/system + full_access true, fuera de miembros registrados.

**DEFECTO OBSERVADO Y REPARADO:** la versión anterior de `src/app/api/subscription/route.ts` (blob `934ea3ea335957bdef074297bd3abba58e064ace`, commit `8eeb091`) autorizaba POST por `profile.role === 'root'` sin exigir autoridad soberana y aceptaba `module_access` libre. Eso permitía a un root heredado intentar autopromoverse estableciendo `full_access=true`. Se corrigió en commit `567964f4cabfbb143788f12a4d19e25448918172`; luego se endureció y verificó la escritura en `9608fbe3a624510b2483df269f27b40e94a71702`; el estado final `068cd3f` usa `requireFounder()`, escribe mediante cliente de servicio sólo después del gate, comprueba error/filas afectadas y rechaza flags institucionales/soberanos. Blob final: `cce65ef47eaa87e32ddd5b3131b66cccf7eb7aa3`. QA estático incorporado a SFI Verify y ejecutado SUCCESS en runs `47717794515`, `47718561637` y `47718891961`.

**Límite:** no se probó RLS/triggers ni se ejecutó intento adversarial contra DB productiva; F-07 queda mitigado en código, no cerrado empíricamente.

### F-09 — Method Lab y promoción

**OBSERVED:** `contracts.ts` blob `18a04ab04eac902901f879fc83a3d20ae923493b`, líneas 28–56, fija `SIMULATED` y `promotionAllowed:false`; el validador rechaza clase distinta y autopromoción. `simulationRun.ts` blob `4e3a093d3bd02ac885c41821a6cf0d9e6fb666f4`, línea 124, y `mihmFoundationDiagnosticRun.ts` blob `c5671ab117f91ccc4489722b55c1dad0b96dbe22`, línea 43, pasan por ese validador.

El Method Lab UI usa contrato separado: `experimentContract.ts` blob `6bbd9012b44524e2df03059b865a7d83b726d992`, líneas 188–218; `persistMethodLabExperimentRun` vuelve a validar antes de insertar en `experimentPersistence.ts` blob `d61624e161f39dcec743b0923275ef689ed65168`, líneas 382–425. `uiExecution.ts` blob `7e5ca7907acc8b40136f2cc7b20ba3af38650f39` es su caller.

El Personal Lab (`cognitiveWorkspace.ts` blob `438449b5fbeb8630b007800d14dfaa9a84607a62`) produce registros privados SIMULATED con `promotionAllowed:false`; no es el envelope institucional y no se encontró ruta de promoción canónica asociada. Las rutas `root/method-lab/research` y `external/v1/lab` proponen promoción de paquetes editoriales de investigación; no convierten runs SIMULATED en OBSERVED/canon. El flujo general de gobernanza requiere actor ROOT, propuesta aceptada y RETURN registrado.

**Dictamen:** NO_BYPASS_FOUND_IN_INSPECTED_CALLERS. No se afirma garantía universal a nivel DB: no se inspeccionaron exhaustivamente triggers, policies ni escrituras externas al código revisado.

### Recibos CI

| Commit | Run | Job principal | Job Studio | QA focal | Typecheck | Build | Resultado |
|---|---:|---:|---:|---|---|---|---|
| `8eeb091` | `47716736436` | `146294659543` | `146294659279` | MIHM readback SUCCESS | SUCCESS | SUCCESS | SUCCESS |
| `567964f` | `47717794515` | `146298076665` | `146298076323` | founder-only subscription SUCCESS | SUCCESS | SUCCESS | SUCCESS |
| `34beb00` | `47718147866` | `146299216898` | `146299216658` | callback destination SUCCESS | SUCCESS | SUCCESS | SUCCESS |
| `9608fbe` | `47718561637` | `146300541463` | `146300541231` | subscription write SUCCESS | SUCCESS | SUCCESS | SUCCESS |
| `068cd3f` | `47718891961` | `146301595658` | `146301595311` | subscription sovereign flags SUCCESS | SUCCESS | SUCCESS | SUCCESS |

Los runs de CI verifican código y build en GitHub Actions. No prueban sesiones reales, despliegue, RLS productiva, persistencia de producción ni RETURN externo.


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
