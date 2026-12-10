import { Maximize2, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { ChangeEvent, useEffect, useRef, useState } from 'react';
import { RecordedClip } from '../types/recorder';
import { formatDuration } from '../utils/media';

interface VideoPreviewPlayerProps {
  clip: RecordedClip;
}

export function VideoPreviewPlayer({ clip }: VideoPreviewPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [durationSec, setDurationSec] = useState(clip.durationMs / 1000);
  const [playbackRate, setPlaybackRate] = useState<number>(1);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTimeSec(0);
    setDurationSec(clip.durationMs / 1000);
    setPlaybackRate(1);
    if (videoRef.current) {
      videoRef.current.playbackRate = 1;
      videoRef.current.currentTime = 0;
    }
  }, [clip.id, clip.durationMs]);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play();
    } else {
      video.pause();
    }
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setIsMuted(video.muted);
  };

  const handleSeek = (e: ChangeEvent<HTMLInputElement>) => {
    const video = videoRef.current;
    if (!video) return;
    const target = Number(e.target.value);
    video.currentTime = target;
    setCurrentTimeSec(target);
  };

  const cyclePlaybackRate = () => {
    const rates = [1, 1.25, 1.5, 2];
    const next = rates[(rates.indexOf(playbackRate) + 1) % rates.length];
    setPlaybackRate(next);
    if (videoRef.current) {
      videoRef.current.playbackRate = next;
    }
  };

  const handleFullscreen = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.requestFullscreen) {
      void video.requestFullscreen();
    }
  };

  const safeDuration = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 1;

  return (
    <div className="relative w-full h-full flex flex-col bg-black">
      <div className="relative flex-1 min-h-0 flex items-center justify-center">
        <video
          ref={videoRef}
          src={clip.url}
          playsInline
          onClick={togglePlay}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => setIsPlaying(false)}
          onTimeUpdate={() => {
            if (videoRef.current) {
              setCurrentTimeSec(videoRef.current.currentTime);
            }
          }}
          onLoadedMetadata={() => {
            const v = videoRef.current;
            if (!v) return;
            if (Number.isFinite(v.duration) && v.duration > 0) {
              setDurationSec(v.duration);
            } else if (v.duration === Infinity) {
              v.currentTime = 1e101;
              v.ontimeupdate = () => {
                v.ontimeupdate = null;
                v.currentTime = 0;
                if (Number.isFinite(v.duration) && v.duration > 0) {
                  setDurationSec(v.duration);
                }
              };
            }
          }}
          onDurationChange={() => {
            const v = videoRef.current;
            if (v && Number.isFinite(v.duration) && v.duration > 0) {
              setDurationSec(v.duration);
            }
          }}
          className="w-full h-full object-contain cursor-pointer"
        />

        {!isPlaying && (
          <button
            type="button"
            onClick={togglePlay}
            aria-label="Reproducir vista previa"
            className="absolute inset-0 m-auto w-16 h-16 rounded-full bg-zinc-950/80 hover:bg-red-600 border border-zinc-700/80 flex items-center justify-center text-white transition-colors cursor-pointer"
          >
            <Play className="w-7 h-7 fill-current ml-0.5" />
          </button>
        )}
      </div>

      {/* Custom crisp studio playback bar */}
      <div className="px-4 py-2.5 bg-zinc-950/95 border-t border-zinc-800/80 flex items-center gap-3">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? 'Pausar video' : 'Reproducir video'}
          className="p-1.5 rounded-md text-zinc-200 hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
        >
          {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
        </button>

        <span className="text-xs font-mono tabular-nums text-zinc-300 shrink-0">
          {formatDuration(currentTimeSec * 1000)}
        </span>

        <input
          type="range"
          min={0}
          max={safeDuration}
          step={0.1}
          value={Math.min(currentTimeSec, safeDuration)}
          onChange={handleSeek}
          aria-label="Línea de tiempo del video"
          className="flex-1 h-1.5 accent-red-500 cursor-pointer bg-zinc-800 rounded-lg"
        />

        <span className="text-xs font-mono tabular-nums text-zinc-400 shrink-0">
          {formatDuration(safeDuration * 1000)}
        </span>

        <button
          type="button"
          onClick={cyclePlaybackRate}
          title="Velocidad de reproducción"
          className="px-2 py-1 rounded text-xs font-mono tabular-nums text-zinc-300 hover:bg-zinc-800 border border-zinc-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {playbackRate}×
        </button>

        <button
          type="button"
          onClick={toggleMute}
          aria-label={isMuted ? 'Activar sonido' : 'Silenciar vista previa'}
          className="p-1.5 rounded-md text-zinc-300 hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
        >
          {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={handleFullscreen}
          aria-label="Pantalla completa"
          className="p-1.5 rounded-md text-zinc-300 hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
