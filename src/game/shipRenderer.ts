import type { SkinId } from './types';

export interface DrawCraftOptions {
  skin: SkinId;
  pilotColor?: string;
  dashing?: boolean;
  hitFlash?: boolean;
  time?: number;
}

export function drawPilotCraft(ctx: CanvasRenderingContext2D, opts: DrawCraftOptions): void {
  const { skin, pilotColor, dashing = false, hitFlash = false, time = 0 } = opts;

  if (skin === 'celestial_sovereign') {
    drawCelestialSovereign(ctx, { pilotColor, dashing, hitFlash, time });
    return;
  }

  if (skin === 'void_phantom') {
    drawVoidPhantom(ctx, { pilotColor, dashing, hitFlash, time });
    return;
  }

  if (skin === 'emerald_warden') {
    drawEmeraldWarden(ctx, { pilotColor, dashing, hitFlash });
    return;
  }

  if (skin === 'crimson_viper') {
    drawCrimsonViper(ctx, { pilotColor, dashing, hitFlash });
    return;
  }

  if (skin === 'cobalt_interceptor') {
    drawCobaltInterceptor(ctx, { pilotColor, dashing, hitFlash });
    return;
  }

  // Default: Solar Delta
  const hullFill = hitFlash ? '#f43f5e' : dashing ? '#fbbf24' : '#f8fafc';
  ctx.fillStyle = hullFill;
  ctx.strokeStyle = '#0b111e';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(-13, -15);
  ctx.lineTo(-6, -4);
  ctx.lineTo(-15, 0);
  ctx.lineTo(-6, 4);
  ctx.lineTo(-13, 15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = dashing ? '#f8fafc' : pilotColor || '#f59e0b';
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.lineTo(-2, -4.5);
  ctx.lineTo(-2, 4.5);
  ctx.closePath();
  ctx.fill();
}

function drawCobaltInterceptor(
  ctx: CanvasRenderingContext2D,
  opts: { pilotColor?: string; dashing: boolean; hitFlash: boolean }
): void {
  const hull = opts.hitFlash ? '#f43f5e' : opts.dashing ? '#bae6fd' : '#e0f2fe';
  const accent = opts.hitFlash ? '#fda4af' : opts.dashing ? '#f8fafc' : opts.pilotColor || '#38bdf8';

  ctx.strokeStyle = '#0b111e';
  ctx.lineWidth = 2.4;

  // Swept outrigger ion blades
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(23, -5);
  ctx.lineTo(1, -16);
  ctx.lineTo(-13, -11);
  ctx.lineTo(-5, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(23, 5);
  ctx.lineTo(1, 16);
  ctx.lineTo(-13, 11);
  ctx.lineTo(-5, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Main needle fuselage
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(24, 0);
  ctx.lineTo(-6, -7);
  ctx.lineTo(-16, 0);
  ctx.lineTo(-6, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Canopy visor
  ctx.fillStyle = '#0284c7';
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.lineTo(0, -3.5);
  ctx.lineTo(-3, 0);
  ctx.lineTo(0, 3.5);
  ctx.closePath();
  ctx.fill();
}

function drawCrimsonViper(
  ctx: CanvasRenderingContext2D,
  opts: { pilotColor?: string; dashing: boolean; hitFlash: boolean }
): void {
  const hull = opts.hitFlash ? '#f43f5e' : opts.dashing ? '#fecdd3' : '#ffe4e6';
  const trim = opts.hitFlash ? '#ffffff' : opts.dashing ? '#fbbf24' : opts.pilotColor || '#f43f5e';

  ctx.strokeStyle = '#0b111e';
  ctx.lineWidth = 2.4;

  // Twin rear nacelles
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(-16, -9, 9, 4);
  ctx.strokeRect(-16, -9, 9, 4);
  ctx.fillRect(-16, 5, 9, 4);
  ctx.strokeRect(-16, 5, 9, 4);

  // Split-fang swept hull
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(25, 0);
  ctx.lineTo(5, -6);
  ctx.lineTo(-10, -17);
  ctx.lineTo(-4, -5);
  ctx.lineTo(-14, 0);
  ctx.lineTo(-4, 5);
  ctx.lineTo(-10, 17);
  ctx.lineTo(5, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Crimson razor stripes
  ctx.fillStyle = trim;
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(-4, -8);
  ctx.lineTo(-7, -5);
  ctx.lineTo(2, 0);
  ctx.lineTo(-7, 5);
  ctx.lineTo(-4, 8);
  ctx.closePath();
  ctx.fill();
}

function drawEmeraldWarden(
  ctx: CanvasRenderingContext2D,
  opts: { pilotColor?: string; dashing: boolean; hitFlash: boolean }
): void {
  const hull = opts.hitFlash ? '#f43f5e' : opts.dashing ? '#a7f3d0' : '#065f46';
  const armor = opts.hitFlash ? '#fda4af' : opts.dashing ? '#ffffff' : '#ecfdf5';
  const accent = opts.pilotColor || '#10b981';

  ctx.strokeStyle = '#0b111e';
  ctx.lineWidth = 2.5;

  // Heavy side shield plates
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(18, -8);
  ctx.lineTo(4, -17);
  ctx.lineTo(-13, -13);
  ctx.lineTo(-16, -5);
  ctx.lineTo(-16, 5);
  ctx.lineTo(-13, 13);
  ctx.lineTo(4, 17);
  ctx.lineTo(18, 8);
  ctx.lineTo(22, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Inner gilded nose armor
  ctx.fillStyle = armor;
  ctx.beginPath();
  ctx.moveTo(21, 0);
  ctx.lineTo(6, -8);
  ctx.lineTo(-9, -6);
  ctx.lineTo(-12, 0);
  ctx.lineTo(-9, 6);
  ctx.lineTo(6, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Jade core & gold chevrons
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(-3, -11, 5, 3);
  ctx.fillRect(-3, 8, 5, 3);

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.lineTo(0, -4.5);
  ctx.lineTo(-4, 0);
  ctx.lineTo(0, 4.5);
  ctx.closePath();
  ctx.fill();
}

function drawVoidPhantom(
  ctx: CanvasRenderingContext2D,
  opts: { pilotColor?: string; dashing: boolean; hitFlash: boolean; time: number }
): void {
  const hull = opts.hitFlash ? '#f43f5e' : opts.dashing ? '#e9d5ff' : '#1e1b4b';
  const rim = opts.hitFlash ? '#ffffff' : opts.dashing ? '#fbbf24' : opts.pilotColor || '#a855f7';
  const pulse = 0.65 + 0.35 * Math.sin(opts.time * 4);

  ctx.strokeStyle = '#0b111e';
  ctx.lineWidth = 2.4;

  // Crescent scythe wings
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(24, 0);
  ctx.quadraticCurveTo(6, -12, -15, -18);
  ctx.quadraticCurveTo(-5, -6, -12, 0);
  ctx.quadraticCurveTo(-5, 6, -15, 18);
  ctx.quadraticCurveTo(6, 12, 24, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Violet plasma edge arc
  ctx.strokeStyle = rim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(20, -2);
  ctx.quadraticCurveTo(4, -10, -12, -15);
  ctx.moveTo(20, 2);
  ctx.quadraticCurveTo(4, 10, -12, 15);
  ctx.stroke();

  // Cyan diamond core
  ctx.fillStyle = '#38bdf8';
  ctx.globalAlpha = pulse;
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.lineTo(1, -4);
  ctx.lineTo(-5, 0);
  ctx.lineTo(1, 4);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawCelestialSovereign(
  ctx: CanvasRenderingContext2D,
  opts: { pilotColor?: string; dashing: boolean; hitFlash: boolean; time: number }
): void {
  const breathe = Math.sin(opts.time * 3.4) * 1.8;
  const shimmer = 0.72 + 0.28 * Math.sin(opts.time * 5.2);
  const hullMain = opts.hitFlash ? '#f43f5e' : opts.dashing ? '#fef08a' : '#fffbeb';
  const gold = opts.hitFlash ? '#fda4af' : '#fbbf24';
  const deepGold = opts.hitFlash ? '#be123c' : '#d97706';
  const coreCyan = opts.dashing ? '#ffffff' : opts.pilotColor && opts.pilotColor !== '#f59e0b' ? opts.pilotColor : '#38bdf8';

  // 1. Rotating Imperial Solar Halo behind chassis
  ctx.save();
  ctx.rotate(opts.time * 0.9);
  ctx.strokeStyle = gold;
  ctx.globalAlpha = 0.48 * shimmer;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(-2, 0, 20, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const tx = -2 + Math.cos(a) * 20;
    const ty = Math.sin(a) * 20;
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(tx, ty, i % 2 === 0 ? 1.8 : 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 2. Articulated Floating Seraph Pinion Wingblades (Upper & Lower)
  ctx.strokeStyle = '#0b111e';
  ctx.lineWidth = 2.0;

  for (const sign of [-1, 1] as const) {
    // Outer sweeping celestial blade
    ctx.save();
    ctx.translate(0, sign * breathe);
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.moveTo(12, sign * 9);
    ctx.lineTo(-4, sign * 21);
    ctx.lineTo(-17, sign * 17);
    ctx.lineTo(-6, sign * 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner pearl bevel on wingblade
    ctx.fillStyle = hullMain;
    ctx.beginPath();
    ctx.moveTo(7, sign * 11);
    ctx.lineTo(-3, sign * 18);
    ctx.lineTo(-11, sign * 15.5);
    ctx.lineTo(-3, sign * 11.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 3. Layered Imperial Sovereign Fuselage
  ctx.fillStyle = hullMain;
  ctx.strokeStyle = '#0b111e';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(26, 0);
  ctx.lineTo(8, -7);
  ctx.lineTo(-4, -13);
  ctx.lineTo(-15, -7);
  ctx.lineTo(-11, 0);
  ctx.lineTo(-15, 7);
  ctx.lineTo(-4, 13);
  ctx.lineTo(8, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 4. Forged Gold Shoulder Armor Chevrons
  ctx.fillStyle = gold;
  ctx.beginPath();
  ctx.moveTo(15, 0);
  ctx.lineTo(1, -8.5);
  ctx.lineTo(-8, -6.5);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-8, 6.5);
  ctx.lineTo(1, 8.5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = deepGold;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // 5. Twin Astral Cyan Wing-Root Vents
  ctx.fillStyle = coreCyan;
  ctx.beginPath();
  ctx.moveTo(-2, -9.5);
  ctx.lineTo(-9, -9.5);
  ctx.lineTo(-11, -7);
  ctx.lineTo(-4, -7);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-2, 9.5);
  ctx.lineTo(-9, 9.5);
  ctx.lineTo(-11, 7);
  ctx.lineTo(-4, 7);
  ctx.closePath();
  ctx.fill();

  // 6. Starlight Sovereign Core Jewel
  ctx.fillStyle = coreCyan;
  ctx.strokeStyle = '#0b111e';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(13, 0);
  ctx.lineTo(4, -4.5);
  ctx.lineTo(-2, 0);
  ctx.lineTo(4, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(9, 0);
  ctx.lineTo(4.5, -2.2);
  ctx.lineTo(2, 0);
  ctx.lineTo(4.5, 2.2);
  ctx.closePath();
  ctx.fill();
}
