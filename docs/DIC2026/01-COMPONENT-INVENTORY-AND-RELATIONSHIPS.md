# 01 — Inventario de componentes y relaciones

**Estado:** inventario inicial derivado de README, registros y rutas localizadas; no exhaustivo hasta ejecutar el descubrimiento automatizado de rutas, API, imports, jobs, tablas y runtime.

## 1. Registro de componentes

| Componente / superficie | Función declarada | Propietario/código localizado | Entradas y variables que deben inventariarse | Salidas y relaciones | Estado de auditoría |
|---|---|---|---|---|---|
| ROOT | Gobierno, deliberación y autoridad | `src/app/root`, `src/components/sfi`, `src/lib/root` | actor, role, verified identity, module_access, grants, case, evidence, decision | propuestas, decisiones, permisos, auditoría | Código observado; cobertura runtime pendiente |
| Cognitive / Cognitive Twin | Reconstrucción contextual y propuestas | `src/lib/sfi/cognitive-runtime`, `src/lib/root` | snapshot, context, evidence refs, memory, model, prompt/version | inference, proposal, trace | Parcialmente localizado |
| Cognitive Spine | Contexto institucional sellado y proyectado por perfil | `src/core/cognitive-spine`, `src/lib/institution` | snapshot id/hash, ref kind, profile, cutoff, policy/projector versions | bounded context, provenance, trace | Registros y perfiles observados |
| JR | Procesamiento cognitivo/temporal (nombre funcional a confirmar en código) | localizar caller/registry en runtime | inputs, window, temporal variables, method, run id | derived/simulated output, RETURN | UNKNOWN; no asumir contrato hasta encontrar owner |
| Observatory / World Vector / WorldSpect | Observación y contraste del mundo | `src/lib/worldspect`, `src/lib/observatory`, rutas Field | source, observation time, availability time, location, signal, cutoff | observations, snapshots, contrasts | Módulos localizados; cobertura por superficie pendiente |
| Field | Captura de observación y caso | rutas `/field`, perfiles FIELD | subject, observer, T0, blindness, source, evidence | observation and case records | Declarado/código parcial |
| Method Lab | Protocolos, preregistro, ejecuciones, resultados | `src/lib/method-lab`, `src/app/method-lab` | protocol id/version, run id, snapshot hash, source cutoff, hypotheses, inputs | simulated/derived outputs, preregistration, returns | Contratos observados; uso integral pendiente |
| Reality Chain | Proyección de señal→evidencia→inferencia→autoridad→acción→retorno | `src/lib/graph/realityChainProjection.ts` | nodes, edges, evidence refs, timestamps, actor, authority | lineage and temporal contrast | Módulo localizado |
| Timeline | Proyección temporal | `src/app/timeline` | canonical objects, events, public snapshot | timeline view | Código localizado |
| Studio | Producción y edición de objetos | `src/app/studio`, `src/lib/studio` | object, version, actor, context profile, snapshot | artifact, version, provenance | Proxy + perfiles localizados |
| Repository / canonical registry | Descubrimiento/publicación de objetos canónicos | `src/lib/discovery/canonicalObjectRegistry.ts`, `src/app/repository` | object type, status, refs, publication disposition | public projection, discovery | Código localizado |
| Agents / runtime | Ejecución de agentes y ciclos | `src/lib/sfi/cognitive-runtime`, `src/agents` | agent id, task, model, tool, context, grant, limits | inference, proposed action, execution receipt | Localización parcial |
| External Agent Gateway | Acceso externo gobernado | `src/app/api/external/v1`, OpenAPI, manifest | bearer credential, scopes, operation, actor, payload | observe/propose/execute/lab result | Contrato documentado; operación no probada |
| Authentication | Identidad y sesión | `src/proxy.ts`, `src/lib/auth`, `src/runtime/supabase` | provider, user id, email verification, cookie, expiry, refresh | authenticated/anonymous/unavailable | Código parcial; sesión transversal no cerrada |
| Authorization | Acceso por módulo y acción | `src/lib/system/access`, `productionBackend.ts` | role, module_access, grant, scope, actor, resource | allow/deny | Código parcial; cobertura integral pendiente |
| Governance | Aprobación y control de propuestas | ROOT / governance modules | proposal, reviewer, authority, decision, scope | approved/rejected/deferred | Contratos localizados parcialmente |
| Case Platform | Gestión de casos y relaciones | buscar rutas y owners en `src/app`, `src/lib` | case id, actors, events, evidence, status | case state, links, decisions | Inventario incompleto |
| Memory / institutional knowledge | Memoria y continuidad | Cognitive Spine, continuity storage, records | source, class, version, cutoff, authority, retention | context projections and claims | Mecanismos parciales; corpus no auditado |
| Audit / RETURN | Registro de acciones y resultados | `sfi_audit_events`, run/return contracts a localizar | action, actor, authorization, request, receipt, outcome | audit record, return, contradiction | Esquema/uso integral pendiente |
| Public / research discovery | Exposición pública y citabilidad | `/llms.txt`, `/ai-index.json`, Repository | canonical object, public status, privacy, source refs | public representation | Código/documentación presentes |

**Importante:** JR, Case Platform, Governance, Memory y Audit requieren confirmación de sus contratos y propietarios exactos. El nombre en una conversación o documento no basta para declarar una implementación.

## 2. Cadena obligatoria por componente

Completar una fila por componente y por operación material:

| Campo | Valor |
|---|---|
| component_id | |
| canonical_definition | |
| source_owner | |
| implementation_paths | |
| runtime_entrypoint | |
| caller(s) | |
| input_schema_and_variables | |
| output_schema | |
| persistence_owner/table | |
| authority_check | |
| security_boundary | |
| epistemic_boundary | |
| observability/log | |
| test(s) | |
| production_observation | |
| RETURN source | |
| known_failure_modes | |
| dependencies | |
| evidence_refs | |
| status | UNKNOWN |

## 3. Relaciones que no deben perderse

1. Authentication → Authorization → Surface/API → Operation → Audit.
2. Source → Observation → Evidence → Inference → Proposal → Authority → Execution → External result → RETURN → Contrast.
3. Cognitive Spine snapshot → projection profile → consumer → run → exact snapshot provenance.
4. Method Lab protocol/version → preregistration/freeze → execution → result classification → independent contrast → governed promotion proposal.
5. Canonical registry → publication disposition → Repository / Timeline / discovery / public MCP.
6. Agent identity → model/tool → credential scope → delegated authority → operation → receipt → return.
7. Document/library object → provenance relation → cognitive admission gate; documentary relation must not silently become cognitive state.
8. Founder authority → delegation/grant → bounded operator/observer → revocation and audit.

## 4. Cómo completar el inventario

- Enumerar todas las rutas desde `src/app/**/page.tsx` y layouts.
- Enumerar todos los route handlers `src/app/api/**/route.ts`.
- Enumerar server actions, cron/jobs, workflow files y MCP tools.
- Enumerar tablas/migrations, RPC, triggers, storage buckets y policies.
- Enumerar registries y contracts de agentes, métodos y escenas.
- Para cada entrada, encontrar callers y persistencia; no contar un archivo aislado como capacidad integrada.
- Ejecutar prueba de ruta/operación con principal autorizado y no autorizado.
- Contrastar producción con la misma versión/commit y registrar desviaciones.

## 5. Regla de integridad

Un componente sólo pasa a `OPERATIONALLY_EXERCISED` si se ha invocado mediante su caller real, con identidad y permisos conocidos, y se ha observado salida y persistencia. Una prueba estática o regex sólo prueba una propiedad del código.
