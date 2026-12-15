import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { LANGUAGE_DATA, TOTAL_LANGUAGES, TOTAL_SENTENCES } from '../data/languageData';

interface LanguageInspectorProps {
  open: boolean;
  onClose: () => void;
}

export function LanguageInspector({ open, onClose }: LanguageInspectorProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return LANGUAGE_DATA;
    return LANGUAGE_DATA.filter(
      (item) =>
        item.lang.toLowerCase().includes(q) ||
        item.text.toLowerCase().includes(q) ||
        item.script.toLowerCase().includes(q),
    );
  }, [query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-30 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="117 Languages dataset"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[82vh] flex flex-col bg-[#0b0b0f] border border-white/12 sm:rounded-xl rounded-t-xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-white/10">
          <div className="min-w-0">
            <h2 className="text-sm font-medium text-white truncate">
              languageData.json
            </h2>
            <p className="text-xs text-zinc-400 font-mono-tabular mt-0.5">
              {TOTAL_LANGUAGES} languages · {TOTAL_SENTENCES.toLocaleString()} sentences
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close language inspector"
            className="p-2 text-zinc-400 hover:text-white rounded-lg hover:bg-white/5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-white/10">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by language, script, or phrase..."
              className="w-full bg-white/[0.04] border border-white/10 rounded-lg pl-9 pr-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-pink-400/60"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar px-5 py-3 font-mono-tabular text-xs leading-relaxed">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-zinc-500">
              No matching languages found.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.05]">
              {filtered.map((item, idx) => (
                <div
                  key={`${item.lang}-${idx}`}
                  className="py-2 flex items-baseline justify-between gap-4"
                >
                  <div className="flex items-baseline gap-3 min-w-0">
                    <span className="text-zinc-600 w-7 shrink-0 select-none">
                      {idx + 1}
                    </span>
                    <span className="text-pink-300/90 shrink-0">{item.lang}</span>
                    <span className="text-zinc-500 text-[11px] hidden sm:inline shrink-0">
                      {item.script}
                    </span>
                  </div>
                  <span className="text-white/95 text-right truncate">
                    “{item.text}”
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
