# Quaternius の人物 gltf（base64 埋め込み）を、使うアニメだけ残した glb にする
import json, base64, struct, sys
src, dst, keep = sys.argv[1], sys.argv[2], sys.argv[3].split(',')
g = json.load(open(src))
raw = base64.b64decode(g['buffers'][0]['uri'].split(',', 1)[1])
g['animations'] = [a for a in g.get('animations', []) if a['name'] in keep]
need = set()
for m in g['meshes']:
    for p in m['primitives']:
        need.update(p['attributes'].values())
        if 'indices' in p: need.add(p['indices'])
        for t in p.get('targets', []): need.update(t.values())
for s in g.get('skins', []):
    if 'inverseBindMatrices' in s: need.add(s['inverseBindMatrices'])
for a in g['animations']:
    for sm in a['samplers']: need.update([sm['input'], sm['output']])
order = sorted(need); amap = {o: i for i, o in enumerate(order)}
out = bytearray(); views = []; vmap = {}
for o in order:
    a = g['accessors'][o]; v = a['bufferView']
    if v in vmap: continue
    bv = g['bufferViews'][v]
    while len(out) % 4: out.append(0)
    nb = dict(bv); nb['byteOffset'] = len(out); nb['buffer'] = 0
    out += raw[bv.get('byteOffset', 0): bv.get('byteOffset', 0) + bv['byteLength']]
    vmap[v] = len(views); views.append(nb)
accs = []
for o in order:
    a = dict(g['accessors'][o]); a['bufferView'] = vmap[a['bufferView']]; accs.append(a)
g['accessors'] = accs; g['bufferViews'] = views
for m in g['meshes']:
    for p in m['primitives']:
        p['attributes'] = {k: amap[v] for k, v in p['attributes'].items()}
        if 'indices' in p: p['indices'] = amap[p['indices']]
        if 'targets' in p: p['targets'] = [{k: amap[v] for k, v in t.items()} for t in p['targets']]
for s in g.get('skins', []):
    if 'inverseBindMatrices' in s: s['inverseBindMatrices'] = amap[s['inverseBindMatrices']]
for a in g['animations']:
    for sm in a['samplers']: sm['input'] = amap[sm['input']]; sm['output'] = amap[sm['output']]
while len(out) % 4: out.append(0)
g['buffers'] = [{'byteLength': len(out)}]
js = json.dumps(g, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(out)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + out
open(dst, 'wb').write(glb); print(dst, len(glb), [a['name'] for a in g['animations']])
