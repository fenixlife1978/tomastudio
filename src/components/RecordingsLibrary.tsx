import { Download, Film, Play, Trash2, FileUp, FileDown } from 'lucide-react';
import { useRef, useState } from 'react';
import { RecordedClip } from '../types/recorder';
import { formatDuration, formatFileSize } from '../utils/media';

const MAX_TRANSFER_BYTES = 512 * 1024 * 1024;

function exportLegacyClip(clip: RecordedClip) {
  if (clip.blob.size > MAX_TRANSFER_BYTES) { window.alert('Esta grabación supera el límite de exportación de 512 MB. Descárgala manualmente.'); return; }
  try {
    const metadata = { title: clip.title, mimeType: clip.mimeType, extension: clip.extension, durationMs: clip.durationMs, width: clip.width, height: clip.height, hasAudio: clip.hasAudio, sourceLabel: clip.sourceLabel, createdAt: clip.createdAt };
    const metadataBytes = new TextEncoder().encode(JSON.stringify({ format: 'tomastudio-clip-v2', metadata }));
    const header = new Uint8Array(4); new DataView(header.buffer).setUint32(0, metadataBytes.length);
    const url = URL.createObjectURL(new Blob([header, metadataBytes, clip.blob], { type: 'application/octet-stream' }));
    const link = document.createElement('a'); link.href = url; link.download = 'TomaStudio_' + clip.id + '.toma-clip'; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch { window.alert('No se pudo exportar la grabación.'); }
}

function ImportLegacyClip() {
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState(''); const inputRef = useRef<HTMLInputElement>(null);
  const importFile = async (file?: File) => {
    if (!file) return; setBusy(true); setMessage('');
    try {
      if (!window.tomaDesktop) throw new Error('La importación está disponible en la aplicación de escritorio.');
      let metadata: Record<string, unknown>; let bytes: Uint8Array;
      if (file.name.toLowerCase().endsWith('.toma-clip')) {
        if (file.size < 5 || file.size > MAX_TRANSFER_BYTES + 65536) throw new Error('El archivo supera el límite de importación de 512 MB o está incompleto.');
        const headerBytes = await file.slice(0, 4).arrayBuffer();
        const metadataLength = new DataView(headerBytes).getUint32(0);
        if (metadataLength < 2 || metadataLength > 65536 || 4 + metadataLength >= file.size) throw new Error('La cabecera del archivo de grabación no es válida.');
        const payload = JSON.parse(await file.slice(4, 4 + metadataLength).text());
        if (payload?.format !== 'tomastudio-clip-v2' || !payload.metadata || typeof payload.metadata !== 'object') throw new Error('El archivo no es una exportación válida de TomaStudio.');
        const video = file.slice(4 + metadataLength);
        if (!video.size || video.size > MAX_TRANSFER_BYTES) throw new Error('El video está vacío o supera 512 MB.');
        metadata = payload.metadata; bytes = new Uint8Array(await video.arrayBuffer());
      } else {
        if (file.size > MAX_TRANSFER_BYTES * 1.4) throw new Error('El archivo supera el límite de importación de 512 MB.');
        const payload = JSON.parse(await file.text());
        if (payload?.format !== 'tomastudio-clip-v1' || typeof payload.dataBase64 !== 'string' || !payload.metadata) throw new Error('El archivo no es una exportación válida de TomaStudio.');
        const binary = atob(payload.dataBase64); if (!binary.length || binary.length > MAX_TRANSFER_BYTES) throw new Error('El video está vacío o supera 512 MB.');
        bytes = new Uint8Array(binary.length); for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        metadata = payload.metadata;
      }
      await window.tomaDesktop.importRecording(metadata, bytes); setMessage('Grabación importada correctamente.'); window.dispatchEvent(new Event('toma:recordings-imported'));
    } catch (error) { setMessage(error instanceof Error ? error.message : 'No se pudo importar el archivo.'); }
    finally { setBusy(false); if (inputRef.current) inputRef.current.value = ''; }
  };
  return <div className='flex flex-col items-end gap-1'><input ref={inputRef} type='file' accept='.toma-clip,.json,application/json' className='hidden' onChange={(event) => void importFile(event.target.files?.[0])} /><button type='button' disabled={busy} onClick={() => inputRef.current?.click()} className='inline-flex items-center gap-1.5 rounded-lg border border-violet-700/60 bg-violet-950/40 px-3 py-1.5 text-xs font-medium text-violet-200 hover:bg-violet-900/50 disabled:opacity-50'><FileUp className='h-3.5 w-3.5' />{busy ? 'Importando…' : 'Importar archivo antiguo'}</button>{message && <p role='status' className='max-w-xs text-right text-[11px] text-zinc-400'>{message}</p>}</div>;
}

interface RecordingsLibraryProps {
  clips: RecordedClip[];
  activeClipId: string | null;
  onSelectClip: (id: string) => void;
  onDownloadClip: (clip: RecordedClip) => void;
  onDeleteClip: (id: string) => void;
  pendingSaveIds: string[];
  onRetrySaveClip: (id: string) => void;
  onStartNewRecording: () => void;
}

export function RecordingsLibrary({
  clips,
  activeClipId,
  onSelectClip,
  onDownloadClip,
  onDeleteClip,
  pendingSaveIds,
  onRetrySaveClip,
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
        <ImportLegacyClip />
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
        <div className="flex items-center gap-3"><ImportLegacyClip />
        <span className="text-xs font-mono tabular-nums text-zinc-400">
          {clips.length} {clips.length === 1 ? 'video' : 'videos'}
        </span></div>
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
                  onClick={() => exportLegacyClip(clip)}
                  title="Exportar para importar en TomaStudio de escritorio"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                >
                  <FileDown className="h-3.5 w-3.5" /> Exportar
                </button>
                {pendingSaveIds.includes(clip.id) && (
                  <button
                    type="button"
                    onClick={() => onRetrySaveClip(clip.id)}
                    className="rounded-lg border border-amber-700/70 bg-amber-950/40 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-900/50"
                  >
                    Reintentar guardado
                  </button>
                )}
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
