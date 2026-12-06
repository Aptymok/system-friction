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
