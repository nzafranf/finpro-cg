"""Builds the HyperFrames project for the brain-shift video (12:45, eleven parts).

Every number on screen comes from the repo's data files or the approved scripts; see DATA below.
Footage is the real viewer, rendered by brain-shift/video/capture_film.mjs (see prepare.py).
Run: python3 gen.py  ->  finpro/index.html and finpro/compositions/*.html
"""
import json
from pathlib import Path

OUT = Path(__file__).parent / 'finpro'
W, H = 1920, 1080

# --------------------------------------------------------------------- data (sources in comments)
SENS = json.loads((Path(__file__).resolve().parents[2] / 'sensitivity-results.json').read_text())
AFTER = SENS['after']['rows']   # sensitivity-results.json, one row per pair after resection
BEFORE = SENS['before']['rows']
mean = lambda rows, k: sum(r[k] for r in rows) / len(rows)
DATA = dict(
    pairs_before=len(BEFORE), pairs_after=len(AFTER),                       # 15, 12
    p9_gap=9.65,                                                            # pairs.json, pair 9 after
    p3_gap=round(AFTER[2]['identity'], 2), p6b_gap=round(BEFORE[5]['identity'], 2),
    p9_spread=round(AFTER[8]['spread'], 2), p9_held=AFTER[8]['held'], p9_nested=AFTER[8]['nested'],
    before=[mean(BEFORE, 'identity'), mean(BEFORE, 'translation'), mean(BEFORE, 'held')],   # Table 2
    after=[mean(AFTER, 'identity'), mean(AFTER, 'translation'), mean(AFTER, 'held')],
    held_after=[r['held'] for r in AFTER],
    samples=(110.5, 6.0),                     # report Table 3, accuracy.json (12 views, 0.75 mm)
    ms=(54.7, 22.6, 47.5),                    # accuracy-times.json, final run 22 Dec (#38)
    views=1024,                               # skipping.json, report 5.3
    visible={'6': 16.97, '3': 6.14, '0.75': 0.95},   # accuracy.json, % of surface pixels differ
    hidden=(43, 32),                          # compare.json summary, before / after
)

GROUND, INK, QUIET = '#05080D', '#EEF2F6', '#7D8799'
AMBER, TEAL, ROSE = '#FFB23E', '#22D3C5', '#FF6B8A'
NAMES = {'aldo': 'Muhammad Aldo Fahrezy', 'ganesha': 'Ganesha Taqwa', 'sean': 'Sean Marcello Maheron',
         'zafran': 'Naufal Zafran Fadil'}

KIT = f"""
.k-full{{position:absolute;left:0;top:0;width:{W}px;height:{H}px}}
.k-ground{{background:{GROUND}}}
.k-veil{{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 50%,rgba(5,8,13,.78),rgba(5,8,13,.95))}}
.k-chap{{position:absolute;left:0;top:0;width:{W}px;height:{H}px;display:flex;flex-direction:column;
  align-items:center;justify-content:center;gap:18px}}
.k-num{{font-family:'IBM Plex Mono',monospace;font-size:34px;letter-spacing:.3em;color:{AMBER}}}
.k-title{{font-family:'Archivo Black',sans-serif;font-size:118px;line-height:1.02;color:{INK};text-align:center;
  letter-spacing:-.01em;max-width:1600px}}
.k-title span,.k-line span,.k-text span{{display:inline-block}}
.k-who{{font-family:'Outfit',sans-serif;font-size:32px;color:{QUIET};letter-spacing:.04em}}
.k-tag{{position:absolute;left:64px;top:46px;font-family:'IBM Plex Mono',monospace;font-size:22px;color:{INK};
  letter-spacing:.12em;display:flex;gap:14px;align-items:center;padding:8px 14px;border-radius:8px;
  background:rgba(5,8,13,.62)}}
.k-tag b{{color:{AMBER};font-weight:400}}
.k-spk{{position:absolute;left:64px;bottom:40px;font-family:'IBM Plex Mono',monospace;font-size:24px;color:#C3CAD6;
  letter-spacing:.14em;display:flex;align-items:center;gap:12px;padding:6px 12px;border-radius:8px;
  background:rgba(5,8,13,.62)}}
.k-spk i{{display:inline-block;width:28px;height:3px;background:{AMBER}}}
.k-chip{{position:absolute;font-family:'IBM Plex Mono',monospace;font-size:26px;color:{INK};padding:10px 18px;
  border-radius:999px;background:rgba(5,8,13,.78);border:1px solid rgba(255,255,255,.16);white-space:nowrap;
  display:flex;align-items:center;gap:12px}}
.k-chip i{{width:12px;height:12px;border-radius:50%;display:inline-block}}
.k-line{{position:absolute;font-family:'Archivo Black',sans-serif;color:{INK};line-height:1.05}}
.k-text{{position:absolute;font-family:'Outfit',sans-serif;color:{INK};line-height:1.25}}
.k-mono{{position:absolute;font-family:'IBM Plex Mono',monospace;color:{QUIET};letter-spacing:.06em}}
.k-big{{position:absolute;font-family:'Archivo Black',sans-serif;color:{INK};line-height:1}}
.k-big small{{font-family:'Outfit',sans-serif;font-size:.36em;color:{QUIET};margin-left:.18em}}
.k-card{{position:absolute;overflow:hidden;border-radius:18px;background:#000}}
.k-card video,.k-card img{{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover}}
.k-note{{position:absolute;right:64px;bottom:40px;font-family:'IBM Plex Mono',monospace;font-size:18px;
  color:{QUIET};padding:6px 12px;border-radius:8px;background:rgba(5,8,13,.62);letter-spacing:.08em}}
.k-rule{{position:absolute;height:2px;background:rgba(255,255,255,.18)}}
"""


class Scene:
    """One part: a composition file with its own timeline. Times are seconds from the part's start."""

    def __init__(self, sid, num, title, who, dur, style=''):
        self.sid, self.num, self.title, self.who, self.dur = sid, num, title, who, dur
        self.html, self.js, self.style, self.n = [], [], style, 0

    def uid(self, k):
        self.n += 1
        return f'{self.sid}-{k}{self.n}'

    # ---- building blocks -------------------------------------------------------------------
    def add(self, html, js=''):
        self.html.append(html)
        if js:
            self.js.append(js)

    def clip(self, inner, start, dur, cls='', style='', z=1, eid=None):
        eid = eid or self.uid('c')
        self.add(f'<div id="{eid}" class="clip {cls}" data-start="{start:.3f}" data-duration="{dur:.3f}" '
                 f'data-track-index="1" style="z-index:{z};{style}">{inner}</div>')
        return eid

    def video(self, src, start, dur, x=0, y=0, w=W, h=H, z=1, push=None, radius=18, media_start=0,
              fit='cover', enter=None):
        """Footage in a card. push=(scale0, scale1) slow camera push on the card's inner wrapper."""
        cid, vid, wid = self.uid('card'), self.uid('v'), self.uid('w')
        # The <video> is the timed element; its card and push wrapper are untimed (HyperFrames contract).
        self.add(f'<div id="{cid}" class="k-card" style="left:{x}px;top:{y}px;width:{w}px;height:{h}px;z-index:{z};'
                 f'border-radius:{radius}px;background:transparent"><div id="{wid}" style="position:absolute;inset:0">'
                 f'<video id="{vid}" class="clip" src="{src}" data-start="{start:.3f}" data-duration="{dur:.3f}" '
                 f'data-media-start="{media_start}" data-track-index="2" muted playsinline style="object-fit:{fit}"></video>'
                 f'</div></div>')
        if push:
            self.js.append(f'tl.fromTo("#{wid}",{{scale:{push[0]}}},{{scale:{push[1]},duration:{dur},ease:"none"}},{start});')
        self._enter(cid, start, enter, video=True)
        return cid

    def hero(self, src, start, dur, push=(1.0, 1.06), enter='blur', media_start=0):
        """Footage as a sharp 1080 square on the right, fading into the ground on its left edge."""
        cid = self.video(src, start, dur, x=W - H, y=0, w=H, h=H, radius=0, push=push, enter=enter, media_start=media_start)
        gid = self.uid('fade')
        self.add(f'<div id="{gid}" class="clip" data-start="{start:.3f}" data-duration="{dur:.3f}" data-track-index="2" '
                 f'style="position:absolute;left:{W - H - 2}px;top:0;width:360px;height:{H}px;z-index:3;'
                 f'background:linear-gradient(90deg,{GROUND} 0%,rgba(5,8,13,.7) 45%,rgba(5,8,13,0) 100%)"></div>')
        return cid

    def image(self, src, start, dur, x, y, w, h, z=1, push=None, radius=18, fit='cover', enter='blur'):
        cid, wid = self.uid('img'), self.uid('w')
        self.add(f'<div id="{cid}" class="clip k-card" data-start="{start:.3f}" data-duration="{dur:.3f}" '
                 f'data-track-index="1" style="left:{x}px;top:{y}px;width:{w}px;height:{h}px;z-index:{z};'
                 f'border-radius:{radius}px"><div id="{wid}" style="position:absolute;inset:0">'
                 f'<img src="{src}" style="object-fit:{fit}"></div></div>')
        if push:
            self.js.append(f'tl.fromTo("#{wid}",{{scale:{push[0]}}},{{scale:{push[1]},duration:{dur},ease:"none"}},{start});')
        self._enter(cid, start, enter)
        return cid

    def _enter(self, eid, start, how, video=False):
        if video:   # animate the untimed card itself
            sel = f'#{eid}'
        if how and video:
            frm = {'blur': '{opacity:0,filter:"blur(14px)"}', 'grow': '{scale:.62,opacity:0,filter:"blur(10px)"}',
                   'whip': '{x:240,opacity:0,filter:"blur(18px)"}'}[how]
            self.js.append(f'tl.fromTo("{sel}",{frm},{{scale:1,x:0,opacity:1,filter:"blur(0px)",duration:.5,ease:"expo.out"}},{start});')
            return
        if how == 'blur':
            self.js.append(f'tl.fromTo("#{eid}>*",{{opacity:0,filter:"blur(14px)"}},{{opacity:1,filter:"blur(0px)",duration:.35,ease:"power3.out"}},{start});')
        elif how == 'grow':   # object becomes the world: grows from a small card
            self.js.append(f'tl.fromTo("#{eid}>*",{{scale:.62,opacity:0,filter:"blur(10px)"}},{{scale:1,opacity:1,filter:"blur(0px)",duration:.6,ease:"expo.out"}},{start});')
        elif how == 'whip':
            self.js.append(f'tl.fromTo("#{eid}>*",{{x:240,opacity:0,filter:"blur(18px)"}},{{x:0,opacity:1,filter:"blur(0px)",duration:.4,ease:"expo.out"}},{start});')

    def words(self, text, start, dur, x, y, size, cls='k-line', color=INK, width=None, align='left',
              gap=.075, out=True, hi=None):
        """A line whose words blur in one after another, held dead still, then blur out."""
        eid = self.uid('t')
        parts = []
        his = hi if isinstance(hi, list) else ([hi] if hi else [])
        for k, wd in enumerate(text.split(' ')):
            col = next((h[1] for h in his if wd in h[0] or wd.strip('.,:') in h[0]), None)
            c = f' style="color:{col}"' if col else ''
            parts.append(f'<span{c}>{wd}</span>')
        wstyle = f'width:{width}px;' if width else ''
        self.add(f'<div id="{eid}" class="clip {cls}" data-start="{start:.3f}" data-duration="{dur:.3f}" '
                 f'data-track-index="3" style="left:{x}px;top:{y}px;font-size:{size}px;color:{color};{wstyle}'
                 f'text-align:{align};z-index:20"><div>{" ".join(parts)}</div></div>')
        self.js.append(f'tl.fromTo("#{eid} span",{{opacity:0,filter:"blur(6px)"}},{{opacity:1,filter:"blur(0px)",duration:.14,stagger:{gap},ease:"power2.out"}},{start});')
        if out:
            self.js.append(f'tl.to("#{eid} span",{{opacity:0,filter:"blur(6px)",duration:.16,stagger:.02,ease:"power2.in"}},{start + dur - .3});')
        return eid

    def chip(self, text, start, dur, x, y, dot=None, z=25):
        eid = self.uid('chip')
        d = f'<i style="background:{dot}"></i>' if dot else ''
        self.add(f'<div id="{eid}" class="clip k-chip" data-start="{start:.3f}" data-duration="{dur:.3f}" '
                 f'data-track-index="3" style="left:{x}px;top:{y}px;z-index:{z}">{d}<span>{text}</span></div>')
        self.js.append(f'tl.fromTo("#{eid}>*",{{opacity:0,filter:"blur(8px)"}},{{opacity:1,filter:"blur(0px)",duration:.18,stagger:.05,ease:"power2.out"}},{start});')
        self.js.append(f'tl.to("#{eid}>*",{{opacity:0,duration:.15}},{start + dur - .2});')
        return eid

    def big(self, value, unit, start, dur, x, y, size=150, decimals=1, frm=None, color=INK, count=.9, align='left'):
        """A number that counts up from frm (or 0) and lands dead still."""
        eid, nid = self.uid('big'), self.uid('n')
        fmt = f'{value:,.{decimals}f}'
        u = f'<small>{unit}</small>' if unit else ''
        self.add(f'<div id="{eid}" class="clip k-big" data-start="{start:.3f}" data-duration="{dur:.3f}" '
                 f'data-track-index="3" style="left:{x}px;top:{y}px;font-size:{size}px;color:{color};'
                 f'text-align:{align};z-index:22"><span id="{nid}">{fmt}</span>{u}</div>')
        f0 = value * 0 if frm is None else frm
        self.js.append(
            f'(function(){{const o={{v:{f0}}},el=document.getElementById("{nid}");'
            f'tl.fromTo(o,{{v:{f0}}},{{v:{value},duration:{count},ease:"expo.out",onUpdate:()=>{{'
            f'el.textContent=o.v.toLocaleString("en-US",{{minimumFractionDigits:{decimals},maximumFractionDigits:{decimals}}})}}}},{start});'
            f'tl.fromTo("#{eid}",{{opacity:0,filter:"blur(8px)"}},{{opacity:1,filter:"blur(0px)",duration:.2}},{start});}})();')
        self.js.append(f'tl.to("#{eid}",{{opacity:0,filter:"blur(8px)",duration:.18}},{start + dur - .22});')
        return eid

    def text(self, html, start, dur, x, y, size=34, color=INK, cls='k-text', width=None, z=21, align='left'):
        eid = self.uid('x')
        wstyle = f'width:{width}px;' if width else ''
        self.add(f'<div id="{eid}" class="clip {cls}" data-start="{start:.3f}" data-duration="{dur:.3f}" '
                 f'data-track-index="3" style="left:{x}px;top:{y}px;font-size:{size}px;color:{color};{wstyle}'
                 f'text-align:{align};z-index:{z}"><div>{html}</div></div>')
        self.js.append(f'tl.fromTo("#{eid}>div",{{opacity:0,filter:"blur(8px)"}},{{opacity:1,filter:"blur(0px)",duration:.22,ease:"power2.out"}},{start});')
        self.js.append(f'tl.to("#{eid}>div",{{opacity:0,filter:"blur(6px)",duration:.16}},{start + dur - .2});')
        return eid

    def note(self, start, dur, text='Diagram, not patient data'):
        eid = self.uid('note')
        self.add(f'<div id="{eid}" class="clip k-note" data-start="{start:.3f}" data-duration="{dur:.3f}" '
                 f'data-track-index="4" style="z-index:30">{text}</div>')

    def svg(self, inner, start, dur, z=5, eid=None):
        eid = eid or self.uid('svg')
        self.add(f'<div id="{eid}" class="clip k-full" data-start="{start:.3f}" data-duration="{dur:.3f}" '
                 f'data-track-index="1" style="z-index:{z}"><svg width="{W}" height="{H}" viewBox="0 0 {W} {H}">'
                 f'{inner}</svg></div>')
        return eid

    # ---- the part's frame ------------------------------------------------------------------
    def build(self, chapter=True, tag_from=2.0):
        if chapter:
            words = ' '.join(f'<span>{w}</span>' for w in self.title.split(' '))
            vid = f'{self.sid}-chapveil'
            self.add(f'<div id="{vid}" class="clip k-veil" data-start="0" data-duration="2.4" data-track-index="5" style="z-index:60"></div>')
            self.add(f'<div id="{self.sid}-chap" class="clip k-chap" data-start="0" data-duration="2.4" data-track-index="6" style="z-index:61">'
                     f'<div class="k-num" id="{self.sid}-chapnum">PART {self.num:02d}</div>'
                     f'<div class="k-title" id="{self.sid}-chaptitle">{words}</div>'
                     f'<div class="k-who" id="{self.sid}-chapwho">{self.who_label()}</div></div>')
            self.js.insert(0, f'tl.fromTo("#{self.sid}-chapnum",{{opacity:0,filter:"blur(6px)"}},{{opacity:1,filter:"blur(0px)",duration:.16}},.05);'
                              f'tl.fromTo("#{self.sid}-chaptitle span",{{opacity:0,filter:"blur(10px)"}},{{opacity:1,filter:"blur(0px)",duration:.16,stagger:.07,ease:"power2.out"}},.15);'
                              f'tl.fromTo("#{self.sid}-chapwho",{{opacity:0}},{{opacity:1,duration:.25}},.45);'
                              f'tl.to("#{self.sid}-chap>*",{{opacity:0,filter:"blur(10px)",duration:.22,stagger:.03,ease:"power2.in"}},1.95);'
                              f'tl.fromTo("#{vid}",{{opacity:1}},{{opacity:0,duration:.35,ease:"power2.inOut"}},1.98);')
            tag = f'<b>{self.num:02d}</b><span>{self.title}</span>'
            if tag_from < self.dur:   # the corner tag stays off while a Manim clip with its own title plays
                self.add(f'<div id="{self.sid}-tag" class="clip k-tag" data-start="{tag_from:.3f}" data-duration="{self.dur - tag_from:.3f}" data-track-index="7" style="z-index:50">{tag}</div>')
                self.js.append(f'tl.fromTo("#{self.sid}-tag>*",{{opacity:0,filter:"blur(6px)"}},{{opacity:1,filter:"blur(0px)",duration:.18,stagger:.05}},{tag_from + .05});')
        if self.who:
            self.add(f'<div id="{self.sid}-spk" class="clip k-spk" data-start="2.0" data-duration="{self.dur - 2.0:.3f}" data-track-index="7" style="z-index:50">'
                     f'<i></i><span>{self.who_label().upper()}</span></div>')
            self.js.append(f'tl.fromTo("#{self.sid}-spk",{{opacity:0}},{{opacity:1,duration:.3}},2.1);')
        body = '\n'.join(self.html)
        js = '\n'.join(self.js)
        return f"""<template>
<style>
#{self.sid}{{position:absolute;inset:0;background:{GROUND};overflow:hidden}}
{KIT}
{self.style}
</style>
<div id="{self.sid}" data-composition-id="{self.sid}" data-width="{W}" data-height="{H}">
{body}
</div>
<script>
const tl = gsap.timeline({{ paused: true }});
{js}
window.__timelines["{self.sid}"] = tl;
</script>
</template>
"""

    def who_label(self):
        if isinstance(self.who, (list, tuple)):
            return ' & '.join(NAMES[w] for w in self.who)
        return NAMES.get(self.who, self.who) if self.who else ''


def F(name):  # footage path
    return f'assets/footage/{name}.mp4'


# =========================================================================== parts
def p01():
    s = Scene('p01', 1, 'Brain shift', 'aldo', 30)
    s.hero(F('f-open'), 0, 30, push=(1.0, 1.08))
    s.words('BRAIN SHIFT', .3, 5.2, 120, 380, 150, hi=(['SHIFT'], AMBER))
    s.words('Seeing what may have moved during surgery', 1.4, 4.1, 126, 560, 38, cls='k-text', color=QUIET, width=760)
    s.words('The brain moves during surgery.', 6, 6, 120, 400, 76, width=760)
    s.words('The scan made beforehand goes out of date.', 12.5, 7, 120, 360, 76, width=760, hi=(['out', 'of', 'date.'], AMBER))
    s.chip('<span style="color:#7D8799">warp</span> estimate, not a scan', 6.5, 13, 1380, 930, dot=AMBER)
    names = ''.join(f'<div style="margin:6px 0">{NAMES[k]}</div>' for k in ['zafran', 'aldo', 'sean', 'ganesha'])
    s.text(names, 20.2, 9.4, 126, 500, 40, width=760)
    s.words('A WebGL2 viewer for RESECT Case 1', 20, 9.6, 120, 300, 60, width=760)
    s.text('Computer Graphics · Final Project · December 2026', 20.6, 9, 126, 780, 24, color=QUIET, cls='k-mono', width=760)
    return s.build(chapter=False)


def p02():
    s = Scene('p02', 2, 'Problem and data', 'ganesha', 60)
    s.hero(F('p2-preop'), 0, 10, push=(1.0, 1.08))
    s.chip('Preoperative MRI', 2.3, 7.7, 120, 860, dot=AMBER)
    s.words('Surgeons plan on a detailed scan.', 2.6, 6.8, 120, 360, 64, width=720)
    s.hero(F('p2-shift'), 10, 12, push=(1.08, 1.12), enter='blur')
    s.chip('Interpolated MRI', 10.2, 2.0, 120, 860, dot=QUIET)
    s.chip('Warped MRI · estimate', 12.2, 9.8, 120, 860, dot=TEAL)
    s.words('Then the brain moves.', 10.6, 5.2, 120, 360, 64, width=720)
    s.words('The old scan no longer matches.', 16, 5.6, 120, 360, 64, width=720, hi=(['no', 'longer'], AMBER))
    # three stills of matched planes, 8 s each: MRI | warped MRI | ultrasound
    heads = ['MRI · before surgery', 'Warped MRI · estimate', 'Ultrasound · during surgery']
    cases = [('p2-planes-9', 'Pair 9 · after resection', DATA['p9_gap']),
             ('p2-planes-3', 'Pair 3 · after resection', DATA['p3_gap']),
             ('p2-planes-b', 'Pair 6 · before resection', DATA['p6b_gap'])]
    for k, (shot, cap, mm) in enumerate(cases):
        t0 = 22 + 8 * k
        s.image(f'assets/stills/{shot}.png', t0, 8, 60, 250, 1800, 600, push=(1.0, 1.04), radius=14,
                enter='whip' if k else 'grow')
        for j, h in enumerate(heads):
            s.text(h, t0 + .15 + .08 * j, 7.8 - .15, 60 + 600 * j, 196, 24, color=[AMBER, INK, TEAL][j],
                   cls='k-mono', width=600, align='center')
        s.text(cap, t0 + .3, 7.5, 1160, 880, 30, color=QUIET, cls='k-mono')
        s.big(mm, 'mm apart', t0 + .6, 7.2, 1160, 920, size=86, decimals=2)
    s.words('One scan from before. A dozen matched points.', 46.4, 6.4, 120, 330, 60, width=720,
            hi=(['dozen', 'matched', 'points.'], TEAL))
    s.hero(F('p2-points'), 46, 14, push=(1.02, 1.1), enter='grow')
    s.chip(f'{DATA["pairs_before"]} pairs before · {DATA["pairs_after"]} after resection', 47, 12.5, 120, 880, dot=TEAL)
    s.words('What may have moved in between?', 53.2, 6.5, 120, 330, 72, width=720, hi=(['moved'], AMBER))
    return s.build()


def p03():
    s = Scene('p03', 3, 'Drawing a volume', 'sean', 60)
    s.video('assets/anim/03-S1.mp4', 0, 60.1, radius=0)
    return s.build(tag_from=99)


S2_STYLE = """
.s2-grid line{stroke:rgba(255,255,255,.07);stroke-width:1}
"""


def p04():
    """S2 drawn here: a ray samples at p and reads the scan at p + t·D(p)."""
    s = Scene('p04', 4, 'Warping it', 'aldo', 60, style=S2_STYLE)
    gx0, gy0, cell, nx, ny = 210, 170, 50, 30, 15
    grid = ''.join(f'<line x1="{gx0 + i * cell}" y1="{gy0}" x2="{gx0 + i * cell}" y2="{gy0 + ny * cell}"/>' for i in range(nx + 1))
    grid += ''.join(f'<line x1="{gx0}" y1="{gy0 + j * cell}" x2="{gx0 + nx * cell}" y2="{gy0 + j * cell}"/>' for j in range(ny + 1))
    ray_y = gy0 + 7.5 * cell
    A = (gx0 + 9 * cell, ray_y)        # feature in the MRI (amber)
    B = (gx0 + 17 * cell, ray_y)       # same feature in ultrasound (teal) = where the ray samples
    dots = ''.join(f'<circle id="p04-d{k}" cx="{gx0 + 29.5 * cell - k * 37.5}" cy="{ray_y}" r="6" fill="#fff" opacity="0"/>' for k in range(36))
    pairs = [((gx0 + 6 * cell, gy0 + 3 * cell), (gx0 + 12 * cell, gy0 + 2.5 * cell)),
             ((gx0 + 21 * cell, gy0 + 11.5 * cell), (gx0 + 25 * cell, gy0 + 12.5 * cell)),
             ((gx0 + 14 * cell, gy0 + 12 * cell), (gx0 + 18.5 * cell, gy0 + 13.5 * cell))]
    allp = [(A, B)] + pairs
    # smooth field: inverse-distance-squared blend of the pair offsets (illustration only)
    arrows = ''
    for j in range(1, ny, 2):
        for i in range(1, nx, 2):
            px, py = gx0 + i * cell, gy0 + j * cell
            wsum, dx, dy = 0, 0, 0
            for (a, b) in allp:
                d2 = (px - b[0]) ** 2 + (py - b[1]) ** 2 + 4000
                w = 1 / d2 ** 1.3
                wsum += w; dx += w * (a[0] - b[0]); dy += w * (a[1] - b[1])
            dx, dy = .42 * dx / wsum, .42 * dy / wsum
            arrows += (f'<line class="p04-f" x1="{px}" y1="{py}" x2="{px + dx:.1f}" y2="{py + dy:.1f}" '
                       f'stroke="rgba(255,255,255,.55)" stroke-width="2" marker-end="url(#p04-ah)" opacity="0"/>')
    pair_svg = ''
    for k, (a, b) in enumerate(pairs):
        pair_svg += (f'<g id="p04-pair{k}" opacity="0"><circle cx="{a[0]}" cy="{a[1]}" r="16" fill="none" stroke="{AMBER}" stroke-width="4"/>'
                     f'<circle cx="{b[0]}" cy="{b[1]}" r="16" fill="none" stroke="{TEAL}" stroke-width="4"/>'
                     f'<line x1="{b[0]}" y1="{b[1]}" x2="{a[0]}" y2="{a[1]}" stroke="#fff" stroke-width="3" marker-end="url(#p04-ah)"/></g>')
    blob = f'<g id="p04-feat"><circle cx="0" cy="0" r="38" fill="{AMBER}" opacity=".9"/><circle cx="0" cy="0" r="62" fill="{AMBER}" opacity=".22"/></g>'
    inner = (f'<defs><marker id="p04-ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">'
             f'<path d="M0 0L10 5L0 10z" fill="#fff"/></marker></defs>'
             f'<g class="s2-grid" id="p04-grid" opacity="0">{grid}</g>'
             f'<line id="p04-ray" x1="{gx0 + nx * cell + 60}" y1="{ray_y}" x2="{gx0 - 20}" y2="{ray_y}" stroke="#fff" stroke-width="3" pathLength="100" style="stroke-dasharray:100 120;stroke-dashoffset:110"/>'
             f'{dots}<g id="p04-field">{arrows}</g>{pair_svg}'
             f'<g transform="translate({A[0]},{A[1]})"><g id="p04-featwrap">{blob}</g></g>'
             f'<circle id="p04-p" cx="{B[0]}" cy="{B[1]}" r="14" fill="none" stroke="#fff" stroke-width="4" opacity="0"/>'
             f'<circle id="p04-b" cx="{B[0]}" cy="{B[1]}" r="26" fill="none" stroke="{TEAL}" stroke-width="5" opacity="0"/>'
             f'<circle id="p04-a" cx="{A[0]}" cy="{A[1]}" r="26" fill="none" stroke="{AMBER}" stroke-width="5" opacity="0"/>'
             f'<line id="p04-look" x1="{B[0]}" y1="{B[1]}" x2="{A[0] + 30}" y2="{A[1]}" stroke="#fff" stroke-width="5" marker-end="url(#p04-ah)" pathLength="100" style="stroke-dasharray:100 120;stroke-dashoffset:110"/>')
    s.svg(inner, 0, 60, eid='p04-svg')
    s.note(2, 58)
    s.js += [
        'tl.fromTo("#p04-grid",{opacity:0},{opacity:1,duration:.8},.6);',
        'tl.to("#p04-ray",{strokeDashoffset:0,duration:1.4,ease:"power2.inOut",autoRound:false},1.2);',
        'tl.fromTo("[id^=p04-d]",{opacity:0},{opacity:.9,duration:.05,stagger:.06},2.2);',
        f'tl.fromTo("#p04-p",{{opacity:0,scale:.4,transformOrigin:"50% 50%"}},{{opacity:1,scale:1,duration:.4,ease:"back.out(1.6)"}},5);',
        'tl.fromTo("#p04-featwrap",{opacity:0},{opacity:1,duration:.5},6.5);',
        'tl.fromTo("#p04-a",{opacity:0},{opacity:1,duration:.3},8);',
        'tl.fromTo("#p04-b",{opacity:0},{opacity:1,duration:.3},12.4);',
        'tl.to("#p04-look",{strokeDashoffset:0,duration:.9,ease:"power2.inOut",autoRound:false},15);',
        'tl.fromTo("[id^=p04-pair]",{opacity:0},{opacity:1,duration:.4,stagger:.6},27.4);',
        'tl.fromTo(".p04-f",{opacity:0},{opacity:1,duration:.3,stagger:.004},31.5);',
        # slider: feature drawn at A + t(B - A): the lookup arrow points the other way
        f'tl.fromTo("#p04-featwrap",{{x:0}},{{x:{B[0] - A[0]},duration:9,ease:"power1.inOut"}},46);',
        'tl.to(["#p04-look","#p04-a"],{opacity:.35,duration:.4},45.4);',
    ]
    s.words('A ray samples the scan at p.', 2.4, 9.4, 120, 100, 50, hi=(['p.'], '#fff'))
    s.words('Amber: MRI. Teal: the same spot in ultrasound.', 12.6, 13.6, 120, 100, 44, width=1700,
            hi=[(['Amber:', 'MRI.'], AMBER), (['Teal:', 'ultrasound.'], TEAL)])
    s.text(f'<span style="color:#fff">to draw it here,</span> <span style="color:{AMBER}">read the scan back there</span>', 15.8, 10.8, 860, 660, 34)
    s.words('Between points: a smooth field of lookups.', 27.6, 15.6, 120, 100, 50, width=1700)
    s.words('lookup at  p + t·D(p)', 43.6, 16, 120, 100, 56, cls='k-line', hi=(['p', '+', 't·D(p)'], '#fff'))
    # slider t
    s.add('<div id="p04-sl" class="clip" data-start="45" data-duration="15" data-track-index="3" '
          'style="position:absolute;left:600px;top:960px;width:720px;height:40px;z-index:22">'
          '<div style="position:absolute;left:0;top:18px;width:720px;height:4px;background:rgba(255,255,255,.2);border-radius:2px"></div>'
          f'<div id="p04-knob" style="position:absolute;left:-14px;top:6px;width:28px;height:28px;border-radius:50%;background:{TEAL}"></div>'
          f'<div style="position:absolute;left:-90px;top:4px;font:24px IBM Plex Mono;color:{QUIET}">t = 0</div>'
          f'<div style="position:absolute;left:744px;top:4px;font:24px IBM Plex Mono;color:{QUIET}">1</div></div>')
    s.js += ['tl.fromTo("#p04-sl",{opacity:0},{opacity:1,duration:.3},45);',
             'tl.fromTo("#p04-knob",{x:0},{x:720,duration:9,ease:"power1.inOut"},46);']
    s.chip('the ray stays put', 47, 12, 1380, 470, dot='#fff')
    return s.build()


def p05():
    s = Scene('p05', 5, 'How much does one point matter?', 'aldo', 75)
    # S3 drawn here: a full fit, one pair left out, colour by the change; then restored, next pair.
    pts = [(560, 380), (820, 300), (1080, 430), (760, 620), (1240, 640), (980, 760), (1380, 360)]
    blobs = ''.join(f'<radialGradient id="p05-g{k}"><stop offset="0" stop-color="{ROSE}" stop-opacity=".85"/>'
                    f'<stop offset=".55" stop-color="#B5179E" stop-opacity=".35"/><stop offset="1" stop-color="#B5179E" stop-opacity="0"/></radialGradient>'
                    for k in range(len(pts)))
    heat = ''.join(f'<circle id="p05-h{k}" cx="{x}" cy="{y}" r="250" fill="url(#p05-g{k})" opacity="0"/>' for k, (x, y) in enumerate(pts))
    dots = ''.join(f'<g id="p05-p{k}"><circle cx="{x}" cy="{y}" r="16" fill="none" stroke="{AMBER}" stroke-width="4"/>'
                   f'<circle cx="{x + 34}" cy="{y + 18}" r="16" fill="none" stroke="{TEAL}" stroke-width="4"/></g>' for k, (x, y) in enumerate(pts))
    outline = ('<path d="M420 520 C 420 250, 760 170, 1000 200 C 1300 220, 1520 330, 1500 560 C 1480 790, 1180 880, '
               '920 860 C 640 840, 420 780, 420 520 Z" fill="rgba(255,255,255,.06)" stroke="rgba(255,255,255,.35)" stroke-width="3"/>')
    s.svg(f'<defs>{blobs}</defs>{outline}{heat}{dots}', 0, 15.2, eid='p05-svg')
    s.note(2, 13)
    for k, idx in enumerate([2, 5, 0]):
        t0 = 3.0 + 4 * k
        s.js += [f'tl.to("#p05-p{idx}",{{opacity:.12,duration:.3}},{t0});',
                 f'tl.fromTo("#p05-h{idx}",{{opacity:0}},{{opacity:1,duration:.5}},{t0 + .2});',
                 f'tl.to("#p05-h{idx}",{{opacity:0,duration:.4}},{t0 + 3.0});',
                 f'tl.to("#p05-p{idx}",{{opacity:1,duration:.3}},{t0 + 3.1});']
    s.words('Leave one point out. Fit again. Compare.', 2.4, 12.6, 120, 100, 54, width=1700, hi=(['out.'], ROSE))
    s.chip('colour = change in the lookup', 3.2, 11.6, 120, 900, dot=ROSE)
    # real viewer: all refits, then omit pair 9
    s.hero(F('p5-spread'), 15, 15, push=(1.0, 1.1), enter='grow')
    s.chip(f'All refits · RMS spread across {DATA["pairs_after"]} refits · {DATA["p9_spread"]:.2f} mm at US point 9', 15.6, 14.2, 120, 900, dot=AMBER)
    s.words('12 points after resection, 12 different fits.', 16, 7, 120, 300, 56, width=720)
    s.words('Yellow: where they disagree most.', 23.2, 6.6, 120, 300, 56, width=720, hi=(['Yellow:'], AMBER))
    s.hero(F('p5-omit'), 30, 14, push=(1.1, 1.16), enter='blur')
    s.chip(f'Omit pair 9 · change from full fit · {DATA["p9_held"]:.2f} mm at US point 9', 30.4, 13.4, 120, 900, dot=ROSE)
    s.words('Leave out pair 9: the MRI still uses all 12.', 30.6, 6.8, 120, 300, 56, width=720)
    s.big(DATA['p9_held'], 'mm missed', 37.4, 6.4, 120, 420, size=130, decimals=3, color=ROSE)
    # chart of held-out errors + result card
    held = DATA['held_after']
    top = max(held)
    bars = ''
    for k, v in enumerate(held):
        x = 200 + k * 80
        h = 520 * v / 11
        col = ROSE if k == 8 else 'rgba(238,242,246,.55)'
        bars += (f'<rect class="p05-bar" x="{x}" y="{880 - h:.1f}" width="54" height="{h:.1f}" fill="{col}" rx="6"/>'
                 f'<text x="{x + 27}" y="918" fill="{QUIET}" font-family="IBM Plex Mono" font-size="22" text-anchor="middle">{k + 1}</text>')
    axis = (f'<line x1="180" y1="880" x2="1150" y2="880" stroke="rgba(255,255,255,.3)" stroke-width="2"/>'
            f'<text x="200" y="300" fill="{QUIET}" font-family="IBM Plex Mono" font-size="24">held-out error, mm · after resection · per pair</text>')
    s.svg(axis + bars, 44, 19, eid='p05-chart')
    s.js += ['tl.fromTo(".p05-bar",{scaleY:0,transformOrigin:"50% 100%"},{scaleY:1,duration:.5,stagger:.05,ease:"expo.out"},44.4);']
    s.words('What if pair 9 stays out of every fit?', 44.4, 18.4, 120, 130, 52, width=1700)
    card = (f'<div style="font-family:IBM Plex Mono;font-size:24px;color:{QUIET};letter-spacing:.08em">PAIR 9 EXCLUDED THROUGHOUT</div>'
            f'<div style="display:flex;gap:50px;margin-top:22px"><div><div style="font-family:Archivo Black;font-size:76px;white-space:nowrap">{DATA["p9_nested"]:.3f}<span style="font-size:30px;color:{QUIET}"> mm</span></div>'
            f'<div style="font-family:Outfit;font-size:28px;color:{QUIET}">spread of 11 refits</div></div>'
            f'<div><div style="font-family:Archivo Black;font-size:76px;white-space:nowrap;color:{ROSE}">{DATA["p9_held"]:.3f}<span style="font-size:30px;color:{QUIET}"> mm</span></div>'
            f'<div style="font-family:Outfit;font-size:28px;color:{QUIET}">actual error</div></div></div>')
    s.text(card, 50.5, 12.4, 1230, 400, 30, width=660)
    s.words('Similar answers can be wrong together.', 57, 6, 1230, 700, 40, cls='k-text', width=640, hi=(['wrong', 'together.'], ROSE))
    s.hero(F('p5-scrub'), 63, 12, push=(1.16, 1.1), enter='blur')
    s.chip('warp 100% → 0%', 63.4, 11.2, 120, 900, dot=TEAL)
    s.words('Colour shows sensitivity, not confidence.', 64, 10.6, 120, 300, 56, width=720)
    return s.build()


def p06():
    s = Scene('p06', 6, 'Skipping empty space', 'zafran', 90)
    t = 0
    for name, d in [('S4a', 17), ('S4b', 21), ('S4c', 11), ('S4d', 18)]:
        s.video(f'assets/anim/06-{name}.mp4', t, d, radius=0)
        t += d
    # 67-90: the viewer, off vs on, then the numbers
    s.video(F('p6-off'), 67, 9, x=60, y=210, w=880, h=880 * .8, radius=14, enter='grow', push=(1.12, 1.12))
    s.video(F('p6-on'), 67, 9, x=980, y=210, w=880, h=880 * .8, radius=14, enter='grow', push=(1.12, 1.12))
    s.text(f'Skipping <b style="color:{QUIET}">off</b>', 67.2, 8.8, 60, 150, 30, cls='k-mono', color=INK)
    s.text(f'Skipping <b style="color:{TEAL}">on</b>', 67.2, 8.8, 980, 150, 30, cls='k-mono', color=INK)
    s.words('Same picture, pixel for pixel.', 68.5, 7.3, 980, 935, 44, cls='k-text')
    s.image('assets/stills/p6-count-off.png', 76, 6, 60, 210, 880, 704, radius=14, push=(1.0, 1.03))
    s.image('assets/stills/p6-count-on.png', 76, 6, 980, 210, 880, 704, radius=14, push=(1.0, 1.03))
    s.text('samples per pixel · off', 76.2, 5.8, 60, 150, 30, cls='k-mono')
    s.text('samples per pixel · on', 76.2, 5.8, 980, 150, 30, cls='k-mono')
    s.big(DATA['samples'][0], '', 82, 8, 120, 250, size=160, decimals=1, color=QUIET)
    s.text('→', 82.4, 7.6, 700, 270, 110, color=QUIET)
    s.big(DATA['samples'][1], 'checks per pixel', 82.6, 7.4, 860, 250, size=160, decimals=1, frm=110.5, color=TEAL)
    s.big(DATA['ms'][0], '', 83.2, 6.8, 120, 500, size=160, decimals=1, color=QUIET)
    s.text('→', 83.6, 6.4, 700, 520, 110, color=QUIET)
    s.big(DATA['ms'][1], 'ms per frame', 83.8, 6.2, 860, 500, size=160, decimals=1, frm=54.7, color=TEAL)
    s.text(f'{DATA["views"]:,} test views · 0 differ', 84.6, 5.4, 126, 760, 44, color=INK)
    s.text("Sean's laptop (AMD Radeon), one view · 0.75 mm steps", 85, 5, 126, 840, 24, cls='k-mono')
    return s.build(tag_from=67)


def p07():
    s = Scene('p07', 7, 'Light and accuracy', 'sean', 75)
    s.video('assets/anim/07-S5.mp4', 0, 20, radius=0)
    # 20-35 shading, one term at a time
    labels = ['Unlit', '+ diffuse', '+ highlight', '+ shadows']
    for k, lv in enumerate([3, 2, 1, 0]):
        t0 = 20.3 + 3 * k
        x = 60 + k * 460
        s.video(F(f'p7-shade-{lv}'), t0, 35 - t0, x=x, y=250, w=440, h=440, radius=14, enter='grow', media_start=t0 - 20)
        s.text(labels[k], t0 + .1, 35 - t0 - .1, x, 720, 36, cls='k-line', width=440, align='center',
               color=TEAL if k == 3 else INK)
    s.words('Light, one term at a time.', 20.4, 6, 120, 110, 56)
    s.words('Shadows: 6 samples toward the light.', 29.4, 5.6, 120, 110, 56, hi=(['6'], TEAL))
    # 35-55 step size against the reference: renders on top, difference maps below
    names = [('6', '6 mm'), ('3', '3 mm'), ('0.75', '0.75 mm · ours'), ('ref', '0.05 mm · reference')]
    for k, (n, lab) in enumerate(names):
        x = 100 + k * 440
        s.image(f'assets/stills/p7-step-{n}.png', 35.2 + .2 * k, 19.8 - .2 * k, x + 20, 150, 360, 360, radius=14, enter='grow')
        s.text(lab, 35.3 + .2 * k, 19.6 - .2 * k, x, 524, 28, cls='k-mono', width=400, align='center',
               color=TEAL if n == '0.75' else INK)
        if n != 'ref':
            s.image(f'assets/stills/p7-diff-{n}.png', 41 + .3 * k, 14 - .3 * k, x + 20, 580, 360, 300, radius=14, enter='blur', fit='cover')
            v = DATA['visible'][n]
            s.big(v, '% differ', 42 + .3 * k, 13 - .3 * k, x + 20, 892, size=60, decimals=2 if v < 1 else 1,
                  color=ROSE if n == '6' else (TEAL if n == '0.75' else INK))
    s.text('white = differs from the reference by 8+ levels<br>12 views · software rendering', 41.5, 13.5, 1440, 640, 26, cls='k-mono', width=380)
    s.words('Big steps jump over thin folds.', 35.5, 5.4, 1000, 60, 48)
    # 55-67 the Ray step menu, 6 -> 0.1875 mm
    s.video(F('p7-sweep'), 55, 12, x=520, y=110, w=880, h=880, radius=14, enter='grow')
    steps = ['6', '3', '1.5', '0.75', '0.375', '0.1875']
    for k, st in enumerate(steps):
        s.add(f'<div id="p07-st{k}" class="clip k-big" data-start="{55 + 2 * k:.2f}" data-duration="2" data-track-index="3" '
              f'style="left:100px;top:420px;font-size:110px;z-index:22">{st}<small>mm</small></div>')
        s.js.append(f'tl.fromTo("#p07-st{k}",{{opacity:0,y:30,filter:"blur(8px)"}},{{opacity:1,y:0,filter:"blur(0px)",duration:.25,ease:"expo.out"}},{55 + 2 * k});')
    s.text('Ray step', 55.2, 11.8, 104, 360, 30, cls='k-mono')
    # 67-75 what it costs
    s.big(DATA['ms'][0], 'ms', 67.2, 7.8, 120, 260, size=150, decimals=1, color=QUIET)
    s.text('original renderer · 0.75 mm', 67.3, 7.7, 126, 430, 30, cls='k-mono')
    s.big(DATA['ms'][2], 'ms', 68, 7, 1000, 260, size=150, decimals=1, color=TEAL)
    s.text('4× finer steps + skipping · 0.1875 mm', 68.1, 6.9, 1006, 430, 30, cls='k-mono')
    s.text(f'about a fifth of the error · {DATA["visible"]["0.75"]}% → 0.19%', 69, 6, 1006, 490, 30, color=INK)
    s.text("median frame time, both 640 px panes, one view · Sean's laptop (AMD Radeon)", 69.5, 5.5, 126, 900, 24, cls='k-mono')
    return s.build(tag_from=20)


def p08():
    s = Scene('p08', 8, 'Seeing the difference', 'ganesha', 75)
    s.video(F('p8-pair-both'), 0, 14, x=120, y=180, w=1680, h=840, radius=14, fit='contain', push=(1.0, 1.02))
    s.text('Preoperative MRI', 2.2, 11.6, 120, 130, 30, cls='k-mono', color=AMBER, width=840, align='center')
    s.text('Warped MRI · estimate', 2.2, 11.6, 960, 130, 30, cls='k-mono', color=TEAL, width=840, align='center')
    s.words('Side by side can hide a change.', 2.6, 11, 1000, 40, 44)
    s.hero(F('p8-hidden'), 14, 20, push=(1.0, 1.08), enter='grow')
    s.chip('Hidden motion', 14.4, 19.4, 120, 900)
    s.text(f'<span style="color:{TEAL}">■</span> moved and you can see it<br><span style="color:{AMBER}">■</span> moved, picture barely changed', 15, 18.8, 120, 640, 30, width=720)
    s.words('Where did it move, and did the picture change?', 14.8, 7, 120, 300, 56, width=720)
    s.video(F('p8-stage-before'), 34, 16, x=60, y=180, w=880, h=720, radius=14, enter='grow')
    s.video(F('p8-stage-after'), 34, 16, x=980, y=180, w=880, h=720, radius=14, enter='grow')
    s.text('before resection', 34.2, 15.8, 60, 130, 28, cls='k-mono', width=880, align='center')
    s.text('after resection', 34.2, 15.8, 980, 130, 28, cls='k-mono', width=880, align='center')
    s.big(DATA['hidden'][0], '% amber', 35, 15, 560, 915, size=88, decimals=0, color=AMBER)
    s.big(DATA['hidden'][1], '% amber', 35.4, 14.6, 1480, 915, size=88, decimals=0, color=AMBER)
    s.text('share of moved surface · moved ≥ 1 mm, picture changed < 8 of 255 levels', 40, 10, 980, 1030, 22, cls='k-mono', color=QUIET, z=40)
    s.hero(F('p8-diff'), 50, 7, push=(1.0, 1.05), enter='whip')
    s.chip('Image difference · brightness, not tissue', 50.3, 6.5, 120, 900)
    s.video(F('p8-arrows-off'), 57, 11, x=60, y=180, w=880, h=720, radius=14, enter='grow')
    s.video(F('p8-arrows-on'), 57, 11, x=980, y=180, w=880, h=720, radius=14, enter='grow')
    s.text('Depth test off', 57.2, 10.8, 60, 130, 28, cls='k-mono', width=880, align='center')
    s.text(f'Depth test <span style="color:{TEAL}">on</span>', 57.2, 10.8, 980, 130, 28, cls='k-mono', width=880, align='center')
    s.words('Arrows behind the surface stay hidden.', 57.6, 10, 980, 930, 40, cls='k-text', width=880)
    s.hero(F('p8-all'), 68, 7, push=(1.0, 1.06), enter='blur')
    s.chip('Hidden motion + arrows', 68.3, 6.5, 120, 900)
    s.words('At most about a quarter more frame time.', 68.6, 6.2, 120, 300, 56, width=720)
    return s.build()


def p09():
    s = Scene('p09', 9, 'Live demo', ['zafran', 'aldo', 'sean', 'ganesha'], 120)
    if (OUT / 'assets' / 'footage' / 'demo.mp4').exists():
        s.add('<video id="p09-rec" class="clip" src="assets/footage/demo.mp4" data-start="0" data-duration="120" '
              'data-track-index="1" muted playsinline style="position:absolute;left:0;top:0;width:1920px;height:1080px;object-fit:contain;z-index:1"></video>')
    else:   # placeholder until the screen recording exists
        s.words('Screen recording of the live demo goes here', 3, 116, 120, 420, 64, width=1600, out=False)
        s.text('2:00, one take · 30 s per member', 3.5, 115, 126, 620, 34, cls='k-mono')
    feats = [('zafran', 'Empty-space skipping'), ('aldo', 'Landmark sensitivity'),
             ('sean', 'Shading and ray step'), ('ganesha', 'Hidden motion and arrows')]
    for k, (who, feat) in enumerate(feats):
        t0 = 2.4 + 30 * k if k == 0 else 30 * k
        s.chip(f'<b style="color:{AMBER}">{NAMES[who]}</b> · {feat}', t0, 3.6, 1100 if k else 1100, 40, dot=TEAL, z=55)
    return s.build()


def p10():
    s = Scene('p10', 10, 'Results', ['zafran', 'sean'], 75)
    # 0-20 speed
    s.words('Against a simpler version of itself.', 2.4, 17.2, 120, 120, 54, width=1700)
    s.text('samples per pixel', 3, 16.6, 126, 300, 30, cls='k-mono')
    s.big(DATA['samples'][0], '', 3.2, 16.4, 120, 350, size=130, decimals=1, color=QUIET)
    s.big(DATA['samples'][1], '', 4, 15.6, 620, 350, size=130, decimals=1, frm=110.5, color=TEAL)
    s.text('ms per frame', 5, 14.6, 126, 560, 30, cls='k-mono')
    s.big(DATA['ms'][0], '', 5.2, 14.4, 120, 610, size=130, decimals=1, color=QUIET)
    s.big(DATA['ms'][1], '', 6, 13.6, 620, 610, size=130, decimals=1, frm=54.7, color=TEAL)
    s.text(f'{DATA["views"]:,} views, identical images', 8, 11.6, 1200, 470, 44)
    s.text('original renderer → with skipping', 7, 12.6, 126, 820, 28, cls='k-mono')
    # 20-55 the warp: held-out error, three columns
    cols = ['no warp', 'one shift', 'our warp']
    s.words('Hide one point, predict it from the rest.', 20.4, 17, 120, 110, 52, width=1700)
    for j, c in enumerate(cols):
        s.text(c, 22 + .1 * j, 33 - .1 * j, 700 + 380 * j, 300, 30, cls='k-mono', width=340, align='center')
    for i, (row, vals, best) in enumerate([('before resection · 15 points', DATA['before'], 2),
                                           ('after resection · 12 points', DATA['after'], 1)]):
        t0 = 23 if i == 0 else 30
        dur = (38 if i == 0 else 55) - t0
        y = 380 + 190 * i
        s.text(row, t0, dur, 126, y + 40, 30, cls='k-mono', width=560)
        for j, v in enumerate(vals):
            s.big(v, 'mm', t0 + .2 * j, dur - .2 * j, 700 + 380 * j, y, size=88, decimals=3,
                  color=TEAL if j == best else INK)
    s.text('mean held-out error', 23, 32, 126, 820, 26, cls='k-mono')
    s.words('After resection, one shift wins.', 38.6, 16, 120, 860, 52, width=1500, hi=(['one', 'shift'], TEAL))
    # 55-75 bar chart, pair 9 highlighted
    held = DATA['held_after']
    bars = ''
    for k, v in enumerate(held):
        x = 260 + k * 116
        h = 560 * v / 11
        col = ROSE if k == 8 else 'rgba(238,242,246,.55)'
        bars += (f'<rect class="p10-bar" x="{x}" y="{900 - h:.1f}" width="80" height="{h:.1f}" fill="{col}" rx="6"/>'
                 f'<text x="{x + 40}" y="940" fill="{QUIET}" font-family="IBM Plex Mono" font-size="24" text-anchor="middle">{k + 1}</text>')
    axis = (f'<line x1="240" y1="900" x2="1660" y2="900" stroke="rgba(255,255,255,.3)" stroke-width="2"/>'
            f'<text x="260" y="270" fill="{QUIET}" font-family="IBM Plex Mono" font-size="26">held-out error per point, mm · after resection</text>')
    s.svg(axis + bars, 55, 20, eid='p10-chart')
    s.js.append('tl.fromTo(".p10-bar",{scaleY:0,transformOrigin:"50% 100%"},{scaleY:1,duration:.5,stagger:.05,ease:"expo.out"},55.3);')
    s.big(DATA['p9_held'], 'mm', 58, 17, 1330, 330, size=88, decimals=3, color=ROSE)
    s.text(f'point 9 · moved {DATA["p9_gap"]} mm, the most', 58.4, 16.6, 1336, 430, 26, cls='k-mono', width=520)
    s.words('A convincing picture is not proof.', 64, 11, 120, 110, 52, width=1700, hi=(['not', 'proof.'], ROSE))
    return s.build()


def p11():
    s = Scene('p11', 11, 'Limits', ['ganesha'], 45)
    s.hero(F('p11-end'), 0, 45, push=(1.0, 1.08))
    s.words('One patient.', 2.6, 8.4, 120, 260, 88, width=760)
    s.words('An estimated warp.', 5.6, 5.4, 120, 400, 88, width=760, hi=(['estimated'], AMBER))
    s.words('It helps you look.', 12, 9, 120, 240, 88, width=760, hi=(['look.'], TEAL))
    s.words("It doesn't diagnose.", 15, 6, 120, 480, 88, width=760)
    s.words('Thank you.', 22, 8.5, 120, 340, 120, width=760)
    names = ''.join(f'<div style="margin:8px 0"><span style="color:{AMBER};font-family:IBM Plex Mono;font-size:26px;margin-right:22px">{t}</span>{NAMES[k]}</div>'
                    for t, k in [('B', 'zafran'), ('A', 'aldo'), ('C', 'sean'), ('D', 'ganesha')])
    s.text(names, 31, 14, 126, 330, 44, width=760)
    s.text('Data: RESECT Case 1, Xiao et al. 2017 (CC BY 4.0)', 32, 13, 126, 700, 24, cls='k-mono', width=760)
    return s.build()


PARTS = [p01, p02, p03, p04, p05, p06, p07, p08, p09, p10, p11]


def root(parts):
    hosts, t = [], 0.0
    for fn, (sid, dur) in parts:
        hosts.append(f'<div id="{sid}" data-composition-id="{sid}" data-composition-src="compositions/{sid}.html" '
                     f'data-start="{t:.3f}" data-duration="{dur:.3f}" data-track-index="1" data-track-kind="graphics" '
                     f'data-width="{W}" data-height="{H}"></div>')
        t += dur
    return t, f"""<!doctype html>
<html lang="en" data-composition-variables='[{{"id":"color-ground","type":"color","label":"Background","default":"{GROUND}"}},{{"id":"color-ink","type":"color","label":"Text","default":"{INK}"}},{{"id":"color-accent","type":"color","label":"Accent","default":"{AMBER}"}}]'>
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width={W}, height={H}" />
<script src="assets/gsap.min.js"></script>
<style>
* {{ margin:0; padding:0; box-sizing:border-box; }}
html, body {{ margin:0; width:{W}px; height:{H}px; overflow:hidden; background:{GROUND}; }}
#root {{ position:relative; width:100%; height:100%; }}
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="{t:.3f}" data-width="{W}" data-height="{H}">
{chr(10).join(hosts)}
</div>
<script>
window.__timelines["main"] = gsap.timeline({{ paused: true }});
</script>
</body>
</html>
"""


if __name__ == '__main__':
    import sys
    only = sys.argv[1:]
    (OUT / 'compositions').mkdir(parents=True, exist_ok=True)
    built = []
    for fn in PARTS:
        html = fn()
        sid = fn.__name__
        dur = float(html.split(f'id="{sid}" data-composition-id')[0] and 0) or None
        built.append((fn, sid))
        (OUT / 'compositions' / f'{sid}.html').write_text(html)
    durs = {'p01': 30, 'p02': 60, 'p03': 60, 'p04': 60, 'p05': 75, 'p06': 90, 'p07': 75, 'p08': 75,
            'p09': 120, 'p10': 75, 'p11': 45}
    if only:   # a root holding only the named parts, for test renders
        total, html = root([(None, (k, durs[k])) for k in only])
    else:
        total, html = root([(None, (k, durs[k])) for k in durs])
    (OUT / 'index.html').write_text(html)
    # one small project per part, sharing assets and compositions, so each renders on its own
    for k, d in durs.items():
        pd = OUT.parent / 'parts' / k
        pd.mkdir(parents=True, exist_ok=True)
        for link in ['assets', 'compositions', 'hyperframes.json', 'package.json']:
            if not (pd / link).exists():
                (pd / link).symlink_to(OUT / link)
        (pd / 'index.html').write_text(root([(None, (k, d))])[1])
    print(f'{len(built)} parts, {total:.0f} s')
