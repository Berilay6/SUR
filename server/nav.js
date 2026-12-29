// Haritadan otomatik üretilen 1 m'lik navigasyon ızgarası ve A*.
import { HALF, STEP_H, STAND_H } from '../shared/constants.js';

const MAX_DROP = 1.3;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export class Nav {
  constructor(world) {
    this.world = world;
    this.w = Math.ceil(world.map.w); this.d = Math.ceil(world.map.d);
    this.nodes = [];                       // {i, x, y, z, links: [[düğüm, maliyet]]}
    this.cells = new Map();                // hücre -> düğüm listesi (üst üste katlar için)
    this.build();
  }
  key(i, j) { return j * this.w + i; }

  // y yüksekliğinden bu hücreye geçildiğinde basılacak zemin; geçilemiyorsa null
  floorAt(x, z, y) {
    const hits = this.world.overlaps(x, y - MAX_DROP, z, HALF, MAX_DROP + STEP_H);
    let top = -Infinity;
    for (const b of hits) if (b.y1 <= y + STEP_H + 1e-3) top = Math.max(top, b.y1);
    if (top === -Infinity || !this.world.free(x, top, z, HALF, STAND_H)) return null;
    return top;
  }
  build() {
    const get = (i, j, y) => {
      if (i < 0 || j < 0 || i >= this.w || j >= this.d) return null;
      const f = this.floorAt(i + 0.5, j + 0.5, y);
      if (f === null) return null;
      const k = this.key(i, j);
      let list = this.cells.get(k);
      if (!list) this.cells.set(k, list = []);
      let n = list.find((q) => Math.abs(q.y - f) < 0.05);
      if (!n) {
        n = { i: this.nodes.length, ci: i, cj: j, x: i + 0.5, y: f, z: j + 0.5, links: [], wall: 0 };
        list.push(n); this.nodes.push(n); queue.push(n);
      }
      return n;
    };
    const queue = [];
    for (const t of [1, 2]) for (const [x, z] of this.world.map.spawns[t]) {
      const y = this.world.map.rooms.find((r) => x >= r[0] && x < r[2] && z >= r[1] && z < r[3])[4];
      get(Math.floor(x), Math.floor(z), y);
    }
    while (queue.length) {
      const n = queue.pop();
      const near = [];
      for (let q = 0; q < 8; q++) {
        const [a, b] = DIRS[q];
        if (q >= 4 && !(near[a > 0 ? 0 : 1] && near[b > 0 ? 2 : 3])) { n.wall++; continue; }
        const m = get(n.ci + a, n.cj + b, n.y);
        near[q] = m;
        if (m) n.links.push([m, q < 4 ? 1 : 1.414]); else n.wall++;
      }
    }
  }
  /** Noktaya en yakın düğüm. */
  nodeAt(x, z, y = 0, radius = 4) {
    const ci = Math.floor(x), cj = Math.floor(z);
    let best = null, bd = Infinity;
    for (let r = 0; r <= radius && !best; r++)
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        if (ci + i < 0 || ci + i >= this.w) continue;
        for (const n of this.cells.get(this.key(ci + i, cj + j)) || []) {
          const d = (n.x - x) ** 2 + (n.z - z) ** 2 + (n.y - y) ** 2 * 4;
          if (d < bd) { bd = d; best = n; }
        }
      }
    return best;
  }
  cellNode(x, z, y) {
    const ci = Math.floor(x);
    if (ci < 0 || ci >= this.w) return null;
    return (this.cells.get(this.key(ci, Math.floor(z))) || []).find((n) => Math.abs(n.y - y) <= 0.7) || null;
  }
  /** Düz çizgide yürünebilir mi? */
  walkable(a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
    if (len < 0.01) return true;
    const px = -dz / len * 0.3, pz = dx / len * 0.3;
    let y = a.y;
    for (let t = 0; t <= len; t += 0.4) {
      const x = a.x + dx * t / len, z = a.z + dz * t / len;
      const n = this.cellNode(x, z, y);
      if (!n || !this.cellNode(x + px, z + pz, y) || !this.cellNode(x - px, z - pz, y)) return false;
      y = n.y;
    }
    return Math.abs(y - b.y) < 0.7;
  }
  /** A*. seed farklı botların farklı rotalar seçmesini sağlar. Nokta listesi ya da null döner. */
  path(from, to, seed = 0) {
    if (!from || !to) return null;
    const N = this.nodes.length;
    if (!this.g) { this.g = new Float32Array(N); this.mark = new Int32Array(N); this.prev = new Int32Array(N); this.done = new Int32Array(N); this.run = 0; }
    const run = ++this.run, { g, mark, prev, done } = this;
    const heapN = [], heapF = [];
    const push = (n, f) => {
      let i = heapN.length; heapN.push(n); heapF.push(f);
      while (i) { const p = (i - 1) >> 1; if (heapF[p] <= f) break; heapN[i] = heapN[p]; heapF[i] = heapF[p]; i = p; }
      heapN[i] = n; heapF[i] = f;
    };
    const pop = () => {
      const top = heapN[0], n = heapN.pop(), f = heapF.pop(), L = heapN.length;
      if (L) {
        let i = 0;
        for (;;) {
          let c = i * 2 + 1; if (c >= L) break;
          if (c + 1 < L && heapF[c + 1] < heapF[c]) c++;
          if (heapF[c] >= f) break;
          heapN[i] = heapN[c]; heapF[i] = heapF[c]; i = c;
        }
        heapN[i] = n; heapF[i] = f;
      }
      return top;
    };
    const H = (n) => Math.hypot(n.x - to.x, n.z - to.z);
    const zone = (n) => {
      if (!seed) return 1;
      const v = Math.sin((Math.floor(n.x / 12) * 12.9898 + Math.floor(n.z / 12) * 78.233 + seed) * 43.7585) * 43758.5453;
      return 1 + (v - Math.floor(v)) * 1.6;
    };
    g[from.i] = 0; mark[from.i] = run; prev[from.i] = -1; push(from, H(from));
    while (heapN.length) {
      const n = pop();
      if (done[n.i] === run) continue;
      done[n.i] = run;
      if (n === to) {
        const raw = [];
        for (let k = to.i; k >= 0; k = prev[k]) raw.push(this.nodes[k]);
        raw.reverse();
        const out = [raw[0]];
        for (let i = 0; i < raw.length - 1;) {
          let j = Math.min(raw.length - 1, i + 14);
          while (j > i + 1 && !this.walkable(raw[i], raw[j])) j--;
          out.push(raw[j]); i = j;
        }
        return out;
      }
      const k = zone(n);
      for (const [m, c] of n.links) {
        const ng = g[n.i] + c * k * (1 + m.wall * 0.06);
        if (mark[m.i] !== run || ng < g[m.i]) { mark[m.i] = run; g[m.i] = ng; prev[m.i] = n.i; push(m, ng + H(m)); }
      }
    }
    return null;
  }
}
