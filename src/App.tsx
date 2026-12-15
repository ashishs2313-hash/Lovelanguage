import { useCallback, useState } from 'react';
import { BookOpen, Compass, Pause, Play, RotateCcw } from 'lucide-react';
import { FlowerScene, type HudSnapshot } from './three/FlowerScene';
import {
  PHASE_TIMESTAMPS,
  SEQUENCE_DURATION,
  type SequencePhase,
} from './three/choreography';
import { TOTAL_LANGUAGES, TOTAL_SENTENCES } from './data/languageData';
import { LanguageInspector } from './components/LanguageInspector';

const PHASES: { id: SequencePhase; label: string }[] = [
  { id: 'bud', label: 'bud' },
  { id: 'stem', label: 'stem' },
  { id: 'bloom', label: 'bloom' },
  { id: 'quote', label: 'quote' },
];

function formatTimer(seconds: number): string {
  const clamped = Math.max(0, Math.min(Math.floor(seconds), Math.floor(SEQUENCE_DURATION)));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function App() {
  const [isPlaying, setIsPlaying] = useState(true);
  const [seekTime, setSeekTime] = useState<number | null>(null);
  const [resumeTourNonce, setResumeTourNonce] = useState(0);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [userOrbiting, setUserOrbiting] = useState(false);

  const [hud, setHud] = useState<HudSnapshot>({
    time: 0,
    sentencesCount: 4082,
    languagesCount: TOTAL_LANGUAGES,
    assemblyComplete: false,
    quoteOpacity: 0,
    activePhases: { bud: true, stem: false, bloom: false, quote: false },
    currentPhase: 'bud',
    userOrbiting: false,
  });

  const handleSeekConsumed = useCallback(() => {
    setSeekTime(null);
  }, []);

  const handlePhaseClick = (phase: SequencePhase) => {
    setSeekTime(PHASE_TIMESTAMPS[phase]);
    setIsPlaying(true);
  };

  const handleReplay = () => {
    setSeekTime(0);
    setIsPlaying(true);
  };

  const handleTogglePlay = () => {
    if (hud.time >= SEQUENCE_DURATION - 0.05) {
      setSeekTime(0);
      setIsPlaying(true);
    } else {
      setIsPlaying((prev) => !prev);
    }
  };

  const handleResumeTour = () => {
    setResumeTourNonce((n) => n + 1);
  };

  return (
    <main className="relative w-full h-[100dvh] bg-black overflow-hidden select-none">
      {/* Full-Viewport 3D WebGL Scene */}
      <FlowerScene
        isPlaying={isPlaying}
        seekTime={seekTime}
        onSeekConsumed={handleSeekConsumed}
        resumeTourNonce={resumeTourNonce}
        onHudUpdate={setHud}
        onUserOrbitChange={setUserOrbiting}
        onSequenceEnd={() => setIsPlaying(false)}
      />

      {/* Top-Left Minimal Counter HUD (matching reference proportions & typography) */}
      <header className="pointer-events-none fixed top-5 left-5 sm:top-7 sm:left-8 z-10 flex flex-col gap-3">
        <div>
          <div className="text-[11px] sm:text-xs text-zinc-400 tracking-wide font-medium">
            Sentences
          </div>
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span className="text-2xl sm:text-[32px] leading-none font-semibold text-white font-mono-tabular tracking-tight">
              {hud.sentencesCount.toLocaleString()}
            </span>
            <span
              className={`text-xs sm:text-sm text-zinc-500 font-mono-tabular transition-opacity duration-500 ${
                hud.assemblyComplete ? 'opacity-0' : 'opacity-100'
              }`}
            >
              / {TOTAL_SENTENCES.toLocaleString()}
            </span>
          </div>
        </div>

        <div className="pointer-events-auto">
          <div className="text-[11px] sm:text-xs text-zinc-400 tracking-wide font-medium">
            Languages
          </div>
          <button
            type="button"
            onClick={() => setInspectorOpen(true)}
            className="group flex items-baseline gap-1.5 mt-0.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400 rounded"
            title="Inspect all 117 languages"
          >
            <span className="text-xl sm:text-[26px] leading-none font-semibold text-white font-mono-tabular tracking-tight group-hover:text-pink-300 transition-colors">
              {hud.languagesCount}
            </span>
            <span
              className={`text-xs sm:text-sm text-zinc-500 font-mono-tabular transition-opacity duration-500 ${
                hud.assemblyComplete ? 'opacity-0' : 'opacity-100'
              }`}
            >
              / {TOTAL_LANGUAGES}
            </span>
          </button>
        </div>
      </header>

      {/* Poetic Quote Overlay (fades in at bottom center during quote phase 00:22 - 00:24) */}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-16 sm:bottom-20 z-10 flex justify-center px-6"
        style={{
          opacity: hud.quoteOpacity,
          transform: `translateY(${(1 - hud.quoteOpacity) * 10}px)`,
        }}
        aria-hidden={hud.quoteOpacity < 0.05}
      >
        <blockquote className="font-editorial italic text-center text-lg sm:text-2xl md:text-[26px] leading-[1.35] text-pink-50/90 max-w-lg drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
          Love has no language,
          <br />
          yet every language knows how to express it.
        </blockquote>
      </div>

      {/* Bottom Timeline & Controls Bar (no backdrop-filter over WebGL) */}
      <footer className="fixed inset-x-0 bottom-0 z-20 bg-black/85 border-t border-white/10 px-3 sm:px-6 py-2.5 flex items-center justify-between gap-3">
        {/* Phase Scrubber: • bud · stem · bloom · quote */}
        <nav
          className="flex items-center gap-2 sm:gap-5 overflow-x-auto"
          aria-label="Animation phases"
        >
          {PHASES.map((phase) => {
            const reached = hud.activePhases[phase.id];
            const isCurrent = hud.currentPhase === phase.id;
            return (
              <button
                key={phase.id}
                type="button"
                onClick={() => handlePhaseClick(phase.id)}
                className={`flex items-center gap-1.5 text-xs sm:text-[13px] font-mono-tabular whitespace-nowrap shrink-0 py-1 px-1.5 rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400 ${
                  isCurrent
                    ? 'text-white font-medium'
                    : reached
                      ? 'text-zinc-300 hover:text-white'
                      : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full transition-colors ${
                    reached ? 'bg-pink-400' : 'bg-zinc-600'
                  }`}
                />
                <span>{phase.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Playback, Camera Reset, Language List & Timer */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {userOrbiting && (
            <button
              type="button"
              onClick={handleResumeTour}
              className="flex items-center gap-1.5 px-2.5 py-1 text-xs text-pink-200 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] rounded transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400"
            >
              <Compass className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Resume camera</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setInspectorOpen(true)}
            className="flex items-center gap-1.5 px-2 py-1 text-xs text-zinc-400 hover:text-white rounded hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400"
            title="View 117 languages dataset"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Languages</span>
          </button>

          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label={isPlaying ? 'Pause animation' : 'Play animation'}
            className="p-1.5 text-zinc-300 hover:text-white rounded hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={handleReplay}
            aria-label="Replay sequence"
            className="p-1.5 text-zinc-300 hover:text-white rounded hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <span className="text-xs font-mono-tabular text-zinc-400 pl-1.5 border-l border-white/10 whitespace-nowrap shrink-0">
            {formatTimer(hud.time)}
          </span>
        </div>
      </footer>

      {/* Searchable 117-Language Data Inspector */}
      <LanguageInspector
        open={inspectorOpen}
        onClose={() => setInspectorOpen(false)}
      />
    </main>
  );
}
