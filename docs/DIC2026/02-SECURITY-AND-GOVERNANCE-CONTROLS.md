# 02 — Matriz de seguridad, privacidad, IA y gobernanza

**Estado inicial:** marco de control propuesto para evaluar; no constituye declaración de conformidad.

## 1. Marcos de referencia y aplicabilidad

| Referencia | Uso propuesto | Qué no debe afirmarse sin evaluación |
|---|---|---|
| ISO/IEC 27001:2022 | Sistema de gestión de seguridad de información y riesgos | Certificación o conformidad |
| ISO/IEC 27002:2022 | Guía de controles | Que todos los controles aplican o están implementados |
| ISO/IEC 27005 | Gestión de riesgos de seguridad | Riesgo aceptable sin análisis |
| ISO/IEC 27701 | Gestión de privacidad | Cumplimiento GDPR automático |
| ISO/IEC 27017 / 27018 | Seguridad y privacidad cloud | Controles cloud verificados |
| ISO/IEC 42001 | Sistema de gestión de IA | Certificación o AIMS implantado |
| ISO/IEC 23894 | Gestión de riesgos de IA | Riesgo de IA cubierto sin evaluación |
| ISO/IEC 42005 | Evaluación de impacto de sistemas IA | Evaluación de impacto completa |
| NIST CSF 2.0 | Gobierno, identificar, proteger, detectar, responder, recuperar | Madurez o perfil objetivo logrado |
| NIST SP 800-53 Rev. 5 | Controles seguridad/privacidad | Implementación de catálogo completo |
| NIST RMF | Ciclo de categorizar, seleccionar, implementar, evaluar, autorizar y monitorizar | Autorización de operación |
| NIST SSDF / SP 800-218 | Desarrollo seguro | SDLC seguro demostrado |
| NIST AI RMF + GenAI Profile | Riesgo de modelos y GenAI | Riesgo de IA residual controlado |
| OWASP ASVS | Requisitos de verificación de aplicación | Nivel ASVS aprobado sin pruebas |
| OWASP Top 10 / LLM Top 10 / API Top 10 | Amenazas y pruebas de abuso | Ausencia de vulnerabilidades |
| CIS Controls v8.1 | Salvaguardas priorizadas | Implementación de todas las salvaguardas |
| CSA CCM | Controles de nube | Cloud assurance |
| GDPR / EU AI Act / NIS2 | Evaluar obligación por rol, territorio, actividad y clasificación | Aplicabilidad automática o cumplimiento declarado |

El auditor debe registrar edición exacta, URL primaria, fecha de consulta, control relacionado y aplicabilidad razonada. Los marcos son complementarios y no deben duplicarse como sistemas separados.

## 2. Matriz de controles

Estados: `NOT_ASSESSED`, `DECLARED`, `DESIGNED`, `IMPLEMENTED`, `TESTED`, `EFFECTIVE`, `NOT_APPLICABLE_JUSTIFIED`, `GAP`, `BLOCKED`.

| ID | Dominio/control | Prueba mínima | Evidencia de cierre | Impacto si falta | Prioridad |
|---|---|---|---|---|---|
| SEC-01 | Inventario de activos, servicios y datos | Conciliar repo, nube, DB, proveedores y rutas | Inventario con dueño y criticidad | Puntos ciegos | P0 |
| SEC-02 | Identidad y autenticación | Login, verificación, refresh, expiración, logout, recuperación | Pruebas reales por proveedor y navegador | Acceso indebido / bloqueo | P0 |
| SEC-03 | Sesión transversal | Navegar todas las superficies protegidas con una sesión | Matriz ruta×rol×estado de sesión | Fallos repetidos de login | P0 |
| SEC-04 | Autorización por recurso y operación | Pruebas positivas y negativas por endpoint | Matriz efectiva y receipts | Escalada de privilegios | P0 |
| SEC-05 | Separación observer/operator/root | Intentos de ejecutar acción reservada con cada rol | Denegaciones observadas y logs | Autoridad indebida | P0 |
| SEC-06 | Cookies y hosts | Apex/www, Secure, HttpOnly, SameSite, Path, Domain, OAuth return | Capturas/trace sin secretos | Sesiones inconsistentes | P0 |
| SEC-07 | CSRF, CORS, redirect y OAuth | Casos adversariales, allowlists, next safe path | Reporte de pruebas | Secuestro/abuso sesión | P0 |
| SEC-08 | Secretos y credenciales | Escaneo, rotación, scope y revocación | SBOM/secrets scan y test de revocación | Compromiso de cuenta | P0 |
| SEC-09 | API y Gateway | scopes, replay, rate limit, schema, tenant isolation | Pruebas de API por operación | Abuso externo | P0 |
| SEC-10 | Aislamiento de datos | RLS, service-role boundaries, tenant tests | Test SQL/API por rol | Exposición de datos | P0 |
| SEC-11 | Criptografía | TLS, cifrado en reposo, gestión de llaves | Configuración y evidencia del proveedor | Confidencialidad/integridad | P1 |
| SEC-12 | Dependencias y supply chain | lockfile, SBOM, CVE, provenance, CI permissions | Reporte reproducible | Compromiso de build | P1 |
| SEC-13 | Desarrollo seguro | review, tests, branch protections, build gates | Workflow y resultados | Regresión/defecto | P1 |
| SEC-14 | Logging y auditoría | Actor, acción, recurso, autoridad, timestamp, resultado | Eventos correlacionables | No atribución | P0 |
| SEC-15 | Integridad de evidencia | hash, origen, version, custody, retention | Verificación de integridad | Evidencia no confiable | P0 |
| SEC-16 | Privacidad | finalidad, minimización, acceso, retención, borrado, DSAR | Inventario y pruebas | Exposición/incumplimiento | P1 |
| SEC-17 | Prompt injection | documentos/web/tool outputs maliciosos | Red-team cases y resultados | Acción manipulada | P0 |
| SEC-18 | Seguridad de agentes | tool allowlist, scope, sandbox, budgets, approval gates | Tests de límites | Ejecución no autorizada | P0 |
| SEC-19 | Evaluación de modelos | regresión, factualidad, calibración, drift, fallback | Dataset versionado y reporte | Respuesta falsa/inestable | P1 |
| SEC-20 | Separación epistemológica | SIMULATED no se promueve; contradicción bloquea canon | Tests de transición de estado | Falsa verdad institucional | P0 |
| SEC-21 | Gestión de cambios | diff, aprobación, despliegue, rollback | Change records | Cambio no gobernado | P1 |
| SEC-22 | Vulnerabilidad e incidentes | intake, triage, response, notification, lessons learned | Ejercicio documentado | Daño prolongado | P1 |
| SEC-23 | Backup y recuperación | restaurar DB/artefactos/secret config desde copia | Restore drill y RPO/RTO observado | Pérdida de continuidad | P0 |
| SEC-24 | Disponibilidad/degradación | caída proveedor LLM/Auth/DB y modo seguro | Chaos/failover test | Paro o comportamiento inseguro | P1 |
| SEC-25 | Supervisión humana | escalamiento de decisiones críticas y override | Ejercicio con responsable | Automatización excesiva | P0 |
| SEC-26 | Evaluación impacto IA | propósito, actores, daños, mitigación y seguimiento | AI impact assessment | Riesgo no evaluado | P1 |
| SEC-27 | Transparencia y publicación | privacidad, canon, citabilidad y claims verificables | Revisión de release | Afirmaciones públicas erróneas | P1 |
| SEC-28 | Independencia del proveedor | exportación, reemplazo modelo y recuperación | Portability exercise | Vendor lock-in | P2 |

## 3. Pruebas de acceso obligatorias

Para cada superficie y API:
- anónimo;
- usuario autenticado sin permiso;
- observer con permiso de lectura;
- observer intentando escritura/ejecución;
- operator dentro y fuera de scope;
- ROOT/founder;
- agente externo con scope mínimo;
- credencial revocada/expirada;
- sesión válida y sesión inválida;
- proveedor de identidad no disponible.

Resultado esperado: permitir sólo la operación autorizada; denegar el resto sin degradar un error de proveedor a una identidad anónima ni conceder acceso por fallback.

## 4. Gate de seguridad

Bloquean la declaración de autonomía:
- acceso no autorizado o escalada de privilegios;
- sesión compartida o mal atribuida;
- secreto expuesto o no revocable;
- ejecución externa sin grant válido;
- pérdida o alteración no trazable de evidencia;
- falta de restauración probada;
- promoción canónica automática desde salida de LLM/simulación;
- ausencia de registro de acciones críticas.

## 5. Evidencia requerida por control

Registrar en `06-EVIDENCE-FINDINGS-AND-RETURNS.md`: control, marco y edición, activo, riesgo, prueba, entorno, commit/deployment, principal, resultado esperado, resultado observado, artefacto, fecha, evaluador, limitación y retest.


## 6. Procedencia y evaluación atómica de controles

Los estados NOT_ASSESSED, DECLARED, DESIGNED, IMPLEMENTED, TESTED, EFFECTIVE, NOT_APPLICABLE_JUSTIFIED, GAP y BLOCKED son estados de evaluación del control; no sustituyen los estados epistemológicos definidos en README y en el inventario.

Cada control SEC debe desglosarse en afirmaciones atómicas y registrar:
1. activo, superficie, operación y riesgo concretos;
2. requisito del estándar, edición, cláusula/control y fuente primaria;
3. implementación localizada: ruta, commit, blob/hash, símbolo/configuración;
4. identidad, permiso y frontera afectados;
5. prueba, comando, entorno, versión, principal y resultado;
6. evidencia de runtime cuando la afirmación sea operacional;
7. limitaciones, exclusiones, contradicciones y retest.

No marcar IMPLEMENTED por encontrar un nombre de control, comentario, interfaz o documento. No marcar TESTED por encontrar un archivo de test: debe constar su ejecución y resultado. EFFECTIVE requiere criterio de eficacia y evidencia representativa; un test aislado no basta.

### Registro de afirmaciones por control

| control_id | atomic_claim | epistemic_state | lifecycle_status | asset/surface/operation | source_ref (commit/path/lines/hash) | test_ref/result | runtime_ref | limitations |
|---|---|---|---|---|---|---|---|---|
| | | UNKNOWN | NOT_ASSESSED | | | | | |

NOT_APPLICABLE_JUSTIFIED requiere justificar el alcance y la razón de no aplicabilidad con fuente y aprobación competente. La ausencia de evidencia no convierte un control en no aplicable.

Los marcos listados en la sección 1 son referencias candidatas para análisis de aplicabilidad. Su inclusión no demuestra adopción, implementación, certificación ni obligación legal. La aplicabilidad regulatoria requiere análisis del rol, territorio, actividad, sistema y fecha efectiva.
