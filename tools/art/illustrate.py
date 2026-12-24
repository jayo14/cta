"""Turn game stills into flat, inked poster art for the loading banners and the title page.

    python tools/art/illustrate.py back   still.png  out.webp  1d3b3a,3fa58a,f6c945,fff1c2   # dark to light
    python tools/art/illustrate.py figure cutout.png out.webp                                # keeps the alpha

`back` maps brightness onto a few flat colours. `figure` keeps its own colours, cuts the shading into steps and inks the edges.
Needs numpy, opencv-python-headless and Pillow.
"""
import sys
import cv2
import numpy as np
from PIL import Image


def smooth(img, n):
    for _ in range(n): img = cv2.bilateralFilter(img, 9, 34, 9)
    return img


def steps(v, n, soft=0.12):
    """Cut 0..1 into n flat steps with a narrow blend between them, so edges are clean but not jagged."""
    x = np.clip(v, 0, 1) * n; i = np.floor(x); f = x - i
    return np.clip((i + np.clip((f - (1 - soft)) / soft, 0, 1)) / (n - 1), 0, 1)


def ink(grey, thick, cut):
    """0..1 line drawing: difference of two blurs keeps contours and drops texture."""
    g = grey.astype(np.float32) / 255
    d = cv2.GaussianBlur(g, (0, 0), thick) - 0.985 * cv2.GaussianBlur(g, (0, 0), thick * 1.7)
    return np.clip(1 - np.clip((cut - d) / 0.02, 0, 1), 0, 1)


def back(src, palette, width=1600):
    img = cv2.cvtColor(np.array(Image.open(src).convert('RGB')), cv2.COLOR_RGB2BGR)
    img = smooth(img, 5); grey = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    lo, hi = np.percentile(grey, (2, 98)); v = np.clip((grey - lo) / (hi - lo), 0, 1)
    v = cv2.GaussianBlur(steps(cv2.medianBlur((v * 255).astype(np.uint8), 7) / 255.0, 6), (0, 0), 0.7)
    cols = np.array([[int(c[i:i + 2], 16) for i in (0, 2, 4)] for c in palette.split(',')], np.float32); at = np.linspace(0, 1, len(cols))
    out = np.stack([np.interp(v, at, cols[:, k]) for k in range(3)], -1)
    line = ink(grey, 1.5, 0.0)[..., None]
    out = out * line + (out * 0.62 + cols[0] * 0.38) * (1 - line)
    # brighter and hazier toward the top, as if the sun were just out of frame
    h = np.linspace(1, 0, out.shape[0])[:, None, None]; out = out + (cols[-1] - out) * 0.22 * h
    im = Image.fromarray(out.clip(0, 255).astype(np.uint8))
    return im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)


def figure(src, height=1100):
    im = Image.open(src).convert('RGBA'); a = np.array(im.getchannel('A')); y, x = np.where(a > 8)
    im = im.crop((max(x.min() - 12, 0), max(y.min() - 12, 0), min(x.max() + 13, im.width), min(y.max() + 1, im.height)))
    px = np.array(im); a = px[..., 3].astype(np.float32) / 255; rgb = px[..., :3].copy(); rgb[a < 0.02] = 60
    rgb = smooth(rgb, 4); lab = cv2.cvtColor(rgb.astype(np.float32) / 255, cv2.COLOR_RGB2LAB)
    L = lab[..., 0] / 100; L = np.clip(L * 1.22 + 0.05, 0, 1); lab[..., 0] = 100 * (0.3 * L + 0.7 * steps(L, 9) * 0.98); lab[..., 1:] *= 1.18
    out = np.clip(cv2.cvtColor(lab, cv2.COLOR_LAB2RGB), 0, 1)
    line = ink(cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY), 1.3, 0.0)[..., None]
    out = out * (0.45 + 0.55 * line)
    # a dark contour just inside the silhouette
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)); rim = np.clip(a - cv2.erode(a, k), 0, 1); rim = cv2.GaussianBlur(rim, (0, 0), 0.8)[..., None]
    out = out * (1 - rim * 0.85) + np.array([0.09, 0.07, 0.1]) * rim * 0.85
    im = Image.fromarray(np.dstack([out * 255, a * 255]).clip(0, 255).astype(np.uint8), 'RGBA')
    return im.resize((round(im.width * height / im.height), height), Image.LANCZOS) if im.height > height else im


if __name__ == '__main__':
    kind, src, out = sys.argv[1:4]
    im = back(src, sys.argv[4]) if kind == 'back' else figure(src)
    im.save(out, quality=82, method=6); print(out, im.size)
