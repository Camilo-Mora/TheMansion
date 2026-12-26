# Makes contours.json (the topographer's height lines) from the survey drawing.
# Run inside 3d/src/floor:  python contours.py
# Plan position: u = E - 1097714, v = N - 877134, in metres. Points are stored in centimetres.
import json, os
here = os.path.dirname(os.path.abspath(__file__))
dxf = os.path.join(here, '../../../3DModel/Buitrera_21Sept2026.dxf')
E0, N0, TOL = 1097714, 877134, .02

def simplify(p):
    """Douglas-Peucker: drops points that lie within 2 cm of the line"""
    keep = {0, len(p) - 1}; todo = [(0, len(p) - 1)]
    while todo:
        a, b = todo.pop()
        (x0, y0), (x1, y1) = p[a], p[b]; dx, dy = x1 - x0, y1 - y0; L = dx * dx + dy * dy
        best, at = TOL, None
        for i in range(a + 1, b):
            x, y = p[i]; t = max(0, min(1, ((x - x0) * dx + (y - y0) * dy) / L)) if L else 0
            d = ((x - x0 - t * dx) ** 2 + (y - y0 - t * dy) ** 2) ** .5
            if d > best: best, at = d, i
        if at: keep.add(at); todo += [(a, at), (at, b)]
    return [p[i] for i in sorted(keep)]

L = open(dxf, encoding='latin1').read().splitlines()
ents, cur, section = [], None, ''
for i in range(0, len(L) - 1, 2):
    k, v = L[i].strip(), L[i + 1].strip()
    if k == '2' and L[i - 1].strip() == 'SECTION': section = v
    if section != 'ENTITIES': continue
    if k == '0': cur = [v]; ents.append(cur)
    elif cur is not None: cur.append((k, v))
out, n0, n1 = [], 0, 0
for e in ents:
    d = dict(e[1:])
    if e[0] != 'LWPOLYLINE' or d.get('8') not in ('C-TOPO-MINR', 'C-TOPO-MAJR'): continue
    p = list(zip([float(v) - E0 for k, v in e[1:] if k == '10'], [float(v) - N0 for k, v in e[1:] if k == '20']))
    if int(d.get('70', 0)) & 1: p.append(p[0])
    q = simplify(p); n0 += len(p); n1 += len(q)
    out.append({'z': float(d['38']), 'p': [round(c * 100) for xy in q for c in xy]})
out.sort(key=lambda c: c['z'])
json.dump(out, open(os.path.join(here, 'contours.json'), 'w'), separators=(',', ':'))
print(len(out), 'lines,', n0, '->', n1, 'points,', out[0]['z'], 'to', out[-1]['z'], 'm')
