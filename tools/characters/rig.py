"""The game skeleton (22 bones) and the GLB writer shared by the character builders."""
import io, json, struct
import numpy as np

BONES = [  # game bone, parent, source joint (head end)
    ('hips', None, 'root____head'), ('spine1', 'hips', 'spine04____head'), ('spine2', 'spine1', 'spine02____head'),
    ('spine3', 'spine2', 'spine01____head'), ('neck', 'spine3', 'neck01____head'), ('head', 'neck', 'head____head'),
]
for s, S in (('L', 'Left'), ('R', 'Right')):
    BONES += [
        (f'shoulder.{s}', 'spine3', f'clavicle.{s}____head'), (f'upperarm.{s}', f'shoulder.{s}', f'upperarm01.{s}____head'),
        (f'forearm.{s}', f'upperarm.{s}', f'lowerarm01.{s}____head'), (f'hand.{s}', f'forearm.{s}', f'wrist.{s}____head'),
        (f'thigh.{s}', 'hips', f'upperleg01.{s}____head'), (f'shin.{s}', f'thigh.{s}', f'lowerleg01.{s}____head'),
        (f'foot.{s}', f'shin.{s}', f'foot.{s}____head'), (f'toe.{s}', f'foot.{s}', f'toe1-1.{s}____head'),
    ]
BI = {b[0]: i for i, b in enumerate(BONES)}


def axis_rot(axis, ang):
    a = axis / np.linalg.norm(axis)
    K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(ang) * K + (1 - np.cos(ang)) * K @ K


def align(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    c = np.cross(a, b); s = np.linalg.norm(c)
    return np.eye(3) if s < 1e-8 else axis_rot(c, np.arctan2(s, a @ b))


def rest_rotations(J):
    """World rotation of every bone from the A-pose bind to a straight T-pose."""
    R = [np.eye(3) for _ in BONES]
    for s, sx in (('L', 1), ('R', -1)):
        out = np.array([sx * np.sign(J[BI['hand.L']][0]), 0, 0.0])
        for b, c in ((f'upperarm.{s}', f'forearm.{s}'), (f'forearm.{s}', f'hand.{s}')):
            R[BI[b]] = align(J[BI[c]] - J[BI[b]], out)
        R[BI[f'hand.{s}']] = R[BI[f'forearm.{s}']]
        for b, c in ((f'thigh.{s}', f'shin.{s}'), (f'shin.{s}', f'foot.{s}')):
            d = J[BI[c]] - J[BI[b]]
            R[BI[b]] = align(d, np.array([0, -1.0, 0]))
    return R


def quat(R):
    w = np.sqrt(max(0, 1 + R[0, 0] + R[1, 1] + R[2, 2])) / 2
    q = np.array([(R[2, 1] - R[1, 2]) / (4 * w), (R[0, 2] - R[2, 0]) / (4 * w), (R[1, 0] - R[0, 1]) / (4 * w), w])
    return (q / np.linalg.norm(q)).tolist()


def write_glb(path, parts, J, generator='cta build_characters.py', rights='CC0 1.0 (MakeHuman data)', extra=()):
    """`extra`: (name, parent, position) of loose-cloth bones; their weights are the columns of W after the 22 body bones."""
    bones = BONES + [(n, p, None) for n, p, _ in extra]; bi = {b[0]: i for i, b in enumerate(bones)}
    if extra: J = np.vstack([J, [p for _, _, p in extra]])
    bin_ = bytearray(); views, acc, images, textures, mats, prims = [], [], [], [], [], []
    def view(b, target=None):
        while len(bin_) % 4: bin_.append(0)
        views.append({'buffer': 0, 'byteOffset': len(bin_), 'byteLength': len(b), **({'target': target} if target else {})})
        bin_.extend(b); return len(views) - 1
    def accessor(a, ct, ty, target=None, norm=False, mm=False):
        d = {'bufferView': view(a.tobytes(), target), 'componentType': ct, 'count': len(a), 'type': ty}
        if norm: d['normalized'] = True
        if mm: d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
        acc.append(d); return len(acc) - 1
    shared = {}  # parts may share one atlas
    def tex(im, q=86, lossless=False):
        if id(im) in shared: return shared[id(im)]
        b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6, lossless=lossless)
        images.append({'bufferView': view(b.getvalue()), 'mimeType': 'image/webp'})
        textures.append({'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': len(images) - 1}}})
        shared[id(im)] = len(textures) - 1; return shared[id(im)]
    for p in parts:
        w = p.W; top = np.argsort(-w, 1)[:, :4]; tw = np.take_along_axis(w, top, 1); tw /= tw.sum(1, keepdims=True)
        bw = np.round(tw * 255).astype(int); bw[:, 0] += 255 - bw.sum(1)
        top = np.where(bw > 0, top, 0)
        at = {
            'POSITION': accessor(p.pos.astype('<f4'), 5126, 'VEC3', 34962, mm=True),
            'NORMAL': accessor(p.nrm.astype('<f4'), 5126, 'VEC3', 34962),
            'TEXCOORD_0': accessor(p.uv.astype('<f4'), 5126, 'VEC2', 34962),
            'JOINTS_0': accessor(top.astype('u1'), 5121, 'VEC4', 34962),
            'WEIGHTS_0': accessor(bw.astype('u1'), 5121, 'VEC4', 34962, norm=True),
        }
        if p.name in ('person', 'cloth'): at['_MASK'] = accessor(p.mask.astype('<f4'), 5126, 'VEC2', 34962)
        n = len(p.pos)
        idx = accessor(p.tri.reshape(-1).astype('<u2' if n < 65536 else '<u4'), 5123 if n < 65536 else 5125, 'SCALAR', 34963)
        m = {'name': p.name, 'pbrMetallicRoughness': {'baseColorTexture': {'index': tex(p.tex)}, 'metallicFactor': 0, 'roughnessFactor': p.rough}}
        if p.normal_tex is not None: m['normalTexture'] = {'index': tex(p.normal_tex, 80)}
        # the glTF occlusion slot carries the clothing mask; the game takes it out again (see Dye.ts)
        if getattr(p, 'mask_tex', None) is not None: m['occlusionTexture'] = {'index': tex(p.mask_tex, 100, True)}
        if p.alpha == 'mask': m['alphaMode'] = 'MASK'; m['alphaCutoff'] = 0.45
        if p.double: m['doubleSided'] = True
        mats.append(m); prims.append({'attributes': at, 'indices': idx, 'material': len(mats) - 1})
    R = rest_rotations(J) + [np.eye(3)] * len(extra)
    # rest (T-pose) world positions, walking down the chain
    P = np.zeros_like(J); nodes = []
    for i, (name, par, _) in enumerate(bones):
        pi = bi[par] if par else None
        P[i] = J[i] if pi is None else P[pi] + R[pi] @ (J[i] - J[pi])
        t = P[i] if pi is None else R[pi].T @ (P[i] - P[pi])
        r = R[i] if pi is None else R[pi].T @ R[i]
        nodes.append({'name': name, 'translation': t.tolist(), 'rotation': quat(r)})
        if pi is not None: nodes[pi].setdefault('children', []).append(i)
    ibm = np.tile(np.eye(4), (len(bones), 1, 1)); ibm[:, 3, :3] = -J  # column-major: translation in the last row
    skin = {'joints': list(range(len(bones))), 'skeleton': 0, 'inverseBindMatrices': accessor(ibm.reshape(-1, 16).astype('<f4'), 5126, 'MAT4')}
    n0 = len(nodes)
    for k, p in enumerate(parts): nodes.append({'name': p.name, 'mesh': k, 'skin': 0})
    nodes.append({'name': 'person', 'children': [0] + list(range(n0, n0 + len(parts)))})
    js = {'asset': {'version': '2.0', 'generator': generator, 'copyright': rights},
          'extensionsUsed': ['EXT_texture_webp'], 'extensionsRequired': ['EXT_texture_webp'],
          'scene': 0, 'scenes': [{'nodes': [len(nodes) - 1]}], 'nodes': nodes, 'skins': [skin],
          'meshes': [{'name': p.name, 'primitives': [q]} for p, q in zip(parts, prims)], 'materials': mats, 'textures': textures, 'images': images,
          'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}], 'accessors': acc, 'bufferViews': views,
          'buffers': [{'byteLength': 0}]}
    while len(bin_) % 4: bin_.append(0)
    js['buffers'][0]['byteLength'] = len(bin_)
    j = json.dumps(js, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(bin_)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(bin_), b'BIN\0') + bin_)
    print(f'{path.name:24s} {path.stat().st_size / 1024:6.0f} KB  {sum(len(p.tri) for p in parts):6d} tris  {len(parts)} part(s)')
