/**
 * RakshaAI Emergency Pulse Background Controller
 * --------------------------------------------------------------------------
 * Set BG_VIDEO_URL to a direct video URL to render a muted, looping,
 * 1.2s crossfading background <video> instead of the procedural canvas.
 * Leave empty ("") to render the procedural emergency pulse <canvas>.
 */
export const BG_VIDEO_URL = '';

interface RouteSpec {
  originX: number;
  originY: number;
  cp1X: number;
  cp1Y: number;
  cp2X: number;
  cp2Y: number;
  phaseOffset: number;
  durationSec: number;
}

interface ParticleSpec {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
}

const ROUTES: RouteSpec[] = [
  { originX: 0.12, originY: 0.24, cp1X: 0.32, cp1Y: 0.16, cp2X: 0.50, cp2Y: 0.44, phaseOffset: 0.0, durationSec: 4.8 },
  { originX: 0.08, originY: 0.72, cp1X: 0.28, cp1Y: 0.64, cp2X: 0.48, cp2Y: 0.56, phaseOffset: 1.2, durationSec: 5.2 },
  { originX: 0.36, originY: 0.88, cp1X: 0.48, cp1Y: 0.74, cp2X: 0.60, cp2Y: 0.66, phaseOffset: 2.4, durationSec: 4.6 },
  { originX: 0.44, originY: 0.12, cp1X: 0.58, cp1Y: 0.24, cp2X: 0.68, cp2Y: 0.38, phaseOffset: 3.3, durationSec: 4.4 },
];

function createParticles(count: number): ParticleSpec[] {
  const list: ParticleSpec[] = [];
  for (let i = 0; i < count; i += 1) {
    const seedA = Math.sin(i * 12.9898) * 43758.5453;
    const seedB = Math.sin(i * 78.233) * 43758.5453;
    const fx = seedA - Math.floor(seedA);
    const fy = seedB - Math.floor(seedB);
    list.push({
      x: fx,
      y: fy,
      vx: (i % 2 === 0 ? 1 : -1) * (0.002 + (i % 5) * 0.0007),
      vy: -0.0025 - (i % 4) * 0.0006,
      radius: 0.9 + (i % 3) * 0.45,
      alpha: 0.08 + (i % 4) * 0.035,
    });
  }
  return list;
}

function createGrainCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const tile = document.createElement('canvas');
  tile.width = 128;
  tile.height = 128;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;

  const imgData = tctx.createImageData(128, 128);
  const data = imgData.data;
  for (let i = 0; i < data.length; i += 4) {
    const shade = Math.random() > 0.5 ? 255 : 18;
    data[i] = shade;
    data[i + 1] = shade;
    data[i + 2] = shade;
    data[i + 3] = Math.floor(Math.random() * 14);
  }
  tctx.putImageData(imgData, 0, 0);
  return tile;
}

function evalCubic(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}

export interface PulseCanvasController {
  startAnimation: (delayMs?: number) => void;
  destroy: () => void;
}

export function mountEmergencyPulseCanvas(
  canvas: HTMLCanvasElement,
  reducedMotion: boolean,
): PulseCanvasController {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    return { startAnimation: () => {}, destroy: () => {} };
  }

  const particles = createParticles(24);
  const grainTile = createGrainCanvas();
  const staticLayer = document.createElement('canvas');
  const sctx = staticLayer.getContext('2d', { alpha: false });

  let width = 0;
  let height = 0;
  let dpr = 1;
  let rafId = 0;
  let startTimer = 0;
  let destroyed = false;
  let animStartPerf = 0;
  let lastDrawPerf = 0;

  const rebuildStaticLayer = () => {
    if (!sctx || width <= 0 || height <= 0) return;
    staticLayer.width = Math.round(width * dpr);
    staticLayer.height = Math.round(height * dpr);
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const isNarrowOrTall = width <= 820 || width / height <= 0.75;
    const glowX = isNarrowOrTall ? width * 0.72 : width * 0.70;
    const glowY = isNarrowOrTall ? height * 0.64 : height * 0.55;
    const diffSpotX = isNarrowOrTall ? width * 0.68 : width * 0.64;
    const diffSpotY = isNarrowOrTall ? height * 0.58 : height * 0.43;

    // 1. Dark navy stage
    sctx.fillStyle = '#090d16';
    sctx.fillRect(0, 0, width, height);

    // 2. Warm-red radial glow centered around 70% x, 55% y
    const mainRadius = Math.max(width, height) * (isNarrowOrTall ? 0.58 : 0.48);
    const warmGlow = sctx.createRadialGradient(glowX, glowY, 0, glowX, glowY, mainRadius);
    warmGlow.addColorStop(0, 'rgba(225, 29, 72, 0.34)');
    warmGlow.addColorStop(0.32, 'rgba(253, 164, 175, 0.22)');
    warmGlow.addColorStop(0.65, 'rgba(136, 19, 55, 0.10)');
    warmGlow.addColorStop(1, 'rgba(9, 13, 22, 0)');
    sctx.fillStyle = warmGlow;
    sctx.fillRect(0, 0, width, height);

    // 3. Brighter right-center glow so difference-blend headline visibly inverts
    const diffRadius = Math.max(width, height) * (isNarrowOrTall ? 0.30 : 0.25);
    const diffGlow = sctx.createRadialGradient(
      diffSpotX,
      diffSpotY,
      0,
      diffSpotX,
      diffSpotY,
      diffRadius,
    );
    diffGlow.addColorStop(0, 'rgba(255, 241, 242, 0.38)');
    diffGlow.addColorStop(0.4, 'rgba(253, 164, 175, 0.22)');
    diffGlow.addColorStop(1, 'rgba(9, 13, 22, 0)');
    sctx.fillStyle = diffGlow;
    sctx.fillRect(0, 0, width, height);

    // 4. Stylised abstract city map: loose street grid rotated ~ -18deg (~8% opacity)
    sctx.save();
    sctx.translate(width * 0.5, height * 0.5);
    sctx.rotate((-18 * Math.PI) / 180);

    const gridSpan = Math.max(width, height) * 1.4;
    const majorStep = isNarrowOrTall ? 72 : 96;
    const minorStep = majorStep / 3;

    sctx.strokeStyle = 'rgba(248, 250, 252, 0.045)';
    sctx.lineWidth = 0.75;
    sctx.beginPath();
    for (let x = -gridSpan; x <= gridSpan; x += minorStep) {
      if (Math.abs(x % majorStep) < 1) continue;
      sctx.moveTo(x, -gridSpan);
      sctx.lineTo(x, gridSpan);
    }
    for (let y = -gridSpan; y <= gridSpan; y += minorStep) {
      if (Math.abs(y % majorStep) < 1) continue;
      sctx.moveTo(-gridSpan, y);
      sctx.lineTo(gridSpan, y);
    }
    sctx.stroke();

    sctx.strokeStyle = 'rgba(248, 250, 252, 0.085)';
    sctx.lineWidth = 1;
    sctx.beginPath();
    for (let x = -gridSpan; x <= gridSpan; x += majorStep) {
      sctx.moveTo(x, -gridSpan);
      sctx.lineTo(x, gridSpan);
    }
    for (let y = -gridSpan; y <= gridSpan; y += majorStep) {
      sctx.moveTo(-gridSpan, y);
      sctx.lineTo(gridSpan, y);
    }
    sctx.stroke();

    sctx.strokeStyle = 'rgba(253, 164, 175, 0.09)';
    sctx.lineWidth = 1.25;
    sctx.beginPath();
    sctx.arc(width * 0.16, 0, majorStep * 2.4, -Math.PI * 0.4, Math.PI * 0.55);
    sctx.stroke();
    sctx.restore();

    // 5. Light film-grain baked onto static layer
    if (grainTile) {
      const pattern = sctx.createPattern(grainTile, 'repeat');
      if (pattern) {
        sctx.save();
        sctx.globalAlpha = 0.55;
        sctx.fillStyle = pattern;
        sctx.fillRect(0, 0, width, height);
        sctx.restore();
      }
    }
  };

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, Math.round(rect.width || window.innerWidth));
    height = Math.max(1, Math.round(rect.height || window.innerHeight));
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    rebuildStaticLayer();
  };

  const renderFrame = (elapsedSec: number) => {
    const isNarrowOrTall = width <= 820 || width / height <= 0.75;
    const destX = isNarrowOrTall ? width * 0.74 : width * 0.71;
    const destY = isNarrowOrTall ? height * 0.62 : height * 0.51;

    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, width, height);

    // Slow camera drift (scale 1.0 -> 1.06 and gentle translation over ~20s)
    const driftPhase = (elapsedSec / 20) * Math.PI * 2;
    const camScale = reducedMotion ? 1.02 : 1.03 + 0.03 * Math.sin(driftPhase);
    const camShiftX = reducedMotion ? 0 : Math.sin(driftPhase * 0.7) * (width * 0.012);
    const camShiftY = reducedMotion ? 0 : Math.cos(driftPhase * 0.5) * (height * 0.01);

    ctx.save();
    ctx.translate(width * 0.5 + camShiftX, height * 0.5 + camShiftY);
    ctx.scale(camScale, camScale);
    ctx.translate(-width * 0.5, -height * 0.5);

    // Draw cached city map + glow + grain stage
    if (staticLayer.width > 0) {
      ctx.drawImage(staticLayer, 0, 0, width, height);
    }

    // Glowing route lines (red -> coral) drawing across map toward destination marker
    for (const route of ROUTES) {
      const ox = route.originX * width;
      const oy = route.originY * height;
      const c1x = route.cp1X * width;
      const c1y = route.cp1Y * height;
      const c2x = route.cp2X * width;
      const c2y = route.cp2Y * height;

      ctx.strokeStyle = 'rgba(225, 29, 72, 0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.bezierCurveTo(c1x, c1y, c2x, c2y, destX, destY);
      ctx.stroke();

      const localCycle = ((elapsedSec + route.phaseOffset) % route.durationSec) / route.durationSec;
      const drawProgress = Math.min(1, localCycle / 0.72);
      const fadeOut = localCycle > 0.72 ? 1 - (localCycle - 0.72) / 0.28 : 1;

      if (drawProgress > 0.01 && fadeOut > 0.01) {
        const steps = 28;
        const maxSteps = Math.max(2, Math.floor(steps * drawProgress));
        const headX = evalCubic(ox, c1x, c2x, destX, drawProgress);
        const headY = evalCubic(oy, c1y, c2y, destY, drawProgress);

        const routeGrad = ctx.createLinearGradient(ox, oy, headX, headY);
        routeGrad.addColorStop(0, `rgba(225, 29, 72, ${0.18 * fadeOut})`);
        routeGrad.addColorStop(0.6, `rgba(225, 29, 72, ${0.78 * fadeOut})`);
        routeGrad.addColorStop(1, `rgba(253, 164, 175, ${0.95 * fadeOut})`);

        ctx.strokeStyle = routeGrad;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        for (let s = 1; s <= maxSteps; s += 1) {
          const t = s / steps;
          ctx.lineTo(
            evalCubic(ox, c1x, c2x, destX, t),
            evalCubic(oy, c1y, c2y, destY, t),
          );
        }
        ctx.lineTo(headX, headY);
        ctx.stroke();

        ctx.fillStyle = `rgba(253, 164, 175, ${0.95 * fadeOut})`;
        ctx.beginPath();
        ctx.arc(headX, headY, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = 'rgba(253, 164, 175, 0.35)';
      ctx.beginPath();
      ctx.arc(ox, oy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Expanding radar rings (1px strokes, red at low opacity, pulsing every ~2.5s)
    const ringPeriod = 2.5;
    const maxRingRadius = Math.min(width, height) * (isNarrowOrTall ? 0.34 : 0.28);
    for (let r = 0; r < 3; r += 1) {
      const p = ((elapsedSec + r * (ringPeriod / 3)) % ringPeriod) / ringPeriod;
      const rad = 10 + p * maxRingRadius;
      const alpha = (1 - p) * 0.34;
      ctx.strokeStyle = `rgba(225, 29, 72, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(destX, destY, rad, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Bright destination marker on the right
    const destHalo = ctx.createRadialGradient(destX, destY, 0, destX, destY, 28);
    destHalo.addColorStop(0, 'rgba(253, 164, 175, 0.9)');
    destHalo.addColorStop(0.35, 'rgba(225, 29, 72, 0.55)');
    destHalo.addColorStop(1, 'rgba(225, 29, 72, 0)');
    ctx.fillStyle = destHalo;
    ctx.beginPath();
    ctx.arc(destX, destY, 28, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(destX, destY, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#fda4af';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(destX, destY, 9, 0, Math.PI * 2);
    ctx.stroke();

    // Subtle drifting particles
    for (const pt of particles) {
      const px = (((pt.x + pt.vx * elapsedSec) % 1) + 1) % 1;
      const py = (((pt.y + pt.vy * elapsedSec) % 1) + 1) % 1;
      ctx.fillStyle = `rgba(248, 250, 252, ${pt.alpha})`;
      ctx.beginPath();
      ctx.arc(px * width, py * height, pt.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  };

  resize();
  window.addEventListener('resize', resize);

  // Render initial frame synchronously (reduced-motion keeps this single static frame)
  renderFrame(reducedMotion ? 3.8 : 0.4);

  const tick = (now: number) => {
    if (destroyed) return;
    if (now - lastDrawPerf >= 32) {
      lastDrawPerf = now;
      const elapsedSec = Math.max(0.4, (now - animStartPerf) / 1000 + 0.4);
      renderFrame(elapsedSec);
    }
    rafId = window.requestAnimationFrame(tick);
  };

  const startAnimation = (delayMs = 1050) => {
    if (destroyed || reducedMotion) return;
    window.clearTimeout(startTimer);
    startTimer = window.setTimeout(() => {
      if (destroyed) return;
      animStartPerf = performance.now();
      lastDrawPerf = 0;
      rafId = window.requestAnimationFrame(tick);
    }, delayMs);
  };

  const destroy = () => {
    destroyed = true;
    window.clearTimeout(startTimer);
    if (rafId) window.cancelAnimationFrame(rafId);
    window.removeEventListener('resize', resize);
  };

  return { startAnimation, destroy };
}
