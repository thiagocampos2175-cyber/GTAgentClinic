"""
Latin American Spanish voices for the game's characters, on an Apple Silicon Mac: Chatterbox
Multilingual es-mx-latam (Resemble AI, MIT) through MLX. Each voice imitates a short recording of a
native speaker (voices/es/speakers.json). Installed by `npm run voices:es`.

The server (server/tts/spanishWorker.mjs) starts this file and talks to it in lines of JSON:

Two models take turns. The first (T3) turns text into 25 speech tokens a second, in the speaker's
manner; the second turns the tokens into sound. The es-mx-latam model's own decoder takes 20 passes
for that. Resemble AI's distilled one (Chatterbox Turbo, MIT) reads the same tokens and takes 2: on
an M1 the long way was two thirds of the work. Both speak from `voices.safetensors`, what setup.py
heard in the 26 recordings, so neither the recordings nor the models that listen are loaded here.

  in   {"id", "speaker", "text", "groups": [breath groups], "exaggeration", "seed"}
  out  {"type": "ready", "ms"}
       {"type": "done", "id", "pcm": base64 float32 at 24 kHz, "gaps": [seconds], "stats"}
       {"type": "fail", "id", "message"}

The model sometimes goes on after the last word, with noise or invented words. Three of its
attention heads follow the text while it speaks (Resemble AI's own analyzer uses the same three), so
`Reader` knows when the last word has been said: the model is stopped there and the sound is cut at
the first silence after it. The same reading says where each breath group ends ("gaps").
"""
import base64
import contextlib
import json
import os
import sys
import time
from pathlib import Path

os.environ["HF_HUB_OFFLINE"] = "1"  # everything is on disk

import mlx.core as mx
import mlx.nn as nn
import numpy as np

RATE = 24000
FRAMES = 25  # speech tokens per second
HEADS = {9: 2, 12: 15, 13: 11}
# after the last word: how long the model may take to close the sentence by itself
GRACE = 12


class Reader:
    """Where in the text the voice is, frame by frame."""

    def __init__(self, layers):
        self.rows = []
        self.on = False
        for i, head in HEADS.items():
            layers[i].self_attn = Spy(layers[i].self_attn, head, self)

    def start(self, first, size):
        self.first, self.size = first, size
        self.rows, self.step = [], []
        self.at = 0
        self.path = []
        self.done_at = None
        self.again = 0.0
        self.on = True

    def read(self):
        """call once per generated frame"""
        row = np.array(sum(self.step) / len(self.step), dtype=np.float32)
        self.step = []
        return self.follow(row)

    def follow(self, row):
        """`row` = how much each text token is being looked at in this frame"""
        n = len(self.path)
        row[n + 1 :] = 0
        # it reads on from where it was: a look far away (a repeated word, a comma) is not a jump
        low = max(0, self.at - 3)
        near = low + int(row[low : self.at + 11].argmax())
        if row[near] > 0.3 * row.max():
            self.at = near
        self.path.append(self.at)
        if self.done_at is None:
            if self.at >= self.size - 3:
                self.done_at = n
        else:
            self.again += float(row[:-5].max()) if self.size > 6 else 0.0
        return self.at

    @property
    def over(self):
        """the text has been read and the model is still talking, or it is starting again"""
        return self.done_at is not None and (len(self.path) - self.done_at > GRACE or self.again > 5)


class Spy(nn.Module):
    """an attention layer that also shows one head's look at the text"""

    def __init__(self, inner, head, reader):
        super().__init__()
        self.inner = inner
        self._head = head
        self._reader = [reader]

    def __call__(self, x, mask=None, cache=None):
        out = self.inner(x, mask=mask, cache=cache)
        r = self._reader[0]
        if r.on:
            a, h = self.inner, self._head
            q = a.q_proj(x[:1, -1:]).reshape(1, 1, a.n_heads, -1).transpose(0, 2, 1, 3)
            q = a.rope(q, offset=cache.offset - 1)[0, h, 0]
            keys = cache.state[0][0, h]
            w = mx.softmax((keys @ q).astype(mx.float32) * a.scale)
            r.step.append(w[r.first : r.first + r.size])
        return out


def quiet_runs(x, floor, shortest):
    """[start, end) samples of the silences of at least `shortest` seconds"""
    hop = RATE // 100
    n = len(x) // hop
    level = np.sqrt((x[: n * hop].reshape(n, hop) ** 2).mean(1)) if n else np.zeros(0)
    runs, start = [], None
    for i, low in enumerate([*(level < floor), False]):
        if low and start is None:
            start = i
        elif not low and start is not None:
            if i - start >= shortest * 100:
                runs.append((start * hop, i * hop))
            start = None
    return runs


def cut_tail(x, done):
    """`done` = seconds at which the last word was being said: end at the first silence after it"""
    if done is None or not len(x):
        return x
    floor = max(0.004, 0.1 * float(np.sqrt((x**2).mean())))
    for a, b in quiet_runs(x, floor, 0.12):
        if b / RATE > done and a / RATE > done - 0.25:
            return x[: min(b, a + int(0.18 * RATE))]
    return x


def quantized(module, weights):
    """load 8-bit weights: only the layers that were quantized have "scales\""""
    nn.quantize(module, group_size=64, bits=8, class_predicate=lambda path, m: hasattr(m, "to_quantized") and f"{path}.scales" in weights)
    module.load_weights(list(weights.items()), strict=False)
    module.eval()
    return module


def part(path, prefix):
    return {k[len(prefix) :]: v for k, v in mx.load(str(path)).items() if k.startswith(prefix)}


class Voice:
    def __init__(self, base):
        from mlx_audio.tts.models.chatterbox.chatterbox import Model
        from mlx_audio.tts.models.chatterbox.config import ModelConfig
        from mlx_audio.tts.models.chatterbox_turbo.models.s3gen.s3gen import S3Token2Wav

        # MLX makes arrays when they are used: of this model only the text half ever is
        self.model = Model(ModelConfig.from_dict(json.loads((base / "model" / "config.json").read_text())))
        self.model._init_text_tokenizers(base / "model")
        t3 = self.model.t3
        quantized(t3, t3.sanitize(part(base / "model" / "model.safetensors", "t3.")))
        self.decoder = quantized(S3Token2Wav(meanflow=True), part(base / "decoder" / "model.safetensors", "s3gen."))
        mx.eval(t3.parameters(), {k: v for k, v in self.decoder.parameters().items() if k != "speaker_encoder"})
        self.reader = Reader(t3.tfmr.model.layers)
        self.known = {}
        for k, v in mx.load(str(base / "voices.safetensors")).items():
            name, what = k.split("/")
            self.known.setdefault(name, {})[what] = v

    def tokens(self, text):
        # in lower case, as Resemble AI's own package reads it (mlx-audio would keep the capitals)
        return self.model._tokenize_text(text.lower(), "es")

    def speak(self, speaker, text, groups=(), exaggeration=0.5, cfg=0.5, temperature=0.8, seed=1):
        from mlx_audio.lm.models.cache import make_prompt_cache
        from mlx_audio.lm.sample_utils import apply_min_p, make_logits_processors, make_sampler
        from mlx_audio.tts.models.chatterbox.t3.cond_enc import T3Cond

        t0 = time.perf_counter()
        t3, hp = self.model.t3, self.model.t3.hp
        mx.random.seed(seed)
        known = self.known[speaker]
        cond = T3Cond(
            speaker_emb=known["manner"],
            cond_prompt_speech_tokens=known["manner_tokens"],
            emotion_adv=mx.ones((1, 1, 1)) * exaggeration,
        )
        toks = self.tokens(text)
        size = toks.shape[1] + 2
        toks = mx.concatenate([mx.full((1, 1), hp.start_text_token, dtype=mx.int32), toks, mx.full((1, 1), hp.stop_text_token, dtype=mx.int32)], axis=1)
        toks = mx.concatenate([toks, toks], axis=0)
        embeds = t3._prepare_inference_context(t3_cond=cond, text_tokens=toks, cfg_weight=cfg)
        first = embeds.shape[1] - size - 2  # what comes before the text; two start tokens come after it

        r = self.reader
        r.start(first, size)
        cache = make_prompt_cache(t3.tfmr)
        sample = make_sampler(temp=1.0, top_p=1.0)
        # nobody takes longer than this to say it: 8 letters a second
        limit = int(FRAMES * (2 + len(text) / 8))
        penalty = make_logits_processors(logit_bias=None, repetition_penalty=1.2, repetition_context_size=limit + 1)
        said = [hp.start_speech_token]
        hidden = t3.tfmr.model(inputs=None, input_embeddings=embeds, cache=cache)
        why = "limit"
        for step in range(limit):
            both = t3.speech_head(hidden[:, -1:, :]).squeeze(1)
            logits = both[:1] + cfg * (both[:1] - both[1:2])
            for p in penalty:
                logits = p(mx.array([said], dtype=mx.int32), logits)
            logits = apply_min_p(logits.astype(mx.float32) / temperature, 0.05)
            mx.eval(logits, *r.step)
            at = r.read()
            if r.over:
                why = "cut"
                break
            # not before the last word, nor sooner than anyone could say it (25 letters a second)
            if (size > 5 and at < size - 3) or step < len(text):
                logits[:, hp.stop_speech_token] = -1e9
            token = int(sample(logits - mx.logsumexp(logits, axis=-1, keepdims=True))[0])
            if token == hp.stop_speech_token:
                why = "end"
                break
            said.append(token)
            e = t3.speech_emb(mx.array([[token]])) + t3.speech_pos_emb.get_fixed_embedding(step + 1)
            hidden = t3.tfmr.model(inputs=None, input_embeddings=mx.concatenate([e, e], axis=0), cache=cache)
        r.on = False
        self.said = said[1:]
        t1 = time.perf_counter()
        speech = mx.array([[t for t in said[1:] if t < hp.start_speech_token]], dtype=mx.int32)
        ref = {k: known[k] for k in ("prompt_token", "prompt_feat", "embedding")}
        ref["prompt_token_len"] = mx.array([ref["prompt_token"].shape[1]])
        wav = np.array(self.decoder.inference(speech, ref_dict=ref)[0], dtype=np.float32).reshape(-1)
        mx.clear_cache()
        done = None if r.done_at is None else r.done_at / FRAMES
        x = cut_tail(wav, done)
        stats = {"seconds": round(len(x) / RATE, 2), "cut": round((len(wav) - len(x)) / RATE, 2), "stop": why, "read": r.done_at is not None, "ms": round((time.perf_counter() - t0) * 1000), "voice_ms": round((time.perf_counter() - t1) * 1000)}
        return x, self.gaps(groups, r.path, x), stats

    def gaps(self, groups, path, x):
        """the quietest moment around the end of each breath group but the last"""
        out = []
        hop = RATE // 50
        for i in range(1, len(groups)):
            upto = self.tokens(" ".join(groups[:i])).shape[1]
            frame = next((k for k, at in enumerate(path) if at > upto), None)
            if frame is None:
                continue
            a = max(0, int((frame / FRAMES - 0.3) * RATE))
            b = min(len(x) - hop, int((frame / FRAMES + 0.3) * RATE))
            if b <= a:
                continue
            best = min(range(a, b, hop), key=lambda s: float((x[s : s + hop] ** 2).sum()))
            if not out or best / RATE > out[-1] + 0.2:
                out.append(round((best + hop / 2) / RATE, 3))
        return out


def main():
    base = Path(sys.argv[1])
    out = sys.stdout
    say = lambda **m: print(json.dumps(m), file=out, flush=True)
    t = time.perf_counter()
    with contextlib.redirect_stdout(sys.stderr):  # the library prints, and stdout is the protocol
        voice = Voice(base)
    say(type="ready", ms=round((time.perf_counter() - t) * 1000))
    for line in sys.stdin:
        m = json.loads(line)
        try:
            with contextlib.redirect_stdout(sys.stderr):
                x, gaps, stats = voice.speak(m["speaker"], m["text"], m.get("groups", []), m.get("exaggeration", 0.5), seed=m.get("seed", 1) & 0x7FFFFFFF)
            say(type="done", id=m["id"], pcm=base64.b64encode(x.tobytes()).decode(), gaps=gaps, stats=stats)
        except Exception as e:
            say(type="fail", id=m["id"], message=f"{type(e).__name__}: {e}")


if __name__ == "__main__":
    main()
