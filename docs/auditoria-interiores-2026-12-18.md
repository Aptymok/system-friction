# Auditoría de interiores — Aptymok/system-friction

Fecha: 18 dic 2026. Método: solo lectura vía conector GitHub (`get_file_contents`, `search_code`), ref `f12e0fa`. No se escribió en el repo ni se tocó producción.

**Límite de la corrida (OBSERVADO):** GitHub devolvió HTTP 429 (rate limit) tras las primeras lecturas de los frentes Instrumentos y Servicios/Archivo. El frente Acceso/Roles sí leyó código completo. Instrumentos y Servicios quedaron auditados a nivel estructura/tamaños/búsquedas; el contenido de sus `page.tsx` y handlers queda **NO OBSERVADO** y marcado así. No se reintentó tras el 429.

Inventario OBSERVADO: `src/app` tiene 58 entradas (47 directorios de ruta + feeds/llms/ai-index); `src/app/api` tiene 62 namespaces.

---

## 1. Acceso y roles — auditado en código (OBSERVADO)

### Modelo de roles: 4 capas, no una
1. **Personal** (signup abierto): perfil `role:'operator'`, `subscription_tier:'solo'`, `module_access` con `root:false` (`src/lib/system/access/server.ts`). Colisión de nombre con el operador institucional.
2. **Institucional por invitación** (`sfi_account_access_grants`): `INSTITUTIONAL_OBSERVER` → observer, `studio:false`, lectura ROOT; `INSTITUTIONAL_OPERATOR` → operator, `studio:true`, sin ROOT (`src/app/api/account/activate/route.ts`).
3. **Miembro hardcodeado** (1 persona en `src/lib/system/access/institutionalMembers.ts`): controller, todos los módulos, scopes externos con `execute`.
4. **Fundador/ROOT**: identidad canónica + env, email verificado (`src/lib/system/access/founderAuthority.ts`).

Guardas: `src/proxy.ts` (solo protege `/root*` y `/studio*`), `access/server.ts`, `src/lib/root/server.ts`.

### Páginas
| Ruta | Qué hace hoy | Clase |
|---|---|---|
| `/login` | Password + Google/Apple/Facebook + magic link + passkey; post-login: fundador→`/root`, institucional→`/field`, resto→`/observatory` | Funcional |
| `/signup`, `/forgot`, `/reset`, `/verify`, `/auth/callback` | Registro, recuperación, invitación, verificación, callback PKCE/social; activación de grant por 3 caminos | Funcional |
| `/account` | Sin `page.tsx`; solo `/account/security` (passkeys) | Muerto/ausente |
| `/member` | `redirect('/observatory')` incondicional (113 B) | Muerto/duplicado |
| `/entry` | Resolver post-login por rol | Funcional (infra) |
| `/timeline` | Autenticado; lectura de registro canónico + historia WorldSpect | Funcional lectura |
| `/studio` | Miembro + `module_access.studio`; objetos/sesiones propios, intake audio, análisis, evidencia vía `/api/studio/*` | Funcional restringido |
| `/root` | Sin `page.tsx` propio: lo sirve `[scene]` con `scene==='root'`; consola de lectura del grafo | Funcional |
| `/root/access` | Invitar observer/operator, permisos, suspender, eliminar; escribe grants/perfiles/auditoría | Funcional (única admin real) |
| `/root/discovery` | `canObserveRoot`; lectura de métricas exposición/RETURN, candidatos | Funcional lectura |
| `/root/evidence-review` | Fundador; inventario de evidencia + propuestas ACP + registro de candidatos | Funcional |
| `/unauthorized`, `/auth-unavailable`, `/logout` | Destinos estáticos / signOut | Funcional |

### APIs clave
- `/api/account/me|invitation-session|activate`: funcionales.
- `/api/admin/freeze|override`: devuelven éxito **sin escribir nada**, sin llamadores. **Maqueta muerta.**
- `/api/subscription`: GET tier/módulos; POST fundador escribe tier/módulos de cualquiera. **Funcional huérfano** (sin UI).
- `/api/root/*`: ~80 handlers; 61 fundador, 22 viewer, 2 contributor; mutaciones auditadas. Funcional.
- `/api/studio/*`: ~49 con guarda mezclada; **`simulate`, `pipeline`, `trace` sin auth** en el handler. Funcional con huecos.
- `/api/oauth/*`: authorize PKCE, token, clients CRUD, register DCR **sin auth**. Funcional.

### Contradicciones que el rediseño debe resolver
1. `/member` cadáver con nombre vivo en guardas y tipos.
2. `/account` no existe como cuenta: perfil/tier sin pantalla.
3. Tres puertas para Studio que no coinciden (proxy / página / API): un personal no abre `/studio` pero sí llama sus APIs y crea sesiones.
4. La invitación **observer promete lectura ROOT que el proxy bloquea** (INFERIDO de componer guardas).
5. Colisión `role:'operator'` personal vs institucional.
6. Admin fantasma (`/api/admin`) vs admin real (`/root/access` + `/api/subscription` sin UI).

---

## 2. Instrumentos — estructura OBSERVADA, contenido NO OBSERVADO (429)

| Ruta | Evidencia | Lectura |
|---|---|---|
| `/observatory` | `page.tsx` 191 B + `reports/` | INFERIDO redirect/wrapper |
| `/world-vector` | `page.tsx` 150 B | INFERIDO redirect |
| `/reality-chain` | `page.tsx` 646 B | Wrapper fino |
| `/RealityChain` | `page.tsx` 117 B | Duplicado nominal (coexisten, case-sensitive) |
| `/method-lab` | `page.tsx` 9,497 B + CSS | Página sustantiva |
| `/laboratory` | `page.tsx` 113 B + CSS 10,532 B | INFERIDO redirect con CSS heredado |
| `/instruments/[surface]` | Solo ruta dinámica | Superficies aceptadas NO OBSERVADAS |
| `/twin` | Solo `learning/`, sin página | `/twin` sin superficie |
| `/signal` | Solo `new/`, sin página | `/signal` sin superficie |
| `/timeline` | 5,228 B (ver §1: funcional lectura) | Real |
| `/history` | Solo `mutations/` | Sin página |
| `/entry` | 1,395 B (ver §1) | Resolver |
| `/[scene]` | 10,015 B | Catch-all de escenas; sirve también `/root` |

APIs existentes (solo existencia OBSERVADA): observatory, world-vector, reality-chain, signal, **signals**, mihm, moph, amv, atlas, worldspect, cognitive-twin, twin, scorefriction, phenomena, predictive-engine, graph, ingest, pipeline, projections, sandbox, agentic, governance, discovery, mcp, y ~38 namespaces más.

Solapamientos nominales a resolver: observatory/world-vector/instruments; reality-chain/RealityChain; laboratory/method-lab; signal/signals; twin/cognitive-twin.

Contexto DECLARADO (memoria, no código de esta corrida): el MCP público expone 11 herramientas de lectura y el World Vector publica ingesta diaria; la superficie viva del Observatory muestra paneles-manifiesto. Verificar contra handlers en la corrida de cierre.

---

## 3. Servicios, archivo, institución — estructura + Stripe OBSERVADOS

| Ruta | Evidencia | Lectura |
|---|---|---|
| `/servicios` | 3,755 B + CSS 17,266 B; `[slug]`, `case-study`, `solicitar` | Página real; destino de `solicitar` NO OBSERVADO |
| `/services` | 197 B | INFERIDO alias/redirect a `/servicios` |
| `/institution` | 2,551 B + CSS | Página institucional |
| `/about` | 122 B | INFERIDO alias |
| `/juan` | 5,442 B + `contact.vcf/` | Fundador + vCard |
| `/repository` | Consola cliente 24,055 B + CSS 54,667 B | Pieza más pesada; ¿API o estático? NO OBSERVADO |
| `/research` | Sin página; solo `[slug]` | Sin índice |
| `/library` | Cliente 10,555 B **sin ruta** | Muerto/duplicado |
| `/publications` | 132 B + `[slug]` | Índice alias; contenido en fichas |
| `/cases` | Sin página; solo `cases/new` | Creación sin listado público |
| `/contact` | 113 B | INFERIDO redirect; sin formulario |
| `/integrations` | 721 B | Mínima/manifiesto |

### Cadena de cobro (OBSERVADA en búsqueda de código)
- `stripe` aparece en solo 5 archivos. **No hay checkout propio ni página de precios**: cobro por **Stripe Payment Link** externo (`STRIPE_INTERFACE_PAYMENT_LINK` en `.env.example`).
- Webhook `src/app/api/webhooks/interface-stripe/route.ts`: activa entitlement con `user_id` de metadata/`client_reference_id`; **si falta, devuelve null y no activa nada** (pago sin acceso, en silencio).
- Entitlements (`supabase/migrations/20260802194500_user_interface_entitlements.sql`): tiers `preview | field_observer | full_moph`, estados de suscripción. INFERIDO: se vende acceso a la *interface* MOP-H, no consultoría.
- Quién consume el entitlement para dar acceso: NO OBSERVADO. Env vars en producción: NO OBSERVADO.

### Cadenas rotas o sin verificar
1. **Pago → acceso**: cableado a medias; frágil en `user_id` y en el gate que consume el entitlement.
2. **Solicitar servicio → ?**: existe `servicios/solicitar`; destino (tabla/mail/bandeja) NO OBSERVADO.
3. **Casos**: `cases/new` + `api/cases` existen; auth y revisión NO OBSERVADOS.
4. **MCP**: tools no leídas en esta corrida.

---

## 4. Inventario clasificado (síntesis)

**Funcional (código conectado):** login/signup/forgot/reset/verify/callback, entry, timeline, studio, root (+access/discovery/evidence-review), account/security, oauth completo, api/root, api/studio, api/account, webhook Stripe→entitlement.

**Manifiesto/maqueta:** api/admin (muerto), integrations (probable), paneles de instrumentos (por verificar), discovery en parte.

**Duplicado/alias:** services→servicios, about, contact, member→observatory, RealityChain, laboratory, publications-índice, signal/signals (API), twin/cognitive-twin (API).

**Muerto/ausente:** /account (sin página), /library (cliente sin ruta), /research y /cases sin índice, /twin, /signal, /history sin página, api/admin.

**NO OBSERVADO por 429:** contenido de observatory/world-vector/reality-chain/method-lab/instruments/[surface]/[scene], repository (fuente de datos), servicios/[slug]/solicitar (destino), cases/new, handlers de instrumentos y mcp, legales.

---

## 5. Capacidades reales ya ejecutables (con evidencia)

1. **Identidad completa**: registro, social, magic link, passkeys, recuperación, invitación institucional con roles observer/operator y administración de cuentas por el fundador.
2. **Autorización de agentes**: OAuth 2.0 + PKCE + DCR, scopes por techo de rol (cases/lab/studio, execute solo miembro/fundador).
3. **Studio de obra/evidencia** para operator/miembro: objetos, sesiones, análisis, campañas.
4. **Gobierno ROOT**: ~80 APIs auditadas, revisión de evidencia, discovery/RETURN en lectura, publicación solo fundador.
5. **Cobro por suscripción de interface** (Payment Link → webhook → entitlement por tiers), con la fragilidad señalada.
6. **Lectura autenticada** de timeline/registro; superficies públicas de institución/servicios/repository (fuente por verificar).
7. DECLARADO (memoria): MCP público de lectura (11 tools) y World Vector con ingesta diaria.

---

## 6. Candidatos a procesos completos vendibles/ejecutables (menos pantallas)

La propuesta de fondo: **5 superficies públicas + 1 interior por rol**, y cada proceso de principio a fin dentro de una sola:

1. **Instituto** (institution + juan + about + contact): quiénes somos, fundador, contacto/vCard. Una pantalla.
2. **Observatory** (observatory + world-vector + instruments + timeline + signal): el cielo-instrumento; lectura pública, reports y alertas como producto de datos. Proceso: observar → reporte → suscripción field_observer.
3. **Servicios como proceso** (servicios + solicitar + cases/new + case-study): solicitar → se crea caso → evidencia → revisión (root/evidence-review) → respuesta/RETURN → caso publicado. Hoy las piezas existen sueltas; falta coser solicitar→caso→bandeja del fundador. **Este es el proceso vendible principal** (diagnóstico institucional / AI governance review).
4. **Archivo** (repository + research + publications + library): una sola consola; fichas [slug] como documentos-ventana. Matar library/research-índice.
5. **Acceso** (login + signup + account + member + entry): una puerta; cuenta con perfil, tier, passkeys, clientes OAuth y estado de suscripción en una pantalla.
6. **Interior único por rol** (studio + root + method-lab + laboratory): misma gramática, capas según rol — operator ve su Studio; observer ve discovery/evidencia (arreglar proxy); fundador ve Root completo. Method Lab como sección del interior, no pantalla suelta.

Procesos completos que SFI puede vender/ejecutar con lo que ya existe, en orden de cercanía:
- **A. Acceso institucional por invitación** (observer/operator) — ya funcional; falta arreglar proxy observer y unirlo al cobro.
- **B. Suscripción interface por tiers** — falta: Payment Link con `user_id`, gate que consuma entitlement, pantalla de cuenta con estado.
- **C. Diagnóstico institucional por caso** — falta: coser solicitar→caso→revisión→retorno y una bandeja visible para el fundador.
- **D. Conectar tu agente a SFI** (OAuth+MCP con scopes) — funcional en código; falta superficie que lo explique y lo venda.
- **E. Observatory reports/alertas** — depende de verificar handlers de observatory/world-vector (429).

## 7. Cierre pendiente (cuando ceda el rate limit)
Leer en orden: `instruments/[surface]/page.tsx`, redirects pequeños (observatory, world-vector, RealityChain, laboratory, services, about, contact, publications), `method-lab`, `[scene]`, `repository` (fuente de datos), `servicios/solicitar` (destino), `cases/new`, handlers `api/mcp`, `api/observatory`, `api/world-vector`, `api/reality-chain`, `api/signal(s)`, y quién consume el entitlement Stripe. Ritmo menor de peticiones.
