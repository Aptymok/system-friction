'use client';

/**
 * SfiGenerativeDay — diseño generativo integral del hub.
 *
 * Una sola gramática para todas las pantallas actuales: un territorio,
 * un día que nunca se reinicia. La escena se genera en canvas desde
 * datos reales del instituto (World Vector vía MCP público de SFI) y
 * la hora real de Manhattan; cada familia de rutas transforma la
 * gramática sin repetir la portada:
 *
 *   instituto  → huellas sobre el hielo hacia Manhattan
 *   observatory→ cielo-instrumento, horizonte como gráfica del WSV
 *   servicios  → estaciones de medición / cadena de huellas
 *   archivo    → ciudad de noche, documentos como ventanas encendidas
 *   method-lab → bajo el hielo, grietas doradas
 *   studio     → forma de onda sobre el hielo
 *   root       → grafo-constelación sobre el territorio
 *   timeline   → arco del sol
 *   acceso     → puerta de luz en el horizonte
 *   resto      → territorio base
 *
 * Sin mocks: si la lectura del World Vector falla, el HUD lo declara
 * («sin lectura») y la escena se genera solo con hora y ruta. Ningún
 * número se inventa; ninguna matemática del instituto se toca aquí:
 * esto es la piel generativa, los procesos viven en sus componentes.
 */
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import './SfiGenerativeDay.css';

type Family =
  | 'instituto' | 'observatory' | 'servicios' | 'archivo' | 'method-lab'
  | 'studio' | 'root' | 'timeline' | 'acceso' | 'territorio';

function familyOf(path: string): Family {
  if (/^\/(institution|juan|about|contact)/.test(path)) return 'instituto';
  if (/^\/(observatory|world-vector|instruments|signal|twin)/.test(path)) return 'observatory';
  if (/^\/(servicios|services|cases|integrations)/.test(path)) return 'servicios';
  if (/^\/(repository|research|publications|library|history)/.test(path)) return 'archivo';
  if (/^\/(method-lab|laboratory)/.test(path)) return 'method-lab';
  if (/^\/studio/.test(path)) return 'studio';
  if (/^\/root/.test(path)) return 'root';
  if (/^\/timeline/.test(path)) return 'timeline';
  if (/^\/(login|signup|forgot|reset|verify|entry|member|account|auth|unauthorized)/.test(path)) return 'acceso';
  return 'territorio';
}

const FAMILY_LABEL: Record<Family, string> = {
  instituto: 'INSTITUTO · HUELLAS',
  observatory: 'OBSERVATORY · CIELO-INSTRUMENTO',
  servicios: 'LA CADENA · ESTACIONES',
  archivo: 'ARCHIVO · CIUDAD DE NOCHE',
  'method-lab': 'METHOD LAB · BAJO EL HIELO',
  studio: 'STUDIO · FORMA DE ONDA',
  root: 'ROOT · GRAFO-TERRITORIO',
  timeline: 'TIMELINE · ARCO DEL SOL',
  acceso: 'ACCESO · PUERTA DE LUZ',
  territorio: 'TERRITORIO · UN SOLO DÍA',
};

function seedFrom(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: number) {
  let s = seed || 1;
  return () => {
    s = Math.imul(s ^ (s >>> 15), 2246822507);
    s = Math.imul(s ^ (s >>> 13), 3266489909);
    return ((s ^= s >>> 16) >>> 0) / 4294967296;
  };
}

/** Fracción del día en Manhattan (0 = medianoche, 0.5 = mediodía). */
function manhattanDayFraction(now: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', hour: 'numeric', minute: 'numeric',
    second: 'numeric', hour12: false,
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return ((get('hour') % 24) * 3600 + get('minute') * 60 + get('second')) / 86400;
}

function clockIn(zone: string | undefined, now: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: zone, hour: '2-digit', minute: '2-digit', second: '2-digit',
    hour12: false,
  }).format(now);
}

interface WorldReading {
  globalIndex: number;
  regime: string;
  observedAt: string;
}

async function readWorldVector(): Promise<WorldReading | null> {
  const rpc = async (method: string, params: unknown) => {
    const res = await fetch('/api/mcp/public', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        'MCP-Protocol-Version': '2025-11-25',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    });
    if (!res.ok) throw new Error(`MCP ${res.status}`);
    return res.json();
  };
  await rpc('initialize', {
    protocolVersion: '2025-11-25', capabilities: {},
    clientInfo: { name: 'sfi-hub-generative-day', version: '1' },
  });
  const out = await rpc('tools/call', { name: 'get_public_world_state', arguments: {} });
  const text = out?.result?.content?.[0]?.text;
  if (!text) return null;
  const parsed = JSON.parse(text);
  const wsv = parsed?.worldState?.wsv;
  if (!wsv || typeof wsv.globalIndex !== 'number') return null;
  return {
    globalIndex: wsv.globalIndex,
    regime: String(wsv.regime ?? ''),
    observedAt: String(parsed.worldState?.publicContract?.observedAt ?? ''),
  };
}

export function SfiGenerativeDay() {
  const pathname = usePathname() ?? '/';
  const family = familyOf(pathname);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  const [world, setWorld] = useState<WorldReading | null>(null);
  const [worldState, setWorldState] = useState<'leyendo' | 'ok' | 'sin-lectura'>('leyendo');

  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let alive = true;
    readWorldVector()
      .then((reading) => {
        if (!alive) return;
        if (reading) { setWorld(reading); setWorldState('ok'); }
        else setWorldState('sin-lectura');
      })
      .catch(() => { if (alive) setWorldState('sin-lectura'); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    document.body.dataset.sfiFamily = family;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const draw = (t: number) => {
      const day = manhattanDayFraction(new Date());
      // Altura del sol: seno del día; el crepúsculo es largo, la noche breve.
      const sunAlt = Math.sin((day - 0.25) * Math.PI * 2);
      const dusk = Math.max(0, 1 - Math.abs(sunAlt) * 2.2);
      const night = Math.max(0, -sunAlt);
      const horizon = height * 0.78;

      // Cielo
      const sky = ctx.createLinearGradient(0, 0, 0, horizon);
      sky.addColorStop(0, `rgb(${8 + dusk * 26},${10 + dusk * 14},${26 + night * 10})`);
      sky.addColorStop(0.65, `rgb(${20 + dusk * 90},${18 + dusk * 44},${34 + dusk * 20})`);
      sky.addColorStop(1, `rgb(${52 + dusk * 150},${34 + dusk * 62},${30 + dusk * 18})`);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, horizon);

      const rand = rng(seedFrom(pathname));

      // Estrellas (solo con noche real)
      if (night > 0.05) {
        for (let i = 0; i < 160; i++) {
          const x = rand() * width;
          const y = rand() * horizon * 0.85;
          ctx.fillStyle = `rgba(240,234,216,${(0.15 + rand() * 0.6) * night})`;
          ctx.fillRect(x, y, rand() < 0.08 ? 2 : 1, 1);
        }
      }

      // Sol / Luna negra: el disco oscuro con borde dorado en el crepúsculo
      const sunX = width * (0.12 + day * 0.76);
      const sunY = horizon - Math.max(sunAlt, -0.12) * height * 0.52;
      const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, height * 0.34);
      glow.addColorStop(0, `rgba(255,${170 + dusk * 40},90,${0.34 + dusk * 0.3})`);
      glow.addColorStop(1, 'rgba(255,150,70,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, horizon);
      ctx.beginPath();
      ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
      ctx.fillStyle = night > 0.35 ? '#0a0a10' : '#f4c87e';
      ctx.fill();
      ctx.strokeStyle = 'rgba(214,170,87,0.85)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Manhattan: silueta lejana generada, ventanas según la noche
      const cityRand = rng(20261218);
      const baseY = horizon;
      let x = width * 0.56;
      while (x < width * 0.97) {
        const bw = 14 + cityRand() * 34;
        const bh = 26 + cityRand() * height * 0.17;
        ctx.fillStyle = 'rgba(10,10,16,0.92)';
        ctx.fillRect(x, baseY - bh, bw, bh);
        if (night > 0.08 || family === 'archivo') {
          const lit = family === 'archivo' ? 0.5 : night * 0.55;
          for (let wy = baseY - bh + 5; wy < baseY - 5; wy += 7) {
            for (let wx = x + 3; wx < x + bw - 3; wx += 6) {
              if (cityRand() < lit) {
                ctx.fillStyle = `rgba(255,205,120,${0.35 + cityRand() * 0.6})`;
                ctx.fillRect(wx, wy, 2, 3);
              }
            }
          }
        }
        x += bw + 2 + cityRand() * 8;
      }

      // Hielo: el suelo nunca se hunde; la cámara no baja de la nieve
      const ice = ctx.createLinearGradient(0, horizon, 0, height);
      ice.addColorStop(0, `rgb(${120 + dusk * 70},${128 + dusk * 40},${150 - night * 40})`);
      ice.addColorStop(0.25, `rgb(${86 + dusk * 40},${96 + dusk * 22},${122 - night * 30})`);
      ice.addColorStop(1, `rgb(${26 + dusk * 16},${30 + dusk * 8},${44 - night * 8})`);
      ctx.fillStyle = ice;
      ctx.fillRect(0, horizon, width, height - horizon);
      ctx.fillStyle = 'rgba(214,170,87,0.5)';
      ctx.fillRect(0, horizon, width, 1);

      // Reflejo del sol sobre el hielo
      const refl = ctx.createLinearGradient(sunX - 60, horizon, sunX + 60, horizon);
      refl.addColorStop(0, 'rgba(255,180,90,0)');
      refl.addColorStop(0.5, `rgba(255,190,100,${0.16 + dusk * 0.22})`);
      refl.addColorStop(1, 'rgba(255,180,90,0)');
      ctx.fillStyle = refl;
      ctx.fillRect(sunX - 60, horizon, 120, height - horizon);

      const gold = 'rgba(214,170,87,';
      const footprints = (count: number, lit: number) => {
        for (let i = 0; i < count; i++) {
          const p = i / count;
          const fx = width * (0.16 + p * 0.58) + Math.sin(p * 9) * 14 * (1 - p);
          const fy = height * 0.985 - p * (height * 0.985 - horizon - 6);
          const s = 7 * (1 - p * 0.82);
          ctx.fillStyle = i < lit ? `${gold}0.95)` : 'rgba(20,22,34,0.55)';
          ctx.beginPath();
          ctx.ellipse(fx + (i % 2 ? s * 0.9 : -s * 0.9), fy, s * 0.42, s, 0.25, 0, Math.PI * 2);
          ctx.fill();
        }
      };

      switch (family) {
        case 'instituto':
        case 'territorio':
          footprints(22, 4);
          break;
        case 'servicios': {
          footprints(22, 9);
          // Estaciones de medición sobre la cadena
          for (let i = 0; i < 5; i++) {
            const p = 0.12 + i * 0.19;
            const sx = width * (0.16 + p * 0.58);
            const sy = height * 0.985 - p * (height * 0.985 - horizon - 6);
            ctx.strokeStyle = `${gold}0.8)`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(sx, sy - 44 * (1 - p * 0.6));
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(sx, sy - 48 * (1 - p * 0.6), 3.2, 0, Math.PI * 2);
            ctx.fillStyle = `${gold}0.95)`;
            ctx.fill();
          }
          break;
        }
        case 'observatory': {
          // Horizonte como gráfica: la línea nace del WSV real si existe
          const wsv = world?.globalIndex;
          ctx.strokeStyle = `${gold}0.9)`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          for (let i = 0; i <= 90; i++) {
            const p = i / 90;
            const gx = width * 0.06 + p * width * 0.88;
            const base = wsv !== undefined ? wsv : 0.5;
            const gy = horizon - 14 - base * height * 0.3
              + Math.sin(p * 21 + t / 2400) * 7 + Math.sin(p * 57) * 3;
            if (i === 0) ctx.moveTo(gx, gy); else ctx.lineTo(gx, gy);
          }
          ctx.stroke();
          footprints(14, 4);
          break;
        }
        case 'method-lab': {
          // Grietas doradas bajo el hielo
          const crack = rng(seedFrom(pathname) ^ 0x9e37);
          for (let c = 0; c < 7; c++) {
            let cx = crack() * width;
            let cy = horizon + 8 + crack() * 30;
            ctx.strokeStyle = `${gold}${0.35 + crack() * 0.45})`;
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            for (let sIdx = 0; sIdx < 16; sIdx++) {
              cx += (crack() - 0.35) * 90;
              cy += crack() * (height - horizon) * 0.09;
              ctx.lineTo(cx, Math.min(cy, height - 4));
            }
            ctx.stroke();
          }
          break;
        }
        case 'studio': {
          // Forma de onda sobre el hielo
          ctx.strokeStyle = `${gold}0.85)`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          for (let i = 0; i <= 160; i++) {
            const p = i / 160;
            const wx = width * 0.08 + p * width * 0.84;
            const amp = Math.sin(p * Math.PI) * height * 0.055;
            const wy = horizon + (height - horizon) * 0.42
              + Math.sin(p * 90 + t / 900) * amp * 0.6
              + Math.sin(p * 23 - t / 1400) * amp * 0.4;
            if (i === 0) ctx.moveTo(wx, wy); else ctx.lineTo(wx, wy);
          }
          ctx.stroke();
          break;
        }
        case 'root': {
          // Grafo-constelación sobre el territorio
          const nodeRand = rng(seedFrom('root-graph'));
          const nodes = Array.from({ length: 34 }, () => ({
            x: width * (0.08 + nodeRand() * 0.84),
            y: height * (0.1 + nodeRand() * 0.58),
          }));
          ctx.strokeStyle = `${gold}0.22)`;
          ctx.lineWidth = 1;
          nodes.forEach((a, i) => {
            nodes.forEach((b, j) => {
              if (j <= i) return;
              const d = Math.hypot(a.x - b.x, a.y - b.y);
              if (d < width * 0.16) {
                ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
              }
            });
          });
          nodes.forEach((n, i) => {
            ctx.beginPath();
            ctx.arc(n.x, n.y, i % 7 === 0 ? 3.4 : 1.8, 0, Math.PI * 2);
            ctx.fillStyle = `${gold}${i % 7 === 0 ? 0.95 : 0.6})`;
            ctx.fill();
          });
          footprints(14, 4);
          break;
        }
        case 'timeline': {
          // Arco del sol con marcas de hora
          ctx.strokeStyle = `${gold}0.55)`;
          ctx.setLineDash([3, 7]);
          ctx.beginPath();
          ctx.ellipse(width / 2, horizon, width * 0.4, height * 0.52, 0, Math.PI, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          for (let hIdx = 0; hIdx <= 12; hIdx++) {
            const a = Math.PI + (hIdx / 12) * Math.PI;
            const mx = width / 2 + Math.cos(a) * width * 0.4;
            const my = horizon + Math.sin(a) * height * 0.52;
            ctx.beginPath();
            ctx.arc(mx, my, hIdx % 3 === 0 ? 3 : 1.6, 0, Math.PI * 2);
            ctx.fillStyle = `${gold}0.8)`;
            ctx.fill();
          }
          break;
        }
        case 'acceso': {
          // Puerta de luz en el horizonte
          const doorW = Math.min(150, width * 0.16);
          const doorH = height * 0.34;
          const dx = width * 0.72 - doorW / 2;
          const dy = horizon - doorH;
          const doorGlow = ctx.createLinearGradient(dx, dy, dx, horizon);
          doorGlow.addColorStop(0, 'rgba(255,220,150,0.92)');
          doorGlow.addColorStop(1, 'rgba(255,180,90,0.55)');
          ctx.fillStyle = doorGlow;
          ctx.fillRect(dx, dy, doorW, doorH);
          ctx.strokeStyle = `${gold}0.95)`;
          ctx.lineWidth = 1.6;
          ctx.strokeRect(dx, dy, doorW, doorH);
          footprints(16, 7);
          break;
        }
        case 'archivo':
          footprints(12, 3);
          break;
      }

      if (!reduced) raf = window.requestAnimationFrame(draw);
    };

    raf = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [pathname, family, world]);

  return (
    <>
      <canvas ref={canvasRef} className="sfiDayCanvas" aria-hidden="true" />
      <div className="sfiDayFrame" aria-hidden="true" />
      <div className="sfiDayHud" aria-label="Estado del territorio">
        <span className="sfiDayFamily">{FAMILY_LABEL[family]}</span>
        <span className="sfiDayClocks">
          <span>MANHATTAN {now ? clockIn('America/New_York', now) : '—'}</span>
          <span>UTC {now ? clockIn('UTC', now) : '—'}</span>
          <span>OBSERVER {now ? clockIn(undefined, now) : '—'}</span>
        </span>
        <span className="sfiDayWorld">
          {worldState === 'ok' && world
            ? `WSV ${world.globalIndex.toFixed(3)} · ${world.regime}`
            : worldState === 'leyendo'
              ? 'WSV · leyendo…'
              : 'WSV · sin lectura'}
        </span>
      </div>
    </>
  );
}
