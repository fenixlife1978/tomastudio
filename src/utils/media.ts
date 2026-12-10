import { FrameRatePreset, ResolutionPreset, SourceSurface } from '../types/recorder';

export interface MimeOption {
  mimeType: string;
  extension: string;
}

export function getSupportedMimeType(withAudio: boolean): MimeOption {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: 'video/webm', extension: 'webm' };
  }

  const audioCandidates: MimeOption[] = [
    { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm' },
    { mimeType: 'video/webm;codecs=h264,opus', extension: 'webm' },
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4' },
    { mimeType: 'video/webm', extension: 'webm' },
    { mimeType: 'video/mp4', extension: 'mp4' },
  ];

  const silentCandidates: MimeOption[] = [
    { mimeType: 'video/webm;codecs=vp9', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8', extension: 'webm' },
    { mimeType: 'video/webm;codecs=h264', extension: 'webm' },
    { mimeType: 'video/mp4;codecs=avc1.42E01E', extension: 'mp4' },
    { mimeType: 'video/webm', extension: 'webm' },
    { mimeType: 'video/mp4', extension: 'mp4' },
  ];

  const candidates = withAudio ? audioCandidates : silentCandidates;
  for (const option of candidates) {
    if (MediaRecorder.isTypeSupported(option.mimeType)) {
      return option;
    }
  }

  return { mimeType: '', extension: 'webm' };
}

export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  if (hours > 0) {
    const hh = String(hours).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

export function buildDisplayMediaOptions(
  surface: SourceSurface,
  resolution: ResolutionPreset,
  frameRate: FrameRatePreset,
  wantSystemAudio: boolean
): DisplayMediaStreamOptions {
  const videoConstraints: MediaTrackConstraints & {
    displaySurface?: string;
    cursor?: string;
  } = {
    displaySurface: surface,
    frameRate: { ideal: frameRate, max: 60 },
    cursor: 'always',
  };

  if (resolution === '1080p') {
    videoConstraints.width = { ideal: 1920, max: 1920 };
    videoConstraints.height = { ideal: 1080, max: 1080 };
  } else if (resolution === '720p') {
    videoConstraints.width = { ideal: 1280, max: 1280 };
    videoConstraints.height = { ideal: 720, max: 720 };
  }

  return {
    video: videoConstraints,
    audio: wantSystemAudio
      ? {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        }
      : false,
  };
}

export function sanitizeFilename(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9áéíóúñ_-]+/gi, '-')
      .replace(/^-+|-+$/g, '') || 'grabacion-pantalla'
  );
}

export interface MixedAudioResult {
  stream: MediaStream;
  hasAudio: boolean;
  analyser: AnalyserNode | null;
  cleanup: () => void;
}

export function composeRecordingStream(
  screenStream: MediaStream,
  micStream: MediaStream | null,
  includeSystemAudio: boolean,
  includeMicAudio: boolean
): MixedAudioResult {
  const videoTracks = screenStream.getVideoTracks();
  const systemAudioTracks = includeSystemAudio ? screenStream.getAudioTracks() : [];
  const micAudioTracks = includeMicAudio && micStream ? micStream.getAudioTracks() : [];

  const totalAudioSources =
    (systemAudioTracks.length > 0 ? 1 : 0) + (micAudioTracks.length > 0 ? 1 : 0);

  if (totalAudioSources === 0) {
    return {
      stream: new MediaStream(videoTracks),
      hasAudio: false,
      analyser: null,
      cleanup: () => {},
    };
  }

  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const audioContext = new AudioCtx();
    const destination = audioContext.createMediaStreamDestination();
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.75;

    const sources: MediaStreamAudioSourceNode[] = [];

    if (systemAudioTracks.length > 0) {
      const sysStream = new MediaStream(systemAudioTracks);
      const sysSource = audioContext.createMediaStreamSource(sysStream);
      sysSource.connect(destination);
      sysSource.connect(analyser);
      sources.push(sysSource);
    }

    if (micAudioTracks.length > 0) {
      const mStream = new MediaStream(micAudioTracks);
      const micSource = audioContext.createMediaStreamSource(mStream);
      micSource.connect(destination);
      micSource.connect(analyser);
      sources.push(micSource);
    }

    if (audioContext.state === 'suspended') {
      void audioContext.resume();
    }

    const composedStream = new MediaStream([
      ...videoTracks,
      ...destination.stream.getAudioTracks(),
    ]);

    return {
      stream: composedStream,
      hasAudio: true,
      analyser,
      cleanup: () => {
        sources.forEach((s) => {
          try {
            s.disconnect();
          } catch {
            // ignore cleanup error
          }
        });
        try {
          void audioContext.close();
        } catch {
          // ignore cleanup error
        }
      },
    };
  } catch {
    // Fallback if AudioContext fails: attach first available audio track directly
    const fallbackAudio = systemAudioTracks[0] ?? micAudioTracks[0];
    const tracks = fallbackAudio ? [...videoTracks, fallbackAudio] : videoTracks;
    return {
      stream: new MediaStream(tracks),
      hasAudio: Boolean(fallbackAudio),
      analyser: null,
      cleanup: () => {},
    };
  }
}
