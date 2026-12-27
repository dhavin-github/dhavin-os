# Local dictation

Acceptance checks:

- Only **Start recording** asks the browser for microphone access. Denial, unsupported codecs, offline service and disabled provider leave manual text input available.
- The recording indicator is visible until Stop, timeout or cancellation. Stop releases every track; cancellation and dismissal discard pending permission grants, buffers and replies.
- No audio is sent until the user chooses **Transcribe on laptop**. Only an explicit, same-origin loopback POST may launch the configured interpreter. Invalid WebM, oversized or excessive-duration audio, missing weights and an occupied worker fail closed.
- Editing a transcript and choosing **Use transcript** returns text to the composer, not a saved entry or interpreted command.
- Test with a synthetic Windows speech voice, never a live microphone. Browser boundary mocks do not establish microphone or recognition quality.

## Running the local preview

In PowerShell set `$env:DHAVIN_PYTHON` to the absolute path of the trusted
Python executable with faster-whisper, PyAV, NumPy and huggingface-hub.
Start the built preview with `npm.cmd run preview -- --host 127.0.0.1 --port 4173 --strictPort`.
The optional endpoint is only available in the preview. It requires a
complete, previously cached Systran/faster-whisper-small snapshot. There is
no automatic model download or connection to a hosted speech API. With the
variable unset, the preview declines transcription. The startup check detects
the configured executable, not the model or microphone.

Choose **Voice input** in Today, then **Start recording**. Choose **Stop** or
wait for the 30-second limit. **Cancel** discards the clip. **Transcribe on
laptop** sends the in-memory WebM/Opus clip (at most 1 MiB) to the loopback
preview. Cancelling after this step aborts the request but cannot retract bytes
already sent. The preview runs a short-lived CPU INT8 worker with English
transcription and a 45-second deadline. It does not save audio files. Edit
the transcript before choosing **Use transcript** and review the composer
before submitting. Check names and numbers particularly carefully.

The phone has no bundled recognizer. With explicitly approved USB forwarding,
the phone sends audio to the laptop only after **Transcribe on laptop**.
Without a reachable preview, use typed text. Keyboard dictation is independent
of this application and may send audio to the keyboard provider. There is no
automatic switch to platform speech recognition.

## Reproducible synthetic check

Use `./local/speech-check.ps1` in the same configured shell for a direct test,
or `./local/speech-check.ps1 -Preview` while the preview above is running.
The check pipes synthesized Windows speech through the installed ffmpeg
encoder in memory. It never opens the microphone. Compare the printed
reference and transcript, not only the process exit status.

The initial Windows direct check used faster-whisper 1.2.1, a 16,950-byte
synthetic clip and the cached small model. The transcript matched the single
reference sentence (9,447 ms cold subprocess, 871 MiB peak working set).
This does not measure general recognition accuracy, Android microphone
behavior, accent robustness, ambient noise or language-model reasoning.

The local preview returned 204 for its same-origin readiness check, 403 for a
different origin, and an exact transcript in 26,777 ms on one cold synthetic
POST. The language endpoint returned 503 (off). Separately, with the built
preview running, set CHROMIUM_PATH to an installed Chrome executable and run
`./local/speech-check.ps1 -Browser`. This integration check uses an isolated
browser profile, a synthetic in-memory Web Audio source instead of a hardware
microphone, the browser's real MediaRecorder, the local bridge and the cached
[faster-whisper](https://github.com/SYSTRAN/faster-whisper) model. One run
took 6,614 ms from clicking Transcribe to an editable exact match. Use transcript
transferred the text without saving. The checks have different capture paths
and warm-cache conditions; neither timing is a latency guarantee.
