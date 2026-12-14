export type CosmicEnvironmentId =
  | 'solar_corona'
  | 'crimson_nebula'
  | 'astral_rift'
  | 'emerald_aurora'
  | 'supernova_remnant'
  | 'amethyst_quasar'
  | 'binary_eclipse'
  | 'glacial_void';

export type BackdropPreference = 'auto' | CosmicEnvironmentId;

export type CelestialLandmarkKind =
  | 'solar_giant'
  | 'molten_ring'
  | 'astral_singularity'
  | 'aurora_curtain'
  | 'pulsar_remnant'
  | 'quasar_jet'
  | 'binary_suns'
  | 'crystalline_halo';

export interface CosmicEnvironmentDef {
  id: CosmicEnvironmentId;
  levelId: number;
  name: string;
  baseColor: string;
  horizonPrimary: string;
  horizonSecondary: string;
  nebulaStops: [string, string, string];
  starPrimary: string;
  starAccent: string;
  dustColor: string;
  celestialKind: CelestialLandmarkKind;
  celestialPrimary: string;
  celestialSecondary: string;
  landmarkOffsetX: number;
  landmarkOffsetY: number;
}

export const COSMIC_ENVIRONMENTS: CosmicEnvironmentDef[] = [
  {
    id: 'solar_corona',
    levelId: 1,
    name: 'Solar Corona Frontier',
    baseColor: '#09101d',
    horizonPrimary: 'rgba(245, 158, 11, 0.16)',
    horizonSecondary: 'rgba(30, 58, 108, 0.34)',
    nebulaStops: [
      'rgba(245, 158, 11, 0.13)',
      'rgba(56, 189, 248, 0.09)',
      'rgba(30, 41, 82, 0.20)',
    ],
    starPrimary: '#cbd5e1',
    starAccent: '#fbbf24',
    dustColor: '#fde68a',
    celestialKind: 'solar_giant',
    celestialPrimary: '#f59e0b',
    celestialSecondary: '#38bdf8',
    landmarkOffsetX: 290,
    landmarkOffsetY: -175,
  },
  {
    id: 'crimson_nebula',
    levelId: 2,
    name: 'Crimson Forge Nebula',
    baseColor: '#120a14',
    horizonPrimary: 'rgba(249, 115, 22, 0.19)',
    horizonSecondary: 'rgba(136, 19, 55, 0.30)',
    nebulaStops: [
      'rgba(249, 115, 22, 0.15)',
      'rgba(225, 29, 72, 0.12)',
      'rgba(88, 28, 135, 0.14)',
    ],
    starPrimary: '#e2e8f0',
    starAccent: '#fb923c',
    dustColor: '#fdba74',
    celestialKind: 'molten_ring',
    celestialPrimary: '#f97316',
    celestialSecondary: '#fb7185',
    landmarkOffsetX: -275,
    landmarkOffsetY: -145,
  },
  {
    id: 'astral_rift',
    levelId: 3,
    name: 'Astral Rift Expanse',
    baseColor: '#060b18',
    horizonPrimary: 'rgba(56, 189, 248, 0.18)',
    horizonSecondary: 'rgba(88, 28, 135, 0.28)',
    nebulaStops: [
      'rgba(56, 189, 248, 0.14)',
      'rgba(168, 85, 247, 0.13)',
      'rgba(14, 116, 144, 0.16)',
    ],
    starPrimary: '#e0f2fe',
    starAccent: '#38bdf8',
    dustColor: '#a5f3fc',
    celestialKind: 'astral_singularity',
    celestialPrimary: '#38bdf8',
    celestialSecondary: '#c084fc',
    landmarkOffsetX: 250,
    landmarkOffsetY: -135,
  },
  {
    id: 'emerald_aurora',
    levelId: 4,
    name: 'Emerald Aurora Canopy',
    baseColor: '#051314',
    horizonPrimary: 'rgba(16, 185, 129, 0.18)',
    horizonSecondary: 'rgba(6, 95, 70, 0.30)',
    nebulaStops: [
      'rgba(52, 211, 153, 0.14)',
      'rgba(34, 211, 238, 0.11)',
      'rgba(15, 118, 110, 0.16)',
    ],
    starPrimary: '#d1fae5',
    starAccent: '#34d399',
    dustColor: '#6ee7b7',
    celestialKind: 'aurora_curtain',
    celestialPrimary: '#10b981',
    celestialSecondary: '#22d3ee',
    landmarkOffsetX: 265,
    landmarkOffsetY: -155,
  },
  {
    id: 'supernova_remnant',
    levelId: 5,
    name: 'Vela Supernova Remnant',
    baseColor: '#0a091b',
    horizonPrimary: 'rgba(99, 102, 241, 0.20)',
    horizonSecondary: 'rgba(244, 63, 94, 0.24)',
    nebulaStops: [
      'rgba(129, 140, 248, 0.15)',
      'rgba(244, 63, 94, 0.12)',
      'rgba(56, 189, 248, 0.13)',
    ],
    starPrimary: '#e0e7ff',
    starAccent: '#818cf8',
    dustColor: '#fda4af',
    celestialKind: 'pulsar_remnant',
    celestialPrimary: '#818cf8',
    celestialSecondary: '#fb7185',
    landmarkOffsetX: -255,
    landmarkOffsetY: -165,
  },
  {
    id: 'amethyst_quasar',
    levelId: 6,
    name: 'Amethyst Quasar Core',
    baseColor: '#11071a',
    horizonPrimary: 'rgba(192, 132, 252, 0.19)',
    horizonSecondary: 'rgba(112, 26, 117, 0.30)',
    nebulaStops: [
      'rgba(192, 132, 252, 0.15)',
      'rgba(232, 121, 249, 0.12)',
      'rgba(76, 29, 149, 0.18)',
    ],
    starPrimary: '#f3e8ff',
    starAccent: '#e879f9',
    dustColor: '#d8b4fe',
    celestialKind: 'quasar_jet',
    celestialPrimary: '#c084fc',
    celestialSecondary: '#f472b6',
    landmarkOffsetX: 270,
    landmarkOffsetY: -145,
  },
  {
    id: 'binary_eclipse',
    levelId: 7,
    name: 'Binary Eclipse Horizon',
    baseColor: '#0d0c11',
    horizonPrimary: 'rgba(251, 191, 36, 0.17)',
    horizonSecondary: 'rgba(59, 130, 246, 0.24)',
    nebulaStops: [
      'rgba(251, 191, 36, 0.13)',
      'rgba(59, 130, 246, 0.12)',
      'rgba(180, 83, 9, 0.16)',
    ],
    starPrimary: '#f1f5f9',
    starAccent: '#fde047',
    dustColor: '#fcd34d',
    celestialKind: 'binary_suns',
    celestialPrimary: '#fbbf24',
    celestialSecondary: '#60a5fa',
    landmarkOffsetX: -245,
    landmarkOffsetY: -155,
  },
  {
    id: 'glacial_void',
    levelId: 8,
    name: 'Cryo Abyssal Halo',
    baseColor: '#050d1a',
    horizonPrimary: 'rgba(125, 211, 252, 0.17)',
    horizonSecondary: 'rgba(30, 64, 175, 0.28)',
    nebulaStops: [
      'rgba(125, 211, 252, 0.14)',
      'rgba(147, 197, 253, 0.11)',
      'rgba(23, 37, 84, 0.22)',
    ],
    starPrimary: '#f0f9ff',
    starAccent: '#7dd3fc',
    dustColor: '#bae6fd',
    celestialKind: 'crystalline_halo',
    celestialPrimary: '#7dd3fc',
    celestialSecondary: '#93c5fd',
    landmarkOffsetX: 280,
    landmarkOffsetY: -165,
  },
];

const ENV_BY_ID = new Map<CosmicEnvironmentId, CosmicEnvironmentDef>(
  COSMIC_ENVIRONMENTS.map((env) => [env.id, env])
);

export function getCosmicEnvironmentById(id: CosmicEnvironmentId): CosmicEnvironmentDef {
  return ENV_BY_ID.get(id) || COSMIC_ENVIRONMENTS[0];
}

/**
 * Deterministically selects a cosmic environment by cycling through the environment
 * catalog based on the supplied level ID (1-indexed).
 */
export function selectCosmicEnvironment(levelId: number): CosmicEnvironmentDef {
  const safeId = Number.isFinite(levelId) ? Math.max(1, Math.floor(levelId)) : 1;
  const idx = (safeId - 1) % COSMIC_ENVIRONMENTS.length;
  return COSMIC_ENVIRONMENTS[idx];
}

/**
 * Cycles cosmic environments every 3 waves (aligned with sector progression 1-3, 4-6, 7-9,
 * and cycling through all cosmic backgrounds across waves 10+ in Endless mode).
 */
export function selectEnvironmentForWave(wave: number): CosmicEnvironmentDef {
  const safeWave = Number.isFinite(wave) ? Math.max(1, Math.floor(wave)) : 1;
  const sectorCycle = Math.floor((safeWave - 1) / 3) + 1;
  return selectCosmicEnvironment(sectorCycle);
}

interface CosmicStar {
  x: number;
  y: number;
  size: number;
  depth: number;
  baseAlpha: number;
  twinkleSpeed: number;
  twinklePhase: number;
  accent: boolean;
}

interface CosmicDustMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  depth: number;
  alpha: number;
  phase: number;
}

interface AsteroidSilhouette {
  x: number;
  y: number;
  radius: number;
  rot: number;
  rotSpeed: number;
  sides: number;
  depth: number;
}

export class CosmicEnvironmentSelector {
  private currentEnv: CosmicEnvironmentDef;
  private previousEnv: CosmicEnvironmentDef | null = null;
  private transition = 1;
  private readonly transitionDuration = 0.85;

  private width = 1280;
  private height = 720;
  private dpr = 1;

  private stars: CosmicStar[] = [];
  private dustMotes: CosmicDustMote[] = [];
  private asteroids: AsteroidSilhouette[] = [];
  private elapsed = 0;

  private backdropCache = new Map<CosmicEnvironmentId, HTMLCanvasElement>();

  constructor(initialLevelId: number = 1, spanW = 3100, spanH = 2300) {
    this.currentEnv = selectCosmicEnvironment(initialLevelId);
    this.initFields(spanW, spanH);
  }

  private initFields(spanW: number, spanH: number): void {
    this.stars = [];
    for (let i = 0; i < 210; i++) {
      const layer = i % 3;
      const depth =
        layer === 0
          ? 0.16 + Math.random() * 0.12
          : layer === 1
            ? 0.34 + Math.random() * 0.16
            : 0.56 + Math.random() * 0.2;
      this.stars.push({
        x: (Math.random() - 0.5) * spanW,
        y: (Math.random() - 0.5) * spanH,
        size: layer === 2 ? 1.8 + Math.random() * 1.4 : 1 + Math.random() * 1.3,
        depth,
        baseAlpha: 0.22 + Math.random() * 0.52,
        twinkleSpeed: 1.2 + Math.random() * 2.4,
        twinklePhase: Math.random() * Math.PI * 2,
        accent: Math.random() < 0.36,
      });
    }

    this.dustMotes = [];
    for (let i = 0; i < 48; i++) {
      this.dustMotes.push({
        x: (Math.random() - 0.5) * spanW * 0.85,
        y: (Math.random() - 0.5) * spanH * 0.85,
        vx: (Math.random() - 0.5) * 18,
        vy: -10 - Math.random() * 20,
        size: 1.4 + Math.random() * 2.2,
        depth: 0.38 + Math.random() * 0.44,
        alpha: 0.14 + Math.random() * 0.26,
        phase: Math.random() * Math.PI * 2,
      });
    }

    this.asteroids = [];
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2 + 0.35;
      const dist = 260 + (i % 3) * 180;
      this.asteroids.push({
        x: Math.cos(angle) * dist * 1.35,
        y: Math.sin(angle) * dist * 0.85,
        radius: 14 + (i % 4) * 9,
        rot: i * 0.9,
        rotSpeed: (i % 2 === 0 ? 1 : -1) * (0.08 + (i % 3) * 0.04),
        sides: 5 + (i % 3),
        depth: 0.18 + (i % 3) * 0.06,
      });
    }
  }

  getActiveEnvironment(): CosmicEnvironmentDef {
    return this.currentEnv;
  }

  setEnvironment(id: CosmicEnvironmentId, instant = false): CosmicEnvironmentDef {
    const nextEnv = getCosmicEnvironmentById(id);
    if (nextEnv.id !== this.currentEnv.id) {
      if (instant) {
        this.previousEnv = null;
        this.transition = 1;
      } else {
        this.previousEnv = this.currentEnv;
        this.transition = 0;
      }
      this.currentEnv = nextEnv;
    } else if (instant) {
      this.previousEnv = null;
      this.transition = 1;
    }
    return this.currentEnv;
  }

  setLevel(levelId: number, instant = false): CosmicEnvironmentDef {
    const nextEnv = selectCosmicEnvironment(levelId);
    return this.setEnvironment(nextEnv.id, instant);
  }

  setWave(wave: number, instant = false): CosmicEnvironmentDef {
    const nextEnv = selectEnvironmentForWave(wave);
    return this.setEnvironment(nextEnv.id, instant);
  }

  cycleNext(instant = false): CosmicEnvironmentDef {
    const idx = COSMIC_ENVIRONMENTS.findIndex((e) => e.id === this.currentEnv.id);
    const next = COSMIC_ENVIRONMENTS[(idx + 1) % COSMIC_ENVIRONMENTS.length];
    return this.setEnvironment(next.id, instant);
  }

  resize(width: number, height: number, dpr: number): void {
    const w = Math.max(320, Math.floor(width));
    const h = Math.max(240, Math.floor(height));
    const d = Math.min(2, Math.max(1, dpr));
    if (w === this.width && h === this.height && d === this.dpr && this.backdropCache.size > 0) {
      return;
    }
    this.width = w;
    this.height = h;
    this.dpr = d;
    this.backdropCache.clear();
  }

  update(dt: number): void {
    const clampedDt = Math.min(0.05, Math.max(0, dt));
    this.elapsed += clampedDt;

    if (this.transition < 1) {
      this.transition = Math.min(1, this.transition + clampedDt / this.transitionDuration);
      if (this.transition >= 1) {
        this.previousEnv = null;
      }
    }

    const halfSpanW = 1350;
    const halfSpanH = 980;
    const driftScale =
      this.currentEnv.id === 'crimson_nebula' || this.currentEnv.id === 'supernova_remnant'
        ? 1.35
        : this.currentEnv.id === 'glacial_void'
          ? 0.72
          : 1.0;

    for (let i = 0; i < this.dustMotes.length; i++) {
      const m = this.dustMotes[i];
      m.x += m.vx * driftScale * clampedDt;
      m.y += m.vy * driftScale * clampedDt;
      if (m.y < -halfSpanH) m.y = halfSpanH;
      if (m.y > halfSpanH) m.y = -halfSpanH;
      if (m.x < -halfSpanW) m.x = halfSpanW;
      if (m.x > halfSpanW) m.x = -halfSpanW;
    }

    for (let i = 0; i < this.asteroids.length; i++) {
      this.asteroids[i].rot += this.asteroids[i].rotSpeed * clampedDt;
    }
  }

  private getOrCreateBackdropCanvas(env: CosmicEnvironmentDef): HTMLCanvasElement | null {
    const cached = this.backdropCache.get(env.id);
    if (cached) return cached;
    if (typeof document === 'undefined') return null;

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(this.width * this.dpr));
    canvas.height = Math.max(1, Math.round(this.height * this.dpr));
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return null;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    const w = this.width;
    const h = this.height;
    const maxDim = Math.max(w, h);

    // Base cosmic void fill
    ctx.fillStyle = env.baseColor;
    ctx.fillRect(0, 0, w, h);

    // Primary horizon bloom
    const h1X = env.landmarkOffsetX < 0 ? 0.38 : 0.56;
    const h1 = ctx.createRadialGradient(w * h1X, h * 0.40, 30, w * h1X, h * 0.40, maxDim * 0.72);
    h1.addColorStop(0, env.horizonPrimary);
    h1.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = h1;
    ctx.fillRect(0, 0, w, h);

    // Counter-balanced deep space wash
    const h2X = env.landmarkOffsetX < 0 ? 0.72 : 0.24;
    const h2 = ctx.createRadialGradient(w * h2X, h * 0.74, 20, w * h2X, h * 0.74, maxDim * 0.65);
    h2.addColorStop(0, env.horizonSecondary);
    h2.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = h2;
    ctx.fillRect(0, 0, w, h);

    // Layered soft nebula clouds (pre-baked once per resize so runtime cost is near-zero)
    const cloudLayoutIndex = (env.levelId - 1) % 4;
    const cloudAnchors: [number, number, number][] =
      cloudLayoutIndex === 0
        ? [
            [0.72, 0.28, 0.42],
            [0.22, 0.66, 0.38],
            [0.50, 0.50, 0.46],
          ]
        : cloudLayoutIndex === 1
          ? [
              [0.28, 0.34, 0.44],
              [0.76, 0.64, 0.40],
              [0.48, 0.80, 0.36],
            ]
          : cloudLayoutIndex === 2
            ? [
                [0.68, 0.34, 0.45],
                [0.28, 0.58, 0.42],
                [0.52, 0.20, 0.36],
              ]
            : [
                [0.34, 0.26, 0.43],
                [0.72, 0.54, 0.44],
                [0.20, 0.76, 0.37],
              ];

    for (let i = 0; i < cloudAnchors.length; i++) {
      const [ax, ay, ar] = cloudAnchors[i];
      const cx = w * ax;
      const cy = h * ay;
      const rad = maxDim * ar;
      const g = ctx.createRadialGradient(cx, cy, rad * 0.04, cx, cy, rad);
      g.addColorStop(0, env.nebulaStops[i % env.nebulaStops.length]);
      g.addColorStop(
        0.55,
        env.nebulaStops[(i + 1) % env.nebulaStops.length].replace(/0\.\d+\)/, '0.045)')
      );
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();
    this.backdropCache.set(env.id, canvas);
    return canvas;
  }

  render(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    shakeX: number,
    shakeY: number
  ): void {
    const w = this.width;
    const h = this.height;
    const smoothT = this.transition * this.transition * (3 - 2 * this.transition);

    // 1. Cached deep nebula backdrop (with smooth crossfade during switch)
    if (this.previousEnv && smoothT < 1) {
      const prevCanvas = this.getOrCreateBackdropCanvas(this.previousEnv);
      if (prevCanvas) {
        ctx.drawImage(prevCanvas, 0, 0, w, h);
      } else {
        ctx.fillStyle = this.previousEnv.baseColor;
        ctx.fillRect(0, 0, w, h);
      }

      const nextCanvas = this.getOrCreateBackdropCanvas(this.currentEnv);
      ctx.save();
      ctx.globalAlpha = smoothT;
      if (nextCanvas) {
        ctx.drawImage(nextCanvas, 0, 0, w, h);
      } else {
        ctx.fillStyle = this.currentEnv.baseColor;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
    } else {
      const curCanvas = this.getOrCreateBackdropCanvas(this.currentEnv);
      if (curCanvas) {
        ctx.drawImage(curCanvas, 0, 0, w, h);
      } else {
        ctx.fillStyle = this.currentEnv.baseColor;
        ctx.fillRect(0, 0, w, h);
      }
    }

    // 2. Distant Parallax Celestial Landmark
    if (this.previousEnv && smoothT < 1) {
      this.renderCelestialLandmark(ctx, this.previousEnv, camX, camY, shakeX, shakeY, 1 - smoothT);
      this.renderCelestialLandmark(ctx, this.currentEnv, camX, camY, shakeX, shakeY, smoothT);
    } else {
      this.renderCelestialLandmark(ctx, this.currentEnv, camX, camY, shakeX, shakeY, 1);
    }

    // 3. Multi-layer Parallax Twinkling Starfield
    const env = this.currentEnv;
    const diamondGlint =
      env.id === 'astral_rift' || env.id === 'amethyst_quasar' || env.id === 'glacial_void';

    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i];
      const sx = w * 0.5 + (s.x - camX * s.depth) + shakeX * 0.35;
      const sy = h * 0.5 + (s.y - camY * s.depth) + shakeY * 0.35;
      if (sx < -8 || sx > w + 8 || sy < -8 || sy > h + 8) continue;

      const twinkle = 0.78 + 0.22 * Math.sin(this.elapsed * s.twinkleSpeed + s.twinklePhase);
      ctx.globalAlpha = s.baseAlpha * twinkle;
      ctx.fillStyle = s.accent ? env.starAccent : env.starPrimary;
      ctx.fillRect(sx, sy, s.size, s.size);

      if (diamondGlint && s.accent && s.size > 2.3) {
        ctx.globalAlpha = s.baseAlpha * twinkle * 0.45;
        ctx.fillRect(sx - 2, sy + s.size * 0.35, s.size + 4, 1);
        ctx.fillRect(sx + s.size * 0.35, sy - 2, 1, s.size + 4);
      }
    }

    // 4. Ambient Cosmic Dust / Forge Embers / Starlight Motes
    ctx.fillStyle = env.dustColor;
    for (let i = 0; i < this.dustMotes.length; i++) {
      const m = this.dustMotes[i];
      const mx = w * 0.5 + (m.x - camX * m.depth) + shakeX * 0.45;
      const my = h * 0.5 + (m.y - camY * m.depth) + shakeY * 0.45;
      if (mx < -10 || mx > w + 10 || my < -10 || my > h + 10) continue;
      const pulse = 0.7 + 0.3 * Math.sin(this.elapsed * 2.1 + m.phase);
      ctx.globalAlpha = m.alpha * pulse;
      ctx.fillRect(mx, my, m.size, m.size);
    }

    ctx.globalAlpha = 1;
  }

  private renderCelestialLandmark(
    ctx: CanvasRenderingContext2D,
    env: CosmicEnvironmentDef,
    camX: number,
    camY: number,
    shakeX: number,
    shakeY: number,
    opacity: number
  ): void {
    if (opacity <= 0.01) return;
    const parallax = 0.11;
    const lx = this.width * 0.5 + env.landmarkOffsetX - camX * parallax + shakeX * 0.2;
    const ly = this.height * 0.5 + env.landmarkOffsetY - camY * parallax + shakeY * 0.2;

    ctx.save();
    ctx.globalAlpha = opacity;

    if (env.celestialKind === 'solar_giant') {
      ctx.translate(lx, ly);

      ctx.save();
      ctx.rotate(this.elapsed * 0.03);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.09)';
      ctx.lineWidth = 1.5;
      for (let r = 0; r < 8; r++) {
        const a = (r / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 116, Math.sin(a) * 116);
        ctx.lineTo(Math.cos(a) * 175, Math.sin(a) * 175);
        ctx.stroke();
      }
      ctx.restore();

      ctx.fillStyle = 'rgba(13, 21, 38, 0.85)';
      ctx.beginPath();
      ctx.arc(0, 0, 92, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(245, 158, 11, 0.34)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 92, -Math.PI * 0.65, Math.PI * 0.35);
      ctx.stroke();

      ctx.save();
      ctx.rotate(-0.34);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 158, 34, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, 0, 174, 38, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (env.celestialKind === 'molten_ring') {
      this.renderAsteroidBelt(ctx, camX, camY, shakeX, shakeY, 'rgba(26, 14, 24, 0.72)', 'rgba(249, 115, 22, 0.20)');

      ctx.translate(lx, ly);
      ctx.fillStyle = 'rgba(24, 10, 18, 0.88)';
      ctx.beginPath();
      ctx.arc(0, 0, 82, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(249, 115, 22, 0.42)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 82, -0.45, Math.PI * 0.75);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(251, 113, 133, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 104, 0.2, Math.PI * 1.15);
      ctx.stroke();
    } else if (env.celestialKind === 'astral_singularity') {
      ctx.translate(lx, ly);

      ctx.fillStyle = 'rgba(4, 7, 16, 0.92)';
      ctx.beginPath();
      ctx.arc(0, 0, 62, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, 64, 0, Math.PI * 2);
      ctx.stroke();

      ctx.save();
      ctx.rotate(this.elapsed * 0.11);
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.28)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([18, 12]);
      ctx.beginPath();
      ctx.arc(0, 0, 96, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.save();
      ctx.rotate(-this.elapsed * 0.08);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let v = 0; v < 6; v++) {
        const a = (v / 6) * Math.PI * 2;
        const px = Math.cos(a) * 124;
        const py = Math.sin(a) * 124;
        if (v === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    } else if (env.celestialKind === 'aurora_curtain') {
      // Sweeping orbital emerald/cyan aurora ribbons across the upper void + frosted planetoid
      for (let b = 0; b < 3; b++) {
        const waveShift = Math.sin(this.elapsed * 0.45 + b * 1.4) * 18;
        ctx.strokeStyle =
          b === 1 ? 'rgba(34, 211, 238, 0.18)' : 'rgba(16, 185, 129, 0.20)';
        ctx.lineWidth = 18 - b * 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        const startX = -40;
        const baseY = this.height * (0.18 + b * 0.08) - camY * 0.06 + waveShift;
        ctx.moveTo(startX, baseY);
        ctx.bezierCurveTo(
          this.width * 0.32,
          baseY - 46 + waveShift,
          this.width * 0.68,
          baseY + 54 - waveShift,
          this.width + 40,
          baseY - 12
        );
        ctx.stroke();
      }

      ctx.translate(lx, ly);
      ctx.fillStyle = 'rgba(5, 22, 24, 0.88)';
      ctx.beginPath();
      ctx.arc(0, 0, 74, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(52, 211, 153, 0.42)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 74, -Math.PI * 0.7, Math.PI * 0.25);
      ctx.stroke();

      ctx.save();
      ctx.rotate(0.28);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.24)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 128, 26, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (env.celestialKind === 'pulsar_remnant') {
      // Supernova shockwave rings + rotating twin pulsar lighthouse beams
      ctx.translate(lx, ly);

      ctx.save();
      ctx.rotate(this.elapsed * 0.42);
      for (const dir of [-1, 1]) {
        ctx.fillStyle = 'rgba(129, 140, 248, 0.10)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(dir * 240, -34);
        ctx.lineTo(dir * 240, 34);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      const pulseR = 112 + Math.sin(this.elapsed * 1.8) * 6;
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, pulseR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(129, 140, 248, 0.30)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, 82, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(14, 12, 34, 0.92)';
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#a5b4fc';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, Math.PI * 2);
      ctx.stroke();
    } else if (env.celestialKind === 'quasar_jet') {
      // Relativistic violet quasar core + twin vertical plasma jets
      ctx.translate(lx, ly);
      ctx.rotate(-0.24);

      for (const dir of [-1, 1]) {
        const jet = ctx.createLinearGradient(0, 0, 0, dir * 210);
        jet.addColorStop(0, 'rgba(232, 121, 249, 0.34)');
        jet.addColorStop(1, 'rgba(192, 132, 252, 0)');
        ctx.fillStyle = jet;
        ctx.beginPath();
        ctx.moveTo(-7, 0);
        ctx.lineTo(7, 0);
        ctx.lineTo(24, dir * 210);
        ctx.lineTo(-24, dir * 210);
        ctx.closePath();
        ctx.fill();
      }

      ctx.strokeStyle = 'rgba(192, 132, 252, 0.34)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, 148, 30, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(244, 114, 182, 0.24)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 114, 22, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#090312';
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(232, 121, 249, 0.65)';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (env.celestialKind === 'binary_suns') {
      // Twin eclipsing sapphire and amber stars with interlocking orbital arc
      ctx.translate(lx, ly);

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, 146, 52, -0.25, 0, Math.PI * 2);
      ctx.stroke();

      // Secondary sapphire star behind
      ctx.fillStyle = 'rgba(12, 24, 48, 0.9)';
      ctx.beginPath();
      ctx.arc(46, -24, 52, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(96, 165, 250, 0.50)';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Primary eclipsing obsidian-amber star in front
      ctx.fillStyle = 'rgba(14, 11, 16, 0.94)';
      ctx.beginPath();
      ctx.arc(-18, 12, 72, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.56)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(-18, 12, 72, -Math.PI * 0.4, Math.PI * 0.85);
      ctx.stroke();
    } else {
      // Cryo Abyssal Halo: frozen crystalline planetoid + drifting glacial shards
      this.renderAsteroidBelt(
        ctx,
        camX,
        camY,
        shakeX,
        shakeY,
        'rgba(12, 26, 48, 0.72)',
        'rgba(125, 211, 252, 0.25)'
      );

      ctx.translate(lx, ly);
      ctx.fillStyle = 'rgba(8, 20, 40, 0.88)';
      ctx.beginPath();
      ctx.arc(0, 0, 76, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.44)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 76, -Math.PI * 0.75, Math.PI * 0.28);
      ctx.stroke();

      ctx.save();
      ctx.rotate(this.elapsed * 0.05);
      ctx.strokeStyle = 'rgba(147, 197, 253, 0.26)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let v = 0; v < 8; v++) {
        const a = (v / 8) * Math.PI * 2;
        const r = v % 2 === 0 ? 132 : 112;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (v === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  private renderAsteroidBelt(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    shakeX: number,
    shakeY: number,
    fillColor: string,
    strokeColor: string
  ): void {
    for (let i = 0; i < this.asteroids.length; i++) {
      const ast = this.asteroids[i];
      const ax = this.width * 0.5 + (ast.x - camX * ast.depth) + shakeX * 0.25;
      const ay = this.height * 0.5 + (ast.y - camY * ast.depth) + shakeY * 0.25;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ast.rot);
      ctx.fillStyle = fillColor;
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let v = 0; v < ast.sides; v++) {
        const a = (v / ast.sides) * Math.PI * 2;
        const r = ast.radius * (v % 2 === 0 ? 1 : 0.78);
        if (v === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
}
