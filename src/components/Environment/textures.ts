import * as THREE from 'three';
import { seededRandom } from '../../utils/geometry2d';

/**
 * Small procedural textures drawn on canvases at start-up: no image files to download, nothing
 * copied from elsewhere, and the same for every visitor (seeded). Most are near-white
 * multipliers, so the base colours stay in the materials.
 */

type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

function canvasTexture(w: number, h: number, draw: Draw, colour = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Tileable value noise (0–1), `octaves` layers starting at `cells` lattice cells across. */
export function tileNoise(size: number, cells: number, octaves: number, seed: number): Float32Array {
  const rand = seededRandom(seed);
  const out = new Float32Array(size * size);
  let amp = 1;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const n = cells << o;
    const lattice = Array.from({ length: n * n }, () => rand());
    const at = (i: number, j: number) => lattice[((j + n) % n) * n + ((i + n) % n)];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * n;
        const fy = (y / size) * n;
        const i = Math.floor(fx);
        const j = Math.floor(fy);
        const tx = fx - i;
        const ty = fy - j;
        const sx = tx * tx * (3 - 2 * tx);
        const sy = ty * ty * (3 - 2 * ty);
        const v = at(i, j) * (1 - sx) * (1 - sy) + at(i + 1, j) * sx * (1 - sy) + at(i, j + 1) * (1 - sx) * sy + at(i + 1, j + 1) * sx * sy;
        out[y * size + x] += v * amp;
      }
    }
    total += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

function fromField(size: number, field: Float32Array, colour: (v: number, i: number) => [number, number, number]): Draw {
  return (ctx) => {
    const img = ctx.createImageData(size, size);
    for (let i = 0; i < size * size; i++) {
      const [r, g, b] = colour(field[i], i);
      img.data[i * 4] = r;
      img.data[i * 4 + 1] = g;
      img.data[i * 4 + 2] = b;
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  };
}

const cache = new Map<string, THREE.Texture>();
function cached<T extends THREE.Texture>(key: string, make: () => T): T {
  let t = cache.get(key) as T | undefined;
  if (!t) {
    t = make();
    cache.set(key, t);
  }
  return t;
}

/** Grass: soft patches and speckles; a multiplier for the green vertex colours. World tile ≈ 24 m. */
export const grassTexture = () =>
  cached('grass', () => {
    const S = 256;
    const f = tileNoise(S, 4, 5, 11);
    const rand = seededRandom(12);
    const speck = Float32Array.from({ length: S * S }, () => (rand() < 0.08 ? rand() - 0.5 : 0));
    return canvasTexture(S, S, fromField(S, f, (v, i) => {
      const k = 0.9 + (v - 0.5) * 0.28 + speck[i] * 0.16;
      return [Math.min(255, 255 * k * 1.02), Math.min(255, 255 * k), Math.min(255, 255 * k * 0.93)];
    }));
  });

/**
 * Asphalt across a road (u: 0–1 across, v: metres along, one tile = 9 m): fine grain, darker
 * gutters and, on two-way roads, a dashed white centre line (3 m dash, 6 m gap).
 */
export const asphaltTexture = (dashed: boolean) =>
  cached(`asphalt:${dashed}`, () => {
    const W = 64;
    const H = 256;
    const rand = seededRandom(dashed ? 21 : 22);
    return canvasTexture(W, H, (ctx) => {
      const img = ctx.createImageData(W, H);
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const u = (x + 0.5) / W;
          const edge = Math.min(u, 1 - u);
          let k = 0.97 + (rand() - 0.5) * 0.09;
          if (edge < 0.08) k *= 0.88 + edge * 1.5; // gutter
          const i = (y * W + x) * 4;
          img.data[i] = 133 * k;
          img.data[i + 1] = 139 * k;
          img.data[i + 2] = 150 * k;
          img.data[i + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      // kerb edge highlight
      ctx.fillStyle = 'rgba(235,235,230,0.55)';
      ctx.fillRect(0, 0, 1.5, H);
      ctx.fillRect(W - 1.5, 0, 1.5, H);
      if (dashed) {
        ctx.fillStyle = 'rgba(246,246,240,0.92)';
        ctx.fillRect(W / 2 - 1, 0, 2, H / 3);
      }
    });
  });

/** Paving slabs for footpaths (u across, v metres along; one tile = 2.4 m). */
export const pavingTexture = () =>
  cached('paving', () => {
    const S = 128;
    const rand = seededRandom(31);
    return canvasTexture(S, S, (ctx) => {
      const n = 4;
      const c = S / n;
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          const k = 0.94 + rand() * 0.08;
          ctx.fillStyle = `rgb(${255 * k},${250 * k},${240 * k})`;
          ctx.fillRect(i * c, j * c, c, c);
        }
      }
      ctx.fillStyle = 'rgba(120,100,70,0.22)';
      for (let i = 0; i <= n; i++) {
        ctx.fillRect(i * c - 1, 0, 2, S);
        ctx.fillRect(0, i * c - 1, S, 2);
      }
    });
  });

/**
 * The university's name carved into the paving between Liwen Hall and the Teaching Complex
 * (owner, Prompt 21, D47), drawn as an engraved medallion: the shapes are cut in, dark along the
 * top-left inner edge and lit along the bottom-right lip. Illustrative: the medallion carries the
 * name, not the university's emblem artwork (SOURCE_AUDIT §7.9, P21-5). Transparent outside it.
 */
export const carvingTexture = () =>
  cached('carving', () => {
    const S = 1024;
    const mask = document.createElement('canvas');
    mask.width = mask.height = S;
    const m = mask.getContext('2d')!;
    const c = S / 2;
    m.fillStyle = m.strokeStyle = '#fff';
    m.textAlign = 'center';
    m.textBaseline = 'middle';
    const ring = (r: number, w: number) => {
      m.lineWidth = w;
      m.beginPath();
      m.arc(c, c, r, 0, Math.PI * 2);
      m.stroke();
    };
    /**
     * Text along a circle of radius r, centred on the top (top) or the bottom, upright either way,
     * in the largest size up to `px` that keeps it within `maxAngle` radians. Returns the angle it spans.
     */
    const arcText = (text: string, r: number, px: number, family: string, top: boolean, spacing: number, maxAngle: number) => {
      const chars = [...text];
      let widths: number[] = [];
      let total = Infinity;
      for (; px > 8 && total / r > maxAngle; px -= 2) {
        m.font = `600 ${px}px ${family}`;
        widths = chars.map((ch) => m.measureText(ch).width + spacing);
        total = widths.reduce((a, b) => a + b, 0) - spacing;
      }
      let a = (top ? -Math.PI / 2 : Math.PI / 2) + ((top ? -1 : 1) * total) / 2 / r;
      chars.forEach((ch, i) => {
        const half = (widths[i] - spacing) / 2 / r;
        const at = a + (top ? half : -half);
        m.save();
        m.translate(c + Math.cos(at) * r, c + Math.sin(at) * r);
        m.rotate(top ? at + Math.PI / 2 : at - Math.PI / 2);
        m.fillText(ch, 0, 0);
        m.restore();
        a += ((top ? 1 : -1) * widths[i]) / r;
      });
      return total / r;
    };
    ring(492, 14);
    ring(462, 5);
    ring(318, 5);
    ring(296, 12);
    const serif = 'Georgia, "Times New Roman", serif';
    const en = arcText('THE CHINESE UNIVERSITY OF HONG KONG', 390, 56, serif, true, 5, Math.PI * 0.92);
    const zh = arcText('香港中文大學（深圳）', 386, 64, '"Noto Serif CJK SC", "Songti SC", SimSun, serif', false, 14, Math.PI * 0.5);
    // a small diamond in each gap between the two inscriptions
    const gapMid = Math.PI / 2 + zh / 2 + (Math.PI - en / 2 - zh / 2) / 2;
    for (const at of [gapMid, Math.PI - gapMid]) {
      m.save();
      m.translate(c + Math.cos(at) * 390, c + Math.sin(at) * 390);
      m.rotate(at + Math.PI / 4);
      m.fillRect(-12, -12, 24, 24);
      m.restore();
    }
    m.font = '700 168px Georgia, "Times New Roman", serif';
    m.fillText('CUHK', c, c - 34);
    m.fillRect(c - 190, c + 66, 380, 7);
    m.font = '600 54px Georgia, "Times New Roman", serif';
    m.letterSpacing = '14px';
    m.fillText('SHENZHEN', c + 7, c + 132);

    const tinted = (colour: string) => {
      const t = document.createElement('canvas');
      t.width = t.height = S;
      const g = t.getContext('2d')!;
      g.drawImage(mask, 0, 0);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = colour;
      g.fillRect(0, 0, S, S);
      return t;
    };
    const d = 5;
    const t = canvasTexture(S, S, (ctx) => {
      ctx.drawImage(tinted('rgba(255,250,236,0.75)'), d, d); // lit lip below and right of each cut
      ctx.drawImage(tinted('rgba(78,64,44,0.9)'), 0, 0); // the cut, in shadow
      ctx.globalCompositeOperation = 'source-atop';
      ctx.drawImage(tinted('rgba(150,134,108,0.95)'), d, d); // its floor, where the light reaches
    });
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  });

/** Gravel and membrane on flat roofs; a multiplier (one tile = 14 m). */
export const roofTexture = () =>
  cached('roof', () => {
    const S = 256;
    const f = tileNoise(S, 8, 4, 41);
    const rand = seededRandom(42);
    return canvasTexture(S, S, (ctx) => {
      fromField(S, f, (v) => {
        const k = 0.9 + (v - 0.5) * 0.18 + (rand() - 0.5) * 0.1;
        return [255 * k, 255 * k, 255 * k];
      })(ctx, S, S);
      ctx.fillStyle = 'rgba(0,0,0,0.07)';
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(i * 64, 0, 1, S);
        ctx.fillRect(0, i * 64, S, 1);
      }
    });
  });

/** Mowing stripes for pitches; a multiplier (one tile = 20 m). */
export const stripeTexture = () =>
  cached('stripes', () =>
    canvasTexture(64, 64, (ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 64, 64);
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      ctx.fillRect(0, 0, 32, 64);
    }),
  );

/** Normal map of gentle ripples for water (tileable). */
export const waterNormalTexture = () =>
  cached('water', () => {
    const S = 128;
    const f = tileNoise(S, 6, 3, 51);
    const t = canvasTexture(S, S, (ctx) => {
      const img = ctx.createImageData(S, S);
      const at = (x: number, y: number) => f[((y + S) % S) * S + ((x + S) % S)];
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          const dx = (at(x + 1, y) - at(x - 1, y)) * 6;
          const dy = (at(x, y + 1) - at(x, y - 1)) * 6;
          const l = Math.hypot(dx, dy, 1);
          const i = (y * S + x) * 4;
          img.data[i] = ((-dx / l) * 0.5 + 0.5) * 255;
          img.data[i + 1] = ((-dy / l) * 0.5 + 0.5) * 255;
          img.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
          img.data[i + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    }, false);
    return t;
  });

/** A soft round spot (white centre, black edge) for additive light pools. */
export const glowTexture = () =>
  cached('glow', () => {
    const t = canvasTexture(64, 64, (ctx) => {
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.45, 'rgba(150,150,150,1)');
      g.addColorStop(1, 'rgba(0,0,0,1)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    });
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  });

/** Headlight beam on the road: bright near the bus (u = 0), fading ahead and to the sides. */
export const beamTexture = () =>
  cached('beam', () => {
    const W = 128;
    const H = 64;
    const t = canvasTexture(W, H, (ctx) => {
      const img = ctx.createImageData(W, H);
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const u = x / (W - 1);
          const v = (y / (H - 1)) * 2 - 1;
          const spread = 0.35 + 0.65 * u;
          const k = Math.pow(1 - u, 1.4) * Math.exp(-((v / spread) ** 2) * 2.2) * Math.min(1, u * 8);
          const i = (y * W + x) * 4;
          img.data[i] = img.data[i + 1] = img.data[i + 2] = 255 * k;
          img.data[i + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    });
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  });
