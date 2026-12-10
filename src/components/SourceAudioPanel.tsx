import {
  AppWindow,
  Download,
  Globe,
  Mic,
  MicOff,
  Monitor,
  MonitorSpeaker,
  RefreshCw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { MicDevice } from '../hooks/useScreenRecorder';
import {
  AudioSettings,
  CaptureSourceInfo,
  FrameRatePreset,
  RecordingStatus,
  ResolutionPreset,
  SourceSurface,
} from '../types/recorder';

interface SourceAudioPanelProps {
  status: RecordingStatus;
  surface: SourceSurface;
  onChangeSurface: (surface: SourceSurface) => void;
  resolution: ResolutionPreset;
  onChangeResolution: (res: ResolutionPreset) => void;
  frameRate: FrameRatePreset;
  onChangeFrameRate: (fps: FrameRatePreset) => void;
  countdownEnabled: boolean;
  onToggleCountdown: (enabled: boolean) => void;
  audioSettings: AudioSettings;
  onChangeAudioSettings: (next: AudioSettings) => void;
  micDevices: MicDevice[];
  audioLevel: number;
  sourceInfo: CaptureSourceInfo | null;
  onSelectSource: (overrideSurface?: SourceSurface) => void;
  onDisconnectSource: () => void;
  isInstallable: boolean;
  onInstallApp: () => void;
}

const SURFACE_OPTIONS: Array<{
  id: SourceSurface;
  label: string;
  hint: string;
  Icon: typeof Monitor;
}> = [
  { id: 'monitor', label: 'Pantalla', hint: 'Todo el escritorio', Icon: Monitor },
  { id: 'window', label: 'Ventana', hint: 'Una aplicación', Icon: AppWindow },
  { id: 'browser', label: 'Pestaña', hint: 'Pestaña web', Icon: Globe },
];

export function SourceAudioPanel({
  status,
  surface,
  onChangeSurface,
  resolution,
  onChangeResolution,
  frameRate,
  onChangeFrameRate,
  countdownEnabled,
  onToggleCountdown,
  audioSettings,
  onChangeAudioSettings,
  micDevices,
  audioLevel,
  sourceInfo,
  onSelectSource,
  onDisconnectSource,
  isInstallable,
  onInstallApp,
}: SourceAudioPanelProps) {
  const isLocked =
    status === 'recording' || status === 'paused' || status === 'countdown' || status === 'selecting';

  const handleToggleMasterAudio = () => {
    if (isLocked) return;
    const nextEnabled = !audioSettings.enabled;
    onChangeAudioSettings({
      ...audioSettings,
      enabled: nextEnabled,
      systemAudio: nextEnabled ? audioSettings.systemAudio || !audioSettings.microphone : audioSettings.systemAudio,
    });
  };

  return (
    <aside className="w-full lg:w-[328px] shrink-0 border-b lg:border-b-0 lg:border-r border-zinc-800/80 bg-[#111114] flex flex-col">
      {/* Section 1: Selector de fuente */}
      <div className="p-5 border-b border-zinc-800/80">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-zinc-100">Selector de fuente</h2>
          {sourceInfo && !isLocked && (
            <button
              type="button"
              onClick={onDisconnectSource}
              className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="Desconectar fuente actual"
            >
              <X className="w-3.5 h-3.5" />
              <span>Quitar</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1.5 p-1 bg-zinc-900/90 border border-zinc-800 rounded-lg mb-3">
          {SURFACE_OPTIONS.map((option) => {
            const Icon = option.Icon;
            const isSelected = surface === option.id;
            return (
              <button
                key={option.id}
                type="button"
                disabled={isLocked}
                onClick={() => onChangeSurface(option.id)}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  isSelected
                    ? 'bg-zinc-800 text-zinc-50 border border-zinc-700'
                    : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="whitespace-nowrap shrink-0">{option.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={isLocked}
          onClick={() => onSelectSource(surface)}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-zinc-800/90 hover:bg-zinc-800 border border-zinc-700/80 text-zinc-100 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{sourceInfo ? 'Cambiar fuente de pantalla' : 'Seleccionar fuente'}</span>
        </button>

        {sourceInfo ? (
          <div className="mt-3 pt-3 border-t border-zinc-800/70 space-y-1">
            <p className="text-xs font-medium text-zinc-200 truncate" title={sourceInfo.label}>
              {sourceInfo.label}
            </p>
            <p className="text-xs font-mono tabular-nums text-zinc-400">
              {sourceInfo.width} × {sourceInfo.height} · {sourceInfo.frameRate} fps
              {sourceInfo.hasSystemAudio ? ' · Audio detectado' : ' · Solo video'}
            </p>
          </div>
        ) : (
          <p className="mt-2.5 text-xs text-zinc-500 leading-relaxed">
            Elige si deseas capturar toda tu pantalla, una ventana de aplicación o una pestaña del navegador.
          </p>
        )}
      </div>

      {/* Section 2: Switch Con audio / Sin audio */}
      <div className="p-5 border-b border-zinc-800/80">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            {audioSettings.enabled ? (
              <Volume2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <VolumeX className="w-4 h-4 text-zinc-500 shrink-0" />
            )}
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-zinc-100">Audio</h2>
              <p className="text-xs text-zinc-400">
                {audioSettings.enabled ? 'Con audio activo' : 'Sin audio (silencio)'}
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={audioSettings.enabled}
            aria-label="Grabar con audio o sin audio"
            disabled={isLocked}
            onClick={handleToggleMasterAudio}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
              audioSettings.enabled
                ? 'bg-emerald-600 border-emerald-500'
                : 'bg-zinc-800 border-zinc-700'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                audioSettings.enabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* Segmented quick label confirming Con audio / Sin audio */}
        <div className="mt-3 grid grid-cols-2 gap-1 p-1 bg-zinc-900/90 border border-zinc-800 rounded-lg">
          <button
            type="button"
            disabled={isLocked}
            onClick={() =>
              onChangeAudioSettings({
                ...audioSettings,
                enabled: true,
                systemAudio: audioSettings.systemAudio || !audioSettings.microphone,
              })
            }
            className={`py-1.5 px-3 rounded-md text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 ${
              audioSettings.enabled
                ? 'bg-zinc-800 text-emerald-400 border border-zinc-700'
                : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
            }`}
          >
            Con audio
          </button>
          <button
            type="button"
            disabled={isLocked}
            onClick={() =>
              onChangeAudioSettings({
                ...audioSettings,
                enabled: false,
              })
            }
            className={`py-1.5 px-3 rounded-md text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 ${
              !audioSettings.enabled
                ? 'bg-zinc-800 text-zinc-100 border border-zinc-700'
                : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
            }`}
          >
            Sin audio
          </button>
        </div>

        {audioSettings.enabled && (
          <div className="mt-4 space-y-3">
            {/* System Audio Checkbox */}
            <label
              className={`flex items-center justify-between gap-3 py-2 px-3 rounded-lg border border-zinc-800 bg-zinc-900/60 ${
                isLocked ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:border-zinc-700'
              }`}
            >
              <span className="flex items-center gap-2.5 text-xs font-medium text-zinc-200">
                <MonitorSpeaker className="w-4 h-4 text-zinc-400 shrink-0" />
                <span>Audio del sistema / pestaña</span>
              </span>
              <input
                type="checkbox"
                disabled={isLocked}
                checked={audioSettings.systemAudio}
                onChange={(e) => {
                  const checked = e.target.checked;
                  onChangeAudioSettings({
                    ...audioSettings,
                    systemAudio: checked,
                    enabled: checked || audioSettings.microphone,
                  });
                }}
                className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 text-emerald-500 focus:ring-emerald-500"
              />
            </label>

            {audioSettings.systemAudio && sourceInfo && !sourceInfo.hasSystemAudio && (
              <p className="text-[11px] text-amber-300/90 leading-relaxed px-1">
                La fuente actual no envía audio del sistema. Activa el micrófono o vuelve a seleccionar la fuente marcando «Compartir audio».
              </p>
            )}

            {/* Microphone Checkbox */}
            <label
              className={`flex items-center justify-between gap-3 py-2 px-3 rounded-lg border border-zinc-800 bg-zinc-900/60 ${
                isLocked ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:border-zinc-700'
              }`}
            >
              <span className="flex items-center gap-2.5 text-xs font-medium text-zinc-200">
                {audioSettings.microphone ? (
                  <Mic className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <MicOff className="w-4 h-4 text-zinc-400 shrink-0" />
                )}
                <span>Micrófono (narración)</span>
              </span>
              <input
                type="checkbox"
                disabled={isLocked}
                checked={audioSettings.microphone}
                onChange={(e) => {
                  const checked = e.target.checked;
                  onChangeAudioSettings({
                    ...audioSettings,
                    microphone: checked,
                    enabled: checked || audioSettings.systemAudio,
                  });
                }}
                className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 text-emerald-500 focus:ring-emerald-500"
              />
            </label>

            {audioSettings.microphone && (
              <div className="space-y-1.5">
                <label
                  htmlFor="mic-device-select"
                  className="block text-xs text-zinc-400"
                >
                  Dispositivo de micrófono
                </label>
                <select
                  id="mic-device-select"
                  disabled={isLocked}
                  value={audioSettings.micDeviceId}
                  onChange={(e) =>
                    onChangeAudioSettings({
                      ...audioSettings,
                      micDeviceId: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-200 focus:border-zinc-600 focus:outline-none disabled:opacity-50"
                >
                  <option value="default">Micrófono predeterminado del sistema</option>
                  {micDevices.map((dev) => (
                    <option key={dev.deviceId} value={dev.deviceId}>
                      {dev.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Real-time Audio Level Meter */}
            <div className="pt-1">
              <div className="flex items-center justify-between text-xs text-zinc-400 mb-1.5">
                <span>Nivel de entrada</span>
                <span className="font-mono tabular-nums text-zinc-300">{audioLevel}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-zinc-900 border border-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-[width] duration-75"
                  style={{ width: `${audioLevel}%` }}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Section 3: Calidad y Tutorial */}
      <div className="p-5 space-y-4">
        <h2 className="text-sm font-semibold text-zinc-100">Ajustes de tutorial</h2>

        <div>
          <span className="block text-xs text-zinc-400 mb-1.5">Resolución objetivo</span>
          <div className="grid grid-cols-3 gap-1 p-1 bg-zinc-900/90 border border-zinc-800 rounded-lg">
            {(
              [
                { id: 'native', label: 'Nativa' },
                { id: '1080p', label: '1080p' },
                { id: '720p', label: '720p' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={isLocked}
                onClick={() => onChangeResolution(item.id)}
                className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 ${
                  resolution === item.id
                    ? 'bg-zinc-800 text-zinc-100 border border-zinc-700'
                    : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="block text-xs text-zinc-400 mb-1.5">Fluidez (FPS)</span>
          <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-900/90 border border-zinc-800 rounded-lg">
            {([30, 60] as const).map((fps) => (
              <button
                key={fps}
                type="button"
                disabled={isLocked}
                onClick={() => onChangeFrameRate(fps)}
                className={`py-1.5 px-2 rounded-md text-xs font-medium font-mono tabular-nums transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 ${
                  frameRate === fps
                    ? 'bg-zinc-800 text-zinc-100 border border-zinc-700'
                    : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                }`}
              >
                {fps} fps
              </button>
            ))}
          </div>
        </div>

        <label
          className={`flex items-center justify-between gap-3 pt-1 ${
            isLocked ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
          }`}
        >
          <span className="text-xs text-zinc-300">Cuenta regresiva (3 s) al grabar</span>
          <input
            type="checkbox"
            disabled={isLocked}
            checked={countdownEnabled}
            onChange={(e) => onToggleCountdown(e.target.checked)}
            className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 text-red-600 focus:ring-red-500"
          />
        </label>
      </div>

      {isInstallable && (
        <div className="mt-auto p-5 border-t border-zinc-800/80">
          <button
            type="button"
            onClick={onInstallApp}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-100 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Instalar app de escritorio</span>
          </button>
        </div>
      )}
    </aside>
  );
}
