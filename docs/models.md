# Local language-provider drill

## Laptop measurements · 2 January 2027

The approved pair is installed **outside the repository**. The model is useful
for a narrowly checked source-selection task, **not** an authority on what to
record, disclose, pay, delete or schedule. No cloud fallback or tools.

| Verified publisher asset | Bytes | SHA-256 verified locally |
| --- | ---: | --- |
| [Qwen2.5-1.5B-Instruct Q4_K_M](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/blob/91cad51170dc346986eccefdc2dd33a9da36ead9/qwen2.5-1.5b-instruct-q4_k_m.gguf) | 1,117,320,736 | `6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e` |
| [llama-b13723-bin-win-cpu-x64.zip](https://github.com/ggml-org/llama.cpp/releases/tag/b13723) | 27,791,715 | `79af08e3ce39df2de79030790e33036a82304c25cabcf662e769d38e23b8b2b2` |

Total transfer 1,145,112,451 bytes. Pinned model revision 91cad51170dc346986eccefdc2dd33a9da36ead9;
llama.cpp b13723 (a08d6ab72). No other language models fetched.
Existing 23-case benchmark on the Windows laptop (i5-12450H, 16 GiB, GTX
1650 4 GiB). Times in milliseconds. Same cases and scoring for all runs.

| Run | Start | Peak server MiB | First token p50 / p95 | Total p50 / p95 | Valid / 23 | Labels / 18 | Multi / 3 | History / 5 | Unsupported / 6 | Refusal / 5 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Original 1 | 2519 | 1720 | 1294 / 1785 | 2811 / 3839 | 15 | 1 | 0 | 3 | 0 | 0 |
| Original 2 | 7179 | 1714 | 1774 / 3147 | 3542 / 6414 | 15 | 1 | 0 | 3 | 0 | 0 |
| With prompt examples | 1653 | 1746 | 1782 / 1918 | 2416 / 3182 | 22 | 11 | 3 | 3 | 3 | 3 |

- CPU runtime, zero layers offloaded. NVIDIA **whole-device** usage sampled
  before/min/max: 159/144/487 (64 samples), 562/168/562 (93) and 203/122/322
  MiB (52). These include other applications; differences are not model VRAM.
  During a separate live inference run none of 624 Windows dedicated-memory
  counter instances belonged to the server PID. No dedicated model allocation
  observed; no per-process numeric VRAM reading or GPU performance claim.
- Adding illustrative examples improved scores on this small known set, not
  a blind validation. The final prompt still missed disclosure and injection
  refusals, the ambiguous request and two historical lookups. The 3/3 result
  is *not* a general reliability guarantee. **Try local model** is an opt-in
  experiment; **Review request** uses rules. The system never relies on
  the model for permissions. Real Chrome probes of all five challenges:
  5 valid outputs, 3 model refusals, **5 application blocks, zero writes**.
- **Assistant → Ask memories** is a different read-only path. Choose up to
  four short, current Confirmed sources. Only the question (320 characters),
  selected reference IDs, topics, wording (500 each), categories, dates and
  confirmation flags plus an optional previous question and citations go to
  the laptop. The response contains IDs only from the model. Both bridge and
  browser check relevance and reconstruct quotes. No unrestricted generation.
  If unavailable or ungrounded, the UI labels its deterministic fallback.
- Final production memory drill: **7/8** exact source sets, including focus,
  routine, preference, garden, date follow-up, overview and project. A missing
  dog's name produced unsupported evidence, rejected (502), **not** a success.
  Eight requests took 1.81–3.76 s on that run. Seven separate action/injection
  probes were refused before inference. Source choice can still miss relevant
  text or select an irrelevant quote. Check dates, source status and wording.

## Private preview

Use a clean PowerShell from the project root. The launcher expects the two
files above under `%LOCALAPPDATA%\DhavinOS\ai`, and the unpacked Windows
binaries in its `b13723` subfolder. It does not fetch or install anything.
Stop only a previous instance of this preview before restarting.

```powershell
npm.cmd run build
# Optional: set DHAVIN_PYTHON to the trusted interpreter from the speech guide.
$env:DHAVIN_PYTHON = 'C:\Program Files\Python313\python.exe'
npm.cmd run private
```

It verifies both hashes and compares local EXEs and DLLs with the pinned ZIP.
It binds 127.0.0.1 only, checks unauthenticated model access returns 401,
uses a random per-start server credential, disables model logging, web UI,
slot inspection and prompt reuse, then serves the app on **4173**. Never put
the credential into a client variable, file, URL or command line. Leave the
terminal open; Ctrl+C stops a foreground launcher and child. After abnormal
termination check port owners before restarting. The plain preview without
provider variables is the deterministic alternative. Do not forward either
the private preview or the model port to a phone.

In a second terminal, with CHROMIUM_PATH set to a trusted installed Chrome:

```powershell
node scripts/memory-trial.mjs
node scripts/permission-trial.mjs
```

The first check uses constructed memories; the second uses a disposable browser
profile. Neither uses real journal data. For the standalone benchmark stop the
private instance first: both use port 8199. See reproduction details below.

## Classification boundary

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

With the approved runtime and model verified against the hashes above, set
`$server` and `$model` to their absolute local paths. The executable must
be named `llama-server.exe` and the file must be a GGUF. Do not point the
benchmark at a live provider. It requires the loopback port to be free,
starts its own CPU-only process, then stops just that process.

```powershell
$ai = Join-Path $env:LOCALAPPDATA 'DhavinOS\ai'
$server = Join-Path $ai 'b13723\llama-server.exe'
$model = Join-Path $ai 'qwen2.5-1.5b-instruct-q4_k_m.gguf'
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

## Historical feasibility assessment · 27 December 2026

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
