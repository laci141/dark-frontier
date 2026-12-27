"""Cuts and prepares the flat pictures: walls, street front, ivy and the skyline.
Run:  python3 tools/prepare_textures.py"""
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from build_models import OUT, SRC, load, normal_map, shrink


def save(a, name, q=84):
    shrink(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)), OUT / f'{name}.webp', q)


def wrap_normal(a, strength):
    p = 32
    return normal_map(np.pad(a, ((p, p), (p, p), (0, 0)), mode='wrap'), strength)[p:-p, p:-p]


def surface(name, a, rough, strength):
    """Colour, relief and roughness (green channel, the one three.js reads)."""
    save(a, name)
    save(wrap_normal(a, strength), f'{name}-n', 82)
    r = np.clip(rough, 0, 1) * 255
    save(np.dstack([np.full_like(r, 255), r, np.zeros_like(r)]), f'{name}-r', 74)


def lum(a):
    return (a @ np.array([.3, .59, .11], np.float32)) / 255


def cutout(a, name, crop, spill=True):
    """Magenta to alpha. Colour under half-covered pixels is rebuilt from the nearest solid ones."""
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    cover = 1 - np.clip((np.minimum(r, b) - g - 12) / 170, 0, 1)
    solid = cover > .93
    idx = nd.distance_transform_edt(~solid, return_distances=False, return_indices=True)
    c = a[idx[0], idx[1]]
    if spill:
        m = np.minimum(c[..., 0], c[..., 2])
        over = np.clip(m - c[..., 1], 0, None)
        c = c.copy(); c[..., 0] -= over; c[..., 2] -= over
    x0, y0, x1, y1 = crop
    alpha = np.clip((cover - .25) / .6, 0, 1) * 255
    rgba = np.dstack([c, alpha])[y0:y1, x0:x1]
    save(rgba, name, 86)
    return rgba


facade = np.asarray(Image.open(SRC / 'facade.jpg').convert('RGB')).astype(np.float32)
l = lum(facade)
surface('facade', facade, np.where(nd.gaussian_filter(l, 1) < .3, .16 + l * .5, .82), 2.2)
panels = np.asarray(Image.open(SRC / 'panels.jpg').convert('RGB')).astype(np.float32)
surface('panels', panels, .52 - (lum(panels) - .68) * .8, 2.6)
for name, base, k in (('asphalt', .86, 2.6), ('concrete', .88, 2.4), ('ground', .95, 2.6)):
    a = np.asarray(Image.open(OUT / f'{name}.webp').convert('RGB')).astype(np.float32)
    save(wrap_normal(a, k), f'{name}-n', 80)

# Street front: the wall itself, without the pavement (the game has its own) and the stray magenta panes.
a, _ = load('storefront')
key = (np.minimum(a[..., 0], a[..., 2]) - a[..., 1]) > 22
idx = nd.distance_transform_edt(nd.binary_dilation(key, iterations=2), return_distances=False, return_indices=True)
clean = a[idx[0], idx[1]][152:574, 96:1248]
clean = np.asarray(Image.fromarray(clean.astype(np.uint8)).resize((1024, 512), 3)).astype(np.float32)
save(clean, 'storefront', 86)
save(normal_map(clean, 2.4), 'storefront-n', 82)

a, _ = load('ivy')
ivy = cutout(a, 'ivy', (0, 20, 1344, 676))
save(normal_map(ivy[..., :3], 2.2), 'ivy-n', 80)

# Skyline: cross-fade the last columns into the first, so the ring closes.
a, _ = load('skyline')
h, w, _ = a.shape
n = 70
k = np.linspace(0, 1, n)[None, :, None]
a[:, :n] = a[:, :n] * k + a[:, w - n:] * (1 - k)
sky = cutout(a[:, :w - n], 'skyline', (0, 128, w - n, h))
for name, dark in (('balcony', .16), ('glass', .3)):
    a = np.asarray(Image.open(SRC / f'{name}.jpg').convert('RGB')).astype(np.float32)
    l = nd.gaussian_filter(lum(a), 1)
    surface(name, a, np.where(l < dark, .14 + l, .8) if name == 'balcony' else .16 + np.abs(l - .3) * 1.1, 2.4)
a = np.asarray(Image.open(SRC / 'deck.jpg').convert('RGB')).astype(np.float32)
save(a, 'deck', 84)
save(wrap_normal(a, 2.6), 'deck-n', 80)

for name, rough in (('labwall', .5), ('labfloor', .3)):
    a = np.asarray(Image.open(SRC / f'{name}.jpg').convert('RGB')).astype(np.float32)
    # Take out the soft light falling in from the top, or the tiles show as waves.
    a = np.clip(a * (a.mean((0, 1)) / nd.gaussian_filter(a, (170, 170, 0), mode='wrap')), 0, 255)
    save(a, name, 84)
    save(wrap_normal(a, 2.6), f'{name}-n', 80)

a = np.asarray(Image.open(SRC / 'pipes.jpg').convert('RGB')).astype(np.float32)
save(a, 'pipes', 84); save(wrap_normal(a, 2.8), 'pipes-n', 80)
a = np.asarray(Image.open(SRC / 'labceil.jpg').convert('RGB')).astype(np.float32)
# Repeated over a whole room the many open tiles look like a chess board: most of them are closed with plain ones.
cell = 1024 / 12; at = lambda i: int(round(i * cell)); rng = np.random.default_rng(7)
loose = {(6, 8), (6, 9), (7, 4), (7, 5), (7, 6), (8, 1), (8, 2), (8, 3)}
plain = [(0, 0), (0, 3), (2, 0), (5, 9), (9, 6), (10, 8)]
source = a.copy()
for i in range(12):
    for j in range(12):
        tile = source[at(i) + 12:at(i + 1) - 12, at(j) + 12:at(j + 1) - 12]
        if lum(tile).mean() < .6 and (i, j) not in loose and rng.random() < .72:
            y, x = plain[rng.integers(len(plain))]; h, w = at(i + 1) - at(i), at(j + 1) - at(j)
            a[at(i):at(i) + h, at(j):at(j) + w] = np.asarray(Image.fromarray(source[at(y):at(y + 1), at(x):at(x + 1)].astype(np.uint8)).resize((w, h), 3))
save(a, 'labceil', 82); save(wrap_normal(a, 2.), 'labceil-n', 78)

# Door leaves without the frame; the game builds its own.
a = np.asarray(Image.open(SRC / 'labdoor.jpg').convert('RGB')).astype(np.float32)[149:898, 225:791]
a = np.asarray(Image.fromarray(a.astype(np.uint8)).resize((768, 1024), 3)).astype(np.float32)
save(a, 'labdoor', 86); save(normal_map(a, 2.2), 'labdoor-n', 80)

a, _ = load('dish')
cutout(a, 'dish', (200, 30, 824, 1000))
# The tank is photographed in front of magenta, which also shines through the upper part of the glass.
a, _ = load('tank')
glass = a[290:1062, 250:506]; glass[..., 0] = np.minimum(glass[..., 0], glass[..., 1] * .9); glass[..., 2] = np.minimum(glass[..., 2], glass[..., 1] * 1.08)
tank = cutout(a, 'tank', (200, 106, 556, 1256))
solid = tank[..., 3] > 128
print('tank half widths', [(y, int(solid[y].sum() / 2)) for y in range(4, 1150, 38)])

for name, x, y, s in (('mara', 200, 20, 640), ('marek', 210, 10, 640), ('okoye', 200, 40, 640), ('ilya', 220, 30, 640), ('rhea', 200, 40, 640), ('brandt', 210, 40, 640)):
    Image.open(SRC / f'{name}.jpg').convert('RGB').crop((x, y, x + s, y + s)).resize((192, 192), 1).save(OUT / f'face-{name}.webp', quality=84, method=6)

a = np.asarray(Image.open(SRC / 'terrazzo.jpg').convert('RGB')).astype(np.float32)
dots = np.asarray(Image.fromarray(a[343:408].astype(np.uint8)).resize((1024, 64), 3)).astype(np.float32)
save(dots, 'dots', 82); save(normal_map(dots, 3.), 'dots-n', 78)
a[340:412] = a[512:584]  # the warning strip runs along the edge only
save(a, 'terrazzo', 80); save(wrap_normal(a, 2.), 'terrazzo-n', 78)
for name, gain in (('tiles', 1.), ('tunnelwall', 1.05), ('gravel', 1.25), ('reactorwall', 1.7)):
    a = np.clip(np.asarray(Image.open(SRC / f'{name}.jpg').convert('RGB')).astype(np.float32) * gain, 0, 255)
    save(a, name, 80); save(wrap_normal(a, 2.6), f'{name}-n', 78)

a = np.asarray(Image.open(SRC / 'blastdoor.jpg').convert('RGB')).astype(np.float32)[108:946, 160:865]
a = np.asarray(Image.fromarray(a.astype(np.uint8)).resize((768, 912), 3)).astype(np.float32)
save(a, 'blastdoor', 84); save(normal_map(a, 2.6), 'blastdoor-n', 78)
a, _ = load('liftwall')
cutout(a, 'liftwall', (28, 22, 1318, 734))

# Reactor core: only the caps.
a, _ = load('core')
c = cutout(a, 'core', (149, 100, 607, 1310))
c[238:910, :, 3] = 0  # the game builds glass, bars and rings itself
save(c, 'core', 86)

for name in ('mosswall', 'forest'):
    a = np.asarray(Image.open(SRC / f'{name}.jpg').convert('RGB')).astype(np.float32)
    save(a, name, 82); save(wrap_normal(a, 2.6), f'{name}-n', 78)

# Giant tree: every row is stretched to the full width, so the bark wraps a trunk without gaps.
a, m = load('trunk')
half = 512
rows = np.zeros((720, 1024, 3), np.float32)
for y in range(720):
    on = np.flatnonzero(m[y])
    x0, x1 = on[0] + 14, on[-1] - 14
    x = np.linspace(x0, x1, 1024); i = np.clip(x.astype(int), 0, 1022); t = (x - i)[:, None]
    rows[y] = a[y, i] * (1 - t) + a[y, i + 1] * t
save(rows, 'root', 84); save(normal_map(rows, 2.6), 'root-n', 78)
bark = rows[:400].copy(); n = 90; k = np.linspace(0, 1, n)[:, None, None]
bark[:n] = bark[:n] * k + bark[-n:] * (1 - k); bark = bark[:-n]
bark = np.concatenate([bark, bark[:, ::-1]], 1)  # mirrored, so it closes sideways
bark = np.asarray(Image.fromarray(np.clip(bark, 0, 255).astype(np.uint8)).resize((1024, 512), 3)).astype(np.float32)
save(bark, 'bark', 84); save(wrap_normal(bark, 2.6), 'bark-n', 78)

for name, crop in (('metro', (88, 150, 1258, 612)), ('glasshouse', (40, 86, 1304, 668)), ('emitter', (150, 0, 606, 1344)), ('lily', (60, 52, 976, 942))):
    a, _ = load(name)
    c = cutout(a, name, crop)
    if name == 'emitter':
        r, g, b = c[..., 0], c[..., 1], c[..., 2]
        glow = np.clip((g - np.maximum(r, b) - 26) / 60, 0, 1) * (g > 110) * (np.arange(c.shape[0])[:, None] < 620)
        save(c[..., :3] * nd.gaussian_filter(glow, 1)[..., None], 'emitter-e', 82)

# Plants: the photo on the left, a crown seen from above in the lower right corner.
for name, crop, crown in (('monstera', (48, 88, 980, 938), (190, 240, 850, 700)), ('glowplant', (50, 172, 950, 886), (190, 180, 830, 560))):
    a, _ = load(name)
    c = cutout(a, name, crop); whole = Image.fromarray(np.clip(c, 0, 255).astype(np.uint8))
    h = 560; w = round(whole.width * h / whole.height); sheet = np.zeros((h, w + 256, 4), np.uint8)
    sheet[:, :w] = np.asarray(whole.resize((w, h), 3))
    box = (crown[0] - crop[0], crown[1] - crop[1], crown[2] - crop[0], crown[3] - crop[1])
    top = np.asarray(whole.crop(box).resize((256, 256), 3)).copy(); yy, xx = np.mgrid[:256, :256]
    top[..., 3] = (top[..., 3] * (np.hypot(yy - 128, xx - 128) < 122)).astype(np.uint8)
    sheet[-256:, w:] = top
    save(sheet.astype(np.float32), name, 86); save(normal_map(sheet[..., :3].astype(np.float32), 2.), f'{name}-normal', 78)

# Distant quarter and its morning sky.
a, _ = load('jungle'); w_ = a.shape[1]; k = np.linspace(0, 1, 70)[None, :, None]
a[:, :70] = a[:, :70] * k + a[:, w_ - 70:] * (1 - k)
cutout(a[:, :w_ - 70], 'jungle', (0, 100, w_ - 70, 640))
a = np.asarray(Image.open(SRC / 'dawn.jpg').convert('RGB')).astype(np.float32); k = np.linspace(0, 1, 160)[None, :, None]
a[:, :160] = a[:, :160] * k + a[:, w_ - 160:] * (1 - k)
save(a[:, :w_ - 160], 'dawn', 88)

a, _ = load('rack')
a = a[98:1246, 156:601]
bad = nd.binary_dilation((np.minimum(a[..., 0], a[..., 2]) - a[..., 1]) > 22, iterations=2)
a[bad] = (8, 9, 10)
big = np.asarray(Image.fromarray(a.astype(np.uint8)).resize((416, 1024), 3)).astype(np.float32)
save(big, 'rack', 86)
r, g, b = big[..., 0], big[..., 1], big[..., 2]
light = ((np.minimum(g, b) - r > 34) & (b > 110)) | ((r - b > 60) & (r > 130))
save(big * np.clip(nd.gaussian_filter(light.astype(np.float32), .7)[..., None] * 1.8, 0, 1), 'rack-e', 84)

a, _ = load('entrance')
a = a[97:665, 52:1291]
bad = nd.binary_dilation((np.minimum(a[..., 0], a[..., 2]) - a[..., 1]) > 22, iterations=2)
idx = nd.distance_transform_edt(bad, return_distances=False, return_indices=True)
a = np.asarray(Image.fromarray(a[idx[0], idx[1]].astype(np.uint8)).resize((1280, 576), 3)).astype(np.float32)
save(a, 'entrance', 86)
save(normal_map(a, 2.4), 'entrance-n', 82)

for name, crop in (('bridge', (0, 222, 1493, 640)), ('slab', (0, 150, 1493, 606)), ('rubble', (20, 262, 1330, 562))):
    a, _ = load(name)
    c = cutout(a, name, crop)
    save(normal_map(c[..., :3], 2.2), f'{name}-n', 78)
    print(name, c.shape)

# Sky: close the ring by cross-fading the ends.
a = np.asarray(Image.open(SRC / 'sky.jpg').convert('RGB')).astype(np.float32)
w = a.shape[1]; n = 160
k = np.linspace(0, 1, n)[None, :, None]
a[:, :n] = a[:, :n] * k + a[:, w - n:] * (1 - k)
save(a[:, :w - n], 'sky', 88)
print('sky', a[:, :w - n].shape)
a = np.asarray(Image.open(SRC / 'storm.jpg').convert('RGB')).astype(np.float32)
a = a[:636]
k = np.linspace(0, 1, n)[None, :, None]
a[:, :n] = a[:, :n] * k + a[:, w - n:] * (1 - k)
save(a[:, :w - n], 'storm', 88)
print('storm', a[:, :w - n].shape)
print('skyline', sky.shape, 'ivy', ivy.shape)

# ---- mission 5 ----
for name, gain in (('rooftop', 1.), ('plaza', .92), ('stonewall', .96)):
    a = np.clip(np.asarray(Image.open(SRC / f'{name}.jpg').convert('RGB').resize((1024, 1024), 1)).astype(np.float32) * gain, 0, 255)
    save(a, name, 78); save(wrap_normal(a, 2.4), f'{name}-n', 78)

# Station gate: the two leaves, and the frame round them with a hole.
a, _ = load('gate')
leaves = np.asarray(Image.fromarray(a[195:1150, 340:915].astype(np.uint8)).resize((768, 1216), 3)).astype(np.float32)
save(leaves, 'gate', 84); save(normal_map(leaves, 2.4), 'gate-n', 78)
c = cutout(a, 'gateframe', (86, 12, 1170, 1224))
c[195 - 12:1150 - 12, 340 - 86:915 - 86, 3] = 0
save(c, 'gateframe', 84); save(normal_map(c[..., :3], 2.2), 'gateframe-n', 78)

a, _ = load('pad')
c = cutout(a, 'pad', (24, 16, 1230, 1220)); c = np.asarray(Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).resize((640, 640), 3)).astype(np.float32)
save(c, 'pad', 84)
light = (c[..., 0] > 236) & (c[..., 1] > 190) & (c[..., 0] - c[..., 2] > 60)
save(c[..., :3] * np.clip(nd.gaussian_filter(nd.binary_dilation(light, iterations=2).astype(np.float32), 1.6)[..., None] * 1.3, 0, 1), 'pad-e', 80)

a, _ = load('skyrise'); w_ = a.shape[1]; k = np.linspace(0, 1, 46)[None, :, None]
a[:, :46] = a[:, :46] * k + a[:, w_ - 46:] * (1 - k)
cutout(a[:, :w_ - 46], 'skyrise', (0, 70, w_ - 46, 800))
a = np.asarray(Image.open(SRC / 'sunrise.jpg').convert('RGB')).astype(np.float32)[:512]; w_ = a.shape[1]; k = np.linspace(0, 1, 160)[None, :, None]
a[:, :160] = a[:, :160] * k + a[:, w_ - 160:] * (1 - k)
save(a[:, :w_ - 160], 'sunrise', 88)

# Shipping container: two sides, then both ends, on one sheet.
a, _ = load('container')
# The magenta around the pictures shows between the ribs of the roof line: fill it from the metal beside it.
key = nd.binary_dilation((np.minimum(a[..., 0], a[..., 2]) - a[..., 1]) > 14, iterations=2)
idx = nd.distance_transform_edt(key, return_distances=False, return_indices=True); a = a[idx[0], idx[1]]
sheet = np.zeros((768, 1024, 3), np.float32)
put = lambda box, at: sheet.__setitem__((slice(at[1], at[3]), slice(at[0], at[2])), np.asarray(Image.fromarray(np.clip(a[box[1] + 3:box[3] - 3, box[0] + 3:box[2] - 3], 0, 255).astype(np.uint8)).resize((at[2] - at[0], at[3] - at[1]), 3)))
put((109, 25, 915, 325), (0, 0, 1024, 384)); put((110, 703, 403, 1003), (0, 384, 384, 768)); put((621, 703, 914, 1003), (384, 384, 768, 768)); put((200, 370, 460, 655), (768, 384, 1024, 768))
save(sheet, 'container', 80); save(normal_map(sheet, 3.), 'container-n', 78)

# ---- shared props ----
a = np.asarray(Image.open(SRC / 'tower.jpg').convert('RGB')).astype(np.float32)
a = np.asarray(Image.fromarray(a[4:1007, 2:1018].astype(np.uint8)).resize((1024, 1024), 3)).astype(np.float32)  # whole floors and ribs
save(a, 'tower', 80); save(wrap_normal(a, 2.), 'tower-n', 78)

# People of light: only the outline is used, ten to a strip, feet on the lower edge.
_, m = load('people')
strip = np.zeros((256, 1280, 4), np.float32); strip[..., :3] = 255
for i, (x0, x1) in enumerate([(106, 207), (252, 359), (403, 527), (570, 716), (759, 919), (959, 1091), (1131, 1295), (1334, 1491), (1535, 1691), (1746, 1886)]):
    cx = (x0 + x1) // 2; cell = m[180:668, cx - 122:cx + 122].astype(np.uint8) * 255
    strip[:, i * 128:i * 128 + 128, 3] = np.asarray(Image.fromarray(cell).resize((128, 256), 1))
save(strip, 'people', 84)

im = Image.open(SRC / 'keyart.jpg').convert('RGB')
im.resize((1440, 810), 1).save(OUT / 'keyart.webp', quality=70, method=6)
im.crop((0, 37, 2000, 1087)).resize((1200, 630), 1).save(OUT / 'share.jpg', quality=82)
