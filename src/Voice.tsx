import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import "./voice.css";

const mimeType = "audio/webm;codecs=opus";
const unavailable =
  "Local dictation is unavailable. Use the keyboard or reconnect the laptop preview.";
type Step =
  | "checking"
  | "disabled"
  | "ready"
  | "permission"
  | "recording"
  | "stopping"
  | "review"
  | "sending"
  | "editing";

function request(signal: AbortSignal, audio?: Blob) {
  return fetch("/__local/speech", {
    method: "POST",
    mode: "same-origin",
    redirect: "error",
    cache: "no-store",
    credentials: "omit",
    referrerPolicy: "origin",
    headers: { "X-Dhavin-Speech": audio ? "1" : "check" },
    signal,
    body: audio,
  });
}

function release(stream: MediaStream) {
  for (const track of stream.getTracks()) track.stop();
}

export default function Voice({
  onTranscript,
  onReview,
}: {
  onReview: (text: string) => void;
  onTranscript: (text: string) => void;
}) {
  const [step, setStep] = useState<Step>("checking");
  const [notice, warn] = useState("");
  const [transcript, edit] = useState("");
  const clip = useRef<Blob | undefined>(undefined);
  const recorder = useRef<MediaRecorder | undefined>(undefined);
  const active = useRef<AbortController | undefined>(undefined);
  const cancel = useCallback(() => {
    active.current?.abort();
    active.current = undefined;
    clip.current = undefined;
  }, []);
  const reset = useCallback(
    (reason = "") => {
      cancel();
      warn(reason);
      edit("");
      setStep("ready");
    },
    [cancel],
  );

  useEffect(() => {
    const test = new AbortController();
    async function check() {
      try {
        if (
          !["localhost", "127.0.0.1"].includes(location.hostname) ||
          !window.isSecureContext ||
          !navigator.mediaDevices?.getUserMedia ||
          typeof MediaRecorder === "undefined" ||
          !MediaRecorder.isTypeSupported(mimeType)
        )
          throw Error();
        const response = await request(
          AbortSignal.any([test.signal, AbortSignal.timeout(5000)]),
        );
        if (response.status !== 204) throw Error();
        if (!test.signal.aborted) setStep("ready");
      } catch {
        if (!test.signal.aborted) {
          setStep("disabled");
          warn(
            navigator.onLine
              ? unavailable
              : "Offline. Reconnect the local preview or type instead.",
          );
        }
      }
    }
    void check();
    function hide() {
      if (document.hidden && recorder.current)
        reset("Recording discarded when you left the app.");
    }
    document.addEventListener("visibilitychange", hide);
    return () => {
      test.abort();
      cancel();
      document.removeEventListener("visibilitychange", hide);
    };
  }, [cancel, reset]);

  async function start() {
    cancel();
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    warn("");
    setStep("permission");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // The permission prompt can outlive the dialog or the user's cancellation.
      if (signal.aborted || document.hidden) {
        release(stream);
        if (!signal.aborted) reset("Recording cancelled.");
        return;
      }
      let timer: number | undefined;
      const chunks: Blob[] = [];
      signal.addEventListener(
        "abort",
        () => {
          window.clearTimeout(timer);
          const current = recorder.current;
          recorder.current = undefined;
          if (current?.state === "recording") current.stop();
          release(stream);
          chunks.length = 0;
        },
        { once: true },
      );
      const current = new MediaRecorder(stream, {
        mimeType,
        audioBitsPerSecond: 64000,
      });
      recorder.current = current;
      current.ondataavailable = (e) => {
        if (!signal.aborted) chunks.push(e.data);
      };
      current.onerror = () => {
        if (!signal.aborted)
          reset("Could not record. Try again or type instead.");
      };
      current.onstop = () => {
        if (signal.aborted) return;
        const audio = new Blob(chunks, { type: mimeType });
        controller.abort();
        if (!audio.size || audio.size > 1048576) {
          reset("The clip was empty or too large. Try a short recording.");
          return;
        }
        clip.current = audio;
        setStep("review");
      };
      current.start();
      setStep("recording");
      timer = window.setTimeout(stop, 30000);
    } catch (error) {
      if (!signal.aborted)
        reset(
          error instanceof DOMException && error.name === "NotAllowedError"
            ? "Microphone permission denied. Use the keyboard or allow microphone access in your browser."
            : "No compatible microphone is available. Try typing instead.",
        );
    }
  }
  function stop() {
    if (recorder.current?.state === "recording") {
      setStep("stopping");
      recorder.current.stop();
    }
  }
  async function send() {
    const audio = clip.current;
    if (!audio) return;
    clip.current = undefined;
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    setStep("sending");
    try {
      const response = await request(
        AbortSignal.any([signal, AbortSignal.timeout(50000)]),
        audio,
      );
      if (!response.ok) throw Error();
      const result: unknown = await response.json();
      if (
        !result ||
        typeof result !== "object" ||
        !("text" in result) ||
        typeof result.text !== "string" ||
        !result.text.trim() ||
        result.text.length > 8000
      )
        throw Error();
      if (signal.aborted) return;
      edit(result.text);
      setStep("editing");
    } catch {
      if (!signal.aborted)
        reset(
          navigator.onLine
            ? "The laptop could not transcribe that clip. Check the local model or type instead."
            : "Offline. The clip was discarded. Type instead.",
        );
    }
  }

  return (
    <section className="voice">
      <p>
        Record up to 30 seconds in English. Only{" "}
        <strong>Transcribe on laptop</strong> sends your clip to this laptop’s
        local Whisper service. No cloud speech or saved audio.
      </p>
      {!notice && (
        <p role="status" className={step === "recording" ? "recording" : ""}>
          {
            {
              checking: "Checking the local service…",
              ready: "Microphone off. Start when you’re ready.",
              permission: "Waiting for microphone permission…",
              recording: "Recording · microphone on",
              stopping: "Stopping…",
              review: "Microphone off. Transcribe or discard this clip.",
              sending: "Transcribing locally…",
              editing: "Check the wording. This won’t submit or save anything.",
              disabled: "",
            }[step]
          }
        </p>
      )}
      {notice && <p role="alert">{notice}</p>}
      {step === "editing" && (
        <label>
          Transcript
          <textarea
            rows={4}
            aria-label="Transcript"
            autoComplete="off"
            spellCheck={false}
            maxLength={8000}
            value={transcript}
            onChange={(e) => edit(e.target.value)}
          />
        </label>
      )}
      <div className="voiceActions">
        {step === "ready" && (
          <button className="primary" onClick={start}>
            <Mic size={18} />
            Start recording
          </button>
        )}
        {step === "recording" && (
          <button className="primary" onClick={stop}>
            <Square size={16} />
            Stop
          </button>
        )}
        {step === "review" && (
          <button className="primary" onClick={send}>
            Transcribe on laptop
          </button>
        )}
        {step === "editing" && (
          <button
            className="primary"
            disabled={!transcript.trim()}
            onClick={() => onTranscript(transcript.trim())}
          >
            Use transcript
          </button>
        )}
        {step === "editing" && (
          <button
            className="sub"
            disabled={!transcript.trim()}
            onClick={() => onReview(transcript.trim())}
          >
            Review with assistant
          </button>
        )}
        {!["checking", "disabled", "ready"].includes(step) && (
          <button className="sub" onClick={() => reset()}>
            Cancel
          </button>
        )}
      </div>
      <p className="fine">
        You can always type. Your keyboard’s own dictation may send audio to its
        provider.
      </p>
    </section>
  );
}
