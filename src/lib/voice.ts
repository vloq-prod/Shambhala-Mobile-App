import {
  type AudioPlayer,
  getRecordingPermissionsAsync,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
} from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Linking } from 'react-native';

// Voice notes: recording (hold the mic in the composer) and playback in bubbles.

export type VoiceRecording = { uri: string; seconds: number };

/** Longest voice note; recording stops and sends on its own after this. */
export const MAX_VOICE_SECONDS = 15 * 60;
/** Bars kept for the live recording waveform. */
const LIVE_BARS = 36;

// Mono AAC at 64 kbps: clear speech, ~0.5 MB a minute.
const VOICE_PRESET = {
  ...RecordingPresets.HIGH_QUALITY,
  numberOfChannels: 1,
  bitRate: 64_000,
  isMeteringEnabled: true,
};

/** Metering is in dBFS (about -60 quiet … 0 loud); bars use 0.08 … 1. */
const levelOf = (db: number | undefined) =>
  db === undefined ? 0.15 + Math.random() * 0.2 : Math.min(1, Math.max(0.08, (db + 55) / 50));

export type RecorderPhase = 'idle' | 'starting' | 'recording';

export function useVoiceRecorder(onAutoStop: (rec: VoiceRecording) => void) {
  const recorder = useAudioRecorder(VOICE_PRESET);
  const [phase, setPhaseState] = useState<RecorderPhase>('idle');
  // Gesture callbacks can hold an old render's functions, so they read this.
  const phaseRef = useRef<RecorderPhase>('idle');
  const setPhase = useCallback((p: RecorderPhase) => {
    phaseRef.current = p;
    setPhaseState(p);
  }, []);
  const [seconds, setSeconds] = useState(0);
  const [levels, setLevels] = useState<number[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAt = useRef(0);
  // Set when the finger lifts before recording has actually started.
  const abandon = useRef(false);
  const busy = useRef(false);
  const autoStop = useRef(onAutoStop);
  useEffect(() => {
    autoStop.current = onAutoStop;
  }, [onAutoStop]);

  const clearTimer = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };

  const finish = useCallback(async (): Promise<VoiceRecording | null> => {
    clearTimer();
    const elapsed = (Date.now() - startedAt.current) / 1000;
    setPhase('idle');
    setSeconds(0);
    setLevels([]);
    try {
      await recorder.stop();
    } catch {
      return null;
    } finally {
      // Back to normal playback routing (loudspeaker on iOS).
      void setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(
        () => undefined,
      );
    }
    return recorder.uri ? { uri: recorder.uri, seconds: Math.max(1, Math.round(elapsed)) } : null;
  }, [recorder, setPhase]);

  /**
   * Starts recording. Returns false when it can't (no microphone permission yet:
   * the first press only asks, like WhatsApp).
   */
  const start = useCallback(async () => {
    if (busy.current || phaseRef.current !== 'idle') return false;
    busy.current = true;
    abandon.current = false;
    try {
      const current = await getRecordingPermissionsAsync();
      if (!current.granted) {
        if (current.canAskAgain) await requestRecordingPermissionsAsync();
        else
          Alert.alert(
            'Microphone access',
            'Allow microphone access in Settings to send voice notes.',
            [
              { text: 'Not now', style: 'cancel' },
              { text: 'Open Settings', onPress: () => void Linking.openSettings() },
            ],
          );
        return false;
      }
      setPhase('starting');
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      pauseActiveVoice();
      await recorder.prepareToRecordAsync();
      recorder.record();
      startedAt.current = Date.now();
      setPhase('recording');
      timer.current = setInterval(() => {
        const elapsed = (Date.now() - startedAt.current) / 1000;
        setSeconds(Math.floor(elapsed));
        setLevels((l) => [...l.slice(-(LIVE_BARS - 1)), levelOf(recorder.getStatus().metering)]);
        if (elapsed >= MAX_VOICE_SECONDS) void finish().then((rec) => rec && autoStop.current(rec));
      }, 100);
      if (abandon.current) {
        await finish();
        return false;
      }
      return true;
    } catch {
      setPhase('idle');
      clearTimer();
      Alert.alert('Voice notes', "Couldn't start recording. Please try again.");
      return false;
    } finally {
      busy.current = false;
    }
  }, [recorder, finish, setPhase]);

  /** Stops and returns the recording (null if it never started). */
  const stop = useCallback(async () => {
    if (busy.current) {
      abandon.current = true;
      return null;
    }
    if (phaseRef.current !== 'recording') return null;
    return finish();
  }, [finish]);

  /** Stops and throws the recording away. */
  const cancel = useCallback(async () => {
    abandon.current = true;
    if (phaseRef.current === 'recording') await finish();
  }, [finish]);

  useEffect(() => clearTimer, []);

  return { phase, seconds, levels, start, stop, cancel };
}

/* -------------------------------- Playback -------------------------------- */

// Only one voice note plays at a time, as in WhatsApp.
let activeVoice: AudioPlayer | null = null;

function pauseActiveVoice() {
  try {
    activeVoice?.pause();
  } catch {
    // The bubble that owned it was unmounted.
  }
  activeVoice = null;
}

/** Plays one voice note. The file loads on the first play, not when the bubble renders. */
export function useVoicePlayback(uri: string, knownSeconds: number) {
  const player = useAudioPlayer(null, { updateInterval: 100 });
  const status = useAudioPlayerStatus(player);
  const loaded = useRef(false);
  const [rate, setRateState] = useState(1);

  useEffect(() => {
    if (!status.didJustFinish) return;
    player.pause();
    void player.seekTo(0);
  }, [status.didJustFinish, player]);

  useEffect(
    () => () => {
      if (activeVoice === player) activeVoice = null;
    },
    [player],
  );

  const toggle = useCallback(() => {
    if (status.playing) {
      player.pause();
      return;
    }
    if (activeVoice !== player) pauseActiveVoice();
    activeVoice = player;
    if (!loaded.current) {
      player.replace({ uri });
      loaded.current = true;
    }
    void setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false })
      .catch(() => undefined)
      .then(() => {
        player.setPlaybackRate(rate);
        player.play();
      });
  }, [status.playing, player, uri, rate]);

  const duration = status.duration > 0 ? status.duration : knownSeconds;

  const seek = useCallback(
    (fraction: number) => {
      if (!loaded.current) return;
      void player.seekTo(Math.max(0, Math.min(1, fraction)) * duration);
    },
    [player, duration],
  );

  const setRate = useCallback(
    (r: number) => {
      setRateState(r);
      player.setPlaybackRate(r);
    },
    [player],
  );

  return {
    playing: status.playing,
    loading: status.playing && status.isBuffering,
    position: status.currentTime,
    duration,
    started: status.playing || status.currentTime > 0,
    rate,
    toggle,
    seek,
    setRate,
  };
}

/** A fixed waveform per message so each note looks distinct (the server keeps no levels). */
export function waveformFor(key: string, count = 28) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i += 1) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  const bars: number[] = [];
  for (let i = 0; i < count; i += 1) {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    const r = ((h >>> 0) % 1000) / 1000;
    // Softer at the edges, like speech.
    const edge = Math.min(1, (Math.min(i, count - 1 - i) + 1) / 4);
    bars.push(0.18 + r * 0.82 * edge);
  }
  return bars;
}
