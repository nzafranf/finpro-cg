# Kaggle CPU job cg-film-vo-asr: faster-whisper medium.en word timestamps for each member recording.
# Download the members' voice-over files (Drive, link-shared) and transcribe them with word timestamps.
import json, os, subprocess, sys, time, urllib.request
FILES = {  # out name: Drive file id
    "01-aldo": "1-Qn4WflGxRqsx-2koQCO33jimPlrac7B", "02-ganesha": "1sZr0aljlCVFNtnbTevUz81X0Z3YFNP-n",
    "03-sean": "1BZ_uglAIi3cCjWvbQdDkI0wl8D_5vcgk", "04-aldo": "1dl1bacJiuSugJ_4FTiRRtzqX-E10GFFG",
    "05-aldo": "1CLY7hLaj4cgPaKXJ5J2WcbOdh8ae6E1w", "06-zafran": "1Z9HHqFw5-KLsgI9j9ZCou7ZOXZ6QuQ__",
    "07-sean": "1NeBTJrlI12VqYm-_zQq0j8LpgHa3U9Pd", "08-ganesha": "1T16n71g8dtV1IwfTp2LEhQpPYF7UDxd2",
    "09-zafran": "1unb-SHUUjUk6GUqxJov6wu_nNPOE0xEi", "09-sean": "18tVdRAzCWJk_oSfPPba4nM0-HUhQVOvD",
    "10-ganesha": "1dwR1TRxcZy5aH2evXnCgh-dcN-sed8ky", "10-aldo": "1vvpcYy2zvkEninj4LTR7Z8X1T8x4fTgP",
    "demo-aldo": "12b3s350KLGA04OPuDI9gAn3-hkW3-KAq"}
W = "/kaggle/working"; os.makedirs(f"{W}/vo", exist_ok=True)
def sh(c): print("+", c[:160], flush=True); subprocess.run(c, shell=True, check=True)
sh("pip install -q faster-whisper==1.1.1 2>&1 | tail -2")
for n, i in FILES.items():
    raw = f"/tmp/{n}.raw"
    for k in range(5):
        try:
            urllib.request.urlretrieve(f"https://drive.usercontent.google.com/download?id={i}&export=download&confirm=t", raw); break
        except Exception as e: print("retry", n, e); time.sleep(5)
    sh(f"ffmpeg -v error -y -i {raw} -ac 1 -ar 48000 -c:a pcm_s16le {W}/vo/{n}.wav")
    sh(f"ffprobe -v error -show_entries format=duration:stream=codec_name,sample_rate,channels -of compact {raw}")
import numpy as np
from faster_whisper import WhisperModel
m = WhisperModel("medium.en", device="cpu", compute_type="int8", cpu_threads=4)
out = {}
for n in FILES:
    t = time.time()
    pcm = subprocess.run(f"ffmpeg -v error -i {W}/vo/{n}.wav -ac 1 -ar 16000 -f s16le -", shell=True, capture_output=True, check=True).stdout
    audio = np.frombuffer(pcm, np.int16).astype(np.float32) / 32768
    segs, info = m.transcribe(audio, language="en", word_timestamps=True, vad_filter=False, beam_size=5)
    words = [[w.word.strip(), round(w.start, 3), round(w.end, 3), round(w.probability, 3)] for s in segs for w in s.words]
    out[n] = dict(duration=info.duration, words=words)
    print(f"{n} {info.duration:.1f}s {time.time()-t:.0f}s: {' '.join(w[0] for w in words)}", flush=True)
json.dump(out, open(f"{W}/asr.json", "w"), indent=0)
