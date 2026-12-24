"""Placeholder narration: a synthetic voice reads the draft lines so we can judge pacing before members record.
Writes one MP3 per line plus words.json (each word's start and end in seconds, from the TTS word boundaries),
which assemble.py uses to time emphasis (zooms, blinks) to the words.   python tts.py part02 <out dir>
Uses edge-tts (Microsoft's online neural voices). The text sent is only the public narration script."""
import asyncio, json, os, sys
import edge_tts

VOICE, RATE = "en-US-AndrewNeural", "-4%"

LINES = {
    "opening": [
        (0.5, "A patient arrives with a head injury, and needs brain surgery."),
        (8.6, "First, he gets an MRI scan."),
        (13.9, "It maps his brain in detail, and the surgeons plan exactly where to operate."),
        (20.6, "Then the operation begins."),
        (27.3, "As the instruments press, and tissue is removed, the brain moves, by several millimetres."),
        (34.2, "By the end, the scan no longer matches the brain on the table."),
        (38.6, "So how can we show where it may have moved?"),
    ],
    "part02": [
        # (start on the part's clock, s; text)
        (0.5, "During surgery, there is no new MRI. Only ultrasound."),
        (6.5, "The public RESECT dataset gives us points that experts marked at the same spot, once in the MRI, and once in the ultrasound."),
        (13.6, "Some pairs are almost ten millimetres apart."),
        (16.6, "Others, less than two."),
        (19.4, "Fifteen pairs before resection, and twelve after."),
        (24.4, "So this is all we have. One detailed scan from before,"),
        (28.6, "and a dozen matched points from during."),
        (32.0, "How do we show what may have moved in between?"),
    ],
}


async def say(text, path, tries=8):
    for n in range(tries):                # the service sometimes drops a connection: wait and retry
        try:
            return await say_once(text, path)
        except Exception as e:
            if n == tries - 1:
                raise
            print(f"  tts retry {n + 1}: {type(e).__name__}", file=sys.stderr)
            await asyncio.sleep(4 + 6 * n)


async def say_once(text, path):
    words = []
    c = edge_tts.Communicate(text, VOICE, rate=RATE, boundary="WordBoundary")
    with open(path, "wb") as f:
        async for ch in c.stream():
            if ch["type"] == "audio":
                f.write(ch["data"])
            elif ch["type"] == "WordBoundary":
                words.append((ch["text"], ch["offset"] / 1e7, (ch["offset"] + ch["duration"]) / 1e7))
    return words


async def main(part, out):
    os.makedirs(out, exist_ok=True)
    meta = []
    lines = LINES[part] if part in LINES else json.load(open(os.path.join(os.path.dirname(__file__), 'lines', part + '.json'), encoding='utf8'))
    for i, (t0, text) in enumerate(lines):
        path = os.path.join(out, f"line{i:02d}.mp3")
        w = await say(text, path)
        meta.append({"start": t0, "file": path, "text": text, "words": [[a, t0 + b, t0 + c] for a, b, c in w]})
        print(f"{t0:5.1f}-{t0 + w[-1][2]:5.1f}  {text}")
    json.dump(meta, open(os.path.join(out, "words.json"), "w"), indent=1)


if __name__ == "__main__":
    asyncio.run(main(sys.argv[1], sys.argv[2]))
