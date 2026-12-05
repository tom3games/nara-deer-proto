# GLB から使うアニメだけ残す（指の骨のアニメは捨てる）。--nomesh でメッシュも捨てる（アニメだけの glb）
import json, struct, sys, re
src, dst, keep = sys.argv[1], sys.argv[2], sys.argv[3].split(',')
nomesh = '--nomesh' in sys.argv
b = open(src, 'rb').read()
jl = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + jl])
o = 20 + jl; bl = struct.unpack('<I', b[o:o + 4])[0]; raw = b[o + 8:o + 8 + bl]
FING = re.compile(r'(index|middle|pinky|ring|thumb)_')
names = [n.get('name', '') for n in g['nodes']]
g['animations'] = [a for a in g.get('animations', []) if a['name'] in keep]
for a in g['animations']:
    ch = [c for c in a['channels'] if not FING.match(names[c['target']['node']])]
    used = sorted({c['sampler'] for c in ch}); sm = {s: i for i, s in enumerate(used)}
    a['samplers'] = [a['samplers'][s] for s in used]
    for c in ch: c['sampler'] = sm[c['sampler']]
    a['channels'] = ch
if nomesh:
    for n in g['nodes']: n.pop('mesh', None); n.pop('skin', None)
    g.pop('meshes', None); g.pop('skins', None); g.pop('materials', None)
need = set()
for m in g.get('meshes', []):
    for p in m['primitives']:
        need.update(p['attributes'].values())
        if 'indices' in p: need.add(p['indices'])
        for t in p.get('targets', []): need.update(t.values())
for s in g.get('skins', []):
    if 'inverseBindMatrices' in s: need.add(s['inverseBindMatrices'])
for a in g['animations']:
    for sm_ in a['samplers']: need.update([sm_['input'], sm_['output']])
order = sorted(need); amap = {x: i for i, x in enumerate(order)}
out = bytearray(); views = []; vmap = {}
for x in order:
    v = g['accessors'][x]['bufferView']
    if v in vmap: continue
    bv = g['bufferViews'][v]
    while len(out) % 4: out.append(0)
    nb = dict(bv); nb['byteOffset'] = len(out); nb['buffer'] = 0
    out += raw[bv.get('byteOffset', 0): bv.get('byteOffset', 0) + bv['byteLength']]
    vmap[v] = len(views); views.append(nb)
accs = []
for x in order:
    a = dict(g['accessors'][x]); a['bufferView'] = vmap[a['bufferView']]; accs.append(a)
g['accessors'] = accs; g['bufferViews'] = views
for m in g.get('meshes', []):
    for p in m['primitives']:
        p['attributes'] = {k: amap[v] for k, v in p['attributes'].items()}
        if 'indices' in p: p['indices'] = amap[p['indices']]
        if 'targets' in p: p['targets'] = [{k: amap[v] for k, v in t.items()} for t in p['targets']]
for s in g.get('skins', []):
    if 'inverseBindMatrices' in s: s['inverseBindMatrices'] = amap[s['inverseBindMatrices']]
for a in g['animations']:
    for sm_ in a['samplers']: sm_['input'] = amap[sm_['input']]; sm_['output'] = amap[sm_['output']]
while len(out) % 4: out.append(0)
g['buffers'] = [{'byteLength': len(out)}]
js = json.dumps(g, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(out)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + out
open(dst, 'wb').write(glb); print(dst, len(glb), [a['name'] for a in g['animations']])
