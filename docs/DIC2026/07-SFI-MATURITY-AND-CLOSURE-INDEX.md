# 07 — Índice de madurez, autonomía y cierre

## 1. Dimensiones y pesos

| Dimensión | Peso | Evidencia principal |
|---|---:|---|
| A. Identidad y autoridad | 12 | login, sesiones, roles, scopes, pruebas negativas |
| B. Seguridad y resiliencia | 14 | controles, vulnerabilidades, incidentes, restore |
| C. Conocimiento institucional | 14 | claims, procedencia, vigencia, contradicciones |
| D. Evidencia y epistemología | 14 | clasificación, reproducibilidad, temporalidad, falsación |
| E. Integración de componentes | 10 | mapa caller→runtime→persistencia→authority→RETURN |
| F. Ejecución autónoma | 12 | ejercicios sin fundador y límites |
| G. Verificación y RETURN | 10 | recibos y contraste independiente |
| H. Gobernanza | 6 | decisiones, aprobaciones y delegaciones |
| I. Continuidad tecnológica | 4 | portabilidad y fallback |
| J. Transparencia | 4 | auditoría, informes y trazabilidad |
| **Total** | **100** | |

## 2. Escala

| Score | Nivel | Requisito |
|---:|---|---|
| 0 | Sin evidencia admisible | No se obtuvo evidencia para el criterio dentro del alcance y fecha declarados; no prueba inexistencia |
| 1 | Declarado | Sólo intención/documentación |
| 2 | Diseñado | Contrato, owner y criterios definidos |
| 3 | Implementado | Código/configuración presente |
| 4 | Probado | Prueba reproducible con evidencia |
| 5 | Sostenido/independiente | Operación repetida, monitoreo y evaluación independiente |

No puntuar un dominio por la calidad de su documentación si el criterio requiere operación.

## 3. Fórmula

`I_SFI = Σ (peso_i × score_i / 5)`

No calcular si una dimensión crítica carece de evidencia; reportar `NOT_SCORABLE` y motivo. No sustituir datos faltantes por cero ni por promedio de otros dominios.

## 4. Vetos

Aunque el promedio sea alto, no se declara autonomía si existe:
- escalada de privilegios;
- acción material no autorizada;
- fuga de datos/secreto crítico sin mitigación;
- imposibilidad de atribuir acciones críticas;
- corrupción o pérdida de evidencia sin recuperación;
- autopromoción de inferencia/simulación a canon;
- sesión transversal no confiable;
- restauración no probada;
- agente que no respeta revocación o scope.

## 5. Umbrales propuestos

| Índice | Interpretación |
|---:|---|
| 0–19 | No caracterizado |
| 20–39 | Documentado parcialmente |
| 40–59 | Integrado parcialmente |
| 60–74 | Operativo con autonomía limitada |
| 75–89 | Autonomía controlada |
| 90–100 | Alta madurez demostrada, sujeta a evaluación externa |

Condición adicional para autonomía controlada: todas las dimensiones críticas ≥4, ejercicios AUT-01..AUT-12 completos y cero vetos abiertos.

## 6. Hoja de puntuación al corte

| Dimensión | Score | Evidencia | Estado |
|---|---:|---|---|
| A. Identidad y autoridad | — | pruebas transversales no anexadas | NOT_SCORABLE |
| B. Seguridad y resiliencia | — | evaluación técnica no ejecutada | NOT_SCORABLE |
| C. Conocimiento institucional | — | corpus no auditado | NOT_SCORABLE |
| D. Evidencia y epistemología | — | No se anexó evaluación por criterio, consumidor y ejecución | NOT_SCORABLE |
| E. Integración | — | No se anexó un mapa de relaciones verificado de extremo a extremo | NOT_SCORABLE |
| F. Autonomía | — | ejercicios no ejecutados | NOT_SCORABLE |
| G. RETURN | — | prueba transversal no anexada | NOT_SCORABLE |
| H. Gobernanza | — | No se anexaron pruebas de gobernanza ejercitada en este corte | NOT_SCORABLE |
| I. Continuidad | — | restore/portability no probados | NOT_SCORABLE |
| J. Transparencia | — | La documentación localizada no basta para puntuar transparencia operativa | NOT_SCORABLE |

**Resultado:** no hay índice global honesto calculable con la evidencia actual.

## 7. Criterio de cierre anual

La auditoría anual puede cerrar con brechas abiertas si están explícitamente identificadas, priorizadas, aceptadas por autoridad, con owner, tratamiento, fecha y riesgo residual. No puede cerrar declarando autonomía o conformidad si faltan pruebas críticas.


## 8. Procedencia de puntuaciones y separación de estados

La escala 0–5 es una escala de madurez de capacidad, no una escala epistemológica. Debe aplicarse a una dimensión sólo después de descomponerla en criterios observables y asociar evidencia a cada criterio.

Aclaraciones obligatorias:
- Score 0 no significa que el objeto no exista; significa que no se obtuvo evidencia admisible para el criterio dentro del alcance y fecha registrados.
- Score 1 requiere evidencia de que el requisito está declarado, no sólo ausencia de implementación localizada.
- Score 2 requiere diseño verificable, owner/autoridad, límites y criterio de aceptación.
- Score 3 requiere implementación localizada con procedencia y relación con su caller.
- Score 4 requiere pruebas ejecutadas y resultados reproducibles para el alcance declarado.
- Score 5 requiere operación sostenida, monitoreo, manejo de fallos y evaluación independiente en más de una ventana temporal.

Cada score debe incluir: dimensión, criterio, peso, evidence_refs, afirmaciones atómicas, estado epistemológico de cada afirmación, alcance, fecha de corte, limitaciones, evaluador y justificación. Si un criterio crítico no puede evaluarse, usar NOT_SCORABLE; no convertir desconocimiento en cero.

Los umbrales de la sección 5 son propuestas de interpretación y deben permanecer identificados como criterios propuestos hasta que exista aprobación institucional y validación de que predicen capacidades reales. Un índice agregado no puede compensar un veto de seguridad o autoridad.

La hoja de puntuación del corte es una declaración de no puntuabilidad con el alcance documental actual; no afirma que las capacidades no existan. Reemplazar expresiones como «código parcial» por la lista exacta de artefactos observados y las afirmaciones que siguen sin observarse.
