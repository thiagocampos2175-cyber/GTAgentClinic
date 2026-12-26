"""
How fast this computer makes the Spanish voices: `npm run voices:es:test`. Prints a table and, last,
one line of JSON. "x" = seconds of work per second of speech: under 1 it keeps ahead of the listener.
With --wav <folder> it also keeps the clips.
"""
import json
import platform
import subprocess
import sys
import time
from pathlib import Path

import mlx.core as mx

from engine import RATE, Voice

LINES = [
    ("corta", "col_f_2484", "Buenas noches, doctor.", 0.5),
    ("media", "col_m_8784", "Me duele el pecho desde hace dos horas y se me va al brazo.", 0.5),
    ("larga", "chi_m_3397", "Tomo una pastilla para la presión y otra para dormir. Anoche no pude descansar nada, y hoy al subir las escaleras tuve que parar tres veces.", 0.5),
    ("dolor", "col_f_1523", "¡Ay, doctor! Me duele muchísimo aquí abajo, a la derecha. ¡No me apriete, por favor!", 0.75),
    ("disnea", "col_m_8784", "Me falta el aire. No puedo, no puedo dormir acostado. Tengo que sentarme en la cama.", 0.75),
]


def main():
    base = Path(sys.argv[1])
    keep = Path(sys.argv[sys.argv.index("--wav") + 1]) if "--wav" in sys.argv else None
    chip = subprocess.run(["/usr/sbin/sysctl", "-n", "machdep.cpu.brand_string", "hw.memsize"], capture_output=True, text=True).stdout.split("\n")
    info = {"chip": chip[0], "memory_gb": round(int(chip[1]) / 2**30) if len(chip) > 1 and chip[1] else None, "macos": platform.mac_ver()[0], "gpu": mx.metal.is_available()}
    print(f"  {info}", flush=True)
    t = time.perf_counter()
    voice = Voice(base / "model", base / "speakers", base / "tokenizer")
    info["load_s"] = round(time.perf_counter() - t, 1)
    t = time.perf_counter()
    voice.speaker(LINES[0][1])
    info["speaker_s"] = round(time.perf_counter() - t, 1)
    voice.speak(LINES[0][1], "Hola, buenos días.")  # the first run compiles
    rows = []
    # three rounds: a Mac without a fan slows down as it warms up
    for turn in range(3):
        for name, who, text, feeling in LINES:
            voice.speaker(who)
            t = time.perf_counter()
            x, gaps, stats = voice.speak(who, text, [], feeling, seed=turn + 1)
            s = time.perf_counter() - t
            rows.append({"round": turn + 1, "line": name, "work_s": round(s, 2), "x": round(s / max(0.1, len(x) / RATE), 2), **stats})
            print("  {round} {line:7} trabajo {work_s:5.2f} s  audio {seconds:5.2f} s  x{x:.2f}  recorte {cut:.2f} s  fin {stop}".format(**rows[-1]), flush=True)
            if keep:
                import soundfile as sf

                keep.mkdir(parents=True, exist_ok=True)
                sf.write(keep / f"{name}-{turn + 1}.wav", x, RATE)
    info["x"] = round(sum(r["work_s"] for r in rows) / sum(r["seconds"] for r in rows), 2)
    info["peak_gb"] = round(mx.get_peak_memory() / 1e9, 1)
    print(json.dumps({**info, "rows": rows}))


if __name__ == "__main__":
    main()
