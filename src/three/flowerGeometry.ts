import * as THREE from 'three';
import { LANGUAGE_DATA, TOTAL_SENTENCES } from '../data/languageData';
import type { TextAtlasResult } from './textAtlas';

// Deterministic PRNG (Mulberry32) so the flower geometry is reproducible and silky-smooth
function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Stem spine helper so calyx, leaves, and stem align seamlessly
export function getStemPoint(t: number, target: THREE.Vector3): THREE.Vector3 {
  // t = 0 at receptacle (top, y = -0.18), t = 1 at bottom tip (y = -2.45)
  const y = -0.18 - t * 2.28;
  const x = Math.sin(t * Math.PI * 1.05) * 0.14 - t * 0.05;
  const z = Math.sin(t * Math.PI * 1.8) * 0.06;
  return target.set(x, y, z);
}

const FLY_PALETTE = [
  new THREE.Color('#ff85c0'), // rose pink
  new THREE.Color('#f472b6'), // vivid pink
  new THREE.Color('#f9a8d4'), // blush pink
  new THREE.Color('#c084fc'), // soft lavender
  new THREE.Color('#7dd3fc'), // sky cyan
  new THREE.Color('#6ee7b7'), // mint emerald
  new THREE.Color('#fde68a'), // warm cream gold
  new THREE.Color('#fda4af'), // coral rose
];

export interface FlowerGeometryData {
  geometry: THREE.InstancedBufferGeometry;
  count: number;
}

export function buildFlowerGeometry(atlas: TextAtlasResult): FlowerGeometryData {
  const count = TOTAL_SENTENCES; // 22,186
  const rng = createRng(20250214);

  const basePlane = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = basePlane.index;
  geometry.attributes.position = basePlane.attributes.position;
  geometry.attributes.uv = basePlane.attributes.uv;
  geometry.instanceCount = count;

  const scatterPos = new Float32Array(count * 3);
  const budPos = new Float32Array(count * 3);
  const bloomPos = new Float32Array(count * 3);
  const colorBud = new Float32Array(count * 3);
  const colorBloom = new Float32Array(count * 3);
  const flyColor = new Float32Array(count * 3);
  const langUV = new Float32Array(count * 4);
  const meta = new Float32Array(count * 4); // aspect, scale, delay, partTypeAndLayer
  const tilt = new Float32Array(count * 2); // tiltAngle, seed

  const tmpStem = new THREE.Vector3();
  const tmpColor = new THREE.Color();
  const tmpColor2 = new THREE.Color();
  const langCount = LANGUAGE_DATA.length;

  // Particle budget totaling exactly 22,186
  const STEM_COUNT = 1700;
  const LEAVES_COUNT = 1400;
  const CALYX_COUNT = 520;
  const CORE_COUNT = 966;
  const PETAL_COUNT = count - (STEM_COUNT + LEAVES_COUNT + CALYX_COUNT + CORE_COUNT); // 17,600

  let idx = 0;

  const writeCommon = (
    i: number,
    langIdx: number,
    scale: number,
    delay: number,
    partLayer: number,
    tiltRad: number,
    scatterSideBias: number,
  ) => {
    const seed = rng();
    const col = langIdx % atlas.cols;
    const row = Math.floor(langIdx / atlas.cols);
    const cellU = 1 / atlas.cols;
    const cellV = 1 / atlas.rows;
    const uw = atlas.uvWidths[langIdx];
    const uOffset = col * cellU + (1 - uw) * 0.5 * cellU;
    // CanvasTexture has flipY=true by default: row 0 is at the TOP (v = 1 - cellV .. 1)
    const vOffset = 1 - (row + 1) * cellV;

    langUV[i * 4 + 0] = uOffset;
    langUV[i * 4 + 1] = vOffset;
    langUV[i * 4 + 2] = uw * cellU;
    langUV[i * 4 + 3] = cellV;

    meta[i * 4 + 0] = atlas.aspects[langIdx];
    meta[i * 4 + 1] = scale;
    meta[i * 4 + 2] = delay;
    meta[i * 4 + 3] = partLayer;

    tilt[i * 2 + 0] = tiltRad;
    tilt[i * 2 + 1] = seed;

    // Horizontal fly-in scatter (streaming from left & right edges as in 00:00 - 00:03)
    const side = scatterSideBias !== 0 ? scatterSideBias : rng() < 0.5 ? -1 : 1;
    const distX = 3.8 + Math.pow(rng(), 0.7) * 9.5;
    const spreadY = (rng() - 0.5) * 4.8 + 0.15;
    const spreadZ = (rng() - 0.5) * 6.5;

    scatterPos[i * 3 + 0] = side * distX;
    scatterPos[i * 3 + 1] = spreadY;
    scatterPos[i * 3 + 2] = spreadZ;

    const fc = FLY_PALETTE[Math.floor(rng() * FLY_PALETTE.length)];
    flyColor[i * 3 + 0] = fc.r;
    flyColor[i * 3 + 1] = fc.g;
    flyColor[i * 3 + 2] = fc.b;
  };

  // -------------------------------------------------------------------------
  // 1. STEM (1,700 sentences)
  // -------------------------------------------------------------------------
  for (let s = 0; s < STEM_COUNT; s++, idx++) {
    const t = rng();
    getStemPoint(t, tmpStem);

    const angle = rng() * Math.PI * 2;
    const baseRadius = THREE.MathUtils.lerp(0.115, 0.055, t);
    const r = baseRadius * (0.45 + 0.55 * Math.sqrt(rng()));

    const px = tmpStem.x + Math.cos(angle) * r;
    const py = tmpStem.y;
    const pz = tmpStem.z + Math.sin(angle) * r;

    budPos[idx * 3 + 0] = px;
    budPos[idx * 3 + 1] = py;
    budPos[idx * 3 + 2] = pz;

    bloomPos[idx * 3 + 0] = px;
    bloomPos[idx * 3 + 1] = py;
    bloomPos[idx * 3 + 2] = pz;

    // Luminous emerald green gradient
    const shade = 0.55 + 0.45 * Math.sin(angle + 0.6);
    tmpColor.setRGB(
      0.12 + 0.25 * shade,
      0.55 + 0.42 * shade,
      0.24 + 0.28 * shade,
    );
    colorBud[idx * 3 + 0] = tmpColor.r * 1.15;
    colorBud[idx * 3 + 1] = tmpColor.g * 1.15;
    colorBud[idx * 3 + 2] = tmpColor.b * 1.15;

    colorBloom[idx * 3 + 0] = tmpColor.r;
    colorBloom[idx * 3 + 1] = tmpColor.g;
    colorBloom[idx * 3 + 2] = tmpColor.b;

    const langIdx = (idx * 7 + Math.floor(rng() * langCount)) % langCount;
    // Stem assembles early-to-mid (0.05 -> 0.55)
    const delay = 0.05 + t * 0.38 + rng() * 0.1;
    writeCommon(idx, langIdx, 0.036 + rng() * 0.022, delay, 2.0, (rng() - 0.5) * 0.35, 0);
  }

  // -------------------------------------------------------------------------
  // 2. LEAVES (1,400 sentences across 2 graceful arched leaves)
  // -------------------------------------------------------------------------
  const leafConfigs = [
    { tAttach: 0.44, dirX: -1, dirZ: 0.22, length: 1.05, width: 0.34, pitch: 0.42, count: 720 },
    { tAttach: 0.54, dirX: 1, dirZ: -0.18, length: 0.98, width: 0.31, pitch: 0.36, count: 680 },
  ];

  for (const leaf of leafConfigs) {
    getStemPoint(leaf.tAttach, tmpStem);
    for (let l = 0; l < leaf.count; l++, idx++) {
      // u along leaf length [0..1], v across leaf width [-1..1]
      const u = Math.pow(rng(), 0.85);
      // Tapered rose-leaf silhouette: broad mid, sharp tip
      const edgeEnv = Math.sin(Math.pow(u, 0.72) * Math.PI);
      const serration = 1.0 + 0.06 * Math.sin(u * 26.0);
      const vBias = (rng() * 2 - 1);
      // Concentrate slightly on midrib and edges for crisp botanical outline
      const v = Math.sign(vBias) * Math.pow(Math.abs(vBias), 0.78);

      const archY = Math.sin(u * Math.PI * 0.72) * 0.42 * leaf.pitch - u * u * 0.16;
      const reachX = leaf.dirX * u * leaf.length;
      const reachZ = leaf.dirZ * u * leaf.length;

      const halfW = edgeEnv * serration * leaf.width;
      const cupY = (1 - v * v) * -0.045 * edgeEnv;

      const px = tmpStem.x + reachX + v * halfW * 0.25;
      const py = tmpStem.y + archY + cupY + v * halfW * 0.12;
      const pz = tmpStem.z + reachZ + v * halfW * 0.92;

      budPos[idx * 3 + 0] = px;
      budPos[idx * 3 + 1] = py;
      budPos[idx * 3 + 2] = pz;

      bloomPos[idx * 3 + 0] = px;
      bloomPos[idx * 3 + 1] = py;
      bloomPos[idx * 3 + 2] = pz;

      // Bright midrib & edge highlight
      const vein = Math.exp(-Math.abs(v) * 6.0) * 0.35 + (Math.abs(v) > 0.8 ? 0.25 : 0.0);
      tmpColor.setRGB(
        0.14 + 0.36 * vein + u * 0.12,
        0.62 + 0.34 * vein + u * 0.1,
        0.26 + 0.28 * vein,
      );

      colorBud[idx * 3 + 0] = tmpColor.r * 1.1;
      colorBud[idx * 3 + 1] = tmpColor.g * 1.1;
      colorBud[idx * 3 + 2] = tmpColor.b * 1.1;

      colorBloom[idx * 3 + 0] = tmpColor.r;
      colorBloom[idx * 3 + 1] = tmpColor.g;
      colorBloom[idx * 3 + 2] = tmpColor.b;

      const langIdx = (idx * 11 + l) % langCount;
      const delay = 0.14 + u * 0.34 + rng() * 0.12;
      const leafTilt = leaf.dirX * (0.28 - u * 0.4);
      writeCommon(
        idx,
        langIdx,
        0.042 + rng() * 0.022,
        delay,
        2.0,
        leafTilt,
        leaf.dirX,
      );
    }
  }

  // -------------------------------------------------------------------------
  // 3. CALYX / SEPALS (520 sentences cradling base of flower bowl)
  // -------------------------------------------------------------------------
  const SEPAL_NUM = 5;
  for (let c = 0; c < CALYX_COUNT; c++, idx++) {
    const sepalIdx = c % SEPAL_NUM;
    const baseAngle = (sepalIdx / SEPAL_NUM) * Math.PI * 2 + 0.35;
    const u = Math.pow(rng(), 0.85);
    const v = (rng() * 2 - 1) * Math.sin((1 - u * 0.65) * Math.PI * 0.55);

    // Closed bud sepal hugs upward around bud base; open bloom sepal flares downward/outward
    const budR = 0.12 + u * 0.42;
    const budY = -0.22 + Math.pow(u, 0.85) * 0.52;
    const budAngle = baseAngle + v * 0.32;

    budPos[idx * 3 + 0] = Math.cos(budAngle) * budR;
    budPos[idx * 3 + 1] = budY;
    budPos[idx * 3 + 2] = Math.sin(budAngle) * budR;

    const openR = 0.14 + u * 0.72;
    const openY = -0.22 + Math.sin(u * Math.PI * 0.5) * 0.12 - u * u * 0.24;
    const openAngle = baseAngle + v * 0.28;

    bloomPos[idx * 3 + 0] = Math.cos(openAngle) * openR;
    bloomPos[idx * 3 + 1] = openY;
    bloomPos[idx * 3 + 2] = Math.sin(openAngle) * openR;

    tmpColor.setRGB(0.18 + u * 0.2, 0.72 + u * 0.22, 0.32 + u * 0.18);
    colorBud[idx * 3 + 0] = tmpColor.r;
    colorBud[idx * 3 + 1] = tmpColor.g;
    colorBud[idx * 3 + 2] = tmpColor.b;

    colorBloom[idx * 3 + 0] = tmpColor.r * 0.9;
    colorBloom[idx * 3 + 1] = tmpColor.g * 0.9;
    colorBloom[idx * 3 + 2] = tmpColor.b * 0.9;

    const langIdx = (idx * 5) % langCount;
    const delay = 0.1 + u * 0.3 + rng() * 0.1;
    writeCommon(idx, langIdx, 0.044 + rng() * 0.02, delay, 2.0, (rng() - 0.5) * 0.4, 0);
  }

  // -------------------------------------------------------------------------
  // 4. GLOWING PISTIL / STAMEN CORE (966 sentences - luminous mint/emerald heart)
  // -------------------------------------------------------------------------
  for (let k = 0; k < CORE_COUNT; k++, idx++) {
    const phi = k * 2.39996323; // Golden angle spiral
    const rNorm = Math.sqrt((k + 0.5) / CORE_COUNT);
    const r = rNorm * 0.24;
    const domeY = 0.18 + (1 - rNorm * rNorm) * 0.22 + (rng() - 0.5) * 0.05;

    // Tightly tucked in bud
    budPos[idx * 3 + 0] = Math.cos(phi) * r * 0.55;
    budPos[idx * 3 + 1] = domeY + 0.12;
    budPos[idx * 3 + 2] = Math.sin(phi) * r * 0.55;

    // Revealed glowing center in bloom (00:07 - 00:09)
    bloomPos[idx * 3 + 0] = Math.cos(phi) * r;
    bloomPos[idx * 3 + 1] = domeY;
    bloomPos[idx * 3 + 2] = Math.sin(phi) * r;

    // Bud core glows warm pink-white; Bloom core reveals luminous mint-cyan-emerald
    colorBud[idx * 3 + 0] = 1.0;
    colorBud[idx * 3 + 1] = 0.78;
    colorBud[idx * 3 + 2] = 0.92;

    const coreBright = 0.75 + 0.35 * (1 - rNorm);
    colorBloom[idx * 3 + 0] = 0.32 * coreBright;
    colorBloom[idx * 3 + 1] = 0.98 * coreBright;
    colorBloom[idx * 3 + 2] = 0.68 * coreBright;

    const langIdx = (idx * 3) % langCount;
    const delay = 0.02 + rNorm * 0.25;
    writeCommon(idx, langIdx, 0.04 + rng() * 0.02, delay, 2.0, (rng() - 0.5) * 0.5, 0);
  }

  // -------------------------------------------------------------------------
  // 5. MULTI-LAYERED FIBONACCI ROSE / PEONY PETALS (17,600 sentences)
  // -------------------------------------------------------------------------
  const NUM_PETALS = 48;
  const GOLDEN_ANGLE = 2.399963229728653;

  // Allocate more sentences to larger outer petals so visual density stays uniform
  const petalWeights: number[] = [];
  let weightSum = 0;
  for (let p = 0; p < NUM_PETALS; p++) {
    const layer = p / (NUM_PETALS - 1); // 0 = innermost, 1 = outermost
    const w = 0.55 + layer * 1.15;
    petalWeights.push(w);
    weightSum += w;
  }

  const petalCounts: number[] = [];
  let allocated = 0;
  for (let p = 0; p < NUM_PETALS; p++) {
    const c =
      p === NUM_PETALS - 1
        ? PETAL_COUNT - allocated
        : Math.round((petalWeights[p] / weightSum) * PETAL_COUNT);
    petalCounts.push(c);
    allocated += c;
  }

  const deepCrimson = new THREE.Color('#6b1839');
  const dustyRose = new THREE.Color('#c85a7f');
  const blushPink = new THREE.Color('#f7bfd3');
  const highlightPink = new THREE.Color('#ffe8f1');

  const budHotCenter = new THREE.Color('#ffd0eb');
  const budNeonRose = new THREE.Color('#f472b6');
  const budDeepRose = new THREE.Color('#be185d');

  for (let p = 0; p < NUM_PETALS; p++) {
    const layer = p / (NUM_PETALS - 1); // 0 = center, 1 = outermost
    const theta0 = p * GOLDEN_ANGLE;
    const pCount = petalCounts[p];
    const petalSeed = rng() * 10.0;

    // Structured grid-ish distribution with organic jitter so sentences form lush curved rows
    const colsOnPetal = Math.max(12, Math.round(Math.sqrt(pCount * 1.25)));
    const rowsOnPetal = Math.ceil(pCount / colsOnPetal);

    for (let j = 0; j < pCount; j++, idx++) {
      const rowIdx = Math.floor(j / colsOnPetal);
      const colIdx = j % colsOnPetal;

      // Normalized petal coords: u in [0..1] (base->tip), v in [-1..1] (left->right)
      const uRaw = (rowIdx + 0.15 + rng() * 0.7) / rowsOnPetal;
      const u = THREE.MathUtils.clamp(uRaw, 0.03, 1.0);
      const vRaw = ((colIdx + 0.15 + rng() * 0.7) / colsOnPetal) * 2 - 1;
      const v = THREE.MathUtils.clamp(vRaw, -1.0, 1.0);

      // Petal width silhouette: narrow base -> lush rounded upper half -> delicate tip
      const widthEnv = Math.sin(Math.pow(u, 0.62) * Math.PI * 0.96);
      const notch = 1.0 - 0.06 * Math.exp(-v * v * 18.0) * Math.pow(u, 4.0);
      const petalW = (0.36 + layer * 0.56) * widthEnv * notch;
      const petalH = 0.66 + layer * 0.78;

      // Delicate organic ruffle along upper petal rim
      const ruffle =
        Math.sin(v * Math.PI * 3.0 + petalSeed) * 0.065 * Math.pow(u, 2.2) +
        Math.cos(v * Math.PI * 5.0 - petalSeed * 0.7) * 0.025 * Math.pow(u, 3.0);

      // --- A) CLOSED BUD GEOMETRY (00:00 - 00:04) ---
      // Teardrop rosebud: inner petals tucked upright, outer petals cup inward around them
      const budBaseR = 0.06 + layer * 0.24;
      const budMaxBulge = 0.22 + layer * 0.36;
      const budTeardrop = Math.sin(u * Math.PI * 0.88) * budMaxBulge + (1 - u) * budBaseR;
      // Top curls slightly inward
      const budInwardCurl = Math.pow(u, 2.4) * (0.06 + layer * 0.14);
      const budR = Math.max(0.04, budTeardrop - budInwardCurl);

      // Wrap width around bud circumference
      const budSpanAngle = (0.45 + layer * 0.55) * widthEnv;
      const budAngle = theta0 + v * budSpanAngle;
      const budLocalY = -0.1 + Math.pow(u, 0.85) * (0.95 + layer * 0.28);

      budPos[idx * 3 + 0] = Math.cos(budAngle) * budR;
      budPos[idx * 3 + 1] = budLocalY;
      budPos[idx * 3 + 2] = Math.sin(budAngle) * budR;

      // --- B) FULL BLOOM GEOMETRY (00:05 - 00:24) ---
      // Inner petals stay cupped upright (~22 deg); outer petals sweep wide (~88 deg) and recurve slightly at tip
      const tiltOut = THREE.MathUtils.lerp(0.32, 1.48, Math.pow(layer, 0.82));
      const baseOffsetR = 0.08 + layer * 0.32;
      const baseOffsetY = 0.05 - layer * 0.14;

      // Petal local coordinates before rotating around flower Y axis by theta0
      // Curvature along length: bowls gently outward, outer petals recurve gracefully at tip
      const arcAngle = tiltOut * (0.45 + 0.55 * u) + Math.pow(u, 3.0) * layer * 0.28;
      const radialReach = baseOffsetR + Math.sin(arcAngle) * petalH * u;
      const heightReach = baseOffsetY + Math.cos(arcAngle) * petalH * u;

      // Cupping across width (concave bowl face toward center)
      const lateralX = v * petalW;
      const cupDepth = (1 - v * v) * (0.08 + layer * 0.14) * Math.sin(u * Math.PI);

      // Local radial vector (radialReach - cupDepth, heightReach + ruffle, lateralX)
      const localR = radialReach - cupDepth * Math.cos(arcAngle);
      const localY = heightReach + ruffle * 0.9 + cupDepth * Math.sin(arcAngle) * 0.35;
      const localTangent = lateralX;

      const cosT = Math.cos(theta0);
      const sinT = Math.sin(theta0);

      bloomPos[idx * 3 + 0] = cosT * localR - sinT * localTangent;
      bloomPos[idx * 3 + 1] = localY;
      bloomPos[idx * 3 + 2] = sinT * localR + cosT * localTangent;

      // --- COLORS ---
      // Bud color: luminous rose-magenta with bright pink-white glowing center
      const budEdgeGlow = Math.pow(u, 1.5) * 0.45 + (1 - layer) * 0.35;
      tmpColor.copy(budDeepRose).lerp(budNeonRose, 0.35 + layer * 0.45);
      tmpColor.lerp(budHotCenter, THREE.MathUtils.clamp(budEdgeGlow, 0, 0.85));
      colorBud[idx * 3 + 0] = tmpColor.r;
      colorBud[idx * 3 + 1] = tmpColor.g;
      colorBud[idx * 3 + 2] = tmpColor.b;

      // Bloom color: deep velvety crimson base -> dusty rose body -> pale blush-white sunlit rim
      const rimFactor = Math.pow(u, 1.65) * 0.65 + Math.pow(Math.abs(v), 2.0) * 0.35;
      tmpColor2.copy(deepCrimson).lerp(dustyRose, 0.25 + u * 0.55 + layer * 0.2);
      tmpColor2.lerp(blushPink, THREE.MathUtils.clamp(rimFactor * 0.85, 0, 1));
      if (u > 0.84 || Math.abs(v) > 0.82) {
        tmpColor2.lerp(highlightPink, 0.48);
      }
      colorBloom[idx * 3 + 0] = tmpColor2.r;
      colorBloom[idx * 3 + 1] = tmpColor2.g;
      colorBloom[idx * 3 + 2] = tmpColor2.b;

      // Language selection: rich diversity across all 117 languages
      const langIdx = (idx * 13 + p * 7 + colIdx * 3) % langCount;

      // Assembly delay: inner core & bud form early (0.0 -> 0.55), outer petals stream in up to 0.88
      const delay = THREE.MathUtils.clamp(
        0.02 + layer * 0.58 + rng() * 0.26,
        0.0,
        0.92,
      );

      // Word scale: slightly larger on outer petals & rims for crisp readability in zoom
      const isEdge = u > 0.8 || Math.abs(v) > 0.78;
      const wordScale = (0.044 + layer * 0.026 + (isEdge ? 0.012 : 0)) * (0.85 + rng() * 0.35);

      // Gentle tilt along petal spiral direction so macro view shows flowing angled text rows
      const petalTilt = (v * 0.36 + Math.sin(theta0) * 0.18) * (0.6 + layer * 0.4);

      writeCommon(
        idx,
        langIdx,
        wordScale,
        delay,
        layer, // 0..1 for petals
        petalTilt,
        0,
      );
    }
  }

  geometry.setAttribute('aScatterPos', new THREE.InstancedBufferAttribute(scatterPos, 3));
  geometry.setAttribute('aBudPos', new THREE.InstancedBufferAttribute(budPos, 3));
  geometry.setAttribute('aBloomPos', new THREE.InstancedBufferAttribute(bloomPos, 3));
  geometry.setAttribute('aColorBud', new THREE.InstancedBufferAttribute(colorBud, 3));
  geometry.setAttribute('aColorBloom', new THREE.InstancedBufferAttribute(colorBloom, 3));
  geometry.setAttribute('aFlyColor', new THREE.InstancedBufferAttribute(flyColor, 3));
  geometry.setAttribute('aLangUV', new THREE.InstancedBufferAttribute(langUV, 4));
  geometry.setAttribute('aMeta', new THREE.InstancedBufferAttribute(meta, 4));
  geometry.setAttribute('aTilt', new THREE.InstancedBufferAttribute(tilt, 2));

  // Generous bounding sphere so frustum culling never clips animated scatter or bloom states
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -0.3, 0), 22);

  basePlane.dispose();

  return { geometry, count };
}
