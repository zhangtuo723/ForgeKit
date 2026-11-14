import type { CityAudioBands } from "./city-edge-lights";

export type CityMusicStatus = "loading" | "playing" | "muted" | "blocked" | "off" | "paused" | "error";
const quiet: CityAudioBands = { bass: 0, mid: 0, treble: 0, energy: 0, active: false };

/** A single media element/analysis graph for the wall video's soundtrack. */
export function createCityMusic(audio: HTMLMediaElement, options: {
  src: string;
  enabled: boolean;
  volume: number;
  onStatus: (status: CityMusicStatus) => void;
  onEnabled: (enabled: boolean) => void;
  allowed?: boolean;
}) {
  let disposed = false, generation = 0, enabled = options.enabled, unlocked = false;
  let allowed = options.allowed ?? true;
  let volume = Math.max(0, Math.min(1, options.volume));
  let status: CityMusicStatus = enabled ? allowed ? "loading" : "paused" : "off";
  let context: AudioContext | null = null;
  let source: MediaElementAudioSourceNode | null = null;
  let analyser: AnalyserNode | null = null;
  let gain: GainNode | null = null;
  let frequencies = new Uint8Array(new ArrayBuffer(0));
  let waveform = new Uint8Array(new ArrayBuffer(0));

  // Restore the source after React development StrictMode's cleanup/remount.
  if (audio.getAttribute("src") !== options.src) audio.src = options.src;
  audio.loop = true;
  audio.muted = false;
  audio.preload = "metadata";
  audio.volume = volume;

  function publish(value: CityMusicStatus) {
    if (disposed) return;
    status = value;
    options.onStatus(value);
  }
  function prepareContext() {
    if (!context && typeof window.AudioContext !== "undefined") context = new AudioContext();
  }
  function connect() {
    if (source || !context || context.state !== "running") return;
    // A suspended MediaElementSource can stall video playback. Keep muted
    // autoplay on the native element until its audio context is unlocked.
    source = context.createMediaElementSource(audio);
    analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = .55;
    analyser.minDecibels = -85;
    analyser.maxDecibels = -15;
    gain = context.createGain();
    gain.gain.value = volume;
    source.connect(analyser);
    analyser.connect(gain);
    gain.connect(context.destination);
    audio.volume = 1;
    frequencies = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    waveform = new Uint8Array(new ArrayBuffer(analyser.fftSize));
  }
  function current(attempt: number) {
    return !disposed && attempt === generation && enabled && allowed && !document.hidden;
  }
  async function playMuted(attempt: number) {
    if (!current(attempt)) return;
    audio.muted = true;
    await audio.play();
    if (current(attempt)) publish("muted");
  }
  async function start(gesture = false) {
    if (disposed || !enabled) return;
    if (!allowed || document.hidden) { publish("paused"); return; }
    const attempt = ++generation;
    publish("loading");
    try {
      if (audio.error) audio.load();
      prepareContext();
      if (context && context.state !== "running" && !gesture && !unlocked) {
        await playMuted(attempt);
        return;
      }
      // Call both APIs synchronously within a real gesture when unlocking.
      // Never loop/retry against the browser's autoplay policy.
      const resume = context?.state === "suspended" && (gesture || unlocked) ? context.resume() : Promise.resolve();
      audio.muted = false;
      const play = audio.play();
      await Promise.all([resume, play]);
      if (disposed || attempt !== generation) return;
      if (!enabled || !allowed || document.hidden) { audio.pause(); return; }
      if (context && context.state !== "running") { await playMuted(attempt); return; }
      connect();
      unlocked = true;
      publish("playing");
    } catch (error) {
      if (disposed || attempt !== generation) return;
      if (error instanceof DOMException && error.name === "NotAllowedError") {
        try { await playMuted(attempt); }
        catch (mutedError) {
          if (!current(attempt)) return;
          audio.pause();
          publish(mutedError instanceof DOMException && mutedError.name === "NotAllowedError" ? "blocked" : "error");
        }
      } else { audio.pause(); publish("error"); }
    }
  }
  function stop(value: CityMusicStatus) {
    generation++;
    audio.pause();
    publish(value);
  }
  function visibility() {
    if (!enabled) return;
    if (document.hidden) stop("paused");
    else void start();
  }
  function failed() { stop("error"); }
  function enforcePlaybackIntent() {
    if (!disposed && (!enabled || !allowed || document.hidden)) {
      audio.pause(); publish(enabled ? "paused" : "off");
    }
  }
  function externalPause() {
    if (!disposed && allowed && (status === "playing" || status === "muted") && audio.paused && !document.hidden) {
      enabled = false; options.onEnabled(false); publish("off");
    }
  }
  audio.addEventListener("error", failed);
  audio.addEventListener("playing", enforcePlaybackIntent);
  audio.addEventListener("pause", externalPause);
  document.addEventListener("visibilitychange", visibility);

  function frequencyBand(low: number, high: number) {
    if (!context || !analyser) return 0;
    const hz = context.sampleRate / analyser.fftSize;
    const first = Math.max(1, Math.floor(low / hz));
    const last = Math.min(frequencies.length, Math.ceil(high / hz));
    let total = 0;
    for (let i = first; i < last; i++) total += (frequencies[i] / 255) ** 2;
    return Math.sqrt(total / Math.max(1, last - first));
  }

  publish(status);
  return {
    get status() { return status; },
    start,
    setAllowed(value: boolean, gesture = false) {
      if (disposed) return;
      const changed = allowed !== value;
      allowed = value;
      if (!value) stop("paused");
      else {
        if (gesture) { enabled = true; options.onEnabled(true); }
        if (enabled && (changed || gesture)) void start(gesture);
      }
    },
    toggle() {
      if (status === "playing" || status === "muted" || status === "loading") {
        enabled = false; options.onEnabled(false); stop("off");
      } else {
        enabled = true; options.onEnabled(true); void start(true);
      }
    },
    setVolume(value: number) {
      volume = Math.max(0, Math.min(1, value));
      if (gain && context) gain.gain.setTargetAtTime(volume, context.currentTime, .025);
      else audio.volume = volume;
    },
    sample(): CityAudioBands {
      if (disposed || !enabled || volume <= .001 || audio.muted || audio.paused || !analyser || !context || context.state !== "running") return quiet;
      analyser.getByteFrequencyData(frequencies);
      analyser.getByteTimeDomainData(waveform);
      let power = 0;
      for (const sample of waveform) power += ((sample - 128) / 128) ** 2;
      return { bass: frequencyBand(45, 180), mid: frequencyBand(180, 2400), treble: frequencyBand(2400, 10000), energy: Math.min(1, Math.sqrt(power / waveform.length) * 3), active: true };
    },
    dispose() {
      if (disposed) return;
      disposed = true; generation++;
      audio.removeEventListener("error", failed);
      audio.removeEventListener("playing", enforcePlaybackIntent);
      audio.removeEventListener("pause", externalPause);
      document.removeEventListener("visibilitychange", visibility);
      audio.pause(); audio.removeAttribute("src"); audio.load();
      source?.disconnect(); analyser?.disconnect(); gain?.disconnect();
      if (context && context.state !== "closed") void context.close().catch(() => {});
      context = null; source = null; analyser = null; gain = null;
      frequencies = new Uint8Array(new ArrayBuffer(0)); waveform = new Uint8Array(new ArrayBuffer(0));
    },
  };
}
