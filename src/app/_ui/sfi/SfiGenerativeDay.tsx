'use client';
/**
 * Un solo día, muchas distancias.
 * Superficie: cinco placas de la misma composición (NYC en una sola
 * posición, sin fundador) fundiéndose según la hora real de Manhattan.
 * Nubes independientes encima. Fundador PNG sin fondo caminando sobre
 * su eje; su posición la manda el medidor de huellas verificadas.
 * Bajo el hielo: una sola placa viva como template con sesión.
 * Logotipo fijo = único menú. Datos legibles, territorio en márgenes.
 */
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import './SfiGenerativeDay.css';

const A = '/assets/sfi/dia';
const STATES = ['amanecer', 'dia', 'atardecer', 'anochecer', 'noche'] as const;
type DayState = (typeof STATES)[number];

function stateForHour(h: number): DayState {
  if (h >= 5 && h < 8) return 'amanecer';
  if (h >= 8 && h < 17) return 'dia';
  if (h >= 17 && h < 19) return 'atardecer';
  if (h >= 19 && h < 21) return 'anochecer';
  return 'noche';
}
function manhattanHour(): number {
  return Number(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', hour: 'numeric', hour12: false,
  }).format(new Date())) % 24;
}

const UNDER_ICE = /^\/(root|method-lab|laboratory|reality-chain|RealityChain|cases|studio|observatory|timeline|integrations|signal|twin)/;
const PUBLIC = /^\/(institution|servicios|services|instruments|repository|world-vector|juan|about|contact|publications|research)?$/;

const MENU: { group: string; links: [string, string][] }[] = [
  { group: 'Sin sesión', links: [
    ['Index', '/'], ['Institution', '/institution'], ['Servicios', '/servicios'],
    ['Instruments', '/instruments/mihm'], ['World Vector', '/world-vector'],
    ['Repository', '/repository'], ['Publications', '/publications'],
    ['Juan', '/juan'], ['Contact', '/contact'],
  ]},
  { group: 'Acceso', links: [
    ['Login', '/login'], ['Crear cuenta', '/signup'],
    ['Olvidé mi contraseña', '/forgot'], ['Seguridad de cuenta', '/account/security'],
  ]},
  { group: 'Con sesión · bajo el hielo', links: [
    ['Root', '/root'], ['Method-Lab', '/method-lab'], ['Discovery', '/root/discovery'],
    ['Reality Chain', '/reality-chain'], ['Case Platform', '/cases/new'],
    ['Timeline', '/timeline'], ['Observatory', '/observatory'],
    ['Access', '/root/access'], ['Evidence Review', '/root/evidence-review'],
    ['Studio', '/studio'], ['Integrations', '/integrations'],
    ['Twin', '/twin/learning'], ['Signal', '/signal/new'],
  ]},
  { group: 'Instituto', links: [
    ['About', '/about'], ['Privacy', '/privacy'], ['Terms', '/terms'],
    ['Accessibility', '/accessibility'], ['History', '/history/mutations'],
  ]},
];

const FOOTPRINTS_VERIFIED = 4;
const FOOTPRINTS_TOTAL = 20;

export function SfiGenerativeDay() {
  const path = usePathname() || '/';
  const [state, setState] = useState<DayState>(() => typeof window === 'undefined' ? 'anochecer' : stateForHour(manhattanHour()));
  const [frame, setFrame] = useState(1);
  const [menu, setMenu] = useState(false);
  const [clocks, setClocks] = useState('');
  const [wsv, setWsv] = useState('WSV · leyendo…');
  const [depth, setDepth] = useState(0);

  useEffect(() => {
    const tick = () => {
      setState(stateForHour(manhattanHour()));
      const f = (tz: string) => new Intl.DateTimeFormat('es-MX', {
        timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
      }).format(new Date());
      setClocks(`MANHATTAN ${f('America/New_York')} · UTC ${f('UTC')} · OBSERVER ${f(Intl.DateTimeFormat().resolvedOptions().timeZone)}`);
    };
    tick();
    const id = setInterval(tick, 1000);
    const walk = setInterval(() => setFrame((n) => (n % 7) + 1), 240);
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      setDepth(max > 0 ? Math.min(1, scrollY / max) : 0);
    };
    addEventListener('scroll', onScroll, { passive: true });
    fetch('/api/mcp/public', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call',
        params: { name: 'get_public_world_state', arguments: {} } }),
    }).then((r) => r.json()).then((d) => {
      let w = d?.result?.structuredContent || d?.result;
      if (w?.content?.[0]?.text) { try { w = JSON.parse(w.content[0].text); } catch { /* sin lectura */ } }
      const wsvObj = w?.worldState?.wsv || w?.wsv || w;
      if (wsvObj?.globalIndex == null) {
        const m = JSON.stringify(d).match(/"globalIndex":([0-9.]+).*?"regime":"([A-Z]+)"/);
        if (m) { setWsv(`WSV ${Number(m[1]).toFixed(3)} · ${m[2]}`); return; }
      }
      const v = wsvObj?.globalIndex ?? wsvObj?.global_index;
      setWsv(v != null ? `WSV ${Number(v).toFixed(3)} · ${wsvObj.regime || ''}` : 'WSV · sin lectura');
    }).catch(() => setWsv('WSV · sin lectura'));
    return () => { clearInterval(id); clearInterval(walk); removeEventListener('scroll', onScroll); };
  }, []);

  const underIce = UNDER_ICE.test(path);
  const progress = FOOTPRINTS_VERIFIED / FOOTPRINTS_TOTAL;

  return (
    <>
      <div className="sfiDayScene" aria-hidden>
        {STATES.map((s) => (
          <div key={s} className="sfiDayPlate"
            style={{ backgroundImage: `url(${A}/${s}.webp)`, opacity: !underIce && s === state ? 1 : 0 }} />
        ))}
        <div className="sfiDayPlate"
          style={{ backgroundImage: `url(${A}/bajo-hielo.webp)`, opacity: underIce ? 1 : depth * 0.85 }} />
        {!underIce && <div className="sfiDayClouds c1" style={{ backgroundImage: `url(${A}/nubes.webp)` }} />}
        {!underIce && <div className="sfiDayClouds c2" style={{ backgroundImage: `url(${A}/nubes.webp)` }} />}
        {!underIce && (
          <img className="sfiDayFounder" alt="" src={`${A}/fundador-0${frame}.png`}
            style={{ left: `${18 + progress * 34}%`,
              filter: state === 'noche' || state === 'anochecer' ? 'brightness(.62)' : 'brightness(1)' }} />
        )}
        <div className="sfiDayVeil" />
      </div>
      <div className="sfiDayFrame" aria-hidden />
      <button className="sfiDayLogo" type="button" aria-expanded={menu} aria-controls="sfi-day-menu" onClick={() => setMenu(!menu)} aria-label="Menú SFI">
        <b>SFI</b><span>SYSTEM FRICTION INSTITUTE</span>
      </button>
      {menu && (
        <nav id="sfi-day-menu" className="sfiDayMenu" aria-label="Navegación de SFI">
          {MENU.map((g) => (
            <div key={g.group}>
              <h3>{g.group}</h3>
              {g.links.map(([label, href]) => (
                <a key={href + label} href={href} onClick={() => setMenu(false)}>{label}</a>
              ))}
            </div>
          ))}
          <p>Distancia a Manhattan · {FOOTPRINTS_VERIFIED} huellas declaradas de {FOOTPRINTS_TOTAL}.
             La verificación de cada huella requiere evidencia y RETURN.</p>
        </nav>
      )}
      {!underIce && PUBLIC.test(path) && (
        <a className="sfiDayDescend" href="/login">DESCIENDE ↓</a>
      )}
      <div className="sfiDayHud">
        <span className="fam">{underIce ? 'BAJO EL HIELO' : `SUPERFICIE · ${state.toUpperCase()}`}</span>
        <span>{clocks}</span>
        <span className="wsv">{wsv}</span>
      </div>
    </>
  );
}
