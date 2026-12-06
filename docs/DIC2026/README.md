# SFI — Auditoría institucional de cierre 2026

**Corte documental:** 2026-12-06  
**Repositorio:** `Aptymok/system-friction`  
**Rama objetivo:** `main`  
**Naturaleza:** paquete de auditoría ejecutable, línea base documental y registro de brechas.  
**Estado:** `BASELINE_DOCUMENTAL_INICIADA / AUDITORÍA EMPÍRICA PENDIENTE`

## Propósito

Este paquete permite evaluar de forma repetible qué existe, qué está implementado, qué se utiliza, qué está probado, qué permanece desconocido y qué debe obtenerse para cerrar las brechas de SFI. No declara certificación, autonomía ni conformidad regulatoria.

## Orden de aplicación

1. Leer [informe principal](./SFI-2026-YEAR-END-AUDIT.md).
2. Completar [inventario y relaciones](./01-COMPONENT-INVENTORY-AND-RELATIONSHIPS.md).
3. Evaluar [seguridad y gobernanza](./02-SECURITY-AND-GOVERNANCE-CONTROLS.md).
4. Evaluar [conocimiento institucional](./03-INSTITUTIONAL-KNOWLEDGE-AND-DOCUMENT-CONTROL.md).
5. Registrar [métodos y procedencia](./04-METHODS-PROTOCOLS-AND-STANDARDS-REGISTER.md).
6. Ejecutar [pruebas de autonomía](./05-AUTONOMY-AND-FOUNDER-INDEPENDENCE.md).
7. Completar [registro de evidencia, hallazgos y retornos](./06-EVIDENCE-FINDINGS-AND-RETURNS.md).
8. Calcular [índice de madurez](./07-SFI-MATURITY-AND-CLOSURE-INDEX.md).
9. Validar el paquete con [esquema de datos](./sfi-audit.schema.json) y conservar resultados fechados.

## Estados obligatorios

- `OBSERVED`: observado directamente en fuente, runtime o prueba.
- `DECLARED`: afirmado por documentación, contrato o responsable, sin verificación suficiente.
- `DERIVED`: calculado desde entradas identificadas.
- `INFERRED`: interpretación sustentada, no observación directa.
- `HYPOTHESIZED`: explicación pendiente de contraste.
- `SIMULATED`: resultado simulado.
- `CONTRADICTED`: evidencia que contradice una afirmación.
- `MISSING`: artefacto o dato esperado que no se encontró en el alcance inspeccionado.
- `UNKNOWN`: estado no determinado.
- `NOT_OBSERVED`: no se ejecutó o no se pudo observar la prueba.
- `BLOCKED`: acceso, dependencia o autoridad impidió la verificación.

No convertir ausencia de evidencia en evidencia de ausencia. No convertir un test de código en evidencia de operación real.

## Regla de cierre

Un control sólo puede marcarse `PASS_VERIFIED` cuando existe evidencia reproducible que satisface su criterio de aceptación. `DOCUMENTED`, `IMPLEMENTED`, `CI_GREEN`, `DEPLOYED`, `RUNTIME_OBSERVED` y `INDEPENDENTLY_VALIDATED` son estados distintos.

## Resultado esperado

Un informe que identifique con precisión:
- qué está documentado;
- qué está presente en el código;
- qué está conectado en el runtime;
- qué ha sido ejercitado;
- qué ha sido probado contra fallos y abuso;
- qué sigue sin evidencia;
- qué dependencia impide cerrar cada brecha;
- qué evidencia concreta cerraría cada brecha;
- qué autoridad se requiere;
- qué impacto tiene en otras capacidades y en la autonomía.

Este paquete no debe duplicar repositorios ni convertirse en un segundo canon. Es un instrumento de auditoría que apunta a los dueños y fuentes existentes.


## Estados epistemológicos: aplicación obligatoria a afirmaciones atómicas

Los estados de esta auditoría no se asignan globalmente a componentes, documentos, controles ni dimensiones. Se asignan a cada afirmación concreta y deben acompañarse de su procedencia.

- OBSERVED: hecho inspeccionado directamente en una fuente, registro, runtime o prueba identificada.
- DECLARED: afirmación expresada en documentación, contrato o por responsable identificado, aún sin corroboración suficiente.
- DERIVED: resultado reproducible calculado desde entradas y método identificados.
- INFERRED: interpretación sustentada por evidencia citada, no observación directa.
- HYPOTHESIZED: explicación pendiente de contraste, con prueba que pueda confirmarla o refutarla.
- SIMULATED: resultado producido en entorno simulado, con configuración y entradas identificadas.
- CONTRADICTED: evidencia identificada contradice una afirmación identificada; se citan ambas.
- MISSING: objeto esperado no encontrado dentro de un alcance de búsqueda explícito y reproducible. Nunca significa inexistencia universal.
- NOT_OBSERVED: ejecución o comportamiento no observado; no implica inexistencia.
- BLOCKED: intento de verificación impedido por una restricción concreta.
- UNKNOWN: información insuficiente para determinar el hecho o para definir un objeto esperado verificable.

MISSING exige registrar qué objeto se esperaba, por qué se esperaba, repositorio/commit/sistemas inspeccionados, procedimiento, exclusiones y resultado. Sin ese registro, usar UNKNOWN o NOT_OBSERVED.

Los estados de ciclo de control (OPEN, CLOSED, IMPLEMENTED, TESTED, NOT_ASSESSED, NOT_SCORABLE, etc.) no son estados epistemológicos y deben mantenerse en campos separados.

Toda afirmación debe enlazar a evidencia/procedencia: fuente exacta, versión/commit/hash, ubicación, método de obtención y limitaciones. Un archivo observado no demuestra integración; un test estático no demuestra ejecución real; una respuesta exitosa no demuestra persistencia.
