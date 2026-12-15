import * as THREE from 'three';
import { TOTAL_LANGUAGES, TOTAL_SENTENCES } from '../data/languageData';

export type SequencePhase = 'bud' | 'stem' | 'bloom' | 'quote';

export const SEQUENCE_DURATION = 24.0; // 24 seconds matching 00:00 - 00:24

export const PHASE_TIMESTAMPS: Record<SequencePhase, number> = {
  bud: 0.0,
  stem: 1.5,
  bloom: 4.5,
  quote: 22.0,
};

export interface ChoreographyState {
  time: number;
  assemble: number;
  bloom: number;
  coreGlow: number;
  quoteOpacity: number;
  sentencesCount: number;
  languagesCount: number;
  assemblyComplete: boolean;
  activePhases: {
    bud: boolean;
    stem: boolean;
    bloom: boolean;
    quote: boolean;
  };
  currentPhase: SequencePhase;
  cameraPos: THREE.Vector3;
  cameraTarget: THREE.Vector3;
}

interface Keyframe {
  t: number;
  pos: [number, number, number];
  target: [number, number, number];
}

const CAMERA_KEYFRAMES: Keyframe[] = [
  // 00:00 - 00:04: Front view of assembling rosebud + stem
  { t: 0.0, pos: [0.0, -0.35, 6.2], target: [0.0, -0.52, 0.0] },
  { t: 2.2, pos: [0.28, -0.25, 5.7], target: [0.0, -0.52, 0.0] },
  { t: 4.0, pos: [0.42, 0.05, 5.2], target: [0.0, -0.38, 0.0] },

  // 00:05 - 00:09: Blooming petals + camera sweeping up overhead into the glowing core
  { t: 5.8, pos: [0.95, 1.55, 4.05], target: [0.0, 0.08, 0.0] },
  { t: 7.4, pos: [0.65, 3.15, 2.35], target: [0.0, 0.22, 0.0] },
  { t: 9.2, pos: [0.32, 3.25, 1.85], target: [0.0, 0.22, 0.0] },

  // 00:10 - 00:14: Macro dive straight into the petals & sweeping close-up of multi-script text
  { t: 10.2, pos: [0.55, 1.15, 1.25], target: [-0.28, 0.36, -0.25] },
  { t: 11.6, pos: [0.72, 0.56, 0.92], target: [-0.15, 0.35, -0.35] },
  { t: 13.4, pos: [-0.22, 0.44, 1.05], target: [0.42, 0.34, -0.22] },
  { t: 14.8, pos: [-0.95, 0.95, 1.95], target: [0.12, 0.22, 0.0] },

  // 00:15 - 00:22: Pullback & 3/4 turntable orbit showcasing full bloom + stem + leaves
  { t: 16.5, pos: [-3.4, 2.05, 4.15], target: [0.0, -0.25, 0.0] },
  { t: 18.8, pos: [-4.1, 1.35, -3.55], target: [0.0, -0.38, 0.0] },
  { t: 20.8, pos: [2.65, 0.78, -4.85], target: [0.0, -0.48, 0.0] },

  // 00:22 - 00:24: Settle gracefully into iconic front hero pose + quote space below
  { t: 22.3, pos: [1.15, 0.38, 5.75], target: [0.0, -0.62, 0.0] },
  { t: 24.0, pos: [0.0, 0.22, 6.05], target: [0.0, -0.64, 0.0] },
];

// Reusable Catmull-Rom curves for buttery smooth C2 camera path
const posCurve = new THREE.CatmullRomCurve3(
  CAMERA_KEYFRAMES.map((k) => new THREE.Vector3(...k.pos)),
  false,
  'catmullrom',
  0.45,
);
const targetCurve = new THREE.CatmullRomCurve3(
  CAMERA_KEYFRAMES.map((k) => new THREE.Vector3(...k.target)),
  false,
  'catmullrom',
  0.45,
);

function mapTimeToCurveU(t: number): number {
  const clamped = THREE.MathUtils.clamp(t, 0, SEQUENCE_DURATION);
  const n = CAMERA_KEYFRAMES.length - 1;
  for (let i = 0; i < n; i++) {
    const a = CAMERA_KEYFRAMES[i];
    const b = CAMERA_KEYFRAMES[i + 1];
    if (clamped <= b.t || i === n - 1) {
      const seg = THREE.MathUtils.clamp((clamped - a.t) / (b.t - a.t), 0, 1);
      return (i + seg) / n;
    }
  }
  return 1;
}

export function evaluateChoreography(
  rawTime: number,
  aspect: number,
  out: ChoreographyState,
): ChoreographyState {
  const t = THREE.MathUtils.clamp(rawTime, 0, SEQUENCE_DURATION);
  out.time = t;

  // Assembly curve: starts at ~0.18 at 00:00 (~4,082 sentences) and reaches 1.0 (22,186) around 9.2s
  const assembleRaw = THREE.MathUtils.clamp(t / 9.2, 0, 1);
  // Ease-out curve matching the fast early climb (4k -> 9.6k -> 14.4k -> 18.5k -> 20.6k -> 22.1k)
  const easedAssemble = 1 - Math.pow(1 - assembleRaw, 2.25);
  out.assemble = 0.165 + easedAssemble * 0.835;

  // Sentence & language counters synced with visual assembly
  const countProgress = THREE.MathUtils.clamp(
    0.184 + (1 - Math.pow(1 - assembleRaw, 2.45)) * 0.816,
    0,
    1,
  );
  out.sentencesCount =
    t >= 9.2 ? TOTAL_SENTENCES : Math.min(TOTAL_SENTENCES, Math.round(countProgress * TOTAL_SENTENCES));
  out.languagesCount = t < 0.45 ? Math.max(94, Math.round(94 + (t / 0.45) * 23)) : TOTAL_LANGUAGES;
  out.assemblyComplete = t >= 9.2;

  // Bloom curve: closed bud until 3.4s, blooms dramatically 3.4s -> 8.2s
  const bloomT = THREE.MathUtils.clamp((t - 3.4) / 4.8, 0, 1);
  out.bloom = bloomT * bloomT * (3 - 2 * bloomT);

  // Core rose-magenta aura bright during bud assembly, gently fades as petals reveal core
  out.coreGlow =
    t < 4.0
      ? 1.0
      : Math.max(0.08, 1.0 - THREE.MathUtils.smoothstep(t, 4.0, 8.2) * 0.92);

  // Quote fade-in at 21.8s -> 23.4s
  out.quoteOpacity = THREE.MathUtils.smoothstep(t, 21.8, 23.4);

  // Active phases (matching bottom progress indicators)
  out.activePhases.bud = true;
  out.activePhases.stem = t >= 1.0;
  out.activePhases.bloom = t >= 3.8;
  out.activePhases.quote = t >= 21.8;

  if (t >= 21.8) out.currentPhase = 'quote';
  else if (t >= 3.8) out.currentPhase = 'bloom';
  else if (t >= 1.0) out.currentPhase = 'stem';
  else out.currentPhase = 'bud';

  // Evaluate camera curve
  const u = mapTimeToCurveU(t);
  posCurve.getPoint(u, out.cameraPos);
  targetCurve.getPoint(u, out.cameraTarget);

  // Responsive portrait adjustment so full bloom + leaves never clip horizontally on mobile
  if (aspect < 1.0) {
    const isMacro = t > 9.3 && t < 15.0;
    const distScale = isMacro
      ? 1.0 + (1.0 - aspect) * 0.18
      : 1.0 + (1.0 - aspect) * 0.62;
    const offset = out.cameraPos.clone().sub(out.cameraTarget).multiplyScalar(distScale);
    out.cameraPos.copy(out.cameraTarget).add(offset);
  }

  return out;
}
