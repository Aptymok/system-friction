# 04 — Registro de métodos, protocolos, estándares y procedencia

## 1. Propósito

Este registro responde: qué método usa SFI, de dónde proviene, qué versión, qué variables, qué supuestos, qué componente lo ejecuta, qué evidencia respalda su uso y qué afirmaciones permite.

## 2. Ficha obligatoria por método

| Campo | Descripción |
|---|---|
| method_id / name | Identidad inequívoca |
| kind | Standard, regulation, framework, methodology, protocol, algorithm, procedure |
| provenance | Autor, institución, publicación, URL, DOI o repositorio |
| edition/version | Edición exacta |
| publication/effective date | Publicación y vigencia |
| purpose/scope | Problema y dominio |
| assumptions | Supuestos |
| variables | Entradas, parámetros, unidades, salidas |
| procedure | Pasos reproducibles |
| acceptance/falsification | Éxito y condición de refutación |
| limitations | Límites y generalización |
| implementation | Código/contrato |
| consumers | Componentes y callers |
| authority | Aprobación y alcance |
| empirical evidence | Runs, datasets, holdouts, returns |
| state | PROPOSED / EXPERIMENTAL / ADOPTED / ACTIVE / SUSPENDED / RETIRED |
| review trigger | Cuándo revisar |

## 3. Referencias externas a evaluar

| Referencia | Procedencia oficial | Dominio | Estado para SFI |
|---|---|---|---|
| ISO/IEC 27001:2022 | ISO | ISMS | Propuesta de referencia; aplicabilidad y controles por evaluar |
| ISO/IEC 27002:2022 | ISO | Controles de seguridad | Guía de mapeo |
| ISO/IEC 27005 | ISO | Riesgo de seguridad | Propuesta |
| ISO/IEC 27701 | ISO | Privacidad | Propuesta; edición vigente por confirmar |
| ISO/IEC 27017 / 27018 | ISO | Cloud/privacy | Aplicabilidad por evaluar |
| ISO/IEC 42001 | ISO | Sistema de gestión IA | Propuesta; no certificación |
| ISO/IEC 23894 | ISO | Riesgo IA | Propuesta |
| ISO/IEC 42005 | ISO | Evaluación de impacto IA | Propuesta |
| NIST CSF 2.0 | NIST | Ciberseguridad | Propuesta |
| NIST SP 800-53 Rev. 5 | NIST | Controles seguridad/privacidad | Propuesta |
| NIST RMF | NIST | Riesgo y autorización | Propuesta |
| NIST SSDF / SP 800-218 | NIST | Desarrollo seguro | Propuesta |
| NIST AI RMF 1.0 | NIST | Riesgo IA | Propuesta |
| NIST AI 600-1 | NIST | Perfil GenAI | Propuesta |
| OWASP ASVS | OWASP | Verificación de aplicaciones | Propuesta |
| OWASP Top 10 / API Security / LLM Top 10 | OWASP | Amenazas | Propuesta |
| CIS Controls v8.1 | CIS | Salvaguardas | Propuesta |
| CSA Cloud Controls Matrix | CSA | Seguridad cloud | Propuesta |
| GDPR | Unión Europea | Datos personales | Aplicabilidad legal por determinar |
| EU AI Act | Unión Europea | IA | Clasificación y obligaciones por determinar |
| NIS2 | Unión Europea | Ciberseguridad de entidades en alcance | Aplicabilidad por determinar |

Antes de afirmar edición vigente, consultar fuente primaria y registrar fecha de consulta. No copiar material normativo protegido; mantener identificadores, resúmenes y evidencia de control.

## 4. Métodos y mecanismos propios localizados

| Elemento | Evidencia de código/documentación | Qué debe verificarse |
|---|---|---|
| MIHM Foundation Diagnostic | `src/lib/method-lab/mihmFoundationDiagnosticRun.ts`, `readModel.ts` | Inputs reales, versión de protocolo, límites y evaluación independiente |
| MIHM-T | preregistros y documentos de investigación | Confirmatory vs exploratory, holdout, causalidad y RETURN |
| Method Lab experiment contract | `src/lib/method-lab/contracts.ts` | Todas las transiciones, callers y persistencia |
| Cognitive Spine projection profiles | `src/core/cognitive-spine/profiles/registry.ts` | Cobertura real por consumidor |
| Cognitive Spine integration registry | `src/core/cognitive-spine/surfaceIntegrationRegistry.ts` | Verificar cada postura en runtime |
| Reality Chain projection | `src/lib/graph/realityChainProjection.ts` | Linaje y consistencia con registros fuente |
| Knowledge-time contrast | `src/lib/graph/knowledgeTimeContrast.ts` | No leakage temporal |
| Canonical object registry | `src/lib/discovery/canonicalObjectRegistry.ts` | Completitud, autoridad y estado de objetos |
| External Agent Gateway | `src/app/api/external/v1`, manifest/OpenAPI | Scopes efectivos, revocación, receipts |
| SFI research convergence | `docs/research/SFI-THREE-EXPERIMENTS-CONVERGENCE.md` | Reproducibilidad, separación de sujetos y holdouts |

## 5. Reglas MIHM

La formulación canónica registrada en el contexto metodológico de SFI debe contrastarse con el contrato vigente del repositorio antes de usarla en cálculos. No crear versiones nominales paralelas.

Para cada variable:
- definición operacional;
- unidad y rango;
- fuente y método de medición;
- timestamp de observación y disponibilidad;
- estado MEASURED/MISSING/INFERRED/SIMULATED/CONTRADICTED;
- manejo de nulos y NaN;
- transformación y versión;
- prueba de sensibilidad;
- condiciones de falsación.

No convertir missing/NaN/null en cero. Un indicador derivado no se vuelve medición por representarse numéricamente.

## 6. Adopción de un estándar o método

Adoptar sólo si:
1. resuelve un riesgo o necesidad real;
2. tiene procedencia verificable;
3. se conoce edición y alcance;
4. no duplica un control ya cubierto sin beneficio;
5. existe owner y componente consumidor;
6. se define evidencia de implementación;
7. se define criterio de revisión y retiro.

## 7. Registro de ejecución

| run_id | method_id/version | component | input refs | cutoff | output class | independent check | RETURN | authority | status |
|---|---|---|---|---|---|---|---|---|---|
| | | | | | | | | | NOT_OBSERVED |


## 8. Procedencia y estados atómicos de métodos

La presencia de un método en este documento no significa que SFI lo haya adoptado, implementado, ejecutado o validado. Las listas de estándares, métodos y mecanismos son elementos para rastrear y comprobar; el estado de cada uno debe demostrarse por separado.

Para cada método o estándar registrar afirmaciones separadas:
- la fuente publica/define el método;
- SFI lo declara como referencia;
- existe una adopción institucional aprobada;
- existe implementación en código/configuración;
- existe caller/consumidor identificado;
- existe ejecución con inputs y versión determinados;
- existe resultado reproducible;
- existe contraste independiente;
- existe autoridad para promover resultados a conocimiento canónico.

Cada afirmación debe incluir estado epistemológico atómico y procedencia. Para fuentes externas: organismo, título, edición, cláusula, URL/DOI, fecha de publicación/entrada en vigor y fecha de consulta. Para implementación: ruta, commit, símbolo, caller y pruebas. Para ejecución: run id, inputs, entorno, versión, salida y RETURN.

Los mecanismos enumerados en la sección 4 son localizadores de búsqueda heredados. No se declaran como métodos integrados hasta verificar su definición, owner, caller, implementación, persistencia, autoridad, ejecución y retorno. Si un nombre no se encuentra en el alcance documentado, registrar el procedimiento de búsqueda; no inferir que nunca existió.

### Estados de ciclo de vida, separados de epistemología

PROPOSED, REFERENCED, ADOPTED, IMPLEMENTED, EXERCISED, VALIDATED y RETIRED describen ciclo de vida. No son estados epistemológicos. Una fila puede, por ejemplo, tener lifecycle REFERENCED y una afirmación OBSERVED de que la referencia aparece en un documento; eso no prueba adopción.
