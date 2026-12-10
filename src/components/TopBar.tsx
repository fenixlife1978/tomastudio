import { Circle, Monitor, Square } from 'lucide-react';
import { RecordingStatus } from '../types/recorder';

export type WorkspaceView = 'studio' | 'recordings' | 'guide';

interface TopBarProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  clipsCount: number;
  status: RecordingStatus;
  hasSource: boolean;
  onSelectSource: () => void;
  onStopRecording: () => void;
}

export function TopBar({
  activeView,
  onSelectView,
  clipsCount,
  status,
  hasSource,
  onSelectSource,
  onStopRecording,
}: TopBarProps) {
  const isRecordingOrPaused = status === 'recording' || status === 'paused';

  return (
    <header className="h-14 border-b border-zinc-800/80 bg-[#09090B] px-6 flex items-center justify-between gap-8 shrink-0">
      {/* Zone 1: Single text brand wordmark */}
      <button
        type="button"
        onClick={() => onSelectView('studio')}
        className="text-lg font-bold tracking-tight text-zinc-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 rounded"
      >
        TomaStudio
      </button>

      {/* Zone 2: Clean single-line navigation links */}
      <nav aria-label="Navegación principal" className="hidden sm:flex items-center gap-6">
        <button
          type="button"
          onClick={() => onSelectView('studio')}
          className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
            activeView === 'studio'
              ? 'text-zinc-50 border-red-500'
              : 'text-zinc-400 border-transparent hover:text-zinc-100'
          }`}
        >
          Estudio
        </button>
        <button
          type="button"
          onClick={() => onSelectView('recordings')}
          className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 tabular-nums ${
            activeView === 'recordings'
              ? 'text-zinc-50 border-red-500'
              : 'text-zinc-400 border-transparent hover:text-zinc-100'
          }`}
        >
          {clipsCount > 0 ? `Grabaciones (${clipsCount})` : 'Grabaciones'}
        </button>
        <button
          type="button"
          onClick={() => onSelectView('guide')}
          className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
            activeView === 'guide'
              ? 'text-zinc-50 border-red-500'
              : 'text-zinc-400 border-transparent hover:text-zinc-100'
          }`}
        >
          Guía rápida
        </button>
      </nav>

      {/* Zone 3: Single primary action */}
      <div className="flex items-center shrink-0">
        {isRecordingOrPaused ? (
          <button
            type="button"
            onClick={onStopRecording}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>Detener</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onSelectSource}
            disabled={status === 'selecting' || status === 'countdown'}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
          >
            {hasSource ? (
              <Monitor className="w-3.5 h-3.5" />
            ) : (
              <Circle className="w-3.5 h-3.5 text-red-600 fill-red-600" />
            )}
            <span>{hasSource ? 'Cambiar fuente' : 'Elegir fuente'}</span>
          </button>
        )}
      </div>
    </header>
  );
}
