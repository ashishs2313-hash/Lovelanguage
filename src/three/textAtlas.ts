import * as THREE from 'three';
import { LANGUAGE_DATA } from '../data/languageData';

export interface TextAtlasResult {
  texture: THREE.CanvasTexture;
  cols: number;
  rows: number;
  /** Width / height aspect ratio of the rendered text inside each cell */
  aspects: Float32Array;
  /** Fraction of cell width actually occupied by the text (centered horizontally) */
  uvWidths: Float32Array;
}

const FONT_STACK = [
  '"DM Sans"',
  '"Noto Sans"',
  '"Noto Sans JP"',
  '"Noto Sans KR"',
  '"Noto Sans SC"',
  '"Noto Sans TC"',
  '"Noto Sans Devanagari"',
  '"Noto Sans Bengali"',
  '"Noto Sans Arabic"',
  '"Noto Sans Tamil"',
  '"Noto Sans Telugu"',
  '"Noto Sans Kannada"',
  '"Noto Sans Malayalam"',
  '"Noto Sans Gurmukhi"',
  '"Noto Sans Gujarati"',
  '"Noto Sans Oriya"',
  '"Noto Sans Sinhala"',
  '"Noto Sans Thai"',
  '"Noto Sans Khmer"',
  '"Noto Sans Lao"',
  '"Noto Sans Myanmar"',
  '"Noto Sans Georgian"',
  '"Noto Sans Armenian"',
  '"Noto Sans Ethiopic"',
  '"Noto Sans Hebrew"',
  '"Unifont-JP"',
  'sans-serif',
].join(', ');

/**
 * Renders all 117 "I love you" phrases onto a single high-resolution 2D Canvas texture atlas.
 * 8 columns x 16 rows = 128 slots on a 4096x2048 canvas (512x128 px per cell).
 */
export function buildTextAtlas(maxAnisotropy: number, isSoftwareGl: boolean): TextAtlasResult {
  const cols = 8;
  const rows = 16;
  const cellW = isSoftwareGl ? 384 : 512;
  const cellH = isSoftwareGl ? 96 : 128;
  const width = cols * cellW;
  const height = rows * cellH;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D context for text atlas');
  }

  ctx.clearRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const count = LANGUAGE_DATA.length;
  const aspects = new Float32Array(count);
  const uvWidths = new Float32Array(count);

  const baseFontPx = Math.round(cellH * 0.44);
  const maxTextWidth = cellW * 0.88;

  for (let i = 0; i < count; i++) {
    const entry = LANGUAGE_DATA[i];
    const col = i % cols;
    const row = Math.floor(i / cols);

    const cx = col * cellW + cellW * 0.5;
    const cy = row * cellH + cellH * 0.5;

    let fontPx = baseFontPx;
    ctx.font = `500 ${fontPx}px ${FONT_STACK}`;
    let measured = ctx.measureText(entry.text).width;

    if (measured > maxTextWidth && measured > 0) {
      fontPx = Math.max(18, Math.floor(fontPx * (maxTextWidth / measured)));
      ctx.font = `500 ${fontPx}px ${FONT_STACK}`;
      measured = ctx.measureText(entry.text).width;
    }

    // Subtle multi-pass soft outer glow + crisp white glyph body
    ctx.save();
    ctx.shadowColor = 'rgba(255, 255, 255, 0.45)';
    ctx.shadowBlur = Math.max(2, cellH * 0.045);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(entry.text, cx, cy);
    ctx.restore();

    ctx.fillStyle = '#ffffff';
    ctx.fillText(entry.text, cx, cy);

    const paddedWidth = Math.min(cellW * 0.96, Math.max(cellH * 0.65, measured + cellH * 0.18));
    uvWidths[i] = paddedWidth / cellW;
    aspects[i] = paddedWidth / cellH;
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, maxAnisotropy || 1);
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;

  return {
    texture,
    cols,
    rows,
    aspects,
    uvWidths,
  };
}
