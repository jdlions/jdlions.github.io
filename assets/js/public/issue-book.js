// 3D newspaper (WebGL). Each sheet is a mesh bent on the CPU while it turns, so
// the paper really curls instead of rotating as a flat board. World units: page
// height = 1. The spine sits at x = 0; unturned sheets lie right, turned left.
import * as T from '../../vendor/three.min.js';

const SEG = 28, ROWS = 8, GAP = 0.0016;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOut = t => 1 - Math.pow(1 - t, 4);

function gradientTexture(draw, w = 256, h = 256) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  return new T.CanvasTexture(c);
}

export class IssueBook {
  // pages: [url]; ratio: width / height; insets: px reserved for the toolbars
  constructor(canvas, { pages, cover, ratio, insets, onPage }) {
    Object.assign(this, { canvas, pages, cover, ratio, insets, onPage });
    this.count = Math.ceil(pages.length / 2);
    this.page = 0; this.zoom = 1; this.pan = { x: 0, y: 0 };
    this.tweens = new Set(); this.tilt = { x: 0, y: 0, tx: 0, ty: 0 }; this.offset = 0;
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(28, 1, .05, 50);
    this.book = new T.Group(); this.scene.add(this.book);
    this.loader = new T.TextureLoader(); this.textures = new Map();
    this.sheets = Array.from({ length: this.count }, (_, i) => this.makeSheet(i));
    this.makeShadows();
    this.resize();
    this.alive = true;
    this.frame = this.frame.bind(this); this.dirty = true; requestAnimationFrame(this.frame);
  }

  get spread() { return this.wide; }
  get turned() { return Math.ceil(this.page / 2); }

  makeSheet(index) {
    const base = new T.PlaneGeometry(this.ratio, 1, SEG, ROWS);
    const side = back => {
      const g = new T.BufferGeometry();
      g.setIndex(base.index); g.setAttribute('position', base.attributes.position);
      const uv = base.attributes.uv.clone();
      if (back) for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
      g.setAttribute('uv', uv);
      g.setAttribute('color', new T.BufferAttribute(new Float32Array(base.attributes.position.count * 3).fill(1), 3));
      const material = new T.MeshBasicMaterial({ color: 0xf4f1ea, vertexColors: true, side: back ? T.BackSide : T.FrontSide });
      const mesh = new T.Mesh(g, material); mesh.frustumCulled = false; this.book.add(mesh);
      return mesh;
    };
    const sheet = { index, t: 0, skew: 0, front: side(false), back: side(true), shaped: null };
    return sheet;
  }

  makeShadows() {
    const turnTex = gradientTexture((c, w, h) => {
      const g = c.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(.55, 'rgba(0,0,0,.22)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    }, 256, 4);
    const shade = () => {
      const m = new T.Mesh(new T.PlaneGeometry(this.ratio, 1), new T.MeshBasicMaterial({ map: turnTex, transparent: true, opacity: 0, depthWrite: false }));
      m.renderOrder = 2; this.book.add(m); return m;
    };
    this.shadeRight = shade(); this.shadeLeft = shade(); this.shadeLeft.scale.x = -1;
    this.shadeLeft.material.side = T.BackSide;
    const floorTex = gradientTexture((c, w, h) => {
      c.filter = 'blur(22px)'; c.fillStyle = 'rgba(0,0,0,.85)'; c.fillRect(w * .16, h * .16, w * .68, h * .68);
    });
    this.floor = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: floorTex, transparent: true, depthWrite: false }));
    this.floor.renderOrder = -1; this.floor.position.z = -.05; this.book.add(this.floor);
  }

  // Bend one sheet. The free edge leads the turn, the spine edge follows.
  shape(sheet) {
    const { t, skew, index } = sheet;
    const key = `${t.toFixed(4)}|${skew.toFixed(3)}`;
    if (sheet.shaped === key) return;
    sheet.shaped = key;
    const pos = sheet.front.geometry.attributes.position, cf = sheet.front.geometry.attributes.color, cb = sheet.back.geometry.attributes.color;
    const ds = this.ratio / SEG, lift = Math.sin(Math.PI * t);
    const zr = (this.count - index) * GAP, zl = (index + 1) * GAP;
    for (let r = 0; r <= ROWS; r++) {
      const v = 1 - r / ROWS, tv = clamp(t + skew * (v - .5) * lift * .35);
      const l = Math.sin(Math.PI * tv);
      let x = 0, z = zr + (zl - zr) * tv;
      for (let s = 0; s <= SEG; s++) {
        const u = s / SEG;
        const a = clamp(Math.PI * tv + l * 1.15 * (Math.pow(u, .8) - .62), 0, Math.PI);
        if (s) { x += Math.cos(a) * ds; z += Math.sin(a) * ds; }
        const i = r * (SEG + 1) + s;
        pos.setXYZ(i, x, v - .5, z);
        const gutter = 1 - .3 * Math.exp(-u * 16), bend = Math.sin(a);
        const f = gutter * (1 - .34 * bend), b = gutter * (1 - .2 * bend * (1 - u * .5));
        cf.setXYZ(i, f, f, f); cb.setXYZ(i, b, b, b);
      }
    }
    pos.needsUpdate = cf.needsUpdate = cb.needsUpdate = true;
  }

  async texture(url) {
    if (!url) return null;
    if (!this.textures.has(url)) this.textures.set(url, this.loader.loadAsync(url).then(tex => {
      tex.colorSpace = T.SRGBColorSpace; tex.minFilter = T.LinearMipmapLinearFilter;
      tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      return tex;
    }).catch(() => { this.textures.delete(url); return null; }));
    return this.textures.get(url);
  }

  async paint(mesh, url) {
    if (!url || mesh.userData.url === url) return;
    mesh.userData.url = url;
    const tex = await this.texture(url);
    if (!this.alive) return;
    if (!tex) { mesh.userData.url = null; return; }
    if (mesh.userData.url !== url) return;
    mesh.material.map = tex; mesh.material.color.set(0xffffff); mesh.material.needsUpdate = true; this.dirty = true;
  }

  async ready() { await this.paint(this.sheets[0].front, this.cover || this.pages[0]); }

  // Keep only the sheets around the reader in GPU memory.
  loadNear() {
    const at = this.turned, keep = new Set([this.cover]);
    for (const s of this.sheets) {
      const near = Math.abs(s.index - at + .5) < 2.6;
      if (near) {
        const f = this.pages[s.index * 2], b = this.pages[s.index * 2 + 1];
        keep.add(f); keep.add(b); this.paint(s.front, f); if (b) this.paint(s.back, b);
      } else for (const m of [s.front, s.back]) if (m.material.map) { m.material.map = null; m.material.color.set(0xf4f1ea); m.material.needsUpdate = true; m.userData.url = null; }
    }
    for (const [url, p] of this.textures) if (!keep.has(url)) { this.textures.delete(url); p.then(t => t?.dispose()); }
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.size = { w, h }; this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    const availW = w - this.insets.x * 2, availH = h - this.insets.top - this.insets.bottom;
    this.wide = availW / availH > this.ratio * 1.45;
    const span = this.ratio * (this.wide ? 2 : 1);
    this.pageHeightPx = Math.min(availH, availW / span);
    this.dist = h / this.pageHeightPx / (2 * Math.tan(this.camera.fov * Math.PI / 360));
    this.unit = this.pageHeightPx;               // px per world unit at the page plane, zoom 1
    this.lift = (this.insets.top - this.insets.bottom) / 2 / this.unit;
    this.camera.updateProjectionMatrix();
    this.offset = this.restOffset(); this.clampPan(); this.dirty = true;
  }

  restOffset(page = this.page) {
    const half = this.ratio / 2;
    if (this.wide) { const n = Math.ceil(page / 2); return n === 0 ? -half : n === this.count ? half : 0; }
    return page % 2 ? half : -half;
  }

  tween(ms, step, curve = ease) {
    return new Promise(resolve => {
      const t = { start: 0, ms, step, curve, resolve }; this.tweens.add(t); this.dirty = true;
    });
  }

  frame(now) {
    if (!this.alive) return;
    requestAnimationFrame(this.frame);
    for (const t of [...this.tweens]) {
      t.start ||= now;
      const p = clamp((now - t.start) / t.ms);
      t.step(t.curve(p)); this.dirty = true;
      if (p === 1) { this.tweens.delete(t); t.resolve(); }
    }
    const k = this.tilt, dx = k.tx - k.x, dy = k.ty - k.y;
    if (Math.abs(dx) + Math.abs(dy) > .0004) { k.x += dx * .08; k.y += dy * .08; this.dirty = true; }
    if (this.dirty) { this.dirty = false; this.render(); }
  }

  render() {
    let right = 0, left = 0;
    for (const s of this.sheets) {
      this.shape(s);
      const at = this.turned, moving = s.t > .001 && s.t < .999;
      s.front.visible = s.back.visible = moving || Math.abs(s.index - at + .5) < 2.6;
      if (moving) { const l = Math.sin(Math.PI * s.t); if (s.t < .5) right = Math.max(right, l); else left = Math.max(left, l); right = Math.max(right, l * (1 - s.t)); left = Math.max(left, l * s.t); }
    }
    const top = (this.count + 2) * GAP;
    this.shadeRight.position.set(this.ratio / 2, 0, top); this.shadeLeft.position.set(-this.ratio / 2, 0, top);
    // Cast shadows sit just above the resting pages; the moving sheet is higher.
    this.shadeRight.material.opacity = right * .55; this.shadeLeft.material.opacity = left * .55;
    this.shadeRight.visible = right > .01; this.shadeLeft.visible = left > .01;
    const first = this.sheets[0].t, last = this.sheets[this.count - 1].t;
    const l = -this.ratio * first, r = this.ratio * (1 - last);
    this.floor.scale.set((r - l) * 1.47, 1.47, 1); this.floor.position.x = (l + r) / 2; this.floor.position.y = -.03;
    const f = this.flight;
    const z = this.zoom, calm = 1 / z;
    this.book.position.set(this.offset, -this.lift, 0); this.book.rotation.set(this.tilt.y * calm, this.tilt.x * calm, 0); this.book.scale.setScalar(1);
    if (f) {
      this.book.position.x = f.x + (this.offset * f.s); this.book.position.y = f.y; this.book.position.z = f.z;
      this.book.scale.setScalar(f.s); this.book.rotation.set(f.rx, f.ry, f.rz); this.floor.material.opacity = f.k;
    } else this.floor.material.opacity = 1;
    this.camera.position.set(this.pan.x, this.pan.y, this.dist / z);
    this.renderer.render(this.scene, this.camera);
  }

  // Fly between a card on the page (DOMRect) and the reading position.
  fly(rect, opening) {
    const from = {
      s: rect.height / this.unit,
      x: (rect.left + rect.width / 2 - this.size.w / 2) / this.unit,
      y: (this.size.h / 2 - rect.top - rect.height / 2) / this.unit
    };
    const run = k => {
      const arc = Math.sin(Math.PI * k);
      this.flight = { k, s: from.s + (1 - from.s) * k, x: from.x * (1 - k), y: from.y * (1 - k) - this.lift * k, z: arc * .35, ry: arc * -.75, rx: arc * .22, rz: arc * .05 };
    };
    run(opening ? 0 : 1);
    return this.tween(opening ? 950 : 620, p => run(opening ? p : 1 - p), opening ? ease : ease).then(() => { if (opening) this.flight = null; });
  }

  async goTo(page, { instant = false } = {}) {
    page = clamp(page, 0, this.pages.length - 1);
    const before = this.turned, fromOffset = this.offset;
    this.page = page; const after = this.turned, to = this.restOffset();
    this.onPage?.(page); this.loadNear();
    if (this.zoom > 1) this.zoomTo(1);
    const moving = this.sheets.filter(s => (s.index < after ? 1 : 0) !== s.t);
    if (instant) { moving.forEach(s => { s.t = s.index < after ? 1 : 0; s.skew = 0; }); this.offset = to; this.dirty = true; return; }
    const forward = after >= before; if (!forward) moving.reverse();
    const gap = Math.min(70, 420 / Math.max(1, moving.length));
    this.serial = (this.serial || 0) + 1; const serial = this.serial;
    const total = moving.length ? 900 + gap * (moving.length - 1) : 420;
    const jobs = [this.tween(Math.min(total, 1100), p => { if (serial === this.serial) this.offset = fromOffset + (to - fromOffset) * p; })];
    moving.forEach((s, i) => {
      const a = s.t, b = s.index < after ? 1 : 0, skew0 = s.skew || (forward ? .5 : -.5), delay = gap * i, ms = 900 * Math.max(.45, Math.abs(b - a));
      s.job = serial;
      jobs.push(this.tween(ms + delay, () => {}, x => x));
      const all = ms + delay;
      jobs.push(this.tween(all, p => {
        if (s.job !== serial) return;
        const q = clamp((p * all - delay) / ms), e = a > 0 && a < 1 ? easeOut(q) : ease(q);
        s.t = a + (b - a) * e; s.skew = skew0 * (1 - e);
      }, x => x));
    });
    await Promise.all(jobs);
  }

  next() { return this.goTo(this.wide ? Math.min(this.turned + 1, this.count) * 2 - 1 : this.page + 1); }
  prev() { return this.goTo(this.wide ? Math.max(0, (this.turned - 1) * 2 - 1) : this.page - 1); }

  // Direct manipulation: the sheet follows the finger until release.
  dragStart(dir) {
    const sheet = this.sheets[dir > 0 ? this.turned : this.turned - 1];
    if (!sheet) return null;
    const single = !this.wide, right = this.page % 2 === 0;
    if (single && (dir > 0 ? !right : right)) return { dir, pan: true, sheet: null };
    this.serial = (this.serial || 0) + 1; sheet.job = 0;
    return { dir, sheet, base: this.offset };
  }
  dragMove(d, dx, vy) {
    if (!d) return;
    const amount = clamp(-dx * d.dir / (this.unit * this.ratio * (this.wide ? 1.7 : 1.05)));
    d.amount = amount;
    if (d.sheet) { d.sheet.t = d.dir > 0 ? amount : 1 - amount; d.sheet.skew = clamp(vy, -1, 1) * 1.1; }
    else this.offset = this.restOffset() + dx / this.unit;
    this.dirty = true;
  }
  dragEnd(d, fling) {
    if (!d) return;
    if ((d.amount || 0) > .32 || fling) return d.dir > 0 ? this.next() : this.prev();
    return this.goTo(this.page);
  }

  // ---- zoom and pan
  zoomTo(z, at) {
    z = clamp(z, 1, 5); const z0 = this.zoom, p0 = { ...this.pan };
    const p1 = at && z > 1 ? { x: at.x - (at.x - p0.x) * z0 / z, y: at.y - (at.y - p0.y) * z0 / z } : { x: 0, y: 0 };
    this.onZoom?.(z);
    return this.tween(420, p => { this.zoom = z0 + (z - z0) * p; this.pan.x = p0.x + (p1.x - p0.x) * p; this.pan.y = p0.y + (p1.y - p0.y) * p; if (z > 1) this.clampPan(); });
  }
  zoomBy(factor, at) {
    const z0 = this.zoom, z = clamp(z0 * factor, 1, 5); if (z === z0) return;
    this.pan.x = at.x - (at.x - this.pan.x) * z0 / z; this.pan.y = at.y - (at.y - this.pan.y) * z0 / z;
    this.zoom = z; if (z === 1) this.pan = { x: 0, y: 0 };
    this.clampPan(); this.onZoom?.(z); this.dirty = true;
  }
  panBy(dx, dy) { this.pan.x -= dx / (this.unit * this.zoom); this.pan.y += dy / (this.unit * this.zoom); this.clampPan(); this.dirty = true; }
  clampPan() {
    const m = 1 - 1 / this.zoom, x = this.size.w / this.unit / 2, y = this.size.h / this.unit / 2;
    this.pan.x = clamp(this.pan.x, -x * m, x * m); this.pan.y = clamp(this.pan.y, -y * m, y * m);
  }
  world(px, py) { return { x: this.pan.x + (px - this.size.w / 2) / (this.unit * this.zoom), y: this.pan.y - (py - this.size.h / 2) / (this.unit * this.zoom) }; }

  // Which page point is under a pixel? Returns { page, u, v } with v from the top.
  hit(px, py) {
    const w = this.world(px, py), x = w.x - this.offset, v = .5 - (w.y + this.lift);
    if (v < 0 || v > 1 || Math.abs(x) > this.ratio) return null;
    const n = this.turned, page = x >= 0 ? n * 2 : n * 2 - 1;
    if (page < 0 || page >= this.pages.length) return null;
    return { page, u: x >= 0 ? x / this.ratio : 1 + x / this.ratio, v };
  }
  // Pixel rectangle of a page box [x, y, w, h] in page fractions.
  rectOf(page, [x, y, w, h]) {
    const left = page % 2 ? -this.ratio : 0, s = this.unit * this.zoom;
    return { left: (left + x * this.ratio + this.offset - this.pan.x) * s + this.size.w / 2, top: (y - .5 + this.lift + this.pan.y) * s + this.size.h / 2, width: w * this.ratio * s, height: h * s };
  }
  get busy() { return this.tweens.size > 0; }

  dispose() {
    this.alive = false;
    for (const p of this.textures.values()) p.then(t => t?.dispose());
    this.book.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
    this.renderer.dispose(); this.renderer.forceContextLoss();
  }
}
