import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioSettings,
  CaptureSourceInfo,
  FrameRatePreset,
  RecordedClip,
  RecordingStatus,
  ResolutionPreset,
  SourceSurface,
} from '../types/recorder';
import {
  buildDisplayMediaOptions,
  composeRecordingStream,
  getSupportedMimeType,
  sanitizeFilename,
} from '../utils/media';
import {
  deleteClipFromDb,
  loadClipsFromDb,
  saveClipToDb,
  updateClipTitleInDb,
} from '../utils/recordingsDb';
import { patchWebmDuration } from '../utils/webmFix';

export interface MicDevice {
  deviceId: string;
  label: string;
}

function checkDisplayCapturePolicyBlocked(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const inIframe = window.self !== window.top;
  if (!inIframe) return false;

  const doc = document as unknown as {
    permissionsPolicy?: { allowsFeature?: (name: string) => boolean };
    featurePolicy?: { allowsFeature?: (name: string) => boolean };
  };

  if (doc.permissionsPolicy?.allowsFeature) {
    return !doc.permissionsPolicy.allowsFeature('display-capture');
  }
  if (doc.featurePolicy?.allowsFeature) {
    return !doc.featurePolicy.allowsFeature('display-capture');
  }
  return false;
}

export function useScreenRecorder() {
  const [status, setStatus] = useState<RecordingStatus>('idle');
  const [surface, setSurface] = useState<SourceSurface>('monitor');
  const [resolution, setResolution] = useState<ResolutionPreset>('1080p');
  const [frameRate, setFrameRate] = useState<FrameRatePreset>(60);
  const [countdownEnabled, setCountdownEnabled] = useState<boolean>(true);
  const [countdownValue, setCountdownValue] = useState<number>(0);

  const [audioSettings, setAudioSettings] = useState<AudioSettings>({
    enabled: true,
    systemAudio: true,
    microphone: false,
    micDeviceId: 'default',
  });

  const [micDevices, setMicDevices] = useState<MicDevice[]>([]);
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [sourceInfo, setSourceInfo] = useState<CaptureSourceInfo | null>(null);
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);

  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [clips, setClips] = useState<RecordedClip[]>([]);
  const [pendingSaveIds, setPendingSaveIds] = useState<string[]>([]);
  const pendingSaveIdsRef = useRef<string[]>(pendingSaveIds);
  pendingSaveIdsRef.current = pendingSaveIds;
  const [activeClipId, setActiveClipId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [displayCaptureBlockedInFrame, setDisplayCaptureBlockedInFrame] = useState<boolean>(() =>
    checkDisplayCapturePolicyBlocked()
  );

  const screenStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);
  const audioCleanupRef = useRef<(() => void) | null>(null);
  const meterCleanupRef = useRef<(() => void) | null>(null);

  const statusRef = useRef<RecordingStatus>(status);
  statusRef.current = status;

  const timerIntervalRef = useRef<number | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const accumulatedMsRef = useRef<number>(0);
  const segmentStartRef = useRef<number>(0);
  const takeCounterRef = useRef<number>(1);
  const clipsRef = useRef<RecordedClip[]>(clips);
  clipsRef.current = clips;

  // Load persisted recordings on startup and after a desktop import.
  useEffect(() => {
    let active = true;
    const loadSaved = () => {
      void loadClipsFromDb().then((saved) => {
        if (!active) { saved.forEach((clip) => URL.revokeObjectURL(clip.url)); return; }
        takeCounterRef.current = saved.length + 1;
        setClips((previous) => {
          const savedIds = new Set(saved.map((clip) => clip.id));
          const pendingInMemory = previous.filter(
            (clip) => pendingSaveIdsRef.current.includes(clip.id) && !savedIds.has(clip.id)
          );
          const retainedIds = new Set([...saved, ...pendingInMemory].map((clip) => clip.id));
          previous.forEach((clip) => {
            if (!retainedIds.has(clip.id)) URL.revokeObjectURL(clip.url);
          });
          return [...saved, ...pendingInMemory];
        });
      }).catch(() => {
        if (active) setErrorMessage('No se pudieron cargar las grabaciones locales. Revisa la carpeta de videos de TomaStudio.');
      });
    };
    loadSaved();
    window.addEventListener('toma:recordings-imported', loadSaved);
    return () => {
      active = false;
      window.removeEventListener('toma:recordings-imported', loadSaved);
    };
  }, []);

  const refreshMicDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const inputs = devices
        .filter((d) => d.kind === 'audioinput')
        .map((d, index) => ({
          deviceId: d.deviceId,
          label: d.label || `Micrófono ${index + 1}`,
        }));
      setMicDevices(inputs);
    } catch {
      // Ignore enumerateDevices errors when permissions aren't granted yet
    }
  }, []);

  useEffect(() => {
    void refreshMicDevices();
    const md = navigator.mediaDevices;
    if (!md?.addEventListener) return;
    const handleDeviceChange = () => {
      void refreshMicDevices();
    };
    md.addEventListener('devicechange', handleDeviceChange);
    return () => {
      md.removeEventListener('devicechange', handleDeviceChange);
    };
  }, [refreshMicDevices]);

  const stopMeter = useCallback(() => {
    if (meterCleanupRef.current) {
      meterCleanupRef.current();
      meterCleanupRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  const startMeterFromAnalyser = useCallback(
    (analyser: AnalyserNode) => {
      stopMeter();
      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      let rafId = 0;
      let active = true;

      const tick = () => {
        if (!active) return;
        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        const normalized = Math.min(100, Math.round((avg / 140) * 100));
        setAudioLevel(normalized);
        rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);

      meterCleanupRef.current = () => {
        active = false;
        window.cancelAnimationFrame(rafId);
      };
    },
    [stopMeter]
  );

  const stopMicStream = useCallback(() => {
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
  }, []);

  const acquireMicStream = useCallback(
    async (deviceId: string): Promise<MediaStream | null> => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorMessage('Tu navegador no admite captura de micrófono.');
        return null;
      }
      stopMicStream();
      try {
        const audioConstraint: MediaTrackConstraints =
          deviceId && deviceId !== 'default'
            ? {
                deviceId: { exact: deviceId },
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              }
            : {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              };
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraint,
          video: false,
        });
        micStreamRef.current = stream;
        void refreshMicDevices();
        return stream;
      } catch (err) {
        const name = err instanceof DOMException ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setErrorMessage(
            'Permiso de micrófono denegado. Puedes grabar sin micrófono o habilitar el permiso en tu navegador.'
          );
        } else {
          setErrorMessage('No se pudo conectar al micrófono seleccionado.');
        }
        return null;
      }
    },
    [refreshMicDevices, stopMicStream]
  );

  // Live audio level meter when mic or screen audio is active outside active recording
  useEffect(() => {
    if (status === 'recording' || status === 'paused') return;

    if (!audioSettings.enabled) {
      stopMeter();
      stopMicStream();
      return;
    }

    let cancelled = false;
    let localCleanup: (() => void) | null = null;

    const setupPreviewMeter = async () => {
      const tracks: MediaStreamTrack[] = [];

      if (audioSettings.systemAudio && screenStreamRef.current) {
        tracks.push(...screenStreamRef.current.getAudioTracks());
      }

      if (audioSettings.microphone) {
        if (!micStreamRef.current) {
          const mic = await acquireMicStream(audioSettings.micDeviceId);
          if (cancelled) return;
          if (mic) tracks.push(...mic.getAudioTracks());
        } else {
          tracks.push(...micStreamRef.current.getAudioTracks());
        }
      } else {
        stopMicStream();
      }

      if (cancelled || tracks.length === 0) {
        stopMeter();
        return;
      }

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.75;
        const src = ctx.createMediaStreamSource(new MediaStream(tracks));
        src.connect(analyser);
        startMeterFromAnalyser(analyser);

        localCleanup = () => {
          stopMeter();
          try {
            src.disconnect();
            void ctx.close();
          } catch {
            // ignore
          }
        };
      } catch {
        stopMeter();
      }
    };

    void setupPreviewMeter();

    return () => {
      cancelled = true;
      if (localCleanup) localCleanup();
    };
  }, [
    audioSettings.enabled,
    audioSettings.systemAudio,
    audioSettings.microphone,
    audioSettings.micDeviceId,
    previewStream,
    status,
    acquireMicStream,
    startMeterFromAnalyser,
    stopMeter,
    stopMicStream,
  ]);

  const stopTimer = useCallback(() => {
    if (timerIntervalRef.current !== null) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
  }, []);

  const clearCountdown = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setCountdownValue(0);
  }, []);

  const releaseScreenStream = useCallback(() => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      screenStreamRef.current = null;
    }
    setPreviewStream(null);
    setSourceInfo(null);
  }, []);

  const stopRecordingInternal = useCallback(() => {
    stopTimer();
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      if (recorder.state === 'recording') {
        accumulatedMsRef.current += Date.now() - segmentStartRef.current;
      }
      recorder.stop();
    }
  }, [stopTimer]);

  const selectSource = useCallback(
    async (overrideSurface?: SourceSurface): Promise<MediaStream | null> => {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        setErrorMessage(
          'Este entorno no admite la captura de pantalla de escritorio.'
        );
        return null;
      }

      const targetSurface = overrideSurface ?? surface;
      if (overrideSurface) {
        setSurface(overrideSurface);
      }

      setErrorMessage(null);
      setStatus('selecting');

      try {
        const wantSysAudio = audioSettings.enabled && audioSettings.systemAudio;
        const options = buildDisplayMediaOptions(
          targetSurface,
          resolution,
          frameRate,
          wantSysAudio
        );
        if (window.tomaDesktop) await window.tomaDesktop.setCaptureSurface(targetSurface === 'window' ? 'window' : 'monitor');
        const stream = await navigator.mediaDevices.getDisplayMedia(options);

        setDisplayCaptureBlockedInFrame(false);
        releaseScreenStream();

        const videoTrack = stream.getVideoTracks()[0];
        if (!videoTrack) {
          stream.getTracks().forEach((t) => t.stop());
          setStatus('idle');
          setErrorMessage('No se detectó señal de video en la fuente seleccionada.');
          return null;
        }

        const settings = videoTrack.getSettings() as MediaTrackSettings & {
          displaySurface?: string;
        };
        const detectedSurface: CaptureSourceInfo['surface'] =
          settings.displaySurface === 'monitor' ||
          settings.displaySurface === 'window' ||
          settings.displaySurface === 'browser'
            ? settings.displaySurface
            : targetSurface;

        const labelMap: Record<CaptureSourceInfo['surface'], string> = {
          monitor: 'Pantalla completa',
          window: 'Ventana de aplicación',
          browser: 'Pestaña del navegador',
          unknown: 'Fuente de pantalla',
        };

        setSourceInfo({
          label: videoTrack.label || labelMap[detectedSurface],
          surface: detectedSurface,
          width: settings.width || 1920,
          height: settings.height || 1080,
          frameRate: Math.round(settings.frameRate || frameRate),
          hasSystemAudio: stream.getAudioTracks().length > 0,
        });

        videoTrack.onended = () => {
          const current = statusRef.current;
          if (current === 'recording' || current === 'paused') {
            stopRecordingInternal();
          } else {
            clearCountdown();
            releaseScreenStream();
            setStatus('idle');
          }
        };

        screenStreamRef.current = stream;
        setPreviewStream(stream);
        setActiveClipId(null);
        setStatus('ready');
        return stream;
      } catch (err) {
        const name = err instanceof DOMException ? err.name : '';
        const msg = err instanceof Error ? err.message.toLowerCase() : '';
        const policyBlocked =
          msg.includes('permissions policy') ||
          msg.includes('disallowed') ||
          checkDisplayCapturePolicyBlocked();

        if (policyBlocked) {
          setDisplayCaptureBlockedInFrame(true);
          setErrorMessage(
            'El marco de vista previa bloquea la captura de pantalla. Haz clic en «Abrir en ventana independiente» para grabar pantallas reales de tu PC.'
          );
        } else if (name === 'NotAllowedError') {
          setErrorMessage(
            'Selección cancelada o permiso denegado. Elige una pantalla, ventana o pestaña para continuar.'
          );
        } else if (name === 'NotFoundError') {
          setErrorMessage('No se encontró ninguna fuente de pantalla disponible.');
        } else {
          setErrorMessage('No fue posible iniciar la captura de pantalla.');
        }
        setStatus(screenStreamRef.current ? 'ready' : 'idle');
        return null;
      }
    },
    [
      audioSettings.enabled,
      audioSettings.systemAudio,
      clearCountdown,
      frameRate,
      releaseScreenStream,
      resolution,
      stopRecordingInternal,
      surface,
    ]
  );

  const beginMediaRecorder = useCallback(
    async (stream: MediaStream) => {
      setErrorMessage(null);
      setActiveClipId(null);

      let micStream: MediaStream | null = null;
      if (audioSettings.enabled && audioSettings.microphone) {
        micStream =
          micStreamRef.current ?? (await acquireMicStream(audioSettings.micDeviceId));
      }

      const wantSysAudio = audioSettings.enabled && audioSettings.systemAudio;
      const wantMicAudio = audioSettings.enabled && audioSettings.microphone && Boolean(micStream);

      const composed = composeRecordingStream(
        stream,
        micStream,
        wantSysAudio,
        wantMicAudio
      );
      audioCleanupRef.current = composed.cleanup;

      if (composed.analyser) {
        startMeterFromAnalyser(composed.analyser);
      } else {
        stopMeter();
      }

      const { mimeType, extension } = getSupportedMimeType(composed.hasAudio);
      recordedChunksRef.current = [];

      let recorder: MediaRecorder;
      try {
        recorder = mimeType
          ? new MediaRecorder(composed.stream, {
              mimeType,
              videoBitsPerSecond: resolution === '720p' ? 4_000_000 : 8_000_000,
            })
          : new MediaRecorder(composed.stream);
      } catch {
        recorder = new MediaRecorder(composed.stream);
      }

      const videoTrack = stream.getVideoTracks()[0];
      const settings = videoTrack?.getSettings();
      const clipWidth = settings?.width || sourceInfo?.width || 1920;
      const clipHeight = settings?.height || sourceInfo?.height || 1080;
      const clipSourceLabel = sourceInfo?.label || 'Pantalla';

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        stopTimer();
        stopMeter();
        if (audioCleanupRef.current) {
          audioCleanupRef.current();
          audioCleanupRef.current = null;
        }

        const recordedDurationMs = Math.max(1000, accumulatedMsRef.current);
        const finalMime = recorder.mimeType || mimeType || 'video/webm';
        const finalExt = finalMime.includes('mp4') ? 'mp4' : extension || 'webm';
        const rawBlob = new Blob(recordedChunksRef.current, { type: finalMime });
        recordedChunksRef.current = [];

        accumulatedMsRef.current = 0;
        setElapsedMs(0);

        const trackStillLive =
          screenStreamRef.current?.getVideoTracks()[0]?.readyState === 'live';
        if (!trackStillLive) {
          releaseScreenStream();
        }

        if (rawBlob.size > 0) {
          void patchWebmDuration(rawBlob, recordedDurationMs).then((fixedBlob) => {
            const url = URL.createObjectURL(fixedBlob);
            const now = new Date();
            const hh = String(now.getHours()).padStart(2, '0');
            const mm = String(now.getMinutes()).padStart(2, '0');
            const takeNum = String(takeCounterRef.current++).padStart(2, '0');
            const newClip: RecordedClip = {
              id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              title: `Tutorial Toma ${takeNum} · ${hh}:${mm}`,
              url,
              blob: fixedBlob,
              mimeType: finalMime,
              extension: finalExt,
              durationMs: recordedDurationMs,
              sizeBytes: fixedBlob.size,
              width: clipWidth,
              height: clipHeight,
              hasAudio: composed.hasAudio,
              sourceLabel: clipSourceLabel,
              createdAt: Date.now(),
            };

            setClips((prev) => [newClip, ...prev]);
            setActiveClipId(newClip.id);
            setStatus('stopped');
            void saveClipToDb(newClip).then(() => {
              setPendingSaveIds((ids) => ids.filter((id) => id !== newClip.id));
              setErrorMessage(null);
            }).catch(() => {
              setPendingSaveIds((ids) => ids.includes(newClip.id) ? ids : [...ids, newClip.id]);
              setErrorMessage('La grabación sigue disponible en esta sesión, pero falta guardarla en el almacenamiento local. Puedes reintentar desde la biblioteca o descargar una copia.');
            });
          });
        } else {
          setStatus('stopped');
        }
      };

      recorder.onerror = () => {
        setErrorMessage('Ocurrió un error durante la grabación de video.');
        stopRecordingInternal();
      };

      mediaRecorderRef.current = recorder;
      accumulatedMsRef.current = 0;
      segmentStartRef.current = Date.now();
      setElapsedMs(0);

      recorder.start(500);
      setStatus('recording');

      stopTimer();
      timerIntervalRef.current = window.setInterval(() => {
        if (statusRef.current === 'recording') {
          setElapsedMs(accumulatedMsRef.current + (Date.now() - segmentStartRef.current));
        }
      }, 200);
    },
    [
      acquireMicStream,
      audioSettings.enabled,
      audioSettings.micDeviceId,
      audioSettings.microphone,
      audioSettings.systemAudio,
      releaseScreenStream,
      resolution,
      sourceInfo,
      startMeterFromAnalyser,
      stopMeter,
      stopRecordingInternal,
      stopTimer,
    ]
  );

  const startRecording = useCallback(async () => {
    setErrorMessage(null);
    let activeStream = screenStreamRef.current;

    if (!activeStream || activeStream.getVideoTracks()[0]?.readyState !== 'live') {
      activeStream = await selectSource();
      if (!activeStream) return;
    }

    if (countdownEnabled) {
      setActiveClipId(null);
      setStatus('countdown');
      setCountdownValue(3);
      let remaining = 3;

      clearCountdown();
      setCountdownValue(3);
      countdownTimerRef.current = window.setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          clearCountdown();
          if (screenStreamRef.current?.getVideoTracks()[0]?.readyState === 'live') {
            void beginMediaRecorder(screenStreamRef.current);
          } else {
            setStatus('idle');
          }
        } else {
          setCountdownValue(remaining);
        }
      }, 1000);
    } else {
      await beginMediaRecorder(activeStream);
    }
  }, [beginMediaRecorder, clearCountdown, countdownEnabled, selectSource]);

  const cancelCountdown = useCallback(() => {
    clearCountdown();
    setStatus(screenStreamRef.current ? 'ready' : 'idle');
  }, [clearCountdown]);

  const pauseRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state === 'recording') {
      recorder.pause();
      accumulatedMsRef.current += Date.now() - segmentStartRef.current;
      setElapsedMs(accumulatedMsRef.current);
      setStatus('paused');
    }
  }, []);

  const resumeRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state === 'paused') {
      segmentStartRef.current = Date.now();
      recorder.resume();
      setStatus('recording');
    }
  }, []);

  const stopRecording = useCallback(() => {
    if (statusRef.current === 'countdown') {
      cancelCountdown();
      return;
    }
    stopRecordingInternal();
  }, [cancelCountdown, stopRecordingInternal]);

  const downloadClip = useCallback((clip: RecordedClip) => {
    const link = document.createElement('a');
    link.href = clip.url;
    link.download = `${sanitizeFilename(clip.title)}.${clip.extension}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, []);

  const retrySaveClip = useCallback(async (id: string) => {
    const clip = clipsRef.current.find((item) => item.id === id);
    if (!clip) {
      setErrorMessage('La grabación ya no está disponible en esta sesión.');
      return;
    }
    try {
      await saveClipToDb(clip);
      setPendingSaveIds((ids) => ids.filter((pendingId) => pendingId !== id));
      setErrorMessage(null);
    } catch {
      setErrorMessage('No se pudo guardar la grabación. Comprueba el espacio disponible y vuelve a intentarlo o descarga una copia.');
    }
  }, []);

  const renameClip = useCallback(async (id: string, title: string) => {
    try {
      await updateClipTitleInDb(id, title);
      setClips((prev) => prev.map((clip) => (clip.id === id ? { ...clip, title } : clip)));
      setErrorMessage(null);
    } catch {
      setErrorMessage('No se pudo guardar el nuevo nombre de la grabación.');
    }
  }, []);

  const deleteClip = useCallback(async (id: string) => {
    try {
      await deleteClipFromDb(id);
      setClips((prev) => {
        const target = prev.find((clip) => clip.id === id);
        if (target) URL.revokeObjectURL(target.url);
        const remaining = prev.filter((clip) => clip.id !== id);
        if (activeClipId === id) {
          setActiveClipId(remaining[0]?.id ?? null);
          if (remaining.length === 0) setStatus(screenStreamRef.current ? 'ready' : 'idle');
        }
        return remaining;
      });
      setErrorMessage(null);
    } catch {
      setErrorMessage('No se pudo eliminar la grabación del almacenamiento local.');
    }
  }, [activeClipId]);

  const returnToLiveView = useCallback(() => {
    setActiveClipId(null);
    setStatus(screenStreamRef.current ? 'ready' : 'idle');
  }, []);

  const disconnectSource = useCallback(() => {
    if (statusRef.current === 'recording' || statusRef.current === 'paused') {
      stopRecordingInternal();
    }
    clearCountdown();
    releaseScreenStream();
    if (!activeClipId) {
      setStatus('idle');
    }
  }, [activeClipId, clearCountdown, releaseScreenStream, stopRecordingInternal]);

  useEffect(() => {
    return () => {
      stopTimer();
      clearCountdown();
      stopMeter();
      if (audioCleanupRef.current) audioCleanupRef.current();
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      clipsRef.current.forEach((c) => URL.revokeObjectURL(c.url));
    };
  }, [clearCountdown, stopMeter, stopTimer]);

  const activeClip = clips.find((c) => c.id === activeClipId) ?? null;

  return {
    status,
    surface,
    setSurface,
    resolution,
    setResolution,
    frameRate,
    setFrameRate,
    countdownEnabled,
    setCountdownEnabled,
    countdownValue,
    audioSettings,
    setAudioSettings,
    micDevices,
    audioLevel,
    sourceInfo,
    previewStream,
    elapsedMs,
    clips,
    pendingSaveIds,
    retrySaveClip,
    activeClip,
    setActiveClipId,
    errorMessage,
    setErrorMessage,
    displayCaptureBlockedInFrame,
    selectSource,
    disconnectSource,
    startRecording,
    cancelCountdown,
    pauseRecording,
    resumeRecording,
    stopRecording,
    downloadClip,
    renameClip,
    deleteClip,
    returnToLiveView,
  };
}
