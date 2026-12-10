export interface Circle { x: number; y: number; r: number; }

interface Node {
  minX: number; minY: number; maxX: number; maxY: number;
  left: number;
  right: number;
  start: number;
  count: number;
}

export class CircleBVH {
  constructor(private readonly leafSize: number = 8) {}

  private circles: readonly Circle[] = [];
  private nodes: Node[] = [];
  private items = new Int32Array(0);
  private cx = new Float64Array(0);
  private cy = new Float64Array(0);
  private root: number = -1;

  build(circles: readonly Circle[]): void {
    this.circles = circles;
    const n = circles.length;
    this.nodes = [];
    this.items = new Int32Array(n);
    this.cx = new Float64Array(n);
    this.cy = new Float64Array(n);

    for (let i = 0; i < n; i++) {
      this.items[i] = i;
      this.cx[i] = circles[i].x;
      this.cy[i] = circles[i].y;
    }
    this.root = n === 0 ? -1 : this.buildNode(0, n);

  }

  private buildNode(start: number, count: number): number {
    const index = this.nodes.length;
    this.nodes.push({ minX: 0, minY: 0, maxX: 0, maxY: 0, left: -1, right: -1, start, count });
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    let cminX = Infinity, cminY = Infinity, cmaxX = -Infinity, cmaxY = -Infinity;

    for (let k = start; k < start + count; k++) {
      const idx = this.items[k];
      const c = this.circles[idx];
      const cleft = c.x - c.r, ctop = c.y - c.r;
      const cright = c.x + c.r, cbot = c.y + c.r;
      if (cleft < minX) minX = cleft;
      if (ctop < minY) minY = ctop;
      if (cright > maxX) maxX = cright;
      if (cbot > maxY) maxY = cbot;
      if (c.x < cminX) cminX = c.x;
      if (c.y < cminY) cminY = c.y;
      if (c.x > cmaxX) cmaxX = c.x;
      if (c.y > cmaxY) cmaxY = c.y;
    }

    const node = this.nodes[index];
    node.minX = minX; node.minY = minY; node.maxX = maxX; node.maxY = maxY;

    if (count <= 1 || count < this.leafSize) return index;

    const useX: boolean = cmaxX - cminX >= cmaxY - cminY;
    const { cx, cy, items } = this;
    items.subarray(start, start + count).sort(
      //NOTE: This does in fact sort this sub-range of the items array in place.
      useX ? (a, b) => cx[a] - cx[b] : (a, b) => cy[a] - cy[b]
    );
    const mid = start + (count >> 1);
    const l = this.buildNode(start, mid - start);
    const r = this.buildNode(mid, start + count - mid);
    node.left = l;
    node.right = r;
    node.start = -1;
    return index;
  }

  queryCircle(qx: number, qy: number, qr: number, out: number[]): void {
    out.length = 0;
    if (this.root < 0) return;
    const rr = qr * qr;
    const stack: number[] = [this.root];

    while (stack.length > 0) {
      const n = this.nodes[stack.pop()!];
      const dx = qx < n.minX ? n.minX - qx : qx > n.maxX ? qx - n.maxX : 0;
      const dy = qy < n.minY ? n.minY - qy : qy > n.maxY ? qy - n.maxY : 0;
      if (dx * dx + dy * dy > rr) continue;
      if (n.left < 0) {
        for (let k = n.start; k < n.start + n.count; k++) out.push(this.items[k]);
      }
      else {
        stack.push(n.left, n.right);
      }
    }
  }

  queryPairs(onPair: (a: number, b: number) => void): void {
    if (this.root < 0) return;
    const nodes = this.nodes, items = this.items;
    const stack: number[] = [this.root, this.root];
    while (stack.length > 0) {
      const b = stack.pop()!, a = stack.pop()!;
      const na = nodes[a];
      if (a !== b) {
        const nb = nodes[b];
        if (na.maxX < nb.minX || nb.maxX < na.minX
          || na.maxY < nb.minY || nb.maxY < na.minY)
          continue;
      }

      if (a === b) {
        if (na.left < 0) {
          const end = na.start + na.count;
          for (let i = na.start; i < end; i++)
            for (let j = i + 1; j < end; j++) onPair(items[i], items[j]);
        } else {
          const l = na.left, r = na.right;
          stack.push(l, l, l, r, r, r); // (L,L), (L,R), (R,R)
        }
      } else {
        const nb = nodes[b];
        if (na.left < 0 && nb.left < 0) {
          const ae = na.start + na.count, be = nb.start + nb.count;
          for (let i = na.start; i < ae; i++)
            for (let j = nb.start; j < be; j++) onPair(items[i], items[j]);
        } else if (na.left < 0 || (nb.left >= 0 && nb.count >= na.count)) {
          stack.push(a, nb.left, a, nb.right); // Split the larger of the 2
        } else {
          stack.push(na.left, b, na.right, b);
        }
      }
    }
  }
}

