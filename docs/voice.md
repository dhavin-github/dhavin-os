# Local dictation

## Physical microphone check

**Ready for the owner to try, not yet physically verified.** The laptop's
[private preview](http://127.0.0.1:4173/) runs the speech bridge; a local
Whisper worker starts on demand, not while idle. Use an unsynced browser
profile, not the text-only USB test. Close old preview tabs and reopen.

1. Use a synthetic encrypted profile. In **Set up memory** give **Current
   focus** the wording “Finish the atlas”. In **Review entries → Edit details**,
   choose **Verification → Confirmed**, finish editing and save. Return to Today.
2. **Voice → Start recording**. Allow the laptop microphone once. Say
   “What should I focus on?” then **Stop**. Check that the recording indicator
   ends. **Cancel** instead on the first attempt to check discard.
3. Repeat and select **Transcribe on laptop**. Check the editable text.
   Correct any mistakes before **Review with assistant**. No entry or model
   request should be made automatically. Choose **Ask memories**, check
   **Current focus** and press **Ask Qwen**. Expect a quote of “Finish the
   atlas” with [M1] and a source label, or an explicitly labelled local
   fallback. A fallback is not a successful Qwen test.
4. Close without saving; check Today and History. Lock the vault. Revoke
   microphone permission in Chrome site settings. If denied or unavailable,
   check Windows microphone privacy, selected input and the preview origin,
   or type instead. Never use private speech for diagnosis.

The final synthetic Chrome run on 2 January 2027 took **7,994 ms** from
Transcribe to the exact editable reference sentence (another run: 32,729 ms).
The test then edited it into the question above and verified the real response
and relock. This proves the integration, not microphone quality. Reproduce with
`$env:DHAVIN_TEST_MEMORY='1'` and `./local/speech-check.ps1 -Browser`
against the private preview with CHROMIUM_PATH configured. Omit that variable
to test the original Today transfer instead (8,833 ms on the final build,
exact editable text, no saved entry).

## Acceptance checks

- Only **Start recording** asks the browser for microphone access. Denial, unsupported codecs, offline service and disabled provider leave manual text input available.
- The recording indicator is visible until Stop, timeout or cancellation. Stop releases every track; cancellation and dismissal discard pending permission grants, buffers and replies.
- No audio is sent until the user chooses **Transcribe on laptop**. Only an explicit, same-origin loopback POST may launch the configured interpreter. Invalid WebM, oversized or excessive-duration audio, missing weights and an occupied worker fail closed.
- Editing a transcript and choosing **Use transcript** returns text to the composer, not a saved entry or interpreted command.
- Automated tests use a synthetic Windows speech voice, never a live microphone. Browser boundary mocks do not establish microphone or recognition quality.

## Running the local preview

In PowerShell set `$env:DHAVIN_PYTHON` to the absolute path of the trusted
Python executable with faster-whisper, PyAV, NumPy and huggingface-hub.
For speech plus Qwen, follow the [private launcher](models.md#private-preview). For speech alone, start the built preview with `npm.cmd run preview -- --host 127.0.0.1 --port 4173 --strictPort`.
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
before submitting. Alternatively, **Review with assistant** opens the text in
a separate review without replacing an existing Today draft. Check names and
numbers particularly carefully.

The phone has no bundled recognizer. The prepared USB preview has transcription
disabled; do not forward the private laptop service.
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

In the earlier speech-only drill, the local preview returned 204 for its same-origin readiness check, 403 for a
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
