# SFI — Auditoría institucional de cierre 2026

**Corte:** 2026-12-06  
**Repositorio:** Aptymok/system-friction  
**Commit de fuente inspeccionado:** 5e25da82b959fa3142447a32b2f2e7490945f884  
**Estado:** inspección documental/código acotada completada; pruebas empíricas transversales pendientes.

## Propósito y límites

Este paquete conserva el expediente de auditoría del corte 2026. Permite distinguir qué se declaró, qué contenido se inspeccionó, qué reglas aparecen en el código, qué pruebas se ejecutaron y qué propiedades siguen sin evidencia. No declara certificación, autonomía ni conformidad regulatoria.

No es un inventario exhaustivo del repositorio ni una afirmación de que todo SFI haya sido inspeccionado. El informe principal define el alcance real y registra un fallo CI observado.

## Orden de lectura y aplicación

1. [Informe principal](./SFI-2026-YEAR-END-AUDIT.md): dictamen limitado, alcance, preguntas abiertas, CI y pruebas adversas.
2. [F-01 a F-12: fichas atómicas de inspección](./08-F01-F12-ATOMIC-INSPECTION-RECORDS.md): contenido leído, commit/blob SHA, localizador, intentos, métodos no intentados, límites y falsación.
3. [Inventario y relaciones](./01-COMPONENT-INVENTORY-AND-RELATIONSHIPS.md): aplicar el descubrimiento reproducible al repositorio completo.
4. [Seguridad y gobernanza](./02-SECURITY-AND-GOVERNANCE-CONTROLS.md): evaluar cada control por activo, operación, principal, prueba y resultado.
5. [Conocimiento institucional](./03-INSTITUTIONAL-KNOWLEDGE-AND-DOCUMENT-CONTROL.md): procedencia, vigencia, autoridad, contradicciones y consumidores.
6. [Métodos y estándares](./04-METHODS-PROTOCOLS-AND-STANDARDS-REGISTER.md): separar referencia, adopción, implementación, caller, ejercicio y validación.
7. [Autonomía y ausencia del fundador](./05-AUTONOMY-AND-FOUNDER-INDEPENDENCE.md): ejecutar escenarios adversos, límites, escalamiento y recuperación.
8. [Evidencia, hallazgos y RETURN](./06-EVIDENCE-FINDINGS-AND-RETURNS.md): conservar recibos, resultados, efectos externos y persistencia por separado.
9. [Índice de madurez y cierre](./07-SFI-MATURITY-AND-CLOSURE-INDEX.md): puntuar sólo dimensiones con criterios y evidencia admisible.
10. [JSON Schema](./sfi-audit.schema.json): estructura estricta para registros de auditoría; el nombre del recurso canónico publicado en $id es sfi-year-end-audit-2026.json.

## Estados epistemológicos: sólo para afirmaciones atómicas

- OBSERVED: contenido/hecho inspeccionado directamente en una fuente identificada.
- DECLARED: una fuente documental, contrato o responsable declara la proposición; no se ha corroborado suficientemente su comportamiento.
- DERIVED: resultado calculado reproduciblemente desde entradas y método identificados.
- INFERRED: interpretación sustentada por evidencia citada, no observación directa.
- HYPOTHESIZED: explicación pendiente de contraste, con falsación definida.
- SIMULATED: resultado producido en una simulación identificada.
- CONTRADICTED: evidencia identificada contradice una afirmación identificada; deben citarse ambas.
- MISSING: objeto esperado no encontrado dentro de un alcance de búsqueda explícito y reproducible.
- NOT_OBSERVED: comportamiento o ejecución no observado; no implica inexistencia.
- BLOCKED: intento concreto impedido por una restricción identificada.
- UNKNOWN: incertidumbre real que permanece después de documentar qué se intentó y qué evidencia existe. Nunca usarlo como sustituto de no haber abierto un archivo o no haber ejecutado una prueba.

Si sólo existe una declaración en README, OpenAPI o un contrato, registra la declaración como DECLARED y conserva por separado el hecho OBSERVED de que el texto existe. Si el archivo fue abierto, registra el contenido exacto inspeccionado. Si no se ejecutó el runtime o test, registra NOT_OBSERVED para ese comportamiento, con intentos y métodos no intentados.

MISSING exige: objeto esperado y fundamento de expectativa; repositorio/sistemas/commit inspeccionados; alcance y exclusiones; método reproducible; número de intentos; resultados; y evidencia de búsqueda. Sin ello no se puede declarar MISSING.

## Evidencia y procedencia

Un objeto evidence representa una fuente o captura verificable; no lleva un estado epistemológico como MISSING o UNKNOWN. Los estados epistemológicos pertenecen a claims atómicos. Para archivos de repositorio se requiere commit completo, blob SHA y localizador. Para CI/runtime se requiere identificador de ejecución, job o captura y su fuente.

Cada inspección debe registrar:
- métodos realmente intentados, destino, número de intento, resultado y detalle;
- métodos no intentados y motivo;
- alcance, exclusiones y limitaciones;
- prueba de falsación o criterio de cierre.

Los estados de gestión (OPEN, IN_PROGRESS, BLOCKED, CLOSED, NOT_ASSESSED y NOT_SCORABLE) no son estados epistemológicos.

## Reglas de cierre

- DOCUMENTED no significa IMPLEMENTED.
- IMPLEMENTED no significa EXERCISED.
- EXERCISED no significa EFFECTIVE.
- CI_GREEN no significa RUNTIME_OBSERVED.
- RUNTIME_OBSERVED no significa INDEPENDENTLY_VALIDATED.
- Una respuesta exitosa no demuestra persistencia.
- Un recibo READY no demuestra publicación externa.
- Un test leído no es un test ejecutado.

El esquema fuerza varios campos y condiciones, pero no puede verificar por sí solo que referencias EV/CL existan en otros arrays ni que la evidencia sea auténtica. Se requiere un validador referencial adicional. Los validadores deben activar la aserción de formatos date/date-time; JSON Schema 2020-12 permite que format opere sólo como anotación si el validador no habilita su aserción.

## Resultado al corte

F-01 a F-12 cuentan ahora con fichas de inspección de fuente, no con certificaciones de comportamiento. El informe registra un SFI Verify fallido y dos workflows exitosos en el commit inspeccionado. La ejecución de pruebas transversales, la autenticación en runtime, la validación de autonomía y el cierre empírico permanecen pendientes.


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

## Addendum de ejecución — ciclo de cierre 2026-12-07

Este addendum conserva intacto el corte anterior. Su código fuente es `88c45422c4e6925fdf254f84e0a9342f426662d4`; SFI Verify run `47753221242` terminó `SUCCESS`. El inventario generado por CI está adjunto como artefacto `sfi-route-api-authority-inventory` (artifact ID `16031246041`).

### Reconciliación y publicación

- `main`: `88c45422c4e6925fdf254f84e0a9342f426662d4`.
- Production anterior: `dpl_EXehA4qmvHPvgLuVLBpj9z51xxXX`, `READY`, commit `81b73b8b3a02afd75be2d150ed3f0ca7314991f3`.
- Nuevo deployment solicitado: `dpl_CeSbQwDjEKrhJ6YY5hhvMG47XpWt`, commit `88c45422c4e6925fdf254f84e0a9342f426662d4`; última lectura `BUILDING`. El alias de producción no se considera actualizado hasta confirmar `READY` y alias.
- La prueba pública en vivo de todas las superficies GEO del deployment nuevo queda `NOT_OBSERVED` mientras no se encuentre `READY`.

### Autenticación y autoridad

- El fundador confirmó acceso real a SFI: `OBSERVED` por declaración directa del operador. No se repitió el flujo de recuperación.
- Permanecen abiertas las pruebas reales de refresh, expiración, logout y continuidad apex/www.
- Se sincronizó en Git la migración ya aplicada en Supabase: `supabase/migrations/20261207035519_revoke_client_access_sfi_proposal_alignment.sql`, blob `96ce918b6c1fe8c428d931185f6b6a799726738a`. No se reejecutó.
- `/api/world-vector/today?persist=true` ahora exige `requireFounder()` antes de persistir. Commit `d22adb3ce76bd1c7d4a4c8d6f99f34f478d0aca7`; la verificación CI correspondiente fue run `47752402574`, `SUCCESS`. La consulta normal permanece read-only.
- La revocación directa de permisos de `anon` y `authenticated` sobre `sfi_proposal_alignment` fue verificada en DB. No se alteraron filas.

### GEO y rutas

- Se corrigió la normalización simétrica de host y la comparación del origen del sitemap con el perfil institucional. El primer fallo de normalización quedó superado; la siguiente ejecución detectó una aserción del sitemap y se corrigió.
- SFI Verify run `47753221242` pasó QA, typecheck y build.
- El inventario estático real del commit es **47 páginas y 421 endpoints API**, no los conteos previos declarados de 46/435. Señales encontradas: 137 rutas con guard local detectado, 7 con prefijo proxy detectado, 324 sin señal estática detectada, 79 escrituras sin señal estática de guarda, 33 escrituras con señal de guarda y 70 superficies con señales de RETURN.
- Esas categorías son detectores de texto, no veredictos de autorización. Las 79 escrituras requieren revisión de helpers, middleware, credenciales y políticas DB; las 324 rutas sin señal no se etiquetan automáticamente como vulnerables. Inventario completo: artefacto CI `16031246041`.

### MIHM, indicadores y atractor

- El canon distingue `Φ_H`, `Φ_S`, `Φ_F`, `Φ_W` y `Φ_SFI`; no son promedios intercambiables. `Φ_SFI` se define como `clamp01((IHG × NTI) / (1 + LDI) + ξ)`, con `F_S = clamp01(1 − Φ_SFI)`.
- El código que deriva los indicadores institucionales usa señales operativas y proxies: confianza de World Vector, cobertura de fuentes, intensidad de nodos, volumen de memoria AMV y disponibilidad del registro predictivo. No es una calibración multivariada empírica de MIHM ni una serie oficial de Manhattan.
- En producción, `sfi_indicator_snapshots` tiene 44 filas y las 44 están marcadas `source_status=failed` (consulta agregada por `source_status`). En consecuencia, no existe una lectura institucional `Φ_SFI` admisible en ese corpus; el lector canónico debe mantener `DEGRADED/MISSING`, no convertir esos valores almacenados en observaciones válidas.
- El Atractor institucional declara siete dimensiones. El último snapshot consultado registra soporte sólo para `institutional_continuity`, seis dimensiones sin evidencia, cobertura 0.1429 y ningún umbral canónico de logro. Además, el snapshot consultado tenía `evidence_refs=[]`; los recuentos no sustituyen linaje individual.
- G1 es un diagnóstico `SYNTHETIC_TEST`. P4 tiene dos predicciones `LIVE_PROSPECTIVE`: Manhattan/NYC311 y una prueba auxiliar USGS de tres horas. La serie histórica NYC311 termina el 2026-09-30, antes del objetivo de noviembre; no hay RETURN de verificación guardado para ninguna de las dos entradas. P4 no valida MIHM multivariado.

### Method Lab y experimentos

- En `sfi_lab_analyses` hay **6** registros, todos `data_mode=SIMULATED`: 3 sociotechnical simulations y 3 MIHM foundation diagnostics, con fechas 2026-09-30, 2026-10-11, 2026-10-22, 2026-10-28 y 2026-12-06.
- `sfi_institutional_experiments`, `sfi_cognitive_lab_sessions`, `sfi_cognitive_lab_analyses` y `sfi_cognitive_lab_events` tienen 0 filas. `prospect_research_runs` tiene 8 descubrimientos de prospectos; no son Method Lab experiments. `sfi_cognitive_twin_runs` tiene 639 filas y pertenece a otro runtime, no se cuenta como Method Lab.
- Por tanto, la afirmación de “~40 experimentos” no se reproduce en las tablas examinadas. No se purgó ni archivó ningún registro: no existe una lista de 40 objetos de Method Lab que corresponda a esa descripción, y los seis análisis existentes son evidencia histórica SIMULATED que debe conservarse.
- Se añadieron contratos de carril a los envelopes de Method Lab institucionales y tipado explícito de P4 como `LIVE_PROSPECTIVE`; sin embargo, el contrato general de preregistro UI aún no integra completamente los tres carriles. La taxonomía queda parcialmente implementada, no cerrada de extremo a extremo.

### Reconciliación de 38 resultados inconclusos

Se conservaron los 38 outcomes y se añadió un registro de auditoría por cada uno en `sfi_audit_events` (acción `WORLD_HYPOTHESIS_OUTCOME_RECONCILIATION`, contrato `SFI-WORLD-HYPOTHESIS-OUTCOME-RECONCILIATION-1.0`).

- 9 quedaron `UNFALSIFIABLE_DESIGN_FLAW`: seis hipótesis legacy sin discriminadores estructurados, una sin contrato preregistrado y dos contratos cuyo criterio no mide la comparación expresada en el enunciado.
- 29 pasaron a `AWAITING_OUTCOME` con `BLOCKED_ASSESSMENT_ENGINE`: el registro anterior dice explícitamente que el modelo gobernado no estaba disponible. Se preservó el hecho de que sí hay observaciones posteriores a T0 dentro de sus ventanas originales; no se reclasificaron como confirmadas/refutadas sin ejecutar el evaluador.
- `CONFIRMED/REFUTED/PARTIALLY_CONFIRMED`: 0.
- Learning Events nuevos: 0. No se fabricó aprendizaje a partir de una reclasificación administrativa.

### Límites abiertos

`BLOCKED_EXTERNAL/NOT_OBSERVED`: deployment nuevo aún no confirmado `READY`; verificación HTTP en producción del GEO; prueba de navegador de sesión completa; RLS adversarial de las 79 escrituras detectadas; recuperación oficial de NYC311 para P4; contraste oficial USGS completo; ejecución gobernada de readjudicación para 29 hipótesis; inventario y ejercicio real de restauración de backup; retornos externos y evaluación de gobernanza.
