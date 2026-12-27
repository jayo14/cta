import * as THREE from 'three';

/** Halves an RGBA picture. */
function smaller(a: Uint8Array, n: number) {
  const m = n >> 1, o = new Uint8Array(m * m * 4), w = n * 4;
  for (let y = 0, k = 0; y < m; y++) for (let x = 0, i = y * 2 * w; x < m; x++, i += 8) for (let c = 0; c < 4; c++) o[k++] = (a[i + c] + a[i + 4 + c] + a[i + w + c] + a[i + w + 4 + c] + 2) >> 2;
  return o;
}

/**
 * Many pictures of one size in one texture, so that everybody can share one material. Pictures come and go by name;
 * each is uploaded alone with its smaller copies (three would build the smaller copies of all of them again every time).
 */
export class Layers {
  readonly texture = new THREE.ExternalTexture();
  private gl: WebGL2RenderingContext | null = null; private tex: WebGLTexture | null = null;
  private at = new Map<string, number>(); private users: number[] = []; private last: number[] = []; private clock = 0;
  private waiting: [number, Uint8Array][] = [];

  constructor(readonly size: number, readonly count: number, private aniso = 4) { this.users = new Array(count).fill(0); this.last = new Array(count).fill(-1); }

  /** Give the pictures a renderer; until then they wait in memory. */
  start(r: THREE.WebGLRenderer) {
    if (this.gl) return;
    const gl = (this.gl = r.getContext() as WebGL2RenderingContext), T = gl.TEXTURE_2D_ARRAY; this.tex = gl.createTexture();
    r.state.activeTexture(gl.TEXTURE0); r.state.bindTexture(T, this.tex!); gl.texStorage3D(T, Math.log2(this.size) + 1, gl.RGBA8, this.size, this.size, this.count);
    gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.REPEAT);
    const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e) gl.texParameterf(T, e.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(this.aniso, gl.getParameter(e.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    r.state.unbindTexture(); this.texture.sourceTexture = this.tex; for (const [k, a] of this.waiting) this.upload(r, k, a); this.waiting = []; this.r = r;
  }
  private r: THREE.WebGLRenderer | null = null;

  has(name: string) { return this.at.has(name); }
  /** Number of a picture that is there, else -1. */
  index(name: string) { return this.at.get(name) ?? -1; }

  /** Puts a picture in a free place, or in that of the one unused the longest. -1 when every place is in use. */
  add(name: string, data: Uint8Array, keep = false) {
    const have = this.at.get(name); if (have !== undefined) return have;
    let k = -1; for (let i = 0; i < this.count; i++) if (!this.users[i] && (k < 0 || this.last[i] < this.last[k])) { k = i; if (this.last[i] < 0) break; }
    if (k < 0) return -1;
    for (const [n, i] of this.at) if (i === k) this.at.delete(n);
    this.at.set(name, k); this.last[k] = ++this.clock; if (keep) this.users[k]++;
    if (this.r) this.upload(this.r, k, data); else this.waiting.push([k, data]);
    return k;
  }
  use(name: string) { const k = this.at.get(name); if (k !== undefined) this.users[k]++; }
  release(name: string) { const k = this.at.get(name); if (k !== undefined && this.users[k] > 0) { this.users[k]--; this.last[k] = ++this.clock; } }
  /** places nobody is using */
  get free() { return this.users.reduce((n, u) => n + (u ? 0 : 1), 0); }

  private upload(r: THREE.WebGLRenderer, k: number, a: Uint8Array) {
    const gl = this.gl!, T = gl.TEXTURE_2D_ARRAY; r.state.activeTexture(gl.TEXTURE0); r.state.bindTexture(T, this.tex!);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
    for (let l = 0, n = this.size, d = a; ; l++) { gl.texSubImage3D(T, l, 0, 0, k, n, n, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); if (n === 1) break; d = smaller(d, n); n >>= 1; }
    r.state.unbindTexture();
  }
  dispose() { this.gl?.deleteTexture(this.tex); this.gl = null; this.r = null; }
}
