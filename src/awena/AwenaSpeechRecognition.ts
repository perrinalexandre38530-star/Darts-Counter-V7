import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

export type AwenaSpeechState =
  | "idle"
  | "starting"
  | "ready"
  | "speech"
  | "processing"
  | "permission-denied"
  | "error";

export type AwenaSpeechResult = {
  text: string;
  alternatives?: string[];
  confidence?: number | null;
  final: boolean;
  onDevice?: boolean;
};

export type AwenaSpeechStatus = {
  available: boolean;
  onDeviceAvailable: boolean;
  permission: "granted" | "prompt" | "denied" | string;
  listening: boolean;
  engine: "android-on-device" | "android-system" | "web-speech" | "none" | string;
  state: AwenaSpeechState;
  lastError?: string | null;
};

type NativeSpeechPlugin = {
  getStatus(): Promise<{ available?: boolean; onDeviceAvailable?: boolean; permission?: string; listening?: boolean; engine?: string }>;
  requestMicrophonePermission(): Promise<{ granted: boolean }>;
  startListening(options: { language: string; preferOffline?: boolean; partialResults?: boolean; maxResults?: number }): Promise<{ started?: boolean; onDevice?: boolean; language?: string }>;
  stopListening(): Promise<void>;
  cancel(): Promise<void>;
  addListener(eventName: "speechResult", listener: (event: AwenaSpeechResult) => void): Promise<PluginListenerHandle>;
  addListener(eventName: "speechState", listener: (event: { state?: string; listening?: boolean; onDevice?: boolean; error?: string; code?: number }) => void): Promise<PluginListenerHandle>;
};

const NativeSpeech = registerPlugin<NativeSpeechPlugin>("AwenaSpeechRecognition");

type ResultListener = (result: AwenaSpeechResult) => void;
type StatusListener = (status: AwenaSpeechStatus) => void;

declare global {
  interface Window {
    SpeechRecognition?: any;
    webkitSpeechRecognition?: any;
  }
}

function browserCtor() {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

function appLanguageToSpeechTag(lang: string) {
  const value = String(lang || "fr").toLowerCase();
  if (value.startsWith("en")) return "en-US";
  if (value.startsWith("es")) return "es-ES";
  if (value.startsWith("de")) return "de-DE";
  if (value.startsWith("it")) return "it-IT";
  if (value.startsWith("pt")) return "pt-PT";
  return "fr-FR";
}

class AwenaSpeechRecognitionController {
  private resultListeners = new Set<ResultListener>();
  private statusListeners = new Set<StatusListener>();
  private nativeHandles: PluginListenerHandle[] = [];
  private nativeListenersReady = false;
  private browserRecognition: any | null = null;
  private running = false;
  private paused = false;
  private startInFlight = false;
  private restartTimer: number | null = null;
  private generation = 0;
  private failures = 0;
  private nativeQueue: Promise<unknown> = Promise.resolve();
  private canListen() {
    return this.running && !this.paused && (typeof document === "undefined" || document.visibilityState === "visible");
  }
  private queueNative<T>(operation: () => Promise<T>): Promise<T> {
    const next = this.nativeQueue.then(operation, operation);
    this.nativeQueue = next.catch(() => {});
    return next;
  }
  private language = "fr-FR";
  private preferOffline = true;
  private lastFinalAt = 0;
  private status: AwenaSpeechStatus = {
    available: false,
    onDeviceAvailable: false,
    permission: "prompt",
    listening: false,
    engine: "none",
    state: "idle",
    lastError: null,
  };

  private publishStatus(patch: Partial<AwenaSpeechStatus>) {
    this.status = { ...this.status, ...patch };
    for (const listener of this.statusListeners) {
      try { listener(this.status); } catch {}
    }
  }

  private publishResult(result: AwenaSpeechResult) {
    const text = String(result?.text || "").trim();
    if (!text) return;
    if (result.final) {
      const now = Date.now();
      if (now - this.lastFinalAt < 150) return;
      this.lastFinalAt = now;
    }
    for (const listener of this.resultListeners) {
      try { listener({ ...result, text }); } catch {}
    }
  }

  private clearRestart() {
    if (this.restartTimer != null && typeof window !== "undefined") {
      window.clearTimeout(this.restartTimer);
    }
    this.restartTimer = null;
  }

  private scheduleRestart(delay = 380, failed = false) {
    if (!this.canListen() || typeof window === "undefined" || this.restartTimer !== null) return;
    // A final result + idle callback are one completion, not two restarts.
    // Android audio/busy/client errors must never create a sub-second loop.
    const android = Capacitor.getPlatform() === "android" || (typeof navigator !== "undefined" && /\bAndroid\b/i.test(navigator.userAgent));
    if (failed && android) this.failures = Math.min(5, this.failures + 1);
    const wait = android ? Math.max(delay, failed ? Math.min(30000, 2000 * 2 ** (this.failures-1)) : 800) : Math.max(160,delay);
    const epoch = this.generation;
    this.restartTimer = window.setTimeout(() => {
      this.restartTimer = null;
      if (epoch === this.generation && this.canListen()) void this.startOneCycle();
    }, wait);
  }

  private async ensureNativeListeners() {
    if (this.nativeListenersReady || Capacitor.getPlatform() !== "android") return;
    this.nativeListenersReady = true;
    try {
      const resultHandle = await NativeSpeech.addListener("speechResult", (event) => {
        if (!this.canListen()) return;
        this.publishResult({
          text: String(event?.text || ""),
          alternatives: Array.isArray(event?.alternatives) ? event.alternatives : [],
          confidence: Number.isFinite(Number(event?.confidence)) ? Number(event.confidence) : null,
          final: event?.final !== false,
          onDevice: !!event?.onDevice,
        });
        if (event?.final !== false) {
          this.failures = 0;
          this.publishStatus({ listening: false, state: "idle" });
          this.scheduleRestart(320);
        }
      });
      const stateHandle = await NativeSpeech.addListener("speechState", (event) => {
        if (!this.canListen()) return;
        const raw = String(event?.state || "idle");
        const state: AwenaSpeechState = ["idle","starting","ready","speech","processing","permission-denied","error"].includes(raw)
          ? raw as AwenaSpeechState
          : raw === "permission" ? "permission-denied" : "error";
        this.publishStatus({
          state,
          listening: event?.listening ?? ["starting","ready","speech","processing"].includes(state),
          lastError: event?.error || (state === "error" ? this.status.lastError : null),
          engine: event?.onDevice ? "android-on-device" : this.status.engine,
        });
        if (state === "permission-denied") this.clearRestart();
        if (state === "idle") this.scheduleRestart(360);
        if (state === "error") {
          const err = String(event?.error || "speech-error");
          if (err === "permission") { this.clearRestart(); return; }
          const normalEnd = err === "speech-timeout" || err === "no-match";
          this.scheduleRestart(normalEnd ? 1200 : 2000, !normalEnd);
        }
      });
      this.nativeHandles.push(resultHandle, stateHandle);
    } catch (error) {
      this.nativeListenersReady = false;
      this.publishStatus({ lastError: error instanceof Error ? error.message : String(error) });
    }
  }

  async getStatus(): Promise<AwenaSpeechStatus> {
    if (Capacitor.getPlatform() === "android") {
      try {
        await this.ensureNativeListeners();
        const native = await NativeSpeech.getStatus();
        this.publishStatus({
          available: !!native?.available,
          onDeviceAvailable: !!native?.onDeviceAvailable,
          permission: String(native?.permission || "prompt"),
          listening: !!native?.listening,
          engine: String(native?.engine || (native?.onDeviceAvailable ? "android-on-device" : "android-system")),
        });
        return this.status;
      } catch (error) {
        this.publishStatus({ available: false, lastError: error instanceof Error ? error.message : String(error) });
      }
    }

    const supported = !!browserCtor();
    this.publishStatus({
      available: supported,
      onDeviceAvailable: false,
      permission: supported ? "prompt" : "denied",
      engine: supported ? "web-speech" : "none",
    });
    return this.status;
  }

  async requestPermission(): Promise<boolean> {
    if (Capacitor.getPlatform() === "android") {
      try {
        const result = await NativeSpeech.requestMicrophonePermission();
        const granted = !!result?.granted;
        this.publishStatus({ permission: granted ? "granted" : "denied" });
        return granted;
      } catch (error) {
        this.publishStatus({ permission: "denied", lastError: error instanceof Error ? error.message : String(error) });
        return false;
      }
    }

    if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
        this.publishStatus({ permission: "granted" });
        return true;
      } catch (error) {
        this.publishStatus({ permission: "denied", lastError: error instanceof Error ? error.message : String(error) });
        return false;
      }
    }
    return !!browserCtor();
  }

  private startBrowserCycle() {
    const Ctor = browserCtor();
    if (!Ctor || !this.canListen()) return false;
    try {
      const old = this.browserRecognition;
      this.browserRecognition = null;
      try { old?.abort?.(); } catch {}
      const rec = new Ctor();
      this.browserRecognition = rec;
      rec.lang = this.language;
      rec.interimResults = true;
      rec.maxAlternatives = 5;
      rec.continuous = false;
      const current = () => this.browserRecognition === rec && this.canListen();
      rec.onstart = () => current() && this.publishStatus({ listening: true, state: "ready", engine: "web-speech" });
      rec.onspeechstart = () => current() && this.publishStatus({ listening: true, state: "speech" });
      rec.onresult = (event: any) => {
        if (!current()) return;
        const idx = Math.max(0, Number(event?.resultIndex || 0));
        const result = event?.results?.[idx];
        if (!result) return;
        const alternatives = Array.from(result).map((item: any) => String(item?.transcript || "")).filter(Boolean);
        this.publishResult({
          text: alternatives[0] || "",
          alternatives,
          confidence: Number.isFinite(Number(result?.[0]?.confidence)) ? Number(result[0].confidence) : null,
          final: !!result.isFinal,
          onDevice: false,
        });
      };
      let terminalError = "";
      rec.onerror = (event: any) => {
        if (!current()) return;
        const err = String(event?.error || "speech-error");
        terminalError = err;
        this.publishStatus({ listening: false, state: "error", lastError: err, engine: "web-speech" });
      };
      rec.onend = () => {
        if (!current()) return;
        this.publishStatus({ listening: false, state: "idle", engine: "web-speech" });
        if (["not-allowed", "service-not-allowed", "audio-capture"].includes(terminalError)) return;
        this.scheduleRestart(terminalError ? 2000 : 420, !!terminalError);
      };
      rec.start();
      return true;
    } catch (error) {
      this.publishStatus({ listening: false, state: "error", lastError: error instanceof Error ? error.message : String(error) });
      this.scheduleRestart(850, true);
      return false;
    }
  }

  private async startOneCycle() {
    if (!this.canListen() || this.startInFlight) return;
    this.startInFlight = true;
    const epoch = this.generation;
    const valid = () => epoch === this.generation && this.canListen();
    try {
      if (Capacitor.getPlatform() === "android") {
        await this.ensureNativeListeners();
        if (!valid()) return;
        await this.queueNative(async () => {
          if (!valid()) return;
          const status = await this.getStatus();
          if (!valid() || !status.available || status.listening) return;
          // Permission is requested only by the explicit UI gesture.
          if (status.permission !== "granted") {
            this.publishStatus({ listening:false,state:"permission-denied" });
            return;
          }
          this.publishStatus({ listening: true, state: "starting" });
          await NativeSpeech.startListening({ language: this.language, preferOffline: this.preferOffline, partialResults: true, maxResults: 5 });
        });
      } else {
        this.startBrowserCycle();
      }
    } catch (error) {
      if (!valid()) return;
      const message = error instanceof Error ? error.message : String(error);
      this.publishStatus({ listening: false, state: "error", lastError: message });
      if (!/permission/i.test(message)) this.scheduleRestart(800,true);
    } finally {
      this.startInFlight = false;
      // A newer start/resume may have arrived while the old bridge call was pending.
      if (epoch !== this.generation && this.canListen()) this.scheduleRestart(800);
    }
  }

  async start(lang = "fr", options?: { preferOffline?: boolean; requestPermission?: boolean }) {
    const language = appLanguageToSpeechTag(lang);
    const preferOffline = options?.preferOffline !== false;
    if (this.running && !this.paused && this.language===language && this.preferOffline===preferOffline) return true;
    this.language = language;
    this.preferOffline = preferOffline;
    this.running = true;
    this.paused = false;
    this.failures = 0;
    const epoch = ++this.generation;
    this.clearRestart();
    if (options?.requestPermission) {
      const granted = await this.requestPermission();
      if (epoch !== this.generation) return false;
      if (!granted) { this.running = false; return false; }
    }
    await this.startOneCycle();
    return epoch === this.generation && this.running;
  }

  private async cancelCycle() {
    const epoch = ++this.generation;
    this.clearRestart();
    if (Capacitor.getPlatform() === "android") {
      try { await this.queueNative(() => NativeSpeech.cancel()); } catch {}
    } else {
      const rec = this.browserRecognition;
      this.browserRecognition = null;
      try { rec?.abort?.(); } catch {}
    }
    if (epoch === this.generation) this.publishStatus({ listening: false, state: "idle" });
  }

  async pause() {
    if (this.paused) return;
    this.paused = true;
    await this.cancelCycle();
  }

  async resume() {
    if (!this.running || !this.paused) return;
    this.paused = false;
    ++this.generation;
    this.clearRestart();
    await this.startOneCycle();
  }

  async stop() {
    if (!this.running && !this.paused) return;
    this.running = false;
    this.paused = false;
    await this.cancelCycle();
  }

  isRunning() { return this.running; }
  isPaused() { return this.paused; }
  currentStatus() { return this.status; }

  onResult(listener: ResultListener) {
    this.resultListeners.add(listener);
    return () => { this.resultListeners.delete(listener); };
  }

  onStatus(listener: StatusListener) {
    this.statusListeners.add(listener);
    try { listener(this.status); } catch {}
    return () => { this.statusListeners.delete(listener); };
  }
}

export const awenaSpeechRecognition = new AwenaSpeechRecognitionController();
