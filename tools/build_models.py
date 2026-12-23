"""Turns four-view photo sheets into 3D models.

Every part is a solid cut out by its silhouettes: the outline seen from the side, the front and the top.
The outlines are signed distance fields, so slanted edges stay smooth. The photos are then projected back:
each triangle takes its picture from the view it faces most.

Model space: -Z forward, +X right, +Y up, metres.
Run:  python3 tools/build_models.py        (needs numpy, scipy, scikit-image, fast-simplification, pillow)
"""
import base64, json, pathlib
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from skimage.measure import marching_cubes
import fast_simplification

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / 'tools/source', ROOT / 'public/assets'


def load(name, despill=False):
    a = np.asarray(Image.open(SRC / f'{name}.jpg').convert('RGB')).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    key = np.clip((np.minimum(r, b) - g - 40) / 110, 0, 1)          # 1 = background
    mask = nd.binary_opening(key < 0.5, iterations=1)
    if despill:  # the backdrop shines through glass and round the edges
        over = np.clip(np.minimum(r, b) - g, 0, None)
        a = a.copy(); a[..., 0] -= over; a[..., 2] -= over
    return a, mask


def bleed(a, solid):
    """Spreads the object's edge colours over the background, so filtering never picks up magenta."""
    core = nd.binary_erosion(solid, iterations=3)
    idx = nd.distance_transform_edt(~core, return_distances=False, return_indices=True)
    out = a[idx[0], idx[1]]
    soft = nd.gaussian_filter(out, (1.2, 1.2, 0))
    out[~core] = soft[~core]
    return out


def normal_map(a, strength=2.0):
    lum = a @ np.array([.3, .59, .11], np.float32) / 255
    h = nd.gaussian_filter(lum, .8) - nd.gaussian_filter(lum, 9)
    gx, gy = nd.sobel(h, 1), nd.sobel(h, 0)
    n = np.dstack([-gx * strength, gy * strength, np.ones_like(h)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return ((n * .5 + .5) * 255).astype(np.uint8)


def sdf(mask):
    m = nd.gaussian_filter(mask.astype(np.float32), .7) > .5
    return nd.gaussian_filter((nd.distance_transform_edt(m) - nd.distance_transform_edt(~m)).astype(np.float32), 1.3)


def poly_mask(shape, poly):
    im = Image.new('1', (shape[1], shape[0]))
    ImageDraw.Draw(im).polygon([tuple(p) for p in poly], fill=1)
    return np.asarray(im)


def smin(a, b, k):
    h = np.clip(k - np.abs(a - b), 0, None) / k
    return np.minimum(a, b) - h * h * k * .25


class View:
    """Pixel = centre + axis * scale. u and v name the model axes that run across and down the picture."""
    def __init__(self, cx, cy, u, v, su=1., sv=1.):
        self.cx, self.cy, self.u, self.v, self.su, self.sv = cx, cy, u, v, su, sv

    def px(self, p):
        s, i = (-1 if self.u[0] == '-' else 1), 'xyz'.index(self.u[-1])
        t, j = (-1 if self.v[0] == '-' else 1), 'xyz'.index(self.v[-1])
        return self.cx + s * p[i] * self.su, self.cy + t * p[j] * self.sv


def sample(field, x, y):
    return nd.map_coordinates(field, [y.ravel(), x.ravel()], order=1, mode='nearest').reshape(x.shape)


def carve(fn, box, step):
    lo, hi = np.array(box[0], float), np.array(box[1], float)
    n = np.ceil((hi - lo) / step).astype(int) + 1
    axes = [lo[i] + np.arange(n[i]) * step for i in range(3)]
    grid = np.meshgrid(*axes, indexing='ij')
    f = fn(grid)
    lab, n_ = nd.label(f > 0)
    if n_ > 1:  # drop loose splinters
        size = np.bincount(lab.ravel()); size[0] = 0
        f = np.where((lab > 0) & (lab != size.argmax()), -.5, f)
    f = np.pad(f, 1, constant_values=-step)
    v, t, _, _ = marching_cubes(f, 0)
    v = (v - 1) * step + lo
    # marching_cubes winds for decreasing fields; make every face point outwards.
    a, b, c = (v[t[:, k]] for k in range(3))
    if np.einsum('ij,ij->i', a, np.cross(b, c)).sum() < 0:
        t = t[:, ::-1]
    return v.astype(np.float32), t


def finish(v, t, target, views, allowed, size, crease=38):
    if len(t) > target:
        v, t = fast_simplification.simplify(v, t.astype(np.int32), target_count=target, agg=9)
    a, b, c = (v[t[:, k]] for k in range(3))
    n = np.cross(b - a, c - a)
    area = np.linalg.norm(n, axis=1)
    keep = area > 1e-4
    t, n, area = t[keep], n[keep], area[keep]
    unit = n / area[:, None]
    # Smooth over soft bends, keep hard edges.
    rows = np.repeat(np.arange(len(t)), 3)
    ring = [[] for _ in range(len(v))]
    for f, i in zip(rows, t.ravel()):
        ring[i].append(f)
    facing = {'side': np.abs(unit[:, 0]) * 1.12, 'front': -unit[:, 2], 'rear': unit[:, 2], 'top': unit[:, 1], 'under': -unit[:, 1]}
    names = [k for k in facing if k in allowed]
    choice = np.argmax(np.stack([facing[k] for k in names]), axis=0)
    limit = np.cos(np.radians(crease))
    pos, nor, uv, index, seen = [], [], [], [], {}
    for f in range(len(t)):
        name = names[choice[f]]
        view = views[name]
        for i in t[f]:
            near = [g for g in ring[i] if unit[g] @ unit[f] > limit]
            m = (unit[near] * area[near][:, None]).sum(0)
            m /= np.linalg.norm(m) + 1e-9
            key = (int(i), name, *np.round(m * 12).astype(int))
            if key not in seen:
                seen[key] = len(pos)
                pos.append(v[i]); nor.append(m)
                x, y = view.px(v[i])
                uv.append((x / size[0], 1 - y / size[1]))
            index.append(seen[key])
    return np.array(pos), np.array(nor), np.array(uv), np.array(index)


def pack(part, scale, pivot):
    pos, nor, uv, index = part
    pos = (pos - np.array(pivot)) * scale
    reach = float(np.abs(pos).max()) * 1.0001
    b64 = lambda x: base64.b64encode(x.tobytes()).decode()
    return {'reach': round(reach, 5), 'pos': b64((pos / reach * 32767).astype('<i2')), 'nor': b64((nor * 127).astype('i1')),
            'uv': b64((np.clip(uv, 0, 1) * 65535).astype('<u2')), 'index': b64(index.astype('<u2')), 'count': len(pos), 'tris': len(index) // 3}


def shrink(im, path, q):
    """Reliefs stand strong compression; pictures that stay large get a little more of it."""
    im.save(path, quality=min(q, 60) if path.stem.endswith(('-n', '-normal')) else q, method=6)
    if path.stat().st_size > 220_000 and not path.stem.endswith(('-n', '-normal')):
        im.save(path, quality=72, method=6)


def save_sheet(name, a, solid, glow, size=1024):
    base = bleed(a, solid)
    save = lambda arr, suffix, q: shrink(Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).resize((size, size), 3), OUT / f'{name}{suffix}.webp', q)
    save(base, '', 86)
    save(normal_map(base), '-n', 82)
    g = nd.gaussian_filter((glow & solid).astype(np.float32), 1.2)[..., None]
    save(base * np.clip(g * 1.3, 0, 1), '-e', 80)


def hue_glow(a, kind):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    if kind == 'cyan':
        return (np.minimum(g, b) - r > 38) & (g > 95)
    if kind == 'red':
        return (r - np.maximum(g, b) > 70) & (r > 120)
    if kind == 'violet':
        return (np.minimum(r, b) - g > 40) & (b > 120)
    if kind == 'green':
        return (g - np.maximum(r, b) > 52) & (g > 125)
    return (r - b > 75) & (r > 165)


def rifle():
    a, mask = load('rifle')
    save_sheet('rifle', a, mask, hue_glow(a, 'cyan'))
    s = sdf(mask)
    cz, cy = 512., 230.
    views = {'side': View(cz, cy, 'z', '-y'), 'top': View(cz, 514, 'z', '-x'), 'front': View(270, 805 , '-x', '-y'),
             'rear': View(754, 805, 'x', '-y'), 'under': View(cz, 514, 'z', 'x')}
    # Side view spans y 75..398, front view 643..971: line the two up.
    for k, c in (('front', 270), ('rear', 754)):
        views[k] = View(c, 643 + (cy - 75) * 328 / 323, '-x' if k == 'front' else 'x', '-y', 1, 328 / 323)
    window = lambda key, x0, y0, x1, y1: sdf(mask & poly_mask(mask.shape, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]))
    side, top, front = window('s', 60, 60, 960, 410), window('t', 60, 440, 960, 590), window('f', 190, 630, 350, 985)
    def f(p):
        d = smin(sample(side, *views['side'].px(p)), sample(top, *views['top'].px(p)), 9)
        return smin(d, sample(front, *views['front'].px(p)), 9)
    v, t = carve(f, [(-66, -176, -440), (66, 162, 440)], 2.2)
    part = finish(v, t, 6500, views, {'side', 'top', 'front', 'rear', 'under'}, (1024, 1024))
    scale = .86 / 868
    muzzle = [0, round((230 - 180) * scale, 4), round((78 - 512) * scale, 4)]
    return {'sheet': 'rifle', 'parts': [{'name': 'body', 'parent': None, 'at': [0, 0, 0], **pack(part, scale, (0, 0, 0))}], 'points': {'muzzle': muzzle}}


def drone():
    a, mask = load('drone')
    save_sheet('drone', a, mask, hue_glow(a, 'orange'))
    cz, cy = 510., 165.
    kx, ky = 416 / 372, 278 / 267
    views = {'side': View(cz, cy, 'z', '-y'), 'top': View(cz, 515, 'z', '-x'), 'under': View(cz, 515, 'z', 'x'),
             'front': View(259, 707 + (cy - 35) * ky, '-x', '-y', kx, ky), 'rear': View(764.5, 707 + (cy - 35) * ky, 'x', '-y', kx, ky)}
    R = lambda x0, y0, x1, y1: poly_mask(mask.shape, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)])
    side, top = sdf(mask & R(280, 30, 740, 310)), sdf(mask & R(280, 398, 740, 632))
    front = sdf(mask & R(132, 700, 388, 990))
    sm, tm = mask & R(280, 30, 740, 310), mask & R(280, 398, 740, 632)
    cols = np.arange(1024)
    has = sm.any(0)
    fill = lambda q: np.interp(cols, cols[has], nd.gaussian_filter1d(q[has].astype(float), 3))
    up, low = fill(np.argmax(sm, 0)), fill(1023 - np.argmax(sm[::-1], 0))
    ht = tm.any(0)
    wide = np.interp(cols, cols[ht], nd.gaussian_filter1d(tm.sum(0)[ht] / 2., 3))
    def body(p):
        px, py = views['side'].px(p)
        z = np.clip(px, 0, 1023)
        u, l, w = (np.interp(z, cols, q) for q in (up, low, wide))
        fy = 727 + np.clip((py - u) / np.maximum(l - u, 4), -.5, 1.5) * 256
        fx = 259 - p[0] / np.maximum(w, 4) * 124
        k = np.minimum((l - u) / 256, w / 124)
        d = np.minimum(sample(front, fx, fy) * k, sample(side, px, py))
        return smin(d, sample(top, *views['top'].px(p)), 8)
    v, t = carve(body, [(-125, -140, -226), (125, 134, 226)], 2.4)
    all_ = {'side', 'top', 'front', 'rear', 'under'}
    hull = finish(v, t, 4200, views, all_, (1024, 1024))
    scale = 1.05 / 444
    pod_top, pod_side, pod_front = sdf(mask & R(470, 325, 650, 412)), sdf(R(483, 112, 645, 212)), sdf(mask & R(45, 780, 158, 905))
    def pod(p):
        d = smin(sample(pod_top, *views['top'].px(p)), sample(pod_side, *views['side'].px(p)), 26)
        return smin(d, sample(pod_front, *views['front'].px(p)), 6)
    v, t = carve(pod, [(100, -56, -44), (190, 60, 140)], 2)
    pods = finish(v, t, 1100, views, all_, (1024, 1024))
    pivot = (110, 0, 54)
    return {'sheet': 'drone', 'parts': [
        {'name': 'body', 'parent': None, 'at': [0, 0, 0], **pack(hull, scale, (0, 0, 0))},
        {'name': 'pod', 'parent': 'body', 'at': [round(c * scale, 4) for c in pivot], 'mirror': True, **pack(pods, scale, pivot)}],
        'points': {'eye': [0, round((165 - 175) * scale, 4), round((288 - 510) * scale, 4)]}}


def warden():
    a, mask = load('warden')
    glow = hue_glow(a, 'orange') & ~(R_ := np.zeros_like(mask))
    # Rust is orange too; only the visor and the core may glow.
    allow = np.zeros_like(mask)
    for x0, y0, x1, y1 in ((172, 70, 206, 92), (735, 70, 805, 92), (352, 80, 402, 180), (212, 615, 298, 700), (728, 615, 806, 655), (735, 790, 800, 806)):
        allow[y0:y1, x0:x1] = True
    save_sheet('warden', a, mask, (glow | hue_glow(a, 'cyan')) & allow)
    cz, foot = 270., 488.
    views = {'side': View(cz, foot, 'z', '-y'), 'front': View(768, foot, '-x', '-y', 1.0, 452 / 451), 'rear': View(255.5, 999, 'x', '-y', 1.0, 452 / 451),
             'top': View(767, 606 + 130 * .87, '-x', '-z', 1.0, .87)}
    M = lambda poly, cut=True: sdf((mask if cut else True) & poly_mask(mask.shape, poly))
    limbs, trunk = {'side', 'front', 'rear'}, {'side', 'front', 'rear', 'top'}
    defs = [
        # name, parent, pivot(z px, y px, x), side outline, front outline, taper, triangles, views, mirrored, masks
        ('pelvis', None, (285, 262, 0), [(252, 188), (308, 188), (322, 245), (304, 312), (242, 312), (236, 250)], [(738, 188), (798, 188), (800, 232), (822, 232), (822, 262), (800, 322), (736, 322), (712, 262), (712, 232), (736, 232)], None, 900, limbs, 0, (0, 1)),
        ('torso', 'pelvis', (278, 225, 0), [(156, 150), (213, 104), (250, 78), (290, 60), (330, 62), (354, 90), (354, 168), (332, 212), (300, 230), (240, 230), (196, 226), (158, 186)], [(676, 60), (860, 60), (860, 182), (832, 216), (806, 240), (730, 240), (704, 216), (676, 182)], (160, 238, .5), 2300, trunk, 0, (1, 1)),
        ('head', 'torso', (240, 100, 0), [(168, 62), (200, 38), (240, 32), (288, 45), (288, 74), (262, 88), (226, 108), (186, 122), (168, 100)], [(720, 32), (816, 32), (816, 100), (796, 126), (740, 126), (720, 100)], (172, 226, .62), 1100, trunk, 0, (1, 1)),
        ('core', 'torso', (350, 130, 0), [(338, 68), (403, 72), (403, 186), (386, 212), (338, 196)], [(722, 66), (814, 66), (814, 200), (722, 200)], None, 900, {'side', 'rear', 'top'}, 0, (1, 0)),
        ('arm', 'torso', (278, 140, -100), [(230, 78), (320, 78), (326, 150), (308, 206), (292, 216), (250, 206), (228, 150)], [(858, 75), (906, 75), (944, 166), (924, 206), (880, 206), (858, 150)], None, 1100, limbs, 1, (0, 1)),
        ('gun', 'arm', (278, 213, -140), [(130, 262), (236, 214), (262, 194), (302, 198), (304, 240), (262, 270), (190, 293), (145, 304)], [(874, 198), (932, 198), (952, 260), (942, 302), (904, 302), (878, 260)], None, 1200, limbs, 1, (1, 1)),
        ('thigh', 'pelvis', (292, 283, -76), [(300, 238), (346, 262), (340, 320), (300, 320), (264, 346), (214, 346), (204, 320), (226, 288), (256, 252)], [(806, 240), (882, 240), (882, 344), (810, 344)], None, 1000, limbs, 1, (1, 1)),
        ('shin', 'thigh', (236, 352, -80), [(188, 328), (262, 324), (304, 362), (320, 385), (292, 412), (255, 402), (205, 390), (184, 360)], [(810, 334), (890, 334), (890, 404), (813, 404)], None, 800, limbs, 1, (1, 1)),
        ('hock', 'shin', (297, 385, -80), [(300, 362), (334, 395), (314, 440), (300, 452), (262, 464), (230, 440), (244, 400), (275, 372)], [(812, 374), (888, 374), (888, 452), (822, 452)], None, 800, limbs, 1, (1, 1)),
        ('foot', 'hock', (268, 448, -88), [(184, 490), (184, 468), (235, 440), (275, 424), (300, 440), (327, 468), (327, 490)], [(812, 438), (902, 438), (902, 490), (812, 490)], None, 700, limbs, 1, (1, 1)),
    ]
    scale = 3.6 / 451
    at = {}
    parts = []
    for name, parent, piv, so, fo, taper, tris, allowed, mirror, cut in defs:
        fs, ff = M(so, cut[0]), M(fo, cut[1])
        def f(p, taper=taper, fs=fs, ff=ff):
            px, py = views['side'].px(p)
            x = p[0]
            if taper:
                k = np.clip((px - taper[0]) / (taper[1] - taper[0]), 0, 1)
                x = x / (taper[2] + (1 - taper[2]) * np.sin(k * np.pi / 2))
            return smin(sample(fs, px, py), sample(ff, *views['front'].px((x, p[1], p[2]))), 14)
        so, fo = np.array(so), np.array(fo)
        lo = (768 - fo[:, 0].max() - 3, foot - so[:, 1].max() - 3, so[:, 0].min() - cz - 3)
        hi = (768 - fo[:, 0].min() + 3, foot - so[:, 1].min() + 3, so[:, 0].max() - cz + 3)
        v, t = carve(f, [lo, hi], 2)
        pivot = np.array([piv[2], foot - piv[1], piv[0] - cz], float)
        at[name] = pivot
        rel = (pivot - (at[parent] if parent else 0)) * scale
        parts.append({'name': name, 'parent': parent, 'at': [round(float(c), 4) for c in rel], 'mirror': bool(mirror),
                      **pack(finish(v, t, tris, views, allowed, (1024, 1024)), scale, pivot)})
    w = lambda z, y, x: [round(float(c) * scale, 4) for c in (x, foot - y, z - cz)]
    rel = lambda p, part: [round(p[i] - float(at[part][i]) * scale, 4) for i in range(3)]
    return {'sheet': 'warden', 'parts': parts, 'points': {'muzzle': rel(w(134, 270, -152), 'gun'), 'core': rel(w(372, 135, 0), 'torso'), 'eye': rel(w(172, 80, 0), 'head')}}


def terminal():
    # Only a front photo exists, so the profile is drawn by hand.
    a, mask = load('terminal')
    h, w = mask.shape
    g = np.minimum(a[..., 1], a[..., 2]) - a[..., 0]
    solid = mask
    base = bleed(a, solid)
    out = np.zeros((1152, 1024, 3), np.float32)
    out[:, 80:944] = base
    out[:, :80], out[:, 944:] = base[:, :1], base[:, -1:]
    pad = np.zeros((1152, 1024), bool)
    pad[:, 80:944] = solid
    glow = np.zeros((1152, 1024), bool)
    glow[:, 80:944] = (g > 45) & (a[..., 1] > 120)
    save = lambda arr, sfx, q: Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).resize((1024, 1024), 3).save(OUT / f'terminal{sfx}.webp', quality=q, method=6)
    save(out, '', 86); save(normal_map(out), '-n', 82)
    save(out * np.clip(nd.gaussian_filter((glow & pad).astype(np.float32), 1.2)[..., None] * 1.4, 0, 1), '-e', 80)
    front = sdf(pad)
    profile = sdf(poly_mask((1152, 1024), [(480, 80), (560, 80), (575, 200), (575, 520), (600, 540), (600, 1080), (420, 1080), (425, 1020), (455, 980), (455, 660), (345, 650), (345, 600), (470, 530), (470, 520), (480, 200)]))
    views = {'front': View(512, 1076, '-x', '-y'), 'side': View(362, 1076, 'z', '-y', .22), 'rear': View(512, 1076, 'x', '-y')}
    prof = View(512, 1076, 'z', '-y')
    f = lambda p: smin(sample(front, *views['front'].px(p)), sample(profile, *prof.px(p)), 8)
    v, t = carve(f, [(-290, -4, -175), (290, 1000, 95)], 4)
    part = finish(v, t, 2600, views, {'front', 'side', 'rear'}, (1024, 1152))
    return {'sheet': 'terminal', 'parts': [{'name': 'body', 'parent': None, 'at': [0, 0, 0], **pack(part, 1.75 / 990, (0, 0, 0))}],
            'points': {'screen': [0, round((1076 - 354) * 1.75 / 990, 4), round(-34 * 1.75 / 990, 4)], 'screenSize': [round(410 * 1.75 / 990, 4), round(228 * 1.75 / 990, 4), 0]}}


def box_mask(mask, x0, y0, x1, y1):
    return mask & poly_mask(mask.shape, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)])


ALL = {'side', 'top', 'front', 'rear', 'under'}


def solid(name, side, top, front, rear, length, tris, k=9, glow=None, despill=False, fit=None, step=2.4, muzzle=None, flat_front=False, slab=None, paint=None, flat=False):
    """One rigid object from its four views; each argument is the box (x0, y0, x1, y1) of a view."""
    a, mask = load(name, despill)
    if paint:
        a, lit = paint(a)
        glow = lambda _: lit
    save_sheet(name, a, mask, glow(a) if glow else np.zeros_like(mask))
    cz, cy = (side[0] + side[2]) / 2, (side[1] + side[3]) / 2
    ty = (top[1] + top[3]) / 2
    kx = (front[2] - front[0]) / (top[3] - top[1])
    ky = (front[3] - front[1]) / (side[3] - side[1])
    kt = (top[2] - top[0]) / (side[2] - side[0])
    tz = (top[0] + top[2]) / 2
    views = {'side': View(cz, cy, 'z', '-y'), 'top': View(tz, ty, 'z', '-x', kt), 'under': View(tz, ty, 'z', 'x', kt),
             'front': View((front[0] + front[2]) / 2, (front[1] + front[3]) / 2, '-x', '-y', kx, ky),
             'rear': View((rear[0] + rear[2]) / 2, (rear[1] + rear[3]) / 2, 'x', '-y', kx, ky)}
    grow = lambda b: (b[0] - 6, b[1] - 6, b[2] + 6, b[3] + 6)
    S, T, F = (sdf(box_mask(mask, *grow(b))) for b in (side, top, front))
    if flat:  # no holes, they would cut the corners off
        S, F = (sdf(nd.binary_fill_holes(box_mask(mask, *grow(b)))) for b in (side, front))
        # a pillar has no picture from above: round it off instead
        views = {q: views[q] for q in ('side', 'front', 'rear')}; views['top'] = views['under'] = views['side']; T = None
    def f(p):
        d = sample(S, *views['side'].px(p)) if flat else smin(sample(S, *views['side'].px(p)), sample(T, *views['top'].px(p)), k)
        d = d if flat_front else smin(d, sample(F, *views['front'].px(p)), k)
        # Thin things seen only from above, as the arms of a bow: outline of the top view, a given height and thickness.
        return np.maximum(d, np.minimum(sample(T, *views['top'].px(p)) + 1.6, slab[1] - np.abs(p[1] - slab[0]))) if slab else d
    hx, hy, hz = (top[3] - top[1]) / 2 + 6, (side[3] - side[1]) / 2 + 6, (side[2] - side[0]) / 2 + 6
    v, t = carve(f, [(-hx, -hy, -hz), (hx, hy, hz)], step)
    scale = length / (side[2] - side[0])
    part = finish(v, t, tris, views, {'side', 'front', 'rear'} if flat else ALL, (1024, 1024))
    spot = lambda q: [0, round((cy - q[1]) * scale, 4), round((q[0] - cz) * scale, 4)]
    return {'sheet': name, 'parts': [{'name': 'body', 'parent': None, 'at': [0, 0, 0], **pack(part, scale, (0, 0, 0))}], 'points': {k_: spot(q) for k_, q in (muzzle or {}).items()}}


def jointed(name, defs, views, cz, foot, scale, glow, allow, box, step=2., points=None, despill=False):
    """A figure of moving parts. Outlines are given as polygons on the side and the front view."""
    a, mask = load(name, despill)
    ok = np.zeros_like(mask)
    for x0, y0, x1, y1 in allow:
        ok[y0:y1, x0:x1] = True
    save_sheet(name, a, mask, glow(a) & ok)
    at, parts = {}, []
    front = views['front']
    for d in defs:
        fs, ff = (sdf((mask if c else True) & poly_mask(mask.shape, q)) for q, c in ((d['side'], d.get('cs', 1)), (d['front'], d.get('cf', 1))))
        lathe = d.get('lathe')
        def f(p, d=d, fs=fs, ff=ff):
            v = sample(fs, *views['side'].px(p))
            if lathe:
                return smin(v, lathe(p), 4)
            return smin(v, sample(ff, *front.px(p)), d.get('k', 10))
        so, fo = np.array(d['side'], float), np.array(d['front'], float)
        xs = (fo[:, 0] - front.cx) / front.su * (-1 if front.u[0] == '-' else 1)
        lo = (xs.min() - 3, foot - so[:, 1].max() - 3, so[:, 0].min() - cz - 3)
        hi = (xs.max() + 3, foot - so[:, 1].min() + 3, so[:, 0].max() - cz + 3)
        v, t = carve(f, [lo, hi], step)
        pz, py, px = d['pivot']
        pivot = np.array([px, foot - py, pz - cz], float)
        at[d['name']] = pivot
        rel = (pivot - (at[d['parent']] if d.get('parent') else 0)) * scale
        parts.append({'name': d['name'], 'parent': d.get('parent'), 'at': [round(float(c), 4) for c in rel], 'mirror': bool(d.get('mirror')),
                      **pack(finish(v, t, d['tris'], views, d['views'], (1024, 1024)), scale, pivot)})
    out = {}
    for key, (part, z, y, x) in (points or {}).items():
        q = (np.array([x, foot - y, z - cz], float) - at[part]) * scale
        out[key] = [round(float(c), 4) for c in q]
    return {'sheet': name, 'parts': parts, 'points': out}


def turret():
    cz, foot = 512., 320.
    k = 275 / 280
    views = {'side': View(cz, foot, 'z', '-y'), 'front': View(257, 985, '-x', '-y', .99, k), 'rear': View(767, 985, 'x', '-y', .99, k), 'top': View(512, 519, 'z', '-x')}
    ys = np.array([240, 252, 262, 268, 290, 300, 322], float)
    rs = np.array([60, 70, 104, 122, 150, 165, 165], float)
    ring = lambda p: np.interp(foot - p[1], ys, rs) - np.hypot(p[0], p[2])
    limbs, trunk = {'side', 'front', 'rear'}, {'side', 'front', 'rear', 'top'}
    orange = lambda a: hue_glow(a, 'orange')
    return jointed('turret', [
        dict(name='base', pivot=(512, 320, 0), side=[(340, 238), (685, 238), (685, 324), (340, 324)], front=[(90, 900), (424, 900), (424, 988), (90, 988)], lathe=ring, tris=900, views=trunk),
        dict(name='neck', parent='base', pivot=(512, 230, 0), side=[(450, 150), (590, 150), (612, 262), (435, 262)], front=[(200, 815), (314, 815), (334, 870), (334, 930), (180, 930), (180, 870)], tris=700, views=limbs),
        dict(name='head', parent='neck', pivot=(520, 170, 0), side=[(380, 112), (394, 78), (520, 36), (640, 62), (652, 120), (636, 170), (540, 192), (440, 190), (398, 160)], front=[(162, 745), (200, 705), (318, 705), (354, 745), (354, 800), (322, 845), (190, 845), (162, 800)], tris=1500, views=trunk, k=16),
        dict(name='gun', parent='head', pivot=(545, 128, -116), side=[(328, 92), (500, 80), (608, 84), (608, 166), (500, 166), (340, 156)], front=[(344, 740), (408, 740), (408, 836), (344, 836)], tris=900, views=trunk, mirror=True),
    ], views, cz, foot, 1.35 / 280, orange, [(376, 108, 394, 140), (232, 768, 284, 818)], None, points={'muzzle': ('gun', 332, 120, -121), 'eye': ('head', 384, 122, 0)})


def guard():
    cz, foot = 262., 493.
    # The front and top pictures show the figure mirrored, so they are read the other way round.
    views = {'side': View(cz, foot, 'z', '-y'), 'front': View(768, foot, 'x', '-y'), 'rear': View(257, 1003, 'x', '-y'), 'top': View(767, 762, 'x', '-z')}
    trunk, limbs, face = {'side', 'front', 'rear', 'top'}, {'side', 'front', 'rear'}, {'front', 'rear'}
    P = lambda **k: k
    return jointed('guard', [
        P(name='pelvis', pivot=(262, 245, 0), side=[(236, 205), (290, 205), (296, 260), (282, 286), (244, 286), (230, 255)], front=[(742, 205), (794, 205), (812, 222), (808, 244), (786, 278), (750, 278), (726, 244), (726, 222)], tris=600, views=face),
        P(name='torso', parent='pelvis', pivot=(265, 225, 0), side=[(206, 140), (222, 112), (250, 90), (292, 86), (320, 122), (318, 166), (300, 190), (292, 236), (234, 236), (226, 190), (208, 166)], front=[(716, 92), (820, 92), (824, 165), (802, 200), (800, 236), (736, 236), (734, 200), (712, 165)], tris=1500, views=trunk, k=18),
        P(name='head', parent='torso', pivot=(255, 95, 0), side=[(208, 26), (290, 24), (292, 76), (274, 104), (240, 104), (222, 98), (210, 62)], front=[(738, 22), (798, 22), (798, 80), (786, 104), (750, 104), (738, 80)], tris=800, views=trunk, k=14),
        P(name='armL', parent='torso', pivot=(272, 120, -66), side=[(246, 92), (302, 92), (304, 150), (284, 206), (252, 206)], front=[(676, 98), (720, 98), (722, 180), (702, 214), (670, 214)], tris=500, views=limbs),
        P(name='foreL', parent='armL', pivot=(268, 196, -84), side=[(256, 190), (282, 190), (282, 306), (258, 306)], front=[(668, 180), (702, 180), (700, 225), (692, 314), (662, 314), (672, 230)], cs=0, tris=500, views=face),
        P(name='shield', parent='foreL', pivot=(262, 245, -108), side=[(266, 148), (332, 178), (332, 216), (246, 334), (182, 306), (182, 268)], front=[(648, 148), (674, 156), (670, 250), (657, 310), (638, 334), (624, 326), (626, 240), (630, 180)], tris=700, views=limbs),
        P(name='armR', parent='torso', pivot=(272, 120, 66), side=[(246, 92), (302, 92), (304, 150), (284, 206), (252, 206)], front=[(816, 98), (860, 98), (864, 180), (866, 214), (836, 214), (818, 172)], tris=500, views=limbs),
        P(name='foreR', parent='armR', pivot=(268, 196, 88), side=[(256, 188), (284, 188), (288, 235), (286, 318), (256, 318), (252, 235)], front=[(838, 180), (888, 180), (904, 300), (898, 318), (866, 318), (842, 245)], cs=0, k=24, tris=900, views=face),
        P(name='thigh', parent='pelvis', pivot=(262, 245, 36), side=[(238, 228), (292, 228), (286, 346), (240, 346)], front=[(782, 228), (828, 228), (828, 346), (794, 346)], cs=0, tris=600, views=face, mirror=True),
        P(name='shin', parent='thigh', pivot=(258, 352, 42), side=[(228, 330), (290, 330), (292, 466), (246, 466), (228, 376)], front=[(790, 332), (830, 332), (828, 466), (794, 466)], tris=700, views=limbs, mirror=True),
        P(name='foot', parent='shin', pivot=(268, 464, 48), side=[(212, 450), (300, 450), (300, 494), (212, 494)], front=[(794, 450), (840, 450), (840, 494), (794, 494)], tris=400, views=limbs, mirror=True),
    ], views, cz, foot, 1.98 / 466, lambda a: hue_glow(a, 'orange'), [(758, 40, 778, 95), (855, 236, 902, 316), (345, 755, 388, 825), (750, 755, 785, 780), (860, 800, 905, 858)], None,
        points={'muzzle': ('foreR', 268, 312, 116), 'eye': ('head', 212, 68, 0)})


def scout():
    cz, foot = 510., 347.
    views = {'side': View(cz, foot, 'z', '-y'), 'front': View(260, 992, '-x', '-y', 1.077), 'rear': View(763, 990, 'x', '-y', 1.077), 'top': View(cz, 515, 'z', '-x')}
    trunk, limbs = {'side', 'front', 'rear', 'top'}, {'side', 'front', 'rear'}
    leg = [(118, 740), (174, 740), (174, 994), (118, 994)]
    P = lambda **k: k
    x = 107
    return jointed('scout', [
        P(name='body', pivot=(510, 120, 0), side=[(303, 100), (308, 88), (370, 58), (460, 42), (560, 44), (702, 76), (714, 90), (714, 126), (692, 162), (655, 166), (545, 172), (522, 184), (470, 180), (420, 166), (370, 178), (330, 152), (306, 126)], front=[(166, 740), (206, 690), (316, 690), (354, 740), (352, 800), (320, 832), (200, 832), (168, 800)], tris=2200, views=trunk, k=26),
        P(name='foreleg', parent='body', pivot=(430, 134, x), side=[(394, 100), (472, 100), (478, 200), (480, 248), (440, 248), (428, 210), (396, 160)], front=leg, tris=600, views=limbs, mirror=True),
        P(name='forefoot', parent='foreleg', pivot=(457, 230, x), side=[(438, 212), (488, 212), (490, 242), (442, 312), (448, 350), (355, 350), (355, 330), (394, 310), (420, 260)], front=leg, tris=600, views=limbs, mirror=True),
        P(name='hindleg', parent='body', pivot=(640, 134, x), side=[(596, 100), (674, 100), (674, 160), (648, 200), (644, 240), (604, 240), (598, 180)], front=leg, tris=500, views=limbs, mirror=True),
        P(name='hindshin', parent='hindleg', pivot=(622, 220, x), side=[(604, 196), (648, 196), (718, 222), (718, 252), (700, 260), (668, 252), (606, 240)], front=leg, tris=500, views=limbs, mirror=True),
        P(name='hindfoot', parent='hindshin', pivot=(691, 240, x), side=[(666, 220), (720, 220), (714, 264), (682, 325), (698, 350), (608, 350), (610, 328), (650, 306), (668, 265)], front=leg, tris=600, views=limbs, mirror=True),
    ], views, cz, foot, .98 / 302, lambda a: hue_glow(a, 'orange'), [(308, 105, 355, 128), (190, 752, 335, 776)], None, points={'eye': ('body', 306, 117, 0)})


def crawler():
    cz, foot = 512., 306.
    views = {'side': View(cz, foot, 'z', '-y'), 'front': View(267, 973, '-x', '-y'), 'rear': View(756, 973, 'x', '-y'), 'top': View(512, 515, 'z', '-x', .92, .92)}
    ys, rs = np.array([104, 109, 118, 135, 150, 168, 186, 196, 215, 238], float), np.array([40, 62, 96, 124, 139, 139, 112, 84, 72, 44], float)
    disc = lambda p: np.interp(foot - p[1], ys, rs) - np.hypot(p[0], p[2])
    limbs, trunk = {'side', 'front', 'rear'}, {'side', 'front', 'rear', 'top'}
    slim = [(250, 700), (284, 700), (284, 980), (250, 980)]
    m = jointed('crawler', [
        dict(name='body', pivot=(512, 165, 0), side=[(366, 102), (660, 102), (660, 240), (366, 240)], cs=0, front=[(120, 768), (414, 768), (414, 908), (120, 908)], cf=0, lathe=disc, tris=1700, views=trunk),
        dict(name='arm', parent='body', pivot=(600, 112, 0), side=[(400, 54), (626, 54), (632, 124), (556, 124), (556, 96), (480, 86), (408, 106)], front=[(244, 718), (292, 718), (292, 780), (244, 780)], tris=600, views=limbs),
        dict(name='leg', parent='body', pivot=(430, 232, 0), side=[(360, 186), (402, 186), (444, 215), (444, 258), (402, 250), (386, 264), (356, 264)], front=slim, cf=0, tris=450, views={'side', 'front'}, k=8),
        dict(name='tip', parent='leg', pivot=(366, 262, 0), side=[(343, 252), (384, 252), (378, 309), (343, 309)], front=slim, cf=0, tris=260, views={'side', 'front'}, k=8),
    ], views, cz, foot, 1.15 / 330, lambda a: hue_glow(a, 'orange'), [(368, 142, 408, 172), (222, 808, 312, 840)], None, points={'tool': ('arm', 408, 98, 0)})
    for q in m['parts']:
        if q['name'] in ('leg', 'tip'):
            q['ring'] = 6
    return m


def overseer():
    cz, cy = 513., 210.
    views = {'side': View(cz, cy, 'z', '-y'), 'top': View(513, 505, 'z', '-x'), 'under': View(513, 505, 'z', 'x'), 'front': View(270.5, 736 + (cy - 54) * 1.008, '-x', '-y', 1.04, 1.008), 'rear': View(754, 736 + (cy - 54) * 1.008, 'x', '-y', 1.04, 1.008)}
    ys = np.array([53, 60, 68, 76, 100, 122, 130, 172, 180, 194, 204, 214], float)
    rs = np.array([50, 62, 120, 168, 202, 232, 260, 260, 226, 176, 120, 60], float)
    a, mask = load('overseer')
    top = sdf(box_mask(mask, 296, 298, 728, 712))
    disc = lambda p: smin(np.interp(cy - p[1], ys, rs) - np.hypot(p[0], p[2]), sample(top, *views['top'].px(p)), 8)
    trunk, limbs = {'side', 'front', 'rear', 'top'}, {'side', 'front', 'rear'}
    f = lambda x: 270.5 - x * 1.04
    band = lambda x: [(f(x) - 15, 850), (f(x) + 15, 850), (f(x) + 15, 975), (f(x) - 15, 975)]
    return jointed('overseer', [
        dict(name='body', pivot=(513, 150, 0), side=[(296, 50), (732, 50), (732, 216), (296, 216)], cs=0, front=[(38, 730), (504, 730), (504, 900), (38, 900)], cf=0, lathe=disc, tris=4200, views=trunk | {'under'}),
        dict(name='arm', parent='body', pivot=(440, 204, -78), side=[(356, 186), (480, 186), (480, 262), (402, 284), (356, 284)], front=band(-78), cf=0, tris=650, views={'side'}, mirror=True),
        dict(name='tail', parent='body', pivot=(590, 200, 0), side=[(572, 186), (650, 186), (650, 256), (572, 256)], front=band(0), cf=0, tris=450, views={'side'}),
    ], views, cz, cy, 5.4 / 428, lambda a: hue_glow(a, 'orange'), [(298, 92, 320, 190), (298, 455, 322, 560), (232, 782, 308, 862)], None, step=2.6, points={'eye': ('body', 300, 140, 0)})


def bench():
    # Here the working side points right in the side view and down in the top view.
    cy, c = 322., .5
    views = {'side': View(512, cy, '-z', '-y'), 'top': View(512, 517, '-x', '-z'), 'under': View(512, 517, 'x', '-z'), 'front': View(257, 985, '-x', '-y'), 'rear': View(767.5, 985, 'x', '-y')}
    a, mask = load('bench')
    # Something to look at on the two screens.
    im = Image.fromarray(a.astype(np.uint8)); d = ImageDraw.Draw(im); rng = np.random.default_rng(4)
    screens = [(236, 734, 326, 791), (339, 734, 427, 791)]
    for i, (x0, y0, x1, y1) in enumerate(screens):
        d.rectangle((x0, y0, x1, y1), fill=(8, 34, 44)); d.rectangle((x0 + 4, y0 + 4, x0 + 34, y0 + 7), fill=(150, 235, 250))
        for k in range(3):
            d.line((x0 + 4, y0 + 18 + k * 14, x1 - 4, y0 + 18 + k * 14), fill=(22, 82, 98))
        if i:
            for k in range(12):
                h = int(rng.integers(6, 34)); d.rectangle((x0 + 6 + k * 7, y1 - 5 - h, x0 + 10 + k * 7, y1 - 5), fill=(255, 150, 60) if k == 8 else (70, 200, 225))
        else:
            d.line([(x0 + 4 + k * 3, y1 - 12 - 22 * np.exp(-((k - 17) / 5) ** 2) - float(rng.random()) * 6) for k in range(28)], fill=(120, 235, 255), width=2)
    a = np.asarray(im).astype(np.float32)
    glow = np.zeros_like(mask)
    for x0, y0, x1, y1 in screens:
        glow[y0:y1, x0:x1] = True
    save_sheet('bench', a, mask, glow)
    side = box_mask(mask, 418, 163, 604, 326); side[270:300, 447:571] = False
    S, T, F = sdf(side), sdf(box_mask(mask, 320, 424, 704, 610)), sdf(box_mask(mask, 64, 823, 450, 990))
    SS = sdf(mask & poly_mask(mask.shape, [(476, 92), (502, 62), (502, 36), (572, 36), (572, 100), (545, 168), (462, 168), (462, 138), (476, 112)]))
    SF, ST = sdf(box_mask(mask, 128, 700, 200, 830)), sdf(poly_mask(mask.shape, [(380, 462), (455, 462), (455, 562), (380, 562)]))
    block = lambda p, f, t: smin(sample(f, *views['front'].px(p)), sample(t, *views['top'].px(p)), 2)
    quad = lambda *q: sdf(poly_mask(mask.shape, q))
    box = lambda x0, y0, x1, y1: quad((x0, y0), (x1, y0), (x1, y1), (x0, y1))
    pieces = [
        (box(232, 730, 329, 796), quad((490, 459), (588, 459), (588, 476), (490, 476))), (box(335, 730, 431, 796), quad((597, 464), (688, 494), (683, 510), (592, 480))),
        (box(325, 742, 343, 830), box(582, 432, 604, 474)), (box(300, 806, 343, 830), box(555, 494, 597, 523)), (box(349, 806, 402, 830), quad((612, 500), (657, 516), (646, 546), (602, 530))),
        (box(203, 816, 237, 830), quad((456, 486), (482, 479), (487, 499), (461, 507))),
    ]
    def f(p):
        v = smin(smin(sample(S, *views['side'].px(p)), sample(F, *views['front'].px(p)), 2), sample(T, *views['top'].px(p)), 2)
        v = np.maximum(v, smin(smin(sample(SS, *views['side'].px(p)), sample(SF, *views['front'].px(p)), 3), sample(ST, *views['top'].px(p)), 3))
        for q in pieces:
            v = np.maximum(v, block(p, *q))
        return v
    v, t = carve(f, [(-194, -4, -96), (194, 290, 96)], 1.7)
    part = finish(v, t, 4200, views, ALL, (1024, 1024))
    return {'sheet': 'bench', 'parts': [{'name': 'body', 'parent': None, 'at': [0, 0, 0], **pack(part, 2.2 / 375, (0, 0, 0))}], 'points': {}}


def stalker():
    cz, foot, k = 470., 384., 1.027
    views = {'side': View(cz, foot, 'z', '-y'), 'front': View(302.5, 999, '-x', '-y', k, k), 'rear': View(721, 999, 'x', '-y', k, k), 'top': View(cz, 513, 'z', '-x')}
    trunk, limbs = {'side', 'front', 'rear', 'top'}, {'side', 'front', 'rear'}
    leg, x, P = [(208, 712), (270, 712), (270, 1002), (208, 1002)], 64, (lambda **q: q)
    return jointed('stalker', [
        P(name='body', pivot=(470, 130, 0), side=[(250, 62), (330, 64), (390, 80), (490, 85), (570, 77), (640, 83), (663, 104), (656, 132), (560, 174), (470, 206), (420, 221), (370, 221), (320, 206), (290, 176), (272, 142), (250, 120)],
          front=[(262, 676), (302, 658), (343, 676), (364, 736), (352, 796), (326, 834), (279, 834), (253, 796), (241, 736)], cf=0, tris=2200, views=trunk),
        P(name='head', parent='body', pivot=(262, 92, 0), side=[(134, 120), (148, 84), (175, 56), (208, 40), (236, 42), (266, 58), (270, 122), (242, 114), (208, 134), (172, 150), (138, 134)], front=[(252, 646), (353, 646), (364, 690), (352, 732), (332, 764), (302, 774), (273, 764), (253, 732), (241, 690)], tris=1300, views=trunk),
        P(name='tail', parent='body', pivot=(655, 112, 0), side=[(640, 98), (670, 98), (725, 140), (756, 212), (800, 266), (860, 284), (938, 286), (938, 312), (860, 314), (786, 300), (730, 244), (698, 172), (640, 132)], front=[(291, 640), (314, 640), (314, 940), (291, 940)], cf=0, tris=700, views={'side', 'top'}, k=6),
        P(name='foreleg', parent='body', pivot=(326, 146, x), side=[(290, 108), (364, 108), (370, 150), (368, 205), (376, 252), (336, 254), (318, 208), (290, 168)], front=leg, tris=600, views=limbs, mirror=True),
        P(name='forefoot', parent='foreleg', pivot=(356, 238, x), side=[(334, 222), (386, 220), (386, 262), (362, 340), (354, 388), (276, 388), (278, 366), (316, 344), (328, 290)], front=leg, tris=600, views=limbs, mirror=True),
        P(name='hindleg', parent='body', pivot=(612, 138, x), side=[(560, 98), (658, 98), (662, 150), (642, 192), (614, 236), (612, 254), (574, 252), (554, 226), (562, 165)], front=leg, tris=600, views=limbs, mirror=True),
        P(name='hindshin', parent='hindleg', pivot=(590, 232, x), side=[(560, 214), (614, 210), (652, 260), (680, 280), (678, 312), (640, 308), (598, 272), (568, 252)], front=leg, tris=450, views=limbs, mirror=True),
        P(name='hindfoot', parent='hindshin', pivot=(656, 296, x), side=[(634, 276), (684, 276), (676, 330), (647, 360), (648, 388), (574, 388), (578, 366), (610, 350), (632, 318)], front=leg, tris=600, views=limbs, mirror=True),
    ], views, cz, foot, 1.26 / 340, lambda a: hue_glow(a, 'green'), [(160, 78, 184, 134), (276, 688, 330, 710)], None, points={'eye': ('head', 150, 95, 0)})


def keeper():
    cz, foot, k = 530., 330., 1.016
    views = {'side': View(cz, foot, 'z', '-y'), 'front': View(257, 1003, '-x', '-y', k, k), 'rear': View(768, 1003, 'x', '-y', k, k), 'top': View(cz, 519, 'z', '-x')}
    trunk, limbs, P = {'side', 'front', 'rear', 'top'}, {'side', 'front', 'rear'}, (lambda **q: q)
    ball = lambda p: np.maximum(79 - np.sqrt(p[0] ** 2 + (p[1] - 225) ** 2 + (p[2] + 24) ** 2), np.minimum(36 - np.hypot(p[0], p[1] - 217), np.minimum(p[2] + 125, -p[2])))
    disc = [(350 + 43 * np.cos(q), 198 + 43 * np.sin(q)) for q in np.linspace(0, 6.283, 24, endpoint=False)]
    return jointed('keeper', [
        P(name='pelvis', pivot=(530, 205, 0), side=[(480, 176), (580, 176), (592, 214), (562, 244), (498, 244), (476, 214)], cs=0, front=[(207, 848), (308, 848), (300, 916), (214, 916)], cf=0, tris=500, views=limbs),
        P(name='body', parent='pelvis', pivot=(515, 180, 0), side=[(398, 14), (640, 14), (640, 190), (398, 190)], cs=0, front=[(170, 680), (344, 680), (344, 856), (170, 856)], cf=0, lathe=ball, tris=2400, views=trunk),
        P(name='pack', parent='body', pivot=(580, 110, 0), side=[(552, 48), (590, 46), (596, 16), (630, 16), (630, 152), (560, 156)], front=[(200, 684), (314, 684), (314, 836), (200, 836)], cf=0, tris=700, views=trunk),
        P(name='arm', parent='body', pivot=(512, 78, 88), side=[(470, 56), (544, 56), (550, 112), (528, 164), (482, 164), (470, 112)], cs=0, front=[(102, 730), (180, 730), (180, 790), (150, 830), (100, 822)], tris=700, views=limbs, mirror=True),
        P(name='fore', parent='arm', pivot=(496, 156, 118), side=[(526, 138), (478, 136), (408, 158), (356, 178), (356, 214), (440, 212), (502, 198), (528, 172)], front=[(58, 792), (156, 788), (150, 834), (102, 884), (54, 876)], tris=800, views=limbs, mirror=True),
        P(name='saw', parent='fore', pivot=(350, 198, 202), side=disc, front=[(41, 826), (55, 826), (55, 924), (41, 924)], cf=0, tris=600, views={'side', 'front'}, mirror=True, k=4),
        P(name='foreleg', parent='pelvis', pivot=(478, 208, 62), side=[(506, 182), (440, 180), (392, 210), (394, 248), (430, 266), (482, 264), (508, 230)], front=[(118, 850), (224, 850), (224, 906), (192, 938), (116, 938)], tris=700, views=limbs, mirror=True),
        P(name='foreshin', parent='foreleg', pivot=(426, 238, 100), side=[(392, 230), (460, 230), (472, 333), (352, 333), (354, 306), (386, 294)], front=[(82, 912), (208, 912), (208, 1006), (82, 1006)], tris=800, views=limbs, mirror=True),
        P(name='hindleg', parent='pelvis', pivot=(582, 208, 62), side=[(554, 182), (618, 180), (666, 210), (666, 248), (630, 266), (578, 264), (552, 230)], front=[(118, 850), (224, 850), (224, 906), (192, 938), (116, 938)], tris=700, views=limbs, mirror=True),
        P(name='hindshin', parent='hindleg', pivot=(634, 238, 100), side=[(600, 230), (666, 230), (674, 294), (704, 306), (706, 333), (588, 333)], front=[(82, 912), (208, 912), (208, 1006), (82, 1006)], tris=800, views=limbs, mirror=True),
    ], views, cz, foot, 4.5 / 306, lambda a: hue_glow(a, 'green'), [(400, 84, 420, 132), (232, 756, 284, 810)], None, points={'eye': ('body', 404, 112, 0)})


def mite():
    cz, foot = 521., 291.
    views = {'side': View(cz, foot, 'z', '-y'), 'front': View(266, 972, '-x', '-y'), 'rear': View(757, 972, 'x', '-y'), 'top': View(cz, 514, 'z', '-x')}
    trunk, limbs, P = {'side', 'front', 'rear', 'top'}, {'side', 'front', 'rear'}, (lambda **q: q)
    ys, ls = np.array([62, 72, 92, 128, 172, 190, 204, 213], float), np.array([50, 110, 172, 206, 206, 172, 118, 50], float)
    def shell(p):
        l = np.interp(p[1], ys, ls)
        return np.minimum((1 - np.sqrt((p[0] / (l * .73)) ** 2 + (p[2] / l) ** 2)) * l * .8, np.minimum(p[1] - 62, 213 - p[1]))
    fore, leg = [(338, 172), (378, 172), (426, 194), (426, 242), (394, 240), (366, 216), (352, 262), (364, 294), (304, 294), (320, 258)], [(94, 854), (134, 854), (188, 878), (188, 924), (150, 920), (126, 902), (110, 940), (124, 976), (62, 976), (82, 928)]
    return jointed('mite', [
        P(name='body', pivot=(521, 150, 0), side=[(312, 78), (730, 78), (730, 230), (312, 230)], cs=0, front=[(100, 758), (430, 758), (430, 912), (100, 912)], cf=0, lathe=shell, tris=1100, views=trunk),
        P(name='claw', parent='body', pivot=(330, 196, 54), side=[(230, 178), (334, 178), (334, 216), (230, 214)], front=[(186, 862), (246, 862), (246, 900), (186, 900)], tris=300, views=limbs, mirror=True, k=4),
        P(name='foreleg', parent='body', pivot=(410, 214, 92), side=fore, front=leg, tris=420, views=limbs, mirror=True, k=5),
        P(name='hindleg', parent='body', pivot=(632, 214, 92), side=[(1048 - x, y) for x, y in fore], front=leg, tris=420, views=limbs, mirror=True, k=5),
    ], views, cz, foot, .62 / 410, lambda a: hue_glow(a, 'red'), [(180, 776, 350, 846), (350, 440, 392, 590)], None)


def welder():
    cz, foot, k = 515., 434., 1.027
    views = {'side': View(cz, foot, 'z', '-y'), 'front': View(256, 1003, '-x', '-y', k, k), 'rear': View(768, 1003, 'x', '-y', k, k), 'top': View(cz, 575, 'z', '-x')}
    trunk, limbs, P = {'side', 'front', 'rear', 'top'}, {'side', 'front', 'rear'}, (lambda **q: q)
    upper = [(496, 76), (548, 76), (550, 150), (536, 186), (506, 186), (496, 130)]
    return jointed('welder', [
        P(name='pelvis', pivot=(520, 215, 0), side=[(488, 184), (550, 184), (558, 238), (530, 264), (494, 252), (484, 215)], cs=0, front=[(213, 750), (300, 750), (302, 790), (272, 817), (241, 817), (211, 790)], tris=450, views={'front', 'rear'}),
        P(name='torso', parent='pelvis', pivot=(520, 200, 0), side=[(460, 110), (480, 86), (530, 70), (556, 66), (572, 54), (590, 62), (590, 142), (562, 154), (546, 198), (500, 198), (480, 160), (464, 146)], front=[(198, 660), (212, 612), (300, 612), (316, 660), (314, 706), (290, 736), (286, 768), (227, 768), (222, 736), (198, 706)], tris=1500, views=trunk),
        P(name='head', parent='torso', pivot=(510, 74, 0), side=[(474, 22), (540, 22), (540, 62), (522, 82), (480, 84), (474, 60)], front=[(229, 579), (282, 579), (282, 642), (230, 642)], tris=600, views=trunk),
        P(name='armT', parent='torso', pivot=(524, 96, 84), side=upper, cs=0, front=[(144, 638), (207, 634), (208, 682), (170, 730), (126, 730), (136, 690)], tris=500, views=limbs),
        P(name='foreT', parent='armT', pivot=(520, 180, 112), side=[(494, 168), (532, 170), (534, 196), (502, 226), (480, 264), (446, 272), (430, 278), (364, 336), (342, 328), (390, 268), (428, 230), (468, 194)], front=[(108, 726), (168, 726), (152, 772), (122, 808), (100, 832), (54, 904), (30, 898), (58, 830), (78, 780)], tris=800, views=limbs, k=6),
        P(name='armC', parent='torso', pivot=(524, 96, -84), side=upper, cs=0, front=[(304, 634), (367, 638), (376, 690), (388, 730), (342, 730), (304, 682)], tris=500, views=limbs),
        P(name='foreC', parent='armC', pivot=(520, 180, -112), side=[(498, 166), (536, 170), (532, 202), (482, 238), (440, 266), (422, 250), (462, 198)], cs=0, front=[(344, 726), (394, 726), (422, 780), (454, 810), (452, 858), (388, 832), (364, 780)], tris=700, views=limbs, k=6),
        P(name='thigh', parent='pelvis', pivot=(522, 226, 46), side=[(494, 204), (554, 204), (552, 250), (532, 302), (484, 302), (482, 250)], cs=0, front=[(184, 766), (234, 766), (232, 864), (182, 864)], tris=500, views=limbs, mirror=True),
        P(name='shin', parent='thigh', pivot=(510, 308, 50), side=[(474, 294), (528, 290), (544, 330), (542, 410), (498, 410), (488, 340)], front=[(176, 858), (226, 858), (226, 968), (174, 968)], tris=500, views=limbs, mirror=True),
        P(name='foot', parent='shin', pivot=(526, 404, 50), side=[(462, 412), (500, 396), (550, 394), (560, 437), (462, 437)], front=[(164, 960), (224, 960), (220, 1007), (162, 1007)], tris=350, views=limbs, mirror=True),
    ], views, cz, foot, 2.35 / 409, lambda a: hue_glow(a, 'orange') & (a[..., 1] > 60), [(228, 658, 284, 712), (236, 600, 278, 640), (476, 44, 496, 80), (458, 110, 474, 150)], None, points={'muzzle': ('foreT', 354, 326, 206), 'furnace': ('torso', 466, 128, 0)})


def custodian():
    # The rail in the picture is left out, the hall has its own.
    cz, cy = 512., 210.
    views = {'side': View(cz, cy, 'z', '-y'), 'front': View(256, 857, '-x', '-y'), 'rear': View(768, 857, 'x', '-y'), 'top': View(cz, 514, 'z', '-x')}
    trunk, limbs, P = {'side', 'front', 'rear'}, {'side', 'front', 'rear'}, (lambda **q: q)
    def ball(p):
        x, y, z = p
        eye = np.minimum(48 - np.hypot(x, y - 3), np.minimum(z + 144, -z))
        fins = np.minimum(np.minimum(76 - np.abs(x), 46 - np.abs(y - 5)), np.minimum(z - 40, 142 - z))
        neck = np.minimum(40 - np.hypot(x, z), np.minimum(138 - y, y))
        return np.maximum(np.maximum(101 - np.sqrt(x ** 2 + y ** 2 + z ** 2), eye), np.maximum(fins, neck))
    return jointed('custodian', [
        P(name='body', pivot=(512, 210, 0), side=[(360, 68), (662, 68), (662, 316), (360, 316)], cs=0, front=[(150, 715), (362, 715), (362, 965), (150, 965)], cf=0, lathe=ball, tris=3600, views=trunk),
        P(name='arm', parent='body', pivot=(510, 200, 112), side=[(484, 178), (532, 176), (574, 250), (558, 272), (528, 264), (494, 216)], cs=0, front=[(102, 834), (158, 834), (158, 882), (112, 928), (72, 928), (78, 884)], tris=500, views=limbs, mirror=True),
        P(name='fore', parent='arm', pivot=(552, 256, 160), side=[(576, 238), (578, 274), (500, 302), (446, 338), (422, 322), (450, 298), (530, 250)], front=[(70, 896), (114, 890), (122, 950), (148, 985), (110, 998), (90, 950)], tris=700, views=limbs, mirror=True, k=6),
        P(name='claw', parent='body', pivot=(446, 262, 66), side=[(424, 238), (472, 244), (470, 282), (430, 304), (350, 294), (310, 294), (310, 256), (395, 264)], front=[(128, 893), (217, 888), (224, 932), (172, 932), (196, 996), (172, 1000), (130, 932)], tris=700, views=limbs, mirror=True, k=6),
    ], views, cz, cy, 3.4 / 202, lambda a: hue_glow(a, 'violet'), [(150, 750, 362, 960), (364, 170, 380, 240), (410, 110, 610, 310)], None, step=2.4, points={'eye': ('body', 366, 206, 0)})


def paint_desk(a):
    """Something violet to look at on the three screens, in the front and in the top view."""
    im = Image.fromarray(a.astype(np.uint8)); d = ImageDraw.Draw(im); lit = Image.new('1', im.size); m = ImageDraw.Draw(lit); rng = np.random.default_rng(9)
    for x0, y0, x1, y1 in [(106, 760, 170, 805), (234, 758, 298, 804), (364, 760, 428, 805)]:
        d.rectangle((x0, y0, x1, y1), fill=(34, 18, 62)); m.rectangle((x0, y0, x1, y1), fill=1)
        for k in range(4):
            d.line((x0 + 3, y0 + 9 + k * 9, x1 - 3, y0 + 9 + k * 9), fill=(74, 48, 120))
        d.line([(x0 + 3 + k * 4, y1 - 8 - float(rng.random()) * 26) for k in range(15)], fill=(214, 186, 255), width=2)
    for q in [[(512, 374), (546, 367), (574, 429), (539, 439)], [(545, 487), (576, 487), (576, 549), (545, 549)], [(539, 601), (571, 610), (545, 667), (513, 658)]]:
        d.polygon(q, fill=(60, 34, 108)); m.polygon(q, fill=1)
    return np.asarray(im).astype(np.float32), np.asarray(lit)


# The last sheets were measured at 1254 pixels and stored at 1024.
Q = 1024 / 1254
sc = lambda pts: [(x * Q, y * Q) for x, y in pts]
gold = lambda a: nd.binary_dilation((a[..., 0] > 236) & (a[..., 1] > 165) & (a[..., 0] - a[..., 2] > 66), iterations=1) & (a[..., 0] > 215)


def paladin():
    cz, foot, k = 645 * Q, 476 * Q, 1.138
    views = {'side': View(cz, foot, 'z', '-y'), 'front': View(338 * Q, 1220 * Q, '-x', '-y', k, k), 'rear': View(930 * Q, 1220 * Q, 'x', '-y', k, k)}
    every, face = {'side', 'front', 'rear'}, {'front', 'rear'}
    def P(name, pivot, side, front, tris, views, **o):
        return dict(name=name, pivot=(pivot[0] * Q, pivot[1] * Q, (338 - pivot[2]) / k * Q), side=sc(side), front=sc(front), tris=tris, views=views, **o)
    arm = [(632, 58), (686, 58), (690, 100), (676, 170), (646, 170), (638, 105)]
    cape = [(908, 748), (952, 748), (978, 768), (1000, 900), (1032, 1050), (968, 985), (930, 1058), (892, 985), (833, 1050), (862, 900), (884, 768)]
    return jointed('paladin', [
        P('pelvis', (636, 190, 338), [(604, 160), (658, 160), (670, 200), (655, 228), (612, 222), (598, 190)], [(300, 850), (376, 850), (394, 885), (366, 938), (338, 946), (310, 938), (282, 885)], 600, face, cs=0),
        P('torso', (640, 172, 338), [(586, 82), (612, 56), (668, 54), (684, 80), (676, 120), (658, 180), (606, 180), (590, 132)], [(292, 762), (322, 745), (354, 745), (384, 762), (388, 810), (366, 885), (310, 885), (288, 810)], 1300, every, cs=0, parent='pelvis'),
        P('head', (628, 64, 338), [(594, 8), (654, 8), (656, 46), (646, 72), (618, 76), (596, 74)], [(308, 688), (368, 688), (370, 735), (356, 772), (320, 772), (306, 735)], 800, every, parent='torso', k=14),
        P('cape', (674, 66, 338), [(668, 58), (684, 70), (700, 150), (748, 335), (738, 352), (716, 352), (690, 230), (664, 110)], [(338 - x + 930, y) for x, y in cape], 700, {'rear'}, cs=0, cf=0, parent='torso', k=5),
        P('armL', (660, 84, 396), arm, [(384, 748), (434, 752), (436, 808), (428, 880), (396, 880), (384, 800)], 500, every, cs=0, parent='torso'),
        P('foreL', (660, 166, 412), [(642, 156), (678, 156), (674, 248), (648, 248)], [(392, 858), (430, 852), (434, 900), (436, 962), (424, 962), (404, 905)], 450, face, cs=0, parent='armL'),
        P('shield', (672, 221, 440), [(690, 114), (710, 128), (708, 200), (692, 312), (666, 346), (654, 312), (646, 240), (654, 165)], [(452, 808), (472, 826), (484, 950), (472, 1094), (444, 1044), (430, 965), (433, 895), (438, 845)], 700, every, cs=0, parent='foreL', k=6),
        P('armR', (660, 84, 280), arm, [(292, 748), (242, 752), (240, 808), (248, 880), (280, 880), (292, 800)], 500, every, cs=0, parent='torso'),
        P('foreR', (660, 166, 262), [(642, 152), (680, 160), (640, 210), (604, 246), (576, 244), (578, 214), (620, 186)], [(286, 856), (244, 848), (222, 915), (208, 958), (242, 962), (266, 905)], 600, face, cs=0, parent='armR'),
        P('thigh', (634, 205, 302), [(604, 186), (660, 182), (664, 260), (658, 318), (610, 318), (602, 250)], [(292, 872), (336, 936), (320, 980), (308, 1022), (264, 1022), (274, 935)], 600, face, cs=0, parent='pelvis', mirror=True),
        P('shin', (640, 302, 285), [(602, 284), (644, 284), (660, 310), (682, 370), (682, 455), (636, 455), (630, 380), (610, 350)], [(258, 1006), (308, 1006), (306, 1072), (290, 1180), (250, 1180), (250, 1080)], 600, every, parent='thigh', mirror=True),
        P('foot', (656, 448, 266), [(592, 438), (692, 438), (692, 480), (592, 480)], [(226, 1158), (294, 1158), (294, 1224), (226, 1224)], 400, every, parent='shin', mirror=True),
    ], views, cz, foot, 2.15 / (464 * Q), gold, [tuple(round(v * Q) for v in b) for b in ((328, 690, 350, 765), (460, 840, 484, 1080), (672, 145, 702, 290), (920, 694, 942, 725), (790, 880, 812, 1060))], None,
        points={'muzzle': ('foreR', 580 * Q, 230 * Q, (338 - 222) / k * Q), 'eye': ('head', 596 * Q, 40 * Q, 0)})


def halo():
    cz, cy = 590 * Q, 202 * Q
    views = {'side': View(cz, cy, 'z', '-y'), 'front': View(314 * Q, 980 * Q, '-x', '-y'), 'rear': View(938 * Q, 980 * Q, 'x', '-y')}
    r = 76 * Q
    def ball(p):
        x, y, z = p
        return np.maximum(r - np.sqrt(x ** 2 + y ** 2 + z ** 2), np.minimum(36 * Q - np.hypot(x, y), np.minimum(z + r + 4, -z)))
    return jointed('halo', [
        dict(name='body', pivot=(cz, cy, 0), side=sc([(490, 100), (690, 100), (690, 304), (490, 304)]), cs=0, front=sc([(214, 880), (414, 880), (414, 1080), (214, 1080)]), cf=0, lathe=ball, tris=1500, views={'side', 'front', 'rear'}),
        dict(name='ring', parent='body', pivot=(cz, cy, 0), side=sc([(566, -5), (616, -5), (616, 410), (566, 410)]), cs=0, front=sc([(104, 772), (524, 772), (524, 1186), (104, 1186)]), k=16, tris=3000, views={'front', 'rear'}),
    ], views, cz, cy, 1.5 / (400 * Q), gold, [tuple(round(v * Q) for v in b) for b in ((165, 830, 465, 1130), (790, 830, 1090, 1130), (510, 160, 560, 245))], None, points={'eye': ('body', 514 * Q, 202 * Q, 0)})


def horizon():
    cz, cy, k = 510 * Q, 175 * Q, .874
    views = {'side': View(cz, cy, 'z', '-y'), 'front': View(327 * Q, 978 * Q, '-x', '-y', k, k), 'rear': View(962 * Q, 978 * Q, 'x', '-y', k, k), 'top': View(cz, 622 * Q, 'z', '-x')}
    _, mask = load('horizon'); r = 122 * Q
    cut = lambda pts: sdf(mask & poly_mask(mask.shape, sc(pts)))
    W, R, B = cut([(30, 880), (168, 880), (168, 1130), (30, 1130)]), cut([(158, 820), (496, 820), (496, 1072), (412, 1120), (412, 1070), (245, 1070), (245, 1120), (158, 1072)]), cut([(244, 1066), (412, 1066), (412, 1240), (244, 1240)])
    plate = lambda F, z0, slope, half, x0=0: (lambda p: smin(sample(F, *views['front'].px(p)), half * Q - np.abs(p[2] - z0 * Q - slope * np.maximum(np.abs(p[0]) - x0 * Q, 0)), 14))
    def ball(p):
        x, y, z = p
        return np.maximum(r - np.sqrt(x ** 2 + y ** 2 + z ** 2), np.minimum(66 * Q - np.hypot(x, y - 2), np.minimum(z + 136 * Q, -z)))
    wide = lambda x0, y0, x1, y1: sc([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])
    P = lambda name, pivot, front, tris, views, lathe, **o: dict(name=name, pivot=(pivot[0] * Q, pivot[1] * Q, pivot[2] * Q), side=wide(330, -40, 900, 520), cs=0, front=wide(*front), cf=0, lathe=lathe, tris=tris, views=views, **o)
    return jointed('horizon', [
        P('body', (510, 175, 0), (190, 840, 464, 1116), 3000, {'side', 'front', 'rear', 'top'}, ball),
        P('ring', (570, 175, 0), (150, 815, 504, 1125), 2600, {'front', 'rear'}, plate(R, 48, 0, 20), parent='body'),
        P('wing', (565, 175, 180), (26, 875, 172, 1135), 1700, {'front', 'rear'}, plate(W, 40, .85, 30, 180), parent='body', mirror=True),
        P('blades', (510, 285, 0), (240, 1060, 416, 1244), 1500, {'front', 'rear'}, plate(B, 8, 0, 15), parent='body'),
    ], views, cz, cy, 7.6 / (648 * Q), gold, [tuple(round(v * Q) for v in b) for b in ((255, 905, 400, 1050), (375, 110, 445, 250), (375, 545, 440, 700), (220, 870, 436, 1086))], None, step=2.4, points={'eye': ('body', 374 * Q, 178 * Q, 0)})


def altar():
    cz, foot = 500 * Q, 500 * Q
    views = {'side': View(cz, foot, 'z', '-y'), 'front': View(314 * Q, 1222 * Q, '-x', '-y'), 'rear': View(941 * Q, 1222 * Q, 'x', '-y'), 'top': View(627 * Q, 628 * Q, '-x', '-z', 1.239, 1.239)}
    profile = [(373, 502), (627, 502), (627, 455), (575, 440), (565, 350), (627, 300), (627, 212), (373, 212), (373, 268), (432, 330), (438, 440), (373, 455)]
    every = {'front', 'rear', 'top'}
    return jointed('altar', [
        dict(name='body', pivot=(cz, foot, 0), side=sc(profile), cs=0, front=sc([(14, 920), (616, 920), (616, 1226), (14, 1226)]), tris=2600, views=every, k=5),
        dict(name='screen', parent='body', pivot=(585 * Q, 212 * Q, 0), side=sc([(572, 216), (584, 122), (602, 122), (612, 216)]), cs=0, front=sc([(170, 840), (460, 840), (460, 932), (170, 932)]), tris=300, views={'front', 'rear'}, k=4),
    ], views, cz, foot, 2.9 / (585 * Q), lambda a: (a.min(-1) > 236) | gold(a), [tuple(round(v * Q) for v in b) for b in ((300, 1000, 330, 1095),)], None)


def glove():
    # A right hand, palm down, fingers forward. The front picture is not to scale and only lends its texture.
    a, mask = load('glove')
    save_sheet('glove', a, mask, hue_glow(a, 'cyan'))
    cz, cy = 262., 262.
    views = {'side': View(cz, cy, 'z', '-y'), 'top': View(cz + 1, 770, 'z', '-x'), 'under': View(772, 270, 'z', '-x', 1, .8), 'front': View(757, 800, '-x', '-y'), 'rear': View(430, 262, 'x', '-y', .1, 1)}
    S, T = sdf(box_mask(mask, 40, 160, 484, 378)), sdf(box_mask(mask, 40, 672, 484, 878))
    f = lambda p: smin(sample(S, *views['side'].px(p)), sample(T, *views['top'].px(p)), 46)
    v, t = carve(f, [(-112, -116, -222), (104, 104, 222)], 2.6)
    scale = .33 / 430
    return {'sheet': 'glove', 'parts': [{'name': 'body', 'parent': None, 'at': [0, 0, 0], **pack(finish(v, t, 3200, views, ALL, (1024, 1024), 50), scale, (0, -10, -130))}], 'points': {}}


cyan, amber = (lambda a: hue_glow(a, 'cyan')), (lambda a: hue_glow(a, 'orange'))
violet = lambda a: (a[..., 2] - a[..., 1] > 55) & (a[..., 2] > 150)
JOBS = {
    'rifle': rifle, 'drone': drone, 'warden': warden, 'terminal': terminal, 'turret': turret, 'guard': guard, 'scout': scout, 'glove': glove,
    'pistol': lambda: solid('pistol', (222, 55, 802, 412), (222, 452, 802, 573), (218, 628, 333, 985), (690, 628, 806, 985), .34, 4200, glow=cyan, muzzle={'muzzle': (222, 150)}),
    'rail': lambda: solid('rail', (52, 75, 972, 347), (52, 466, 972, 563), (212, 676, 300, 970), (724, 676, 812, 970), 1.18, 6000, k=6, glow=violet, muzzle={'muzzle': (52, 189)}),
    'cannon': lambda: solid('cannon', (221, 42, 804, 323), (232, 364, 804, 664), (120, 702, 441, 987), (582, 702, 904, 987), .62, 5200, k=34, glow=amber, muzzle={'muzzle': (236, 180)}),
    'mite': mite, 'welder': welder, 'custodian': custodian,
    'valve': lambda: solid('valve', (350, 20, 668, 388), (350, 430, 668, 600), (186, 635, 380, 1002), (643, 635, 838, 1002), 1.2, 4200, k=5, step=2),
    'desk': lambda: solid('desk', (395, 38, 628, 294), (412, 322, 622, 718), (36, 744, 492, 986), (532, 744, 988, 986), 1.15, 3600, k=6, step=2, paint=paint_desk),
    'stalker': stalker, 'keeper': keeper, 'paladin': paladin, 'halo': halo, 'horizon': horizon, 'altar': altar,
    'anchor': lambda: solid('anchor', *(tuple(v * Q for v in b) for b in ((312, 20, 998, 422), (305, 482, 972, 762), (103, 785, 550, 1220), (725, 785, 1132, 1220))), 3.2, 5200, k=5, step=2, glow=lambda a: gold(a) | ((a[..., 0] > 225) & (a[..., 0] - a[..., 2] > 120)), muzzle={'cable': (400 * Q, 205 * Q)}),
    'turbine': lambda: solid('turbine', *(tuple(v * Q for v in b) for b in ((185, 32, 1100, 388), (188, 457, 1117, 780), (92, 802, 528, 1210), (728, 802, 1165, 1210))), 8.6, 7000, k=12),
    'prism': lambda: solid('prism', (328, 26, 696, 990), (328, 328, 696, 696), (328, 26, 696, 990), (328, 26, 696, 990), 1.34, 3600, k=3, step=2.4, glow=lambda a: nd.binary_opening((a[..., 0] > 118) & (a[..., 0] - a[..., 2] > 62) & (np.abs(np.arange(1024)[None, :] - 512) < 54) & (np.arange(1024)[:, None] < 850), iterations=1), flat=True),
    'relay': lambda: solid('relay', (262, 28, 696, 340), (266, 360, 664, 732), (42, 684, 474, 998), (546, 684, 986, 998), 2.0, 5000, k=4, step=2, glow=lambda a: hue_glow(a, 'green')),
    'bow': lambda: solid('bow', (120, 42, 904, 366), (120, 358, 904, 666), (68, 682, 470, 988), (555, 682, 956, 988), .74, 7000, k=4, step=2, slab=(30, 11), glow=lambda a: hue_glow(a, 'green'), muzzle={'muzzle': (120, 172)}),
    'train': lambda: solid('train', (20, 40, 1005, 324), (20, 390, 1003, 634), (134, 700, 374, 998), (648, 700, 886, 998), 15., 8000, k=16, despill=True, step=3),
    'truck': lambda: solid('truck', (118, 33, 910, 353), (117, 383, 907, 655), (130, 687, 412, 1004), (611, 687, 894, 1004), 6.7, 6500, k=9, despill=True, step=2.6),
    'forklift': lambda: solid('forklift', (211, 30, 811, 384), (185, 415, 812, 623), (156, 652, 354, 1006), (670, 654, 866, 1006), 3.7, 5500, k=5, despill=True, step=2.2),
    'wreck': lambda: solid('wreck', (76, 24, 956, 325), (109, 359, 915, 704), (10, 746, 509, 996), (516, 746, 1018, 996), 5.4, 7500, k=6, step=2.4),
    'barrier': lambda: solid('barrier', (121, 117, 903, 324), (122, 422, 903, 564), (144, 706, 376, 913), (648, 706, 882, 913), 3.2, 900, k=4, step=7),
    'supply': lambda: solid('supply', (371, 32, 653, 308), (372, 370, 652, 648), (96, 713, 378, 990), (646, 713, 928, 990), 1.0, 520, k=6, step=3, glow=cyan),
    'crawler': crawler, 'bench': bench, 'overseer': overseer,
    'generator': lambda: solid('generator', (108, 43, 918, 318), (108, 360, 916, 668), (108, 709, 432, 985), (593, 709, 916, 985), 8.6, 7000, k=14, glow=lambda a: hue_glow(a, 'cyan')),
    'car': lambda: solid('car', (77, 50, 948, 293), (77, 342, 947, 690), (83, 738, 459, 985), (566, 738, 942, 985), 4.9, 7000, k=16, despill=True, step=3),
}


def run_job(name):
    return JOBS[name]()


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    import sys
    names = sys.argv[1:] or list(JOBS)  # names on the command line build only those
    with ProcessPoolExecutor(4) as pool:
        models = dict(zip(names, pool.map(run_job, names)))
    for k, m in models.items():
        (OUT / f'model-{k}.json').write_text(json.dumps(m, separators=(',', ':')))
    for k, m in models.items():
        print(k, [(p['name'], p['tris'], p['count']) for p in m['parts']])
    print('models', sum(p.stat().st_size for p in OUT.glob('model-*.json')) // 1024, 'KB')
