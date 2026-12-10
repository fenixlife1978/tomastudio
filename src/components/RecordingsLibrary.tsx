import { Download, Film, Play, Trash2 } from 'lucide-react';
import { RecordedClip } from '../types/recorder';
import { formatDuration, formatFileSize } from '../utils/media';

interface RecordingsLibraryProps {
  clips: RecordedClip[];
  activeClipId: string | null;
  onSelectClip: (id: string) => void;
  onDownloadClip: (clip: RecordedClip) => void;
  onDeleteClip: (id: string) => void;
  onStartNewRecording: () => void;
}

export function RecordingsLibrary({
  clips,
  activeClipId,
  onSelectClip,
  onDownloadClip,
  onDeleteClip,
  onStartNewRecording,
}: RecordingsLibraryProps) {
  if (clips.length === 0) {
    return (
      <div className="flex-1 p-6 lg:p-10 flex flex-col items-center justify-center text-center">
        <div className="w-12 h-12 rounded-xl border border-zinc-800 bg-zinc-900 flex items-center justify-center text-zinc-400 mb-4">
          <Film className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-semibold text-zinc-100 mb-1.5">
          Aún no tienes grabaciones en esta sesión
        </h2>
        <p className="text-sm text-zinc-400 max-w-md mb-5">
          Cuando detengas una grabación de pantalla, aparecerá aquí lista para reproducir, renombrar o descargar.
        </p>
        <button
          type="button"
          onClick={onStartNewRecording}
          className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition-colors cursor-pointer"
        >
          Ir al estudio y grabar
        </button>
      </div>
    );
  }

  return (
    <div className="flex-1 p-6 lg:p-8 max-w-5xl mx-auto w-full">
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-zinc-800/80 mb-4">
        <div>
          <h1 className="text-lg font-semibold text-zinc-100">Grabaciones de la sesión</h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Selecciona una toma para ver la vista previa en el reproductor o descargarla directamente.
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-zinc-400">
          {clips.length} {clips.length === 1 ? 'video' : 'videos'}
        </span>
      </div>

      <div className="divide-y divide-zinc-800/80 border border-zinc-800/80 rounded-xl bg-[#111114] overflow-hidden">
        {clips.map((clip) => {
          const isSelected = clip.id === activeClipId;
          return (
            <div
              key={clip.id}
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-4 py-3.5 transition-colors ${
                isSelected ? 'bg-zinc-900/90' : 'hover:bg-zinc-900/40'
              }`}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <button
                  type="button"
                  onClick={() => onSelectClip(clip.id)}
                  className="w-10 h-10 rounded-lg border border-zinc-700/80 bg-zinc-900 hover:bg-zinc-800 flex items-center justify-center text-zinc-200 shrink-0 cursor-pointer transition-colors"
                  title="Abrir en vista previa"
                >
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                </button>

                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelectClip(clip.id)}
                    className="text-sm font-medium text-zinc-100 hover:text-white truncate block text-left cursor-pointer"
                  >
                    {clip.title}
                  </button>
                  <p className="text-xs font-mono tabular-nums text-zinc-400 mt-0.5">
                    {formatDuration(clip.durationMs)} · {clip.width}×{clip.height} ·{' '}
                    {formatFileSize(clip.sizeBytes)} · {clip.hasAudio ? 'Con audio' : 'Sin audio'} ·{' '}
                    {clip.extension.toUpperCase()}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onSelectClip(clip.id)}
                  className="px-3 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-xs font-medium text-zinc-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Vista previa
                </button>
                <button
                  type="button"
                  onClick={() => onDownloadClip(clip)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Descargar</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteClip(clip.id)}
                  aria-label={`Eliminar ${clip.title}`}
                  className="p-1.5 rounded-lg border border-zinc-800 hover:border-red-900 hover:bg-red-950/40 text-zinc-400 hover:text-red-400 transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
