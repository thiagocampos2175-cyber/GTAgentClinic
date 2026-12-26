"""
Downloads what engine.py needs into <folder>/{model,decoder,tokenizer,speakers}, and listens once to the
recordings (voices.safetensors), so the game never has to load the models that do it. Exact versions, checked by
SHA-256. Weights are safetensors (numbers only) and no downloaded code is run. Safe to run again:
what is already there and intact is kept. Run by scripts/voices-es.mjs.
"""
import hashlib
import io
import json
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
import soxr
from huggingface_hub import HfFileSystem, hf_hub_download

RATE = 24000
# groxaxo: Resemble AI's es-mx-latam weights (MIT) at 8 bits, for MLX
FILES = {
    "model": ("groxaxo/Chatterbox-Multilingual-es-mx-latam-MLX-8bit", "5b709c52d98b51d07fe54f1110e2dccb8b953a51", {
        "model.safetensors": "35c2653a76fd5ba5f1643ae641638a20eb18e115a4b810999e05000044e50a79",
        "tokenizer.json": "69632f47220a788a52ce2661d096453c5655e9bf25289d89a8d832c46ee07dbf",  # check-secrets:allow (a checksum)
        "config.json": "8ad90b69233beecea2d32868a40d099b7c2879f16391e21c9bd3e55608d8cd1f",
    }),
    # Resemble AI's Chatterbox Turbo (MIT) at 8 bits: only its fast sound decoder is used
    "decoder": ("mlx-community/chatterbox-turbo-8bit", "2f2e21a03863f86a1274d1060dcc188e7cde77e1", {
        "model.safetensors": "cbfe447b04d11bb2d877f1305c37945ca109ffcf74a982a533e4baa40f273ba2",
    }),
    "tokenizer": ("mlx-community/S3TokenizerV2", "e0c9886f0e1c35ae85b1f27277416fb19fc72bec", {
        "model.safetensors": "928726bc1f206a613d36b8f49e297eae9c5593a21bf9b92ddfe2c23f85eb92cc",
        "config.json": "8591fcc0eaae8c2bbfc69cf9d439933ecdf2d58cb9be63d00ce88736c4f2aa9d",
    }),
}


def sha256(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def weights(base):
    for folder, (repo, revision, files) in FILES.items():
        for name, want in files.items():
            path = base / folder / name
            if path.exists() and sha256(path) == want:
                continue
            print(f"  {repo}: {name}", flush=True)
            hf_hub_download(repo, name, revision=revision, local_dir=base / folder)
            if sha256(path) != want:
                path.unlink()
                sys.exit(f"{repo}/{name} is not the expected file (SHA-256 differs); it was deleted.")
    # a table for Chinese text: without one here, mlx-audio looks for it online at every start
    (base / "model" / "Cangjie5_TC.json").write_text("[]")


def trimmed(x, keep=0.02):
    """without the silence around it"""
    hop = RATE // 100
    level = np.sqrt((x[: len(x) // hop * hop].reshape(-1, hop) ** 2).mean(1))
    loud = np.flatnonzero(level > level.max() * 0.018)
    pad = int(keep * RATE)
    return x[max(0, loud[0] * hop - pad) : (loud[-1] + 1) * hop + pad]


def speakers(base):
    import pyarrow.parquet as pq

    out = base / "speakers"
    out.mkdir(parents=True, exist_ok=True)
    spec = json.loads((Path(__file__).parent / "speakers.json").read_text())
    for prefix, src in spec["files"].items():
        todo = {s: rows for s, rows in spec["speakers"].items() if s.startswith(prefix) and not (out / f"{s}.wav").exists()}
        if not todo:
            continue
        print(f"  {src['repo']}: {len(todo)} speakers", flush=True)
        with HfFileSystem().open(f"datasets/{src['repo']}@{src['revision']}/{src['file']}", block_size=2**23) as f:
            table = pq.ParquetFile(f).read_row_group(0, columns=["audio", "speaker_id"])
        for s, rows in todo.items():
            parts = []
            for r in rows:
                row = table.slice(r, 1).to_pylist()[0]
                assert str(row["speaker_id"]) == s.split("_")[-1], s
                x, rate = sf.read(io.BytesIO(row["audio"]["bytes"]), dtype="float32")
                parts += [trimmed(soxr.resample(x, rate, RATE)), np.zeros(RATE // 4, np.float32)]
            x = np.concatenate(parts[:-1])
            tmp = out / f"{s}.part.wav"
            sf.write(tmp, x / np.abs(x).max() * 0.8, RATE)
            tmp.rename(out / f"{s}.wav")


def listen(base):
    """What the engine needs to know about each speaker: their manner of speaking and the sound of their voice."""
    out = base / "voices.safetensors"
    names = sorted(json.loads((Path(__file__).parent / "speakers.json").read_text())["speakers"])
    import mlx.core as mx

    if out.exists() and {k.split("/")[0] for k in mx.load(str(out))} == set(names):
        return
    import huggingface_hub
    from mlx_audio.tts.models.chatterbox.chatterbox import Model

    # the library would look its tokenizer up online: it gets the copy checked above
    huggingface_hub.snapshot_download = lambda **_: str(base / "tokenizer")
    model = Model.from_pretrained(str(base / "model"))
    known = {}
    for i, name in enumerate(names, 1):
        print(f"  listening to speaker {i} of {len(names)}", flush=True)
        x, _ = sf.read(base / "speakers" / f"{name}.wav", dtype="float32")
        whole = model.prepare_conditionals(mx.array(x), RATE)
        # five seconds are enough for the sound of the voice, and the decoder works half as much as with ten
        short = model.prepare_conditionals(mx.array(x[: 5 * RATE]), RATE)
        known[f"{name}/manner"] = whole.t3.speaker_emb
        known[f"{name}/manner_tokens"] = whole.t3.cond_prompt_speech_tokens
        for k in ("prompt_token", "prompt_feat", "embedding"):
            known[f"{name}/{k}"] = short.gen[k]
        mx.eval(*known.values())
    tmp = base / "voices.part.safetensors"
    mx.save_safetensors(str(tmp), known)
    tmp.rename(out)


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    weights(folder)
    speakers(folder)
    listen(folder)
    print("  done", flush=True)
