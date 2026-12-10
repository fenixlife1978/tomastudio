import { useEffect, useState } from 'react';
import { QuickGuideView } from './components/QuickGuideView';
import { RecordingsLibrary } from './components/RecordingsLibrary';
import { SourceAudioPanel } from './components/SourceAudioPanel';
import { StudioStage } from './components/StudioStage';
import { TopBar, WorkspaceView } from './components/TopBar';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useScreenRecorder } from './hooks/useScreenRecorder';

export default function App() {
  const [activeView, setActiveView] = useState<WorkspaceView>('studio');
  const recorder = useScreenRecorder();
  const pwa = usePWAInstall();

  // Keyboard shortcuts: Alt+R (record/stop), Alt+P (pause/resume)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';
      if (isInput) return;

      if (e.altKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        if (recorder.status === 'recording' || recorder.status === 'paused' || recorder.status === 'countdown') {
          recorder.stopRecording();
        } else if (recorder.status !== 'selecting') {
          void recorder.startRecording();
        }
      } else if (e.altKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        if (recorder.status === 'recording') {
          recorder.pauseRecording();
        } else if (recorder.status === 'paused') {
          recorder.resumeRecording();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [recorder]);

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 flex flex-col">
      <TopBar
        activeView={activeView}
        onSelectView={setActiveView}
        clipsCount={recorder.clips.length}
        status={recorder.status}
        hasSource={Boolean(recorder.previewStream)}
        onSelectSource={() => {
          setActiveView('studio');
          void recorder.selectSource();
        }}
        onStopRecording={recorder.stopRecording}
      />

      {activeView === 'studio' && (
        <main className="flex-1 flex flex-col lg:flex-row min-h-0">
          <SourceAudioPanel
            status={recorder.status}
            surface={recorder.surface}
            onChangeSurface={recorder.setSurface}
            resolution={recorder.resolution}
            onChangeResolution={recorder.setResolution}
            frameRate={recorder.frameRate}
            onChangeFrameRate={recorder.setFrameRate}
            countdownEnabled={recorder.countdownEnabled}
            onToggleCountdown={recorder.setCountdownEnabled}
            audioSettings={recorder.audioSettings}
            onChangeAudioSettings={recorder.setAudioSettings}
            micDevices={recorder.micDevices}
            audioLevel={recorder.audioLevel}
            sourceInfo={recorder.sourceInfo}
            onSelectSource={(surf) => void recorder.selectSource(surf)}
            onDisconnectSource={recorder.disconnectSource}
            isInstallable={pwa.isInstallable && !pwa.isInstalled}
            onInstallApp={() => void pwa.install()}
          />

          <div className="flex-1 min-w-0 flex flex-col">
            <StudioStage
              status={recorder.status}
              previewStream={recorder.previewStream}
              sourceInfo={recorder.sourceInfo}
              audioSettings={recorder.audioSettings}
              elapsedMs={recorder.elapsedMs}
              countdownValue={recorder.countdownValue}
              activeClip={recorder.activeClip}
              errorMessage={recorder.errorMessage}
              displayCaptureBlockedInFrame={recorder.displayCaptureBlockedInFrame}
              onDismissError={() => recorder.setErrorMessage(null)}
              onSelectSource={(surf) => void recorder.selectSource(surf)}
              onStartRecording={() => void recorder.startRecording()}
              onCancelCountdown={recorder.cancelCountdown}
              onPauseRecording={recorder.pauseRecording}
              onResumeRecording={recorder.resumeRecording}
              onStopRecording={recorder.stopRecording}
              onDownloadClip={recorder.downloadClip}
              onRenameClip={recorder.renameClip}
              onReturnToLive={recorder.returnToLiveView}
            />

            {/* Compact recent takes strip right below the stage when clips exist */}
            {recorder.clips.length > 0 && (
              <section className="px-6 lg:px-8 pb-8">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-xs font-semibold text-zinc-300">
                    Tomas recientes ({recorder.clips.length})
                  </h2>
                  {recorder.clips.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setActiveView('recordings')}
                      className="text-xs text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
                    >
                      Ver todas
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                  {recorder.clips.slice(0, 3).map((clip) => {
                    const isSelected = clip.id === recorder.activeClip?.id;
                    return (
                      <div
                        key={clip.id}
                        className={`rounded-lg border px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                          isSelected
                            ? 'border-zinc-600 bg-zinc-900'
                            : 'border-zinc-800/80 bg-[#111114] hover:border-zinc-700'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => recorder.setActiveClipId(clip.id)}
                          className="min-w-0 text-left cursor-pointer"
                        >
                          <p className="text-xs font-medium text-zinc-100 truncate">
                            {clip.title}
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-zinc-400 mt-0.5">
                            {Math.round(clip.durationMs / 1000)}s ·{' '}
                            {clip.hasAudio ? 'Con audio' : 'Sin audio'}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => recorder.downloadClip(clip)}
                          className="px-2.5 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Descargar
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        </main>
      )}

      {activeView === 'recordings' && (
        <RecordingsLibrary
          clips={recorder.clips}
          activeClipId={recorder.activeClip?.id ?? null}
          onSelectClip={(id) => {
            recorder.setActiveClipId(id);
            setActiveView('studio');
          }}
          onDownloadClip={recorder.downloadClip}
          onDeleteClip={recorder.deleteClip}
          onStartNewRecording={() => setActiveView('studio')}
        />
      )}

      {activeView === 'guide' && (
        <QuickGuideView onBackToStudio={() => setActiveView('studio')} />
      )}
    </div>
  );
}
