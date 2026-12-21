"""Writes the HyperFrames composition for the paper video: brag-output/composition/.

    python -B video/hf_assets.py      # media first
    python -B video/hf_build.py       # index.html and compositions/*.html

Every number on screen is read here from the project's result files, so the video and the report
cannot drift apart. Scene slots follow brag-output/brag-plan.md.
"""
import json
import re
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
OUT = ROOT / 'brag-output' / 'composition'
W, H = 1920, 1080

# ------------------------------------------------------------------ numbers from the project

def load(name):
    return json.loads((ROOT / name).read_text('utf-8'))


NAMES = re.findall(r'\\author\{([^}-]+?)\s*-', (ROOT / 'report.tex').read_text('utf-8'))
WHO = {'Aldo': NAMES[0], 'Zafran': NAMES[1], 'Sean': NAMES[2], 'Ganesha': NAMES[3]}
PAIRS = json.loads((HERE / 'pairs.json').read_text())
SENS = load('sensitivity-results.json')
MEANS = {s: {k: float(np.mean([r[k] for r in SENS[s]['rows']])) for k in ('identity', 'translation', 'held')}
         for s in ('before', 'after')}
R9 = SENS['after']['rows'][8]
CMP = {(r['stage'], r['cut']): r for r in load('compare.json')['summary']}
ACC = load('accuracy.json')
STD = next(r for r in ACC['steps'] if r['step'] == .75)
TIMES = {(t['name'], t['skip']): t['median'] for t in load('accuracy-times.json')['times'] if t['group'] == 'step'}
SKIP = load('skipping.json')
SAMPLES = load('figures/raw/samples.json')
SAMPLES_MEAN = {k: float(np.mean(SAMPLES[k])) for k in ('plain', 'skip')}

# ------------------------------------------------------------------ shared look

CSS = """
#root { position: absolute; inset: 0; background: #080d13; overflow: hidden;
  font-family: 'Roboto', sans-serif; color: #e9f0f6; }

.kicker { position: absolute; left: 96px; top: 64px; font: 500 24px 'IBM Plex Mono', monospace;
  color: #a5b3c1; letter-spacing: .02em; white-space: nowrap; }
.kicker b { color: #6aead5; font-weight: 500; margin-right: 14px; }
.who { position: absolute; left: 96px; bottom: 56px; font: 400 24px 'Roboto', sans-serif; color: #b3bfca; }
.kicker, .who, .src { text-shadow: 0 0 12px #080d13, 0 0 5px #080d13, 0 0 2px #080d13; }
.label { position: absolute; font: 400 28px 'Roboto', sans-serif; color: #e9f0f6; text-align: center;
  white-space: nowrap; }
.note { position: absolute; font: 400 26px 'Roboto', sans-serif; color: #a5b3c1; text-align: center; white-space: nowrap; }
.cap { position: absolute; left: 0; right: 0; bottom: 150px; text-align: center; font: 400 32px 'Roboto', sans-serif;
  color: #e9f0f6; white-space: nowrap; text-shadow: 0 0 14px #080d13, 0 0 6px #080d13, 0 0 2px #080d13; }
.side { position: absolute; left: 96px; width: 640px; font: 400 44px 'Roboto', sans-serif; line-height: 1.2; color: #e9f0f6;
  white-space: normal; text-align: left; }
.src { position: absolute; right: 96px; bottom: 56px; font: 400 22px 'IBM Plex Mono', monospace; color: #b3bfca; }
.pane { position: absolute; overflow: hidden; z-index: 1; }
.kicker, .who, .label, .note, .cap, .src, .side, .chips, .num, .head, table.t { z-index: 5; }
.pane .inner { position: absolute; inset: 0; }
.pane video, .pane img { position: absolute; left: 0; top: 0; width: 100%; height: 100%; object-fit: cover; }
.chips { position: absolute; left: 0; right: 0; text-align: center; font: 400 26px 'Roboto', sans-serif; color: #e9f0f6;
  white-space: nowrap; }
.chips i { display: inline-block; width: 22px; height: 14px; border-radius: 3px; margin: 0 10px 0 34px; vertical-align: 1px; }
.num { position: absolute; text-align: center; white-space: nowrap; }
.num .v { font: 300 108px 'IBM Plex Mono', monospace; color: #e9f0f6; letter-spacing: -.02em; }
.num .v.aqua { color: #6aead5; } .num .v.amber { color: #ffb033; }
.num .d { margin-top: 10px; font: 400 26px 'Roboto', sans-serif; color: #a5b3c1; }
.head { position: absolute; left: 0; right: 0; text-align: center; font: 400 40px 'Roboto', sans-serif; color: #e9f0f6; white-space: nowrap; }
table.t { position: absolute; border-collapse: collapse; font: 400 30px 'Roboto', sans-serif; color: #e9f0f6; }
table.t th { font: 400 22px 'Roboto', sans-serif; color: #a5b3c1; text-align: right; padding: 0 0 16px 56px;
  border-bottom: 2px solid #27333f; white-space: nowrap; }
table.t th:first-child, table.t td:first-child { text-align: left; padding-left: 0; }
table.t td { text-align: right; padding: 22px 0 0 56px; font-family: 'IBM Plex Mono', monospace; white-space: nowrap; }
table.t td:first-child { font-family: 'Roboto', sans-serif; color: #e9f0f6; }
table.t td.best { color: #6aead5; }
"""
TEAL, AMBER, VIOLET = '#33e6cc', '#ffb033', '#a885f5'   # compare-shader.js and the viewer's rings


class Scene:
    """Collects markup and tweens for one sub-composition."""

    def __init__(self, sid, dur, kicker=None, who=None, chrome_end=None):
        self.sid, self.dur, self.html, self.js, self.n = sid, dur, [], [], 0
        end = chrome_end or dur
        if kicker:
            num, name = kicker
            self.text(f'<b>{num}</b>{name}', 0.3, end - 0.3, cls='kicker', enter='type')
        if who:
            self.text(who, 0.6, end - 0.6, cls='who', enter='fade')

    def id(self, stem):
        self.n += 1
        return f'{self.sid}-{stem}{self.n}'

    def text(self, body, start, dur, cls='label', style='', enter='blur', exit=True):
        """A timed text element. enter: blur (line), words (per word), type, fade."""
        i = self.id('t')
        inner = body
        if enter == 'words':
            inner = ' '.join(f'<span class="w">{w}</span>' for w in body.split(' '))
        self.html.append(f'<div id="{i}" class="clip {cls}" style="{style}" data-start="{start:.3f}" '
                         f'data-duration="{dur:.3f}" data-track-index="5">{inner}</div>')
        if enter == 'words':
            self.js.append(f'tl.fromTo("#{i} .w", {{opacity: 0, filter: "blur(6px)"}}, {{opacity: 1, filter: "blur(0px)", '
                           f'duration: 0.13, stagger: 0.067, ease: "power4.out"}}, {start + .05:.3f});')
        elif enter == 'type':
            self.js.append(f'tl.fromTo("#{i}", {{clipPath: "inset(0 100% 0 0)"}}, {{clipPath: "inset(0 0% 0 0)", '
                           f'duration: 0.6, ease: "power2.inOut"}}, {start:.3f});')
        elif enter == 'fade':
            self.js.append(f'tl.fromTo("#{i}", {{opacity: 0}}, {{opacity: 1, duration: 0.5, ease: "power2.out"}}, {start:.3f});')
        else:
            self.js.append(f'tl.fromTo("#{i}", {{opacity: 0, filter: "blur(8px)"}}, {{opacity: 1, filter: "blur(0px)", '
                           f'duration: 0.2, ease: "power4.out"}}, {start + .02:.3f});')
        if exit:
            self.js.append(f'tl.to("#{i}", {{opacity: 0, filter: "blur(6px)", duration: 0.18, ease: "power2.in"}}, '
                           f'{start + dur - 0.22:.3f});')
        return i

    def media(self, src, x, y, w, h, start, dur, media_start=0.0, enter='blur', exit=True, push=None, image=False):
        """A video (or still) in an untimed wrapper that carries moves and fades."""
        wrap, i = self.id('p'), self.id('v')
        if image:
            tag = (f'<img id="{i}" class="clip" src="assets/{src}" alt="" data-start="{start:.3f}" '
                   f'data-duration="{dur:.3f}" data-hf-media-start-basis="local" data-track-index="2">')
        else:
            tag = (f'<video id="{i}" class="clip" src="assets/{src}" muted playsinline data-start="{start:.3f}" '
                   f'data-duration="{dur:.3f}" data-media-start="{media_start:.3f}" data-hf-media-start-basis="local" '
                   f'data-track-index="1"></video>')
        # An untimed inner layer carries the push, so the timed media element itself is never transformed.
        self.html.append(f'<div id="{wrap}" class="pane" style="left:{x}px;top:{y}px;width:{w}px;height:{h}px">'
                         f'<div class="inner">{tag}</div></div>')
        if enter == 'blur':
            self.js.append(f'tl.fromTo("#{wrap}", {{opacity: 0, filter: "blur(10px)"}}, {{opacity: 1, filter: "blur(0px)", '
                           f'duration: 0.45, ease: "power3.out"}}, {start:.3f});')
        elif enter == 'rise':
            self.js.append(f'tl.fromTo("#{wrap}", {{opacity: 0, y: 40}}, {{opacity: 1, y: 0, duration: 0.7, ease: "expo.out"}}, {start:.3f});')
        elif enter == 'cut':
            self.js.append(f'tl.set("#{wrap}", {{opacity: 1}}, {start:.3f});')
        if push:
            s0, s1 = push
            self.js.append(f'tl.fromTo("#{wrap} .inner", {{scale: {s0}}}, {{scale: {s1}, duration: {dur:.3f}, ease: "none"}}, {start:.3f});')
        if exit:
            self.js.append(f'tl.to("#{wrap}", {{opacity: 0, filter: "blur(8px)", duration: 0.25, ease: "power2.in"}}, {start + dur - 0.3:.3f});')
        return wrap

    def raw(self, html, js=''):
        self.html.append(html)
        if js:
            self.js.append(js)

    def chips(self, items, y, start, dur):
        body = ''.join(f'<i style="background:{c}"></i>{t}' for c, t in items)
        return self.text(body, start, dur, cls='chips', style=f'top:{y}px', enter='fade')

    def count(self, value, decimals, start, sel):
        """A number counting up to its value, then still."""
        self.js.append(f'(function(){{const o={{v:0}};const el=document.querySelector("{sel}");'
                       f'tl.fromTo(o,{{v:0}},{{v:{value},duration:1.4,ease:"power2.out",'
                       f'onUpdate:()=>{{el.textContent=o.v.toFixed({decimals})}}}},{start:.3f});}})();')

    def write(self):
        (OUT / 'compositions').mkdir(parents=True, exist_ok=True)
        doc = (f'<template>\n<style>{CSS}</style>\n'
               f'<div id="root" data-composition-id="{self.sid}" data-width="{W}" data-height="{H}">\n'
               + '\n'.join(self.html) +
               f'\n</div>\n<script>\nconst tl = gsap.timeline({{ paused: true }});\n' + '\n'.join(self.js) +
               f'\ntl.set({{}}, {{}}, {self.dur});\nwindow.__timelines["{self.sid}"] = tl;\n</script>\n</template>\n')
        (OUT / 'compositions' / f'{self.sid}.html').write_text(doc, 'utf-8')


def row(n, size, gap, y):
    x0 = (W - n * size - (n - 1) * gap) // 2
    return [(x0 + k * (size + gap), y) for k in range(n)]


def labels_over(sc, items, size, start, dur, enter='blur'):
    for (x, y), text in items:
        if text:
            sc.text(text, start, dur, style=f'left:{x}px;top:{y - 50}px;width:{size}px', enter=enter)


# ------------------------------------------------------------------ the scenes

def s01():
    sc = Scene('s01', 12)
    sc.media('clips/open.mp4', 460, 40, 1000, 1000, 0, 12, enter='cut', exit=False)
    # The footage moves aside for the title, then comes back for scene 2.
    sc.js.append('tl.fromTo("#s01-p1", {x: 0, scale: 1}, {x: 380, scale: .86, duration: 1.1, ease: "power2.inOut"}, 3.2);')
    sc.js.append('tl.to("#s01-p1", {x: 0, scale: 1, duration: 1.0, ease: "power2.inOut"}, 10.9);')
    title = 'Rendering Brain Shift from Sparse Landmarks'
    sc.text(title, 3.70, 7.1, style='left:96px;top:380px;width:900px;font:500 64px Roboto;line-height:1.12;'
            'white-space:normal;text-align:left', enter='words')   # beat-locked: 3.70s (vol-11 strong cue)
    sc.text('Interactive MRI cutaways for RESECT Case 1', 4.6, 6.2,
            style='left:96px;top:540px;font:300 34px Roboto;color:#a5b3c1;text-align:left', enter='blur')
    # Two names a line, so the block stays in the left column beside the footage.
    names = ' · '.join(NAMES[:2]) + '<br>' + ' · '.join(NAMES[2:])
    sc.text(names, 6.0, 4.8, style='left:96px;top:630px;font:400 26px Roboto;line-height:1.5;color:#e9f0f6;text-align:left',
            enter='fade')
    sc.text('Universitas Indonesia · CSCE604029 Computer Graphics', 6.3, 4.5,
            style='left:96px;top:722px;font:400 24px Roboto;color:#b3bfca;text-align:left', enter='fade')
    return sc


def s02():
    sc = Scene('s02', 30, ('01', 'Opening'), WHO['Aldo'])
    # Scene 1 hands over the centred footage; it moves right to give the words the left column.
    sc.media('clips/open.mp4', 460, 40, 1000, 1000, 0, 16, media_start=12, enter='cut', exit=False)
    sc.js.append('tl.fromTo("#s02-p3", {x: 0}, {x: 380, duration: 1.2, ease: "power2.inOut"}, 1.0);')
    sc.media('clips/wide.mp4', 840, 40, 1000, 1000, 16, 14, enter='blur', exit=True)
    sc.js.append('tl.to("#s02-p3", {opacity: 0, duration: 0.6, ease: "power2.inOut"}, 15.7);')
    sc.text('The brain moves during surgery.', 2.4, 10.4, cls='side', style='top:420px', enter='words')
    sc.text('The scan made before it goes out of date.', 13.4, 13.6, cls='side', style='top:420px', enter='words')
    sc.text('RESECT Case 1 · estimated shift after resection', 1, 28, cls='src', enter='fade')
    return sc


def s03():
    sc = Scene('s03', 60, ('02', 'Problem and data'), WHO['Ganesha'])
    x, y, s = 480, 100, 900
    sc.media('clips/preop.mp4', x, y, s, s, 0, 10, enter='blur')
    sc.text('Preoperative MRI', 0.4, 9.4, style=f'left:{x}px;top:{y - 50}px;width:{s}px')
    sc.media('clips/shift.mp4', x, y, s, s, 10, 12, enter='cut')
    # The label follows the warp amount in the clip: 0 until 1.5 s, full after 9.5 s.
    sc.text('Preoperative MRI', 10, 1.9, style=f'left:{x}px;top:{y - 50}px;width:{s}px', enter='fade')
    sc.text('Interpolated MRI', 11.9, 7.7, style=f'left:{x}px;top:{y - 50}px;width:{s}px')
    sc.text('Warped MRI · estimate', 19.6, 2.4, style=f'left:{x}px;top:{y - 50}px;width:{s}px')
    t0 = 22
    for k, (shot, stage, pair, secs) in enumerate([('p2-planes-9', 'after', 9, 9), ('p2-planes-3', 'after', 3, 9),
                                                   ('p2-planes-b', 'before', 6, 8)]):
        spots = row(3, 560, 28, 230)
        for j, (px, py) in enumerate(spots):
            sc.media(f'stills/{shot}-{j}.png', px, py, 560, 560, t0 + .25 * j, secs - .25 * j, enter='rise', image=True,
                     push=(1.0, 1.06))
        labels_over(sc, zip(spots, ['Preoperative MRI', 'Warped MRI · estimate', 'Intraoperative ultrasound']), 560, t0, secs)
        mm = PAIRS['mm'][stage][pair - 1]
        n = PAIRS[stage]
        sc.text(f'{"After" if stage == "after" else "Before"} resection · pair {pair} of {n} · {mm:.1f} mm apart',
                t0 + .6, secs - .6, cls='note', style='left:0;right:0;top:820px;color:#e9f0f6;font-size:26px')
        t0 += secs
    sc.chips([(AMBER, 'point marked in the MRI'), (TEAL, 'same point in the ultrasound')], 880, 22.5, 25.5)
    sc.media('clips/points.mp4', x, y, s, s, 48, 12, enter='blur', exit=True)
    sc.text(f'Landmark pair 9 of {PAIRS["after"]}, on the cutaway', 48.3, 11.5, style=f'left:{x}px;top:{y - 50}px;width:{s}px')
    sc.chips([(AMBER, 'MRI point'), (TEAL, 'ultrasound point')], 1012, 48.6, 11.2)
    return sc


def diagram(sid, dur, kicker, who, clip, captions, extra=(), media_dur=None, src=True):
    sc = Scene(sid, dur, kicker, who)
    media_dur = media_dur or dur
    sc.media(clip, 0, 0, W, H, 0, media_dur, enter='blur')
    for start, end, text in captions:
        sc.text(text, start, end - start, cls='cap', enter='words')
    if src:
        sc.text('2D slice of the scan · RESECT Case 1', 0.5, media_dur - 1, cls='src', enter='fade')
    for f in extra:
        f(sc)
    return sc


def s04():
    return diagram('s04', 60, ('03', 'Drawing a volume'), WHO['Sean'], 'clips/d-ray.mp4', [
        (1, 14.6, 'An MRI is a grid of values, one millimetre apart.'),
        (16, 30.8, 'One sample every 0.75 mm, until one lands inside the surface.'),
        (31.2, 37.2, 'The surface lies somewhere inside the last step.'),
        (37.6, 46.6, 'Halve that step five times.'),
        (47.4, 59.4, 'One ray per pixel builds the picture.')])


def s05():
    def counter(sc):
        # The amount the diagram applies: ease((t - 2) / 14) over its 30-50 s stretch.
        sc.raw('<div id="s05-amt" class="clip num" data-hold style="left:0;right:0;top:120px" data-start="30" data-duration="20" '
               'data-track-index="6"><div class="v aqua" style="font-size:72px"><span id="s05-amtv">0</span>%</div></div>',
               'tl.fromTo("#s05-amt", {opacity: 0}, {opacity: 1, duration: .4}, 30);'
               '(function(){const o={v:0};const el=document.querySelector("#s05-amtv");'
               'tl.fromTo(o,{v:0},{v:100,duration:14,ease:"sine.inOut",onUpdate:()=>{el.textContent=Math.round(o.v)}},32);})();'
               'tl.to("#s05-amt", {opacity: 0, duration: .2}, 49.7);')
    return diagram('s05', 60, ('04', 'Warping it'), WHO['Aldo'], 'clips/d-warp.mp4', [
        (1, 14.6, 'The landmarks give an offset D(p) at every point.'),
        (15.4, 29.6, 'A sample at p reads the scan at p + D(p).'),
        (30.4, 49.6, 'Every sample does the same. The volume never moves.'),
        (50.4, 59.4, 'The ultrasound point reads the MRI where the expert marked it.')], [counter])


def s06():
    sc = Scene('s06', 75, ('05', 'Landmark sensitivity'), WHO['Aldo'])
    spots = row(2, 760, 80, 150)
    for k, (clip, secs, right, below) in enumerate([
            ('spread', 18, f'Spread across {PAIRS["after"]} refits', 'each refit leaves out one landmark pair'),
            ('effect', 16, 'Change when pair 9 is left out', 'the MRI itself always uses every pair'),
            ('scrub', 12, 'Change when pair 9 is left out', 'the colour scales with the warp, here back to 0%')]):
        t0 = [0, 18, 34][k]
        for j, (px, py) in enumerate(spots):
            sc.media(f'clips/{clip}-{j}.mp4', px, py, 760, 760, t0, secs, enter='blur' if k == 0 else 'cut',
                     exit=k == 2)
        labels_over(sc, zip(spots, ['Preoperative MRI', right]), 760, t0, secs, enter='blur' if k == 0 else 'fade')
        sc.text(below, t0 + .5, secs - .5, cls='note', style=f'left:{spots[1][0]}px;top:940px;width:760px')
    # 46-61 s: pair 9 in two numbers.
    sc.text('Pair 9 after resection', 46.3, 14.4, cls='head', style='top:250px')
    for k, (val, dec, line, colour) in enumerate([(R9['nested'], 2, 'spread of the refits without pair 9', ''),
                                                  (R9['held'], 2, 'how far those refits miss pair 9', 'amber')]):
        x = [420, 1100][k]
        sc.raw(f'<div id="s06-n{k}" class="clip num" data-hold style="left:{x - 250}px;width:900px;top:420px;transform:none" '
               f'data-start="{46.8 + .4 * k}" data-duration="{13.9 - .4 * k}" data-track-index="6">'
               f'<div class="v {colour}"><span id="s06-n{k}v">0</span> mm</div><div class="d">{line}</div></div>',
               f'tl.fromTo("#s06-n{k}", {{opacity: 0, filter: "blur(8px)"}}, {{opacity: 1, filter: "blur(0px)", duration: .3}}, {46.8 + .4 * k});'
               f'tl.to("#s06-n{k}", {{opacity: 0, duration: .2}}, 60.5);')
        sc.count(val, dec, 46.9 + .4 * k, f'#s06-n{k}v')
    sc.text('A small spread does not mean a small error. It is not a confidence level.', 50, 10.7, cls='note',
            style='left:0;right:0;top:700px')
    # 61-75 s: held-out error over all pairs.
    sc.text('Each pair predicted by a warp fitted to the others', 61.3, 13.2, cls='head', style='top:250px')
    for k, stage in enumerate(('before', 'after')):
        x = [420, 1100][k]
        n = len(SENS[stage]['rows'])
        sc.raw(f'<div id="s06-h{k}" class="clip num" data-hold style="left:{x - 250}px;width:900px;top:420px" '
               f'data-start="{61.6 + .4 * k}" data-duration="{13.1 - .4 * k}" data-track-index="6">'
               f'<div class="v"><span id="s06-h{k}v">0</span> mm</div><div class="d">mean error · {stage} resection · {n} pairs</div></div>',
               f'tl.fromTo("#s06-h{k}", {{opacity: 0, filter: "blur(8px)"}}, {{opacity: 1, filter: "blur(0px)", duration: .3}}, {61.6 + .4 * k});'
               f'tl.to("#s06-h{k}", {{opacity: 0, duration: .2}}, 74.5);')
        sc.count(MEANS[stage]['held'], 2, 61.7 + .4 * k, f'#s06-h{k}v')
    return sc


def s07():
    sc = diagram('s07', 90, ('06', 'Skipping empty space'), WHO['Zafran'], 'clips/d-skip.mp4', [
        (1, 16.6, 'Most samples land in empty space.'),
        (17.4, 37.6, 'Each 4 mm brick stores the distance to the nearest brick that may hold the surface.'),
        (38.4, 49.6, 'So the ray jumps, and lands on one of the original samples.'),
        (50.4, 67.6, 'With the warp, a brick is empty only if everywhere it can look is empty.')], media_dur=68)
    spots = row(2, 720, 120, 170)
    for j, ((px, py), key, label) in enumerate(zip(spots, ('plain', 'skip'), ('All samples', 'With skipping'))):
        sc.media(f'stills/samples-{key}.png', px, py, 720, 720, 68 + .3 * j, 12 - .3 * j, enter='rise', image=True,
                 push=(1.0, 1.04))
        sc.text(label, 68.2, 11.6, style=f'left:{px}px;top:{py - 50}px;width:720px')
        sc.text(f'{SAMPLES_MEAN[key]:.1f} samples per pixel in this view', 68.8, 11, cls='note',
                style=f'left:{px}px;top:{py + 740}px;width:720px')
    items = [(f'{STD["samples"]:.0f} → {STD["skipSamples"]:.0f}', 'samples per pixel, mean of 12 views', 'aqua'),
             (f'{TIMES[("0.75", False)]:.0f} → {TIMES[("0.75", True)]:.0f} ms', 'frame time on one laptop', ''),
             (f'{SKIP["differing"]} of {SKIP["views"]}', 'test views with any pixel changed', '')]
    for k, (v, d, colour) in enumerate(items):
        x = 160 + k * 560
        sc.raw(f'<div id="s07-n{k}" class="clip num" data-hold style="left:{x}px;width:560px;top:400px" data-start="{80.2 + .45 * k:.2f}" '
               f'data-duration="{9.6 - .45 * k:.2f}" data-track-index="6"><div class="v {colour}" style="font-size:84px">{v}</div>'
               f'<div class="d">{d}</div></div>',
               f'tl.fromTo("#s07-n{k}", {{opacity: 0, y: 30}}, {{opacity: 1, y: 0, duration: .6, ease: "expo.out"}}, {80.2 + .45 * k:.2f});'
               f'tl.to("#s07-n{k}", {{opacity: 0, duration: .2}}, 89.6);')
    sc.text('Frame times: one AMD Radeon laptop in Chrome; they vary between runs.', 81.5, 8.2, cls='note', style='left:0;right:0;top:720px')
    return sc


def s08():
    sc = diagram('s08', 75, ('07', 'Light and accuracy'), WHO['Sean'], 'clips/d-normal.mp4', [
        (1, 12.8, 'Brightness falls fastest straight out of the surface: that is the normal.'),
        (13.2, 19.6, 'Light is the cosine between the normal and the light.')], media_dur=20)
    spots = row(4, 420, 24, 300)
    for j, ((px, py), k, label) in enumerate(zip(spots, (3, 2, 1, 0), ('Unlit', 'Diffuse', 'Diffuse and highlight', 'With shadows'))):
        sc.media(f'clips/shade-{k}.mp4', px, py, 420, 420, 20 + .5 * j, 14 - .5 * j, enter='rise')
        sc.text(label, 20.2 + .5 * j, 13.6 - .5 * j, style=f'left:{px}px;top:{py - 50}px;width:420px')
    pct = {r['step']: r['visiblePercent'] for r in ACC['steps']}
    spots = row(4, 360, 28, 170)
    cols = [('step6', '6 mm', f'{pct[6]:.0f}% of surface pixels differ'), ('step3', '3 mm', f'{pct[3]:.1f}%'),
            ('step0.75', '0.75 mm (standard)', f'{pct[0.75]:.2f}%'), ('reference', 'Reference, 0.05 mm', '')]
    for j, ((px, py), (name, label, line)) in enumerate(zip(spots, cols)):
        sc.media(f'stills/{name}.png', px, py, 360, 360, 35 + .4 * j, 20 - .4 * j, enter='rise', image=True, push=(1.0, 1.05))
        sc.text(label, 35.2 + .4 * j, 19.6 - .4 * j, style=f'left:{px}px;top:{py - 50}px;width:360px')
        if name != 'reference':
            sc.media(f'stills/{name}-diff.png', px, py + 380, 360, 360, 37 + .4 * j, 18 - .4 * j, enter='blur', image=True,
                     push=(1.0, 1.05))
            sc.text(line, 37.4 + .4 * j, 17.4 - .4 * j, cls='note', style=f'left:{px}px;top:{py + 752}px;width:360px')
    sc.text('white: differs from the reference by 8 levels or more', 37.8, 17, cls='note',
            style=f'left:{spots[3][0]}px;top:{spots[3][1] + 520}px;width:360px;white-space:normal')
    rows = ''.join(f'<tr id="s08-r{k}"><td>{r["step"]:g} mm</td><td>{r["visiblePercent"]:.2f}%</td>'
                   f'<td>{r["samples"]:.0f}</td>'
                   f'<td{" class=best" if r["step"] == .75 else ""}>{TIMES[(f"{r["step"]:g}", False)]:.1f} ms</td>'
                   f'<td{" class=best" if r["step"] == .1875 else ""}>{TIMES[(f"{r["step"]:g}", True)]:.1f} ms</td></tr>'
                   for k, r in enumerate(ACC['steps']))
    sc.text('Smaller steps cost time. Skipping pays for them.', 55.2, 19.4, cls='head', style='top:150px')
    sc.raw(f'<table id="s08-tab" class="clip t" data-hold style="left:360px;top:260px" data-start="55.5" data-duration="19.3" data-track-index="6">'
           f'<tr><th>Ray step</th><th>Pixels that differ</th><th>Samples per pixel</th><th>All samples</th><th>With skipping</th></tr>'
           f'{rows}</table>',
           'tl.fromTo("#s08-tab", {opacity: 0}, {opacity: 1, duration: .3}, 55.5);'
           + ''.join(f'tl.fromTo("#s08-r{k}", {{opacity: 0, x: -20}}, {{opacity: 1, x: 0, duration: .45, ease: "expo.out"}}, {55.9 + .5 * k:.2f});'
                     for k in range(len(ACC['steps'])))
           + 'tl.to("#s08-tab", {opacity: 0, duration: .2}, 74.6);')
    sc.text('Error: 12 views against a 0.05 mm reference. Times: median frame, one AMD Radeon laptop, Chrome.',
            59, 15.6, cls='note', style='left:0;right:0;top:860px')
    return sc


def s09():
    sc = Scene('s09', 75, ('08', 'Seeing the difference'), WHO['Ganesha'])
    two = row(2, 820, 60, 150)
    for j, (px, py) in enumerate(two):
        sc.media(f'clips/pair-{j}.mp4', px, py, 820, 820, 0, 14, enter='blur')
    sc.text('Preoperative MRI', 0.3, 13.5, style=f'left:{two[0][0]}px;top:100px;width:820px')
    sc.text('Preoperative MRI', 0.3, 2.3, style=f'left:{two[1][0]}px;top:100px;width:820px', enter='blur')
    sc.text('Interpolated MRI', 2.6, 8.6, style=f'left:{two[1][0]}px;top:100px;width:820px', enter='fade')
    sc.text('Warped MRI · estimate', 11.2, 2.6, style=f'left:{two[1][0]}px;top:100px;width:820px', enter='fade')
    three = row(3, 580, 28, 200)
    legend = [(TEAL, 'moved, picture changes'), (AMBER, 'moved ≥ 1 mm, picture changes < 8 levels'),
              (VIOLET, 'picture changes, tissue does not')]
    for j, (px, py) in enumerate(three):
        sc.media(f'clips/hidden-{j}.mp4', px, py, 580, 580, 14 + (.5 if j == 2 else 0), 20 - (.5 if j == 2 else 0),
                 enter='rise' if j == 2 else 'blur')
    labels_over(sc, zip(three, ['Preoperative MRI', 'Warped MRI · estimate', 'Hidden motion']), 580, 14.2, 19.6)
    sc.chips(legend, 850, 15, 18.8)
    for j, ((px, py), stage) in enumerate(zip(two, ('before', 'after'))):
        r = CMP[(stage, 0)]
        sc.media(f'clips/stage-{stage}.mp4', px + 30, py, 760, 760, 34 + .3 * j, 16 - .3 * j, enter='blur')
        sc.text(f'{"Before" if stage == "before" else "After"} resection', 34.2, 15.6, style=f'left:{px}px;top:100px;width:820px')
        sc.raw(f'<div id="s09-pc{j}" class="clip num" data-hold style="left:{px}px;width:820px;top:930px" data-start="{34.8 + .3 * j:.1f}" '
               f'data-duration="{15 - .3 * j:.1f}" data-track-index="6"><div class="d" style="color:#e9f0f6;font-size:30px">'
               f'<span id="s09-pc{j}v">0</span>% of moved pixels below the limit · {r["views"]} views</div></div>',
               f'tl.fromTo("#s09-pc{j}", {{opacity: 0}}, {{opacity: 1, duration: .3}}, {34.8 + .3 * j:.1f});'
               f'tl.to("#s09-pc{j}", {{opacity: 0, duration: .2}}, 49.6);')
        sc.count(round(r['hidden % of moved']), 0, 34.9 + .3 * j, f'#s09-pc{j}v')
    for j, (px, py) in enumerate(three):
        sc.media(f'clips/diff-{j}.mp4', px, py, 580, 580, 50, 7, enter='blur')
    labels_over(sc, zip(three, ['Preoperative MRI', 'Warped MRI · estimate', 'Image difference']), 580, 50.2, 6.6)
    sc.text('brightness change between the two pictures', 50.6, 6.2, cls='note', style=f'left:{three[2][0]}px;top:810px;width:580px')
    a = CMP[('after', 0)]
    hidden_share = 1 - a['arrow pixels per view'] / a['… without depth test']
    for j, ((px, py), which, label) in enumerate(zip(two, ('off', 'on'), ('Depth test off', 'Depth test on'))):
        sc.media(f'clips/arrows-{which}.mp4', px + 40, py, 740, 740, 57 + .3 * j, 11 - .3 * j, enter='blur')
        sc.text(label, 57.2, 10.6, style=f'left:{px}px;top:100px;width:820px')
    sc.text(f'{hidden_share:.0%} of arrow pixels lie behind the surface', 58, 9.6, cls='note',
            style=f'left:{two[1][0]}px;top:910px;width:820px;color:#e9f0f6;font-size:26px')
    sc.chips([(AMBER, 'where the tissue was'), (TEAL, 'where it is now')], 960, 57.6, 10.2)
    for j, (px, py) in enumerate(three):
        sc.media(f'clips/all-{j}.mp4', px, py, 580, 580, 68, 7, enter='blur')
    labels_over(sc, zip(three, ['Preoperative MRI', 'Warped MRI · estimate', 'Hidden motion and arrows']), 580, 68.2, 6.6)
    sc.chips(legend, 850, 68.4, 6.4)
    return sc


def s10():
    sc = Scene('s10', 60, ('09', 'The viewer, running'), 'All members')
    # The page in a plain browser window, recorded in Chrome at 1440 × 900.
    x, y, w, h = 210, 150, 1500, 938
    sc.raw(f'<div id="s10-win" style="position:absolute;left:{x - 2}px;top:{y - 38}px;width:{w + 4}px;height:{h + 40}px;'
           f'border:2px solid #27333f;border-radius:14px;background:#111922"></div>'
           f'<div id="s10-bar" style="position:absolute;left:{x + 24}px;top:{y - 30}px;font:400 18px \'IBM Plex Mono\';color:#a5b3c1">'
           f'brain-shift/index.html · Chrome</div>',
           'tl.fromTo("#s10-win, #s10-bar", {opacity: 0, y: 30}, {opacity: 1, y: 0, duration: .8, ease: "expo.out"}, 0);'
           'tl.to("#s10-win, #s10-bar", {opacity: 0, duration: .3}, 59.6);')
    sc.media('clips/laptop.mp4', x, y, w, h, 0.3, 23.7, enter='blur', exit=False, push=(1.0, 1.0))
    sc.media('clips/laptop-compare.mp4', x, y, w, h, 24, 16, enter='cut', exit=False)
    sc.media('clips/laptop.mp4', x, y, w, h, 40, 20, media_start=2, enter='cut', exit=True, push=(1.0, 1.12))
    sc.text('3D cutaway · Play shift · Tissue estimates', 0.8, 23, cls='label', style='left:0;right:0;top:40px')
    sc.text('Compare: Hidden motion, with displacement arrows', 24.3, 15.5, cls='label', style='left:0;right:0;top:40px')
    sc.text('The same page, turning the camera while the shift plays', 40.3, 19.4, cls='label', style='left:0;right:0;top:40px')
    return sc


def s11():
    sc = Scene('s11', 40, ('10', 'Results'), f'{WHO["Zafran"]} and {WHO["Sean"]}')
    two = row(2, 760, 120, 150)
    for j, ((px, py), stage) in enumerate(zip(two, ('before', 'after'))):
        sc.media(f'clips/{stage}.mp4', px, py, 760, 760, .3 * j, 10 - .3 * j, enter='blur')
        sc.text(f'{"Before" if stage == "before" else "After"} resection', .2, 9.6, style=f'left:{px}px;top:{py - 50}px;width:760px')
        sc.text(f'{PAIRS[stage]} landmark pairs', .8, 9, cls='note', style=f'left:{px}px;top:{py + 780}px;width:760px')
    four = row(4, 420, 24, 330)
    for j, ((px, py), key, label) in enumerate(zip(four, ('tissue', 'motion', 'sens', 'hidden'),
                                                   ('Tissue estimates', 'Motion regions', 'Landmark sensitivity', 'Hidden motion'))):
        sc.media(f'clips/g-{key}.mp4', px, py, 420, 420, 10 + .4 * j, 12 - .4 * j, enter='rise')
        sc.text(label, 10.2 + .4 * j, 11.6 - .4 * j, style=f'left:{px}px;top:{py - 50}px;width:420px')
    rows, cells = '', []
    for r, stage in enumerate(('before', 'after')):
        m = MEANS[stage]
        vals = [m['identity'], m['translation'], m['held']]
        best = int(np.argmin(vals))
        rows += (f'<tr id="s11-r{r}"><td>{"Before" if stage == "before" else "After"} resection · {len(SENS[stage]["rows"])} pairs</td>'
                 + ''.join(f'<td{" class=best" if k == best else ""}>{v:.2f}</td>' for k, v in enumerate(vals)) + '</tr>')
    sc.text('Mean error predicting each left-out landmark (mm)', 22.2, 17.4, cls='head', style='top:200px')
    sc.raw(f'<table id="s11-tab" class="clip t" data-hold style="left:330px;top:330px;font-size:40px" data-start="22.5" data-duration="17.2" '
           f'data-track-index="6"><tr><th></th><th>No warp</th><th>One fixed shift</th><th>Our 3D warp</th></tr>{rows}</table>',
           'tl.fromTo("#s11-tab", {opacity: 0}, {opacity: 1, duration: .3}, 22.5);'
           'tl.fromTo("#s11-r0", {opacity: 0, x: -20}, {opacity: 1, x: 0, duration: .5, ease: "expo.out"}, 23);'
           'tl.fromTo("#s11-r1", {opacity: 0, x: -20}, {opacity: 1, x: 0, duration: .5, ease: "expo.out"}, 24.2);'
           'tl.to("#s11-tab", {opacity: 0, duration: .2}, 39.45);')
    sc.text('After resection, one fixed shift predicts better than our warp.', 26, 13.6, cls='note',
            style='left:0;right:0;top:640px;color:#e9f0f6;font-size:30px')
    sc.text('All three are our own baselines on the same points. One patient.', 27, 12.6, cls='note', style='left:0;right:0;top:700px')
    return sc


def s12():
    sc = Scene('s12', 23, ('11', 'Limits and conclusion'), WHO['Ganesha'], chrome_end=15)
    sc.media('clips/wide.mp4', 510, 60, 900, 900, 0, 15, enter='blur')
    lines = ['One patient: RESECT Case 1.',
             f'The warp is an estimate from {PAIRS["after"]} matched points.',
             f'After resection, one fixed shift predicts better ({MEANS["after"]["translation"]:.2f} against {MEANS["after"]["held"]:.2f} mm).',
             'No observer study, and not for clinical use.']
    for k, line in enumerate(lines):
        sc.text(line, .6 + 3.6 * k, 3.5, cls='cap', style='bottom:70px', enter='words')
    sc.text('Rendering Brain Shift from Sparse Landmarks', 15.4, 7.4, cls='head', style='top:400px;font-size:56px;font-weight:500', enter='words')
    sc.text(' · '.join(NAMES), 16.2, 6.6, cls='note', style='left:0;right:0;top:500px;color:#e9f0f6;font-size:26px', enter='fade')
    sc.text('Universitas Indonesia · CSCE604029 Computer Graphics', 16.5, 6.3, cls='note', style='left:0;right:0;top:546px', enter='fade')
    sc.text('Data: RESECT Case 1, Xiao et al. 2017, CC BY 4.0 · Music: Sascha Ende, ende.app, CC BY 4.0', 17, 5.8,
            cls='note', style='left:0;right:0;top:960px;font-size:18px', enter='fade')
    return sc


SCENES = [s01, s02, s03, s04, s05, s06, s07, s08, s09, s10, s11, s12]


def main():
    scenes = [f() for f in SCENES]
    for sc in scenes:
        sc.write()
    total = sum(sc.dur for sc in scenes)
    hosts, t = [], 0
    for sc in scenes:
        hosts.append(f'<div id="{sc.sid}" data-composition-id="{sc.sid}" data-composition-src="compositions/{sc.sid}.html" '
                     f'data-start="{t}" data-duration="{sc.dur}" data-track-index="0" data-track-kind="graphics" '
                     f'data-width="{W}" data-height="{H}"></div>')
        t += sc.dur
    music = 'assets/music/happy-beats-business-moves-vol-11-by-ende-dot-app.mp3'
    doc = f'''<!doctype html>
<html lang="en" data-composition-variables='[{{"id":"color-ground","type":"color","label":"Background","default":"#080d13"}},{{"id":"color-ink","type":"color","label":"Text","default":"#e9f0f6"}},{{"id":"color-accent","type":"color","label":"Accent","default":"#6aead5"}}]'>
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=1920, height=1080" />
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
<style>
* {{ margin: 0; padding: 0; box-sizing: border-box; }}
html, body {{ width: 1920px; height: 1080px; overflow: hidden; background: #080d13; }}
#ground {{ position: absolute; inset: 0; background: #080d13; }}
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="{total}" data-width="1920" data-height="1080">
<div id="ground"></div>
{chr(10).join(hosts)}
<audio id="music-open" class="clip" src="{music}" data-start="0" data-duration="13" data-volume="0.55" data-fade-in="0.4" data-fade-out="3" data-track-index="3"></audio>
<audio id="music-close" class="clip" src="{music}" data-start="{total - 8}" data-duration="8" data-media-start="1.6" data-volume="0.55" data-fade-in="1" data-fade-out="3" data-track-index="3"></audio>
</div>
<script>
const tl = gsap.timeline({{ paused: true }});
window.__timelines["main"] = tl;
</script>
</body>
</html>
'''
    (OUT / 'index.html').write_text(doc, 'utf-8')
    print('scenes', len(scenes), 'total', total, 's')


if __name__ == '__main__':
    main()
