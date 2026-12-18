# Propuesta de interiores — «Un solo día, muchas distancias»

Estado: **propuesta de diseño en el repositorio**. No es producción, no despliega nada y no modifica rutas actuales. Se apoya en la auditoría de interiores del 18 dic 2026 (58 entradas en `src/app`, 62 namespaces en `src/app/api`) y en el prototipo visual `public/prototipo-un-solo-dia.html`.

## Diagnóstico en una frase

SFI no tiene un problema de funciones: tiene un problema de dispersión. Hay identidad completa, invitación institucional, Studio, gobierno ROOT (~80 APIs), OAuth para agentes y cobro por tiers ya construidos — pero partidos en ~40 pantallas, con alias, duplicados y cadenas rotas entre solicitar, pagar, entrar y ejecutar. El rediseño no pide más pantallas: pide **menos superficies y procesos completos**.

## Principios

1. **Un solo territorio, un solo día.** La gramática de la portada FOUNDERWALK gobierna todos los interiores: horizonte bajo, cielo enorme, humano pequeño, huellas, marco dorado de instrumento, serif crema, monoespaciada para etiquetas. La hora del día y la distancia a Manhattan (condicionada a retornos reales verificables) persisten entre pantallas.
2. **Cada espacio transforma la gramática, ninguno repite la foto.** Institute = huellas; Observatory = cielo-instrumento; Cadena = huellas con hueco; Taller = bajo el hielo; Archivo = ciudad de noche; Acceso = puerta de luz.
3. **Procesos, no secciones.** Cada superficie existe para completar un proceso de principio a fin: observar, diagnosticar, ejecutar, archivar, entrar.
4. **Lo vendible es el proceso cerrado.** Se vende un resultado con retorno observable, no acceso a pantallas sueltas.
5. **Evidencia honesta.** Ningún valor de demostración se presenta como medición; ningún retorno se registra sin evidencia; el movimiento sin retorno no acerca a Manhattan.

## Arquitectura: 5 superficies públicas + 1 interior por rol

### 1. Instituto — las huellas
Fusiona `institution`, `juan`, `about`, `contact`. Una pantalla: quiénes somos, el fundador, la historia como huellas que se marcan al avanzar, contacto y vCard. Proceso: conocer → confiar → contactar o solicitar.

### 2. Observatory — el cielo es el instrumento
Fusiona `observatory`, `world-vector`, `instruments/[surface]`, `timeline`, `signal`. Lectura pública del estado del mundo: vectores en el cielo, el horizonte como gráfica, composición junto al número, narración etiquetada como generada. Proceso completo: observar → reporte → suscripción `field_observer`. Es el producto de datos.

### 3. Servicios como proceso — la Cadena
Fusiona `servicios`, `servicios/[slug]`, `servicios/solicitar`, `cases/new`, `case-study`. Un solo flujo: solicitar → se crea el caso → el cliente aporta evidencia → revisión en el interior → respuesta con cadena completa → registro del RETURN → caso publicable (con permiso). Hoy las piezas existen sueltas; falta coser solicitar→caso→bandeja del fundador→respuesta. **Este es el proceso vendible principal**: diagnóstico institucional y revisión de gobernanza de IA, vendidos como caso cerrado con retorno, no como horas.

### 4. Archivo — la ciudad de noche
Fusiona `repository`, `research`, `publications`, `library`. Una consola: cada documento es una ventana encendida; buscar apaga las demás, filtrar dibuja constelaciones. Las fichas `[slug]` son el documento-ventana. Mueren el cliente `library` sin ruta y los índices alias.

### 5. Acceso — la puerta de luz
Fusiona `login`, `signup`, `forgot`, `reset`, `verify`, `account`, `member`, `entry`. Una puerta y una cuenta: perfil, tier y estado de suscripción, passkeys, clientes OAuth de agentes, invitaciones. Hoy `/account` no tiene página y `/member` es un redirect cadáver: la cuenta nace aquí.

### 6. Interior único por rol — el Taller bajo el hielo
Fusiona `studio`, `root` (+`access`, `discovery`, `evidence-review`), `method-lab`, `laboratory`. Misma gramática, capas según rol: el operator ve su Studio (obra y evidencia); el observer ve discovery y evidencia en lectura; el fundador ve Root completo (gobierno, revisión, publicación). Method Lab es una sección del interior, no una pantalla suelta.

## Procesos completos vendibles o ejecutables

En orden de cercanía, con lo que el código ya puede hacer:

- **A. Acceso institucional por invitación** (observer/operator). Ya funcional; falta arreglar que la invitación observer promete lectura ROOT que el proxy bloquea, y unirlo al cobro.
- **B. Suscripción de interface por tiers** (`preview / field_observer / full_moph`). El cobro Stripe por Payment Link y el entitlement existen; hay que cerrar la fragilidad: si el pago no trae `user_id`, hoy no activa acceso y nadie se entera. Proceso: pagar → acceso activo → cuenta lo muestra → renovación/cancelación visibles.
- **C. Diagnóstico institucional por caso.** El proceso insignia: solicitar → caso → evidencia → revisión → respuesta → RETURN. Requiere coser piezas existentes, no construir de cero.
- **D. Conectar tu agente.** OAuth 2.0 + PKCE + DCR ya existen: proceso completo de autorizar un agente con scopes por techo de rol, ver sus propuestas y registrar retornos. Es la función ejecutable diferencial: registro por salto con completitud verificable.
- **E. Observatory reports.** Reportes del estado del mundo como producto, sobre la ingesta diaria existente (verificar handlers antes de vender).

## Contradicciones que el rediseño resuelve

1. Tres puertas para Studio que no coinciden (proxy / página / API); APIs de Studio sin auth (`simulate`, `pipeline`, `trace`).
2. Invitación observer que promete lo que el proxy bloquea.
3. Colisión `role:'operator'` personal vs institucional.
4. Admin fantasma (`/api/admin` devuelve éxito sin escribir) frente al admin real (`/root/access` + `/api/subscription` sin UI).
5. Alias y cadáveres: `services`, `about`, `contact`, `member`, `RealityChain`, `laboratory`, `library`, índices sin página (`research`, `cases`, `twin`, `signal`, `history`).
6. Pago sin acceso en silencio cuando falta `user_id` en el webhook.

## Mapa de migración (ruta actual → destino)

| Hoy | Destino |
|---|---|
| institution, juan, about, contact | Instituto |
| observatory, world-vector, instruments, timeline, signal | Observatory |
| servicios, services, solicitar, cases, case-study | Servicios-proceso (Cadena) |
| repository, research, publications, library | Archivo |
| login, signup, forgot, reset, verify, account, member, entry | Acceso |
| studio, root, method-lab, laboratory | Interior por rol (Taller) |
| reality-chain, RealityChain | La Cadena dentro de Servicios/Observatory según contexto |
| api/admin | Eliminar (maqueta muerta) |
| twin, history, integrations | Absorber en Observatory/Archivo o eliminar |

## Orden de ejecución propuesto

1. **Cerrar cadenas rotas sin rediseñar**: pago→acceso con alerta si falta `user_id`; solicitar→caso→bandeja; proxy observer.
2. **Acceso y cuenta** como primera superficie nueva (es la puerta de todo lo vendible).
3. **Servicios como proceso** (el ingreso) sobre la gramática de la Cadena.
4. **Observatory** como producto de datos con suscripción.
5. **Archivo** e **Instituto** (superficies de lectura, menor riesgo).
6. **Interior por rol** al final, porque toca gobierno y permisos.

Cada paso se propone primero en el repositorio (documento + prototipo) y solo se integra a producción con autorización expresa del fundador. El despliegue sigue siendo manual y deliberado.
