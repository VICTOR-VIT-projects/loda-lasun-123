"""Bakes the scan scene (nav grid, instances, poses) into src/lib/scene.json in positive world coordinates (origin = grid corner)."""
import json, math, sys
sc = sys.argv[1] if len(sys.argv) > 1 else 'house8'
d = f'public/scenes/{sc}/'
nav = json.load(open(d + 'navgrid.json')); pz = json.load(open(d + 'poses.json')); info = json.load(open(d + 'info.json'))
try:
    inst = json.load(open(d + 'instances.json'))
except FileNotFoundError:
    inst = None
ox, oz = nav['origin']; cell = nav['cell']; w, h = nav['size']
P = pz['poses']
eye = sorted(p['p'][1] for p in P)[len(P) // 2]
xs = [(p['p'][0] - ox, p['p'][2] - oz) for p in P]
xs = [q for q in xs if 0.4 < q[0] < w * cell - 0.4 and 0.4 < q[1] < h * cell - 0.4]
a, b = xs[0], xs[min(len(xs) - 1, 6)]
yaw = math.atan2(-(b[0] - a[0]), -(b[1] - a[1]))
BLOCKERS = {'seating', 'dining', 'storage', 'appliance', 'plant', 'display'}
pois, blocks = [], []
if inst is not None:
    for o in inst:
        x, z = o['position']
        b0 = o['bbox']
        pois.append({'id': o['id'], 'label': o['label'], 'cat': o['cat'], 'x': round(x - ox, 3), 'z': round(z - oz, 3), 'support': o['support'], 'source': o['source'],
                     'y0': o['y'][0], 'y1': o['y'][1]})
        low = o['y'][0] < 0.5 and o['y'][1] > 0.15  # stands on the floor
        if o['cat'] in BLOCKERS and low and not __import__('os').environ.get('NOBLOCKS'):
            m = 0.06
            blocks.append([round(b0[0] - ox + m, 3), round(b0[1] - oz + m, 3), round(b0[2] - ox - m, 3), round(b0[3] - oz - m, 3)])
else:
    for p in json.load(open(d + 'pois.json')):
        pois.append({'id': p['id'], 'label': p['label'], 'cat': 'decor', 'x': round(p['position'][0] - ox, 3), 'z': round(p['position'][1] - oz, 3), 'support': p.get('support', 0), 'source': 'yolo', 'y0': 0, 'y1': 1})
out = {
  'scene': sc, 'name': info.get('name', sc), 'cell': cell, 'offset': [ox, oz], 'cols': w, 'rows': h, 'grid': nav['rows'],
  'eye': round(eye, 3), 'spawn': {'x': round(a[0], 3), 'z': round(a[1], 3), 'yaw': round(yaw, 4)},
  'path': [[round(x, 3), round(z, 3)] for x, z in xs[::4]], 'pois': pois, 'blocks': blocks,
}
json.dump(out, open('src/lib/scene.json', 'w'))
print(w * cell, h * cell, 'eye', out['eye'], len(pois), 'pois', len(blocks), 'footprint blocks')
