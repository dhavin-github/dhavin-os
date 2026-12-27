"""One in-memory WebM/Opus clip -> one JSON transcript. No remote fallback."""

import io
import json
import os
import sys

os.environ.update(
    HF_HUB_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1", HF_HUB_DISABLE_IMPLICIT_TOKEN="1"
)


def decode(clip):
    import av
    import numpy as np

    # Force the demuxer: no URL opening, playlists, codec auto-selection or files.
    if not clip.startswith(b"\x1a\x45\xdf\xa3") or b"webm" not in clip[:128]:
        raise ValueError
    maximum = 31 * 16000  # 30 s plus browser encoder padding
    samples = np.empty(maximum, dtype=np.float32)
    size = 0
    with av.open(io.BytesIO(clip), format="webm", mode="r") as source:
        if len(source.streams) != 1 or len(source.streams.audio) != 1:
            raise ValueError
        codec = source.streams.audio[0].codec_context
        if codec.name != "opus" or codec.channels not in (1, 2):
            raise ValueError
        resampler = av.AudioResampler(format="flt", layout="mono", rate=16000)
        for frame in source.decode(audio=0):
            # Real-time browser clocks can jump; bound actual decoded samples.
            frame.pts = None
            for chunk in resampler.resample(frame):
                end = size + chunk.samples
                if end > maximum:
                    raise ValueError
                samples[size:end] = chunk.to_ndarray().reshape(-1)
                size = end
    if size < 3200 or not np.isfinite(samples[:size]).all():
        raise ValueError
    return samples[:size]


def transcribe():
    clip = sys.stdin.buffer.read(1048577)
    if len(clip) > 1048576:
        raise ValueError
    audio = decode(clip)
    from faster_whisper import WhisperModel
    from huggingface_hub import snapshot_download
    from pathlib import Path

    cache = Path(snapshot_download("Systran/faster-whisper-small", local_files_only=True))
    if not all((cache / name).is_file() for name in ("model.bin", "tokenizer.json", "config.json")):
        raise ValueError
    model = WhisperModel(
        str(cache), device="cpu", compute_type="int8", cpu_threads=4,
        local_files_only=True,
    )
    segments, _ = model.transcribe(
        audio, language="en", beam_size=1, vad_filter=True, temperature=0,
        condition_on_previous_text=False,
    )
    text = "".join(segment.text for segment in segments).strip()
    if not text or len(text) > 8000:
        raise ValueError
    return text


if __name__ == "__main__":
    try:
        print(json.dumps({"text": transcribe()}))
    except Exception:
        # Tracebacks and model diagnostics may contain input or private paths.
        sys.exit(1)
