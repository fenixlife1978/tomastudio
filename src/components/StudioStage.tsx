import {
  AlertCircle,
  AppWindow,
  Circle,
  Download,
  ExternalLink,
  Globe,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  Square,
  X,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import {
  AudioSettings,
  CaptureSourceInfo,
  RecordedClip,
  RecordingStatus,
  SourceSurface,
} from '../types/recorder';
import { formatDuration, formatFileSize } from '../utils/media';
import { VideoPreviewPlayer } from './VideoPreviewPlayer';

interface StudioStageProps {
  status: RecordingStatus;
  previewStream: MediaStream | null;
  sourceInfo: CaptureSourceInfo | null;
  audioSettings: AudioSettings;
  elapsedMs: number;
  countdownValue: number;
  activeClip: RecordedClip | null;
  errorMessage: string | null;
  displayCaptureBlockedInFrame: boolean;
  onDismissError: () => void;
  onSelectSource: (overrideSurface?: SourceSurface) => void;
  onStartRecording: () => void;
  onCancelCountdown: () => void;
  onPauseRecording: () => void;
  onResumeRecording: () => void;
  onStopRecording: () => void;
  onDownloadClip: (clip: RecordedClip) => void;
  onRenameClip: (id: string, title: string) => void;
  onReturnToLive: () => void;
}

export function StudioStage({
  status,
  previewStream,
  sourceInfo,
  audioSettings,
  elapsedMs,
  countdownValue,
  activeClip,
  errorMessage,
  displayCaptureBlockedInFrame,
  onDismissError,
  onSelectSource,
  onStartRecording,
  onCancelCountdown,
  onPauseRecording,
  onResumeRecording,
  onStopRecording,
  onDownloadClip,
  onRenameClip,
  onReturnToLive,
}: StudioStageProps) {
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const videoEl = liveVideoRef.current;
    if (!videoEl) return;
    if (previewStream && !activeClip) {
      videoEl.srcObject = previewStream;
      void videoEl.play().catch(() => {});
    } else {
      videoEl.srcObject = null;
    }
  }, [previewStream, activeClip]);

  const isRecording = status === 'recording';
  const isPaused = status === 'paused';
  const isCountingDown = status === 'countdown';
  const isSelecting = status === 'selecting';
  const isRecordingOrPaused = isRecording || isPaused;

  const standaloneUrl = typeof window !== 'undefined' ? window.location.href : '/';

  return (
    <div className="flex-1 min-w-0 flex flex-col gap-5 p-6 lg:p-8">
      {/* Standalone desktop window prompt when preview iframe blocks display-capture */}
      {displayCaptureBlockedInFrame && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-amber-800/70 bg-amber-950/30 px-4 py-3.5 text-sm text-amber-100">
          <div className="space-y-0.5">
            <p className="font-semibold text-xs sm:text-sm text-amber-200">
              Captura bloqueada dentro del marco de vista previa
            </p>
            <p className="text-xs text-amber-200/80 leading-relaxed">
              Por seguridad del navegador, la grabación real de pantalla debe ejecutarse en su propia pestaña o ventana independiente (y podrás instalarla como app de escritorio).
            </p>
          </div>
          <a
            href={standaloneUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Abrir en ventana independiente</span>
          </a>
        </div>
      )}

      {/* Error notice if browser permission denied or unavailable */}
      {errorMessage && (
        <div
          role="alert"
          className="flex items-start justify-between gap-4 rounded-lg border border-red-900/70 bg-red-950/35 px-4 py-3 text-sm text-red-200"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="Cerrar aviso"
            className="text-red-300 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Stage Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {isRecording && (
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-red-400 whitespace-nowrap shrink-0">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              <span>Grabando</span>
            </span>
          )}
          {isPaused && (
            <span className="text-xs font-semibold text-amber-400 whitespace-nowrap shrink-0">
              En pausa
            </span>
          )}
          {!isRecordingOrPaused && activeClip && (
            <span className="text-xs font-semibold text-zinc-200 whitespace-nowrap shrink-0">
              Vista previa del video generado
            </span>
          )}
          {!isRecordingOrPaused && !activeClip && previewStream && (
            <span className="text-xs font-semibold text-emerald-400 whitespace-nowrap shrink-0">
              Fuente conectada · Vista previa en vivo
            </span>
          )}
          {!isRecordingOrPaused && !activeClip && !previewStream && (
            <span className="text-xs font-medium text-zinc-400 whitespace-nowrap shrink-0">
              Escenario de captura
            </span>
          )}

          {/* Unboxed metadata with typographic separator */}
          <span className="text-xs text-zinc-500 truncate">
            {activeClip
              ? `${activeClip.width}×${activeClip.height} · ${formatDuration(activeClip.durationMs)} · ${formatFileSize(activeClip.sizeBytes)} · ${activeClip.hasAudio ? 'Con audio' : 'Sin audio'}`
              : sourceInfo
                ? `${sourceInfo.label} · ${sourceInfo.width}×${sourceInfo.height} · ${audioSettings.enabled ? 'Con audio' : 'Sin audio'}`
                : audioSettings.enabled
                  ? 'Con audio'
                  : 'Sin audio'}
          </span>
        </div>

        {/* Toggle back to live capture when previewing a clip */}
        {activeClip && !isRecordingOrPaused && (
          <button
            type="button"
            onClick={onReturnToLive}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-xs font-medium text-zinc-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{previewStream ? 'Volver a pantalla en vivo' : 'Preparar nueva toma'}</span>
          </button>
        )}
      </div>

      {/* Main 16:9 Studio Canvas */}
      <div className="relative w-full aspect-video max-h-[64vh] rounded-xl border border-zinc-800/90 bg-[#050507] overflow-hidden flex items-center justify-center">
        {activeClip ? (
          <VideoPreviewPlayer clip={activeClip} />
        ) : previewStream ? (
          <>
            <video
              ref={liveVideoRef}
              autoPlay
              muted
              playsInline
              className="w-full h-full object-contain bg-black"
            />
            {isCountingDown && (
              <div className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center gap-4">
                <p className="text-xs font-medium text-zinc-300">
                  La grabación comenzará en
                </p>
                <div className="text-7xl font-bold font-mono tabular-nums text-white">
                  {countdownValue}
                </div>
                <button
                  type="button"
                  onClick={onCancelCountdown}
                  className="px-4 py-2 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-xs font-medium text-zinc-200 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            )}
          </>
        ) : (
          /* Empty State: Clean domain-native screen capture studio prompt */
          <div className="max-w-lg px-6 py-10 text-center flex flex-col items-center">
            <div className="w-14 h-14 rounded-xl border border-zinc-800 bg-zinc-900/80 flex items-center justify-center text-zinc-300 mb-5">
              <Monitor className="w-7 h-7" />
            </div>
            <h1 className="text-xl sm:text-2xl font-semibold text-zinc-100 tracking-tight mb-2 [text-wrap:balance]">
              Graba tutoriales y demostraciones de tu PC
            </h1>
            <p className="text-sm text-zinc-400 leading-relaxed mb-6">
              Selecciona una pantalla completa, una ventana o una pestaña del navegador para verla en vivo antes de iniciar la grabación.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                disabled={isSelecting}
                onClick={() => onSelectSource('monitor')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Monitor className="w-4 h-4" />
                <span>Pantalla completa</span>
              </button>
              <button
                type="button"
                disabled={isSelecting}
                onClick={() => onSelectSource('window')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <AppWindow className="w-4 h-4" />
                <span>Ventana</span>
              </button>
              <button
                type="button"
                disabled={isSelecting}
                onClick={() => onSelectSource('browser')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Globe className="w-4 h-4" />
                <span>Pestaña</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Primary Transport & Export Dock */}
      {activeClip ? (
        <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          <div className="flex-1 min-w-0">
            <label htmlFor="clip-title-input" className="block text-xs text-zinc-400 mb-1">
              Nombre del archivo de video
            </label>
            <input
              id="clip-title-input"
              type="text"
              value={activeClip.title}
              onChange={(e) => onRenameClip(activeClip.id, e.target.value)}
              className="w-full max-w-md rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-zinc-600 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onStartRecording}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-100 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Circle className="w-3.5 h-3.5 text-red-500 fill-red-500" />
              <span>Grabar otra toma</span>
            </button>

            <button
              type="button"
              onClick={() => onDownloadClip(activeClip)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>Descargar video (.{activeClip.extension})</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="font-mono text-2xl font-semibold tabular-nums text-zinc-100 tracking-tight">
              {formatDuration(elapsedMs)}
            </div>
            <div className="text-xs text-zinc-400">
              {isRecording
                ? 'Grabación en curso · Atajo Alt + R para detener'
                : isPaused
                  ? 'Grabación pausada · Atajo Alt + P para reanudar'
                  : previewStream
                    ? 'Fuente lista · Presiona Grabar para iniciar'
                    : 'Al presionar Grabar podrás elegir la pantalla'}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {isRecordingOrPaused ? (
              <>
                <button
                  type="button"
                  onClick={isPaused ? onResumeRecording : onPauseRecording}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-100 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {isPaused ? (
                    <>
                      <Play className="w-4 h-4 fill-current" />
                      <span>Reanudar</span>
                    </>
                  ) : (
                    <>
                      <Pause className="w-4 h-4" />
                      <span>Pausar</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onStopRecording}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Square className="w-4 h-4 fill-current" />
                  <span>Detener grabación</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={isSelecting || isCountingDown}
                onClick={onStartRecording}
                className="inline-flex items-center gap-2.5 px-6 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
              >
                <Circle className="w-4 h-4 fill-current" />
                <span>{isCountingDown ? `Iniciando (${countdownValue})...` : 'Grabar pantalla'}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
