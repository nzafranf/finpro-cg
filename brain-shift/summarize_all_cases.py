"""Summarize check-all-cases.mjs runs. Usage: python summarize_all_cases.py DIR

Writes validation/results/skipping-all-cases.csv and, if timing runs exist,
validation/results/timing-paired.csv.
"""
import base64, csv, io, json, sys
from pathlib import Path
import numpy as np
from PIL import Image

root, out = Path(sys.argv[1])/'out', Path(__file__).with_name('validation')/'results'


def write(name, rows):
    with (out/name).open('w', newline='') as f:
        w = csv.DictWriter(f, rows[0], lineterminator='\n')
        w.writeheader()
        w.writerows(rows)


def share(prepared):
    # Older inputs lack the stored value, so read it from the packed surface channel.
    if 'surfaceShare' not in prepared:
        image = Image.open(io.BytesIO(base64.b64decode(prepared['mri'].split(',')[1])))
        prepared['surfaceShare'] = float((np.asarray(image)[..., 1] >= 125).mean())
    return prepared['surfaceShare']


# The display filter was tuned on Case 1. Where it keeps less than 5% of the cube,
# most of the brain is missing and a matching image proves nothing.
rows, excluded = [], {}
for path in root.glob('exact-*.json'):
    data = json.loads(path.read_text())
    prepared = json.loads((root.parent/'all'/f"case{data['case']}-{data['kind']}.json").read_text())
    if share(prepared) < .05:
        excluded[data['case']] = round(prepared['surfaceShare'], 3)
        continue
    for stage in prepared['stages']:
        r = [x for x in data['rows'] if x['stage'] == stage]
        bricks = {b['method']: b['occupied'] for b in data['builds'] if b['stage'] == stage}
        row = dict(case=data['case'], kind=data['kind'], stage=stage, mean_offset_mm=round(prepared[stage]['meanOffset'], 3),
                   views=sum(x['method'] == 'full' for x in r))
        for m in ('static', 'global', 'swept'):
            q = [x for x in r if x['method'] == m]
            assert len(q) == row['views'] == 16
            row[m+'_failed'] = sum(bool(x['color'] or x['hit'] or x['depth']) for x in q)
            row[m+'_color_pixels'] = sum(x['color'] for x in q)
            row[m+'_max_color_pixels'] = max(x['color'] for x in q)
            row[m+'_bricks'] = bricks[m]
        rows.append(row)
rows.sort(key=lambda r: (r['kind'] == 'residual', r['case'], r['stage'] == 'after'))
write('skipping-all-cases.csv', rows)
print('excluded, surface share:', excluded)
for kind in ('warp', 'residual'):
    q = [r for r in rows if r['kind'] == kind]
    cases = sorted({r['case'] for r in q})
    print(f"\n{kind}: {len(cases)} patients, {len(q)} fields, {sum(r['views'] for r in q)} views, mean offset {np.mean([r['mean_offset_mm'] for r in q]):.2f} mm")
    for m in ('static', 'global', 'swept'):
        print(f"  {m:7s} failed {sum(r[m+'_failed'] for r in q)} views in {len({r['case'] for r in q if r[m+'_failed']})} patients,"
              f" color pixels {sum(r[m+'_color_pixels'] for r in q)}, max {max(r[m+'_max_color_pixels'] for r in q)}, bricks {sum(r[m+'_bricks'] for r in q)}")
    a, b = (sum(r[m+'_bricks'] for r in q) for m in ('swept', 'global'))
    print(f'  swept marks {100*(1-a/b):.1f}% fewer bricks than global; per field {min(100*(1-r["swept_bricks"]/r["global_bricks"]) for r in q):.1f} to {max(100*(1-r["swept_bricks"]/r["global_bricks"]) for r in q):.1f}%')

timing = []
rng = np.random.default_rng(0)
for path in sorted(root.glob('time-*.json')):
    data = json.loads(path.read_text())
    ms = {}
    for x in data['rows']:
        ms.setdefault((x['stage'], x['view'], x['block']), {})[x['method']] = x['ms']
    # One ratio per field and view: the median over blocks of paired ratios.
    for stage, view in sorted({k[:2] for k in ms}):
        blocks = [v for k, v in ms.items() if k[:2] == (stage, view)]
        row = dict(case=data['case'], stage=stage, view=view, blocks=len(blocks), renderer=data['renderer'])
        for m in ('full', 'static', 'global', 'swept'):
            row[m+'_ms'] = round(float(np.median([b[m] for b in blocks])), 3)
        for name, a, b in (('swept_over_global', 'swept', 'global'), ('swept_over_static', 'swept', 'static'), ('full_over_swept', 'full', 'swept'), ('full_repeat', 'full2', 'full')):
            row[name] = round(float(np.median([v[a]/v[b] for v in blocks])), 4)
        timing.append(row)
if timing:
    write('timing-paired.csv', timing)
    fields = sorted({(r['case'], r['stage']) for r in timing})
    print(f"\ntiming: {len({r['case'] for r in timing})} patients, {len(fields)} fields, {len(timing)} views, {timing[0]['renderer']}")
    print('  median ms', {m: round(float(np.median([r[m+'_ms'] for r in timing])), 2) for m in ('full', 'static', 'global', 'swept')})
    cases = sorted({r['case'] for r in timing})
    for key in ('swept_over_global', 'swept_over_static', 'full_over_swept', 'full_repeat'):
        logs = {c: np.mean([np.log(r[key]) for r in timing if r['case'] == c]) for c in cases}
        v = np.array(list(logs.values()))
        boot = np.exp(np.mean(rng.choice(v, (20000, len(v))), axis=1))    # resample patients
        print(f'  {key}: geometric mean {np.exp(v.mean()):.4f}, 95% bootstrap interval over patients {np.quantile(boot, .025):.4f} to {np.quantile(boot, .975):.4f}, below one in {(v<0).sum()}/{len(v)} patients')
