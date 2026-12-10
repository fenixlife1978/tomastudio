export type SourceSurface = 'monitor' | 'window' | 'browser';

export type ResolutionPreset = 'native' | '1080p' | '720p';

export type FrameRatePreset = 30 | 60;

export type RecordingStatus =
  | 'idle'
  | 'selecting'
  | 'ready'
  | 'countdown'
  | 'recording'
  | 'paused'
  | 'stopped';

export interface AudioSettings {
  enabled: boolean;
  systemAudio: boolean;
  microphone: boolean;
  micDeviceId: string;
}

export interface CaptureSourceInfo {
  label: string;
  surface: SourceSurface | 'unknown';
  width: number;
  height: number;
  frameRate: number;
  hasSystemAudio: boolean;
}

export interface RecordedClip {
  id: string;
  title: string;
  url: string;
  blob: Blob;
  mimeType: string;
  extension: string;
  durationMs: number;
  sizeBytes: number;
  width: number;
  height: number;
  hasAudio: boolean;
  sourceLabel: string;
  createdAt: number;
}
