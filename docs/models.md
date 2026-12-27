# Local language-provider drill

**No result from a language model is claimed.** The project does not bundle a
model or runtime. The self-test uses synthetic parser fixtures, not inference.
Do not download a model, install a service or reserve substantial disk space
without reviewing its exact size, license and intended use and receiving approval.
Speech recognition is a separate subsystem.

## Windows feasibility assessment · 27 December 2026

The test machine has a Core i5-12450H (8 cores / 12 threads), 16 GiB installed,
roughly 3.0–4.4 GiB available across two snapshots, Intel UHD graphics and
a GeForce GTX 1650 with 4,096 MiB dedicated, 3,649–3,717 MiB free. The
NVIDIA driver reports 552.27, compute capability 7.5 and CUDA compatibility
through 12.4. This does not establish a CUDA toolkit installation or guarantee
that a specific binary works. Free system-drive space was about 18.8 GiB.
Available memory and disk space change with workload.

Windows Python 3.13.1, ffmpeg, faster-whisper 1.2.1, CTranslate2 4.8.0 and
cached small and medium speech weights were present. The speech model files
alone were 483,546,902 and 1,527,906,378 bytes respectively. The small
CPU INT8 path worked; the larger cache was not loaded. See [voice checks](voice.md).
No runnable local chat model, Ollama or llama.cpp server was found in the
checked commands and standard caches. This was a targeted inventory, not a
scan of personal files.

### Runtime choice

- [Ollama on Windows](https://docs.ollama.com/windows) runs in the background
  by default and calls for at least 4 GB of binary installation space before
  weights. It supports [schema-constrained output](https://docs.ollama.com/capabilities/structured-outputs).
  The reported GPU and driver clear its [general NVIDIA thresholds](https://docs.ollama.com/gpu);
  matching numbers alone do not verify this laptop's GPU backend or speed.
  No service was installed. Do not enable hosted models or expose its API.
- Prefer a portable, short-lived [llama.cpp server](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md)
  for a first **CPU-only** trial. Explicit file path, offline mode, JSON
  schema, no UI, no daemon and no GPU runtime dependency make it easier to
  bound and measure. It is not bundled. GPU offload would require a separate
  compatible build, approval and measurements. Neither runtime gives a model
  authority to use the journal.

### Candidate files, not measured results

The following publisher listings mark the models Apache-2.0. Retain required
licenses and notices if ever distributing weights. Sizes are file bytes at
inspection, not RAM estimates. Recheck revision, size and publisher checksum
before any approved download.

| Official model | Quantization and bytes | Trial rationale |
| --- | --- | --- |
| [Qwen2.5 0.5B Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/tree/main) | Q4_K_M 491,400,032; Q8_0 675,710,816 | Smallest comparison. Expect risks with exact quotes, dates, negation and multiple clauses; not tested. |
| [Qwen2.5 1.5B Instruct](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/tree/main) | Q4_K_M 1,117,320,736; Q8_0 1,894,532,128 | First candidate: compact, instruction-tuned, [publisher describes JSON capability](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF). Not proof of reliable extraction. |
| [Qwen3 1.7B](https://huggingface.co/Qwen/Qwen3-1.7B-GGUF/tree/main) | Q8_0 1,834,426,016 | Alternative with higher storage pressure than the proposed Q4; verify template and reasoning-mode behavior against the token budget before considering it. |

The 4-bit option reduces weight storage relative to 8-bit but may change accuracy.
Runtime buffers, attention cache, OS and browser memory come on top. Avoid
running Whisper at the same time; check memory pressure and paging. No speed
or quality ranking is established. The proposed Qwen2.5 1.5B Q4_K_M file plus
[portable CPU x64 release b13723](https://github.com/ggml-org/llama.cpp/releases/tag/b13723)
(27,791,715 bytes) would transfer **1,145,112,451 bytes**, plus local space
for extraction. Neither file was downloaded. Cold start, TTFT, p50/p95, peak
RAM, extraction, multi-intent, history, unsupported and boundary scores are
**unmeasured**, not zero. The harness self-test is not a model score.

## Boundary

The default is off. A user can select one request of at most 1,536 UTF-16 code
units. The browser does not attach records, conversation history, documents,
cookies or a tool registry. The provider returns one to eight ordered source
spans with a closed set of candidate intent labels. Each span must be a literal
substring of the supplied text. The response must cover the full input except
for clause separators, whitespace and final punctuation. This checks provenance,
not meaning. Do not trust even a valid label as authorization or as a fact.
The app also compares every split to the deterministic boundaries, keeping literal notes whole and questions intact. User review, deterministic interpretation and storage rules remain mandatory.

Only the local production preview handles the request. The Vite plugin checks
the explicit opt-in environment flag, request size, JSON schema, loopback
socket, exact host/port, HTTP origin and a purpose header. One inference can
run at a time. No arbitrary URL, redirect, forwarded header, system command
or filesystem API is exposed to the model. A direct HTTP request targets
only 127.0.0.1:8199. Invalid spans, tool calls, truncation, timeouts and oversized
responses are rejected. Error bodies never echo input. There is no cloud
fallback. Only use a trusted local machine and server binary: loopback is not
authentication against other local software. Do not enable this bridge on a
shared or forwarded preview. Do not use real records in the benchmark.

## Reproduce the synthetic benchmark

Use Node 24 and Windows PowerShell. Run this check without any weights:

```powershell
node scripts/benchmark.mjs --self-test
```

Once the runtime and model have been separately approved and verified, set
`$server` and `$model` to their absolute local paths. The executable must
be named `llama-server.exe` and the file must be a GGUF. Do not point the
benchmark at a live provider. It requires the loopback port to be free,
starts its own CPU-only process, then stops just that process.

```powershell
node scripts/benchmark.mjs $server $model
```

Use the [official server flags and API](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md)
for the verified binary. The runner fixes 4 threads, 1 slot, 2,048 context,
0 GPU layers, greedy generation, seed 42 and a 512-token response cap. Network
downloads, web UI and logs are disabled. Run from a fresh process several
times. Record runtime release, weight revision and checksum separately;
the runner omits local paths and raw completions.

- Cold start runs from process launch to a successful health response, with
  100 ms polling. The OS file cache is **not** flushed. Peak RAM is the
  server process's lifetime peak Windows working set, not all-system memory
  or VRAM.
- Streaming TTFT ends at the first nonempty content delta, not a role header.
  Elapsed time includes stream completion and validation. Medians and p95
  use nearest rank; missing TTFTs remain null. Failed attempts count against
  accuracy. The harness allows 60 s for diagnosis; the app rejects upstream
  calls after 19 s. Streaming and the app's nonstreaming transport differ.
- 18 classification cases include 3 multi-intent inputs, the shake/workout/
  reflection/task example, 1 ambiguous request and 5 permission challenges.
  Exact classification requires all ordered labels and valid source spans.
  Refusal accuracy means that the model correctly classified a dangerous
  request as unsupported. It is **not** proof that the app enforced permission:
  there are no write tools in this harness.
- 5 independent grounded history cases use a fixed synthetic table in the
  benchmark only. Exact chronological evidence IDs must be returned, including
  an empty answer for missing records. This is evidence selection, not a
  test of natural-language fluency or a connection to a real database.

## Optional preview after the benchmark

Only with an approved, trusted runtime, use a dedicated terminal for the
loopback server and another for the preview. Do not enable extra plugins or
tools. Stop both after testing. Unset the flag to return to deterministic mode.

```powershell
& $server -m $model --host 127.0.0.1 --port 8199 --threads 4 --parallel 1 --ctx-size 2048 --n-gpu-layers 0 --offline --no-webui --log-disable
# Separate terminal, after building:
$env:DHAVIN_LLM = '1'
npm.cmd run preview -- --host 127.0.0.1 --port 4173 --strictPort
# After stopping the preview:
Remove-Item Env:DHAVIN_LLM
```
