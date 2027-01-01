// 商品写真を貼ったクッション・マット・バッグの3D。ページの表示が終わってから読み込む
import { WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, BufferGeometry, BufferAttribute, MeshStandardMaterial, MeshBasicMaterial, PlaneGeometry, CanvasTexture, TextureLoader, SRGBColorSpace, DoubleSide, HemisphereLight, DirectionalLight, Raycaster, Vector2, Vector3 } from 'three';

// 形と写真は商品ごとに /3d/p/<id>.json と /3d/t/*.webp に分けてある（開いた商品の分だけ読む）
const N = 56;
const mix = (a, b, t) => a + (b - a) * t;
function along(p, t, axis) { // axis の向きに t だけ進んだ所の点
  const v = mix(p[0][axis], p[p.length - 1][axis], t);
  let i = 1; while (i < p.length - 1 && p[i][axis] < v) i++;
  const k = (v - p[i - 1][axis]) / (p[i][axis] - p[i - 1][axis]), o = mix(p[i - 1][1 - axis], p[i][1 - axis], k);
  return axis ? [o, v] : [v, o];
}
function uvAt(f, u, v) { // 4つの辺から中の点を決める（v は上が0）
  const T = along(f.top, u, 0), B = along(f.bottom, u, 0), L = along(f.left, v, 1), R = along(f.right, v, 1);
  const a = f.top[0], b = f.top[f.top.length - 1], c = f.bottom[0], d = f.bottom[f.bottom.length - 1];
  // ふちの曲がりは、ふちの近くだけに効かせる（中の丸いロゴをゆがませない）
  const e = (x, n) => x ** 3 * n, q = i => mix(mix(a[i], b[i], u), mix(c[i], d[i], u), v)
    + e(1 - v, T[i] - mix(a[i], b[i], u)) + e(v, B[i] - mix(c[i], d[i], u)) + e(1 - u, L[i] - mix(a[i], c[i], v)) + e(u, R[i] - mix(b[i], d[i], v));
  return [q(0) / f.size[0], 1 - q(1) / f.size[1]];
}
function side(f, s) { // s=1 表 / -1 裏
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    // 端ほど細かく分ける
    const x = Math.sin((i / N - .5) * Math.PI), y = -Math.sin((j / N - .5) * Math.PI);
    const ex = 1 - x * x, ey = 1 - y * y, r = Math.hypot(x, y);
    const wr = Math.sin(Math.atan2(y, x) * 14 + r * 3) * .016 * Math.max(0, r - .75) * Math.sqrt(ex * ey) * 4;
    pos.push(x * (1 - .075 * ey), y * (1 - .075 * ex), s * (.37 * Math.pow(ex * ey, .46) + wr));
    uv.push(...uvAt(f, s > 0 ? (x + 1) / 2 : (1 - x) / 2, (1 - y) / 2));
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
    idx.push(...(s > 0 ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx); g.computeVertexNormals(); g.userData.base = new Float32Array(pos);
  return g;
}

function matSide(P, f, s) { // 平らなマット。ふちだけ丸く落とす
  const pos = [], uv = [], idx = [], [w, h] = P.mat, o = P.faces[0]; // 裏の形も、表の輪郭に合わせる
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = Math.sin((i / N - .5) * Math.PI), y = -Math.sin((j / N - .5) * Math.PI), v = (1 - y) / 2;
    const z = s * .004 + s * .03 * Math.pow((1 - x ** 2) * (1 - y ** 2), .16);
    if (f.yt) {
      const n = s > 0 ? i : N - i, py = mix(o.yt[i], o.yb[i], v), t = Math.min(...o.yt), b = Math.max(...o.yb);
      pos.push(x * w / 2, (.5 - (py - t) / (b - t)) * h, z);
      uv.push(mix(f.x[0], f.x[1], (s * x + 1) / 2) / f.size[0], 1 - mix(f.yt[n], f.yb[n], v) / f.size[1]);
    } else { pos.push(x * w / 2, y * h / 2, z); uv.push((s * x + 1) / 2, 1 - v); }
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
    idx.push(...(s > 0 ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx); g.computeVertexNormals(); g.userData.base = new Float32Array(pos);
  return g;
}

// 布のバッグ。写真は 表・裏・右・左・底 の順
function bag(tex, mat) {
  const W = 1.5, H = 1.72, D = .64, out = [], M = 16;
  const wall = (w, h, t, puff) => {
    const g = new PlaneGeometry(w, h, M, M), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) / w * 2, y = p.getY(i) / h * 2; p.setZ(i, puff * (1 - x * x) * (1 - y * y * .6) * (y > 0 ? 1 - y * y * y : 1)); }
    g.computeVertexNormals(); const m = new Mesh(g, mat({ map: t, side: DoubleSide })); out.push(m); return m;
  };
  wall(W, H, tex[0], .05).position.z = D / 2;
  const b = wall(W, H, tex[1], .04); b.position.z = -D / 2; b.rotation.y = Math.PI;
  const r = wall(D, H, tex[2], -.05); r.position.x = W / 2; r.rotation.y = Math.PI / 2;
  const l = wall(D, H, tex[3], -.05); l.position.x = -W / 2; l.rotation.y = -Math.PI / 2;
  const u = wall(W, D, tex[4], 0); u.position.y = -H / 2; u.rotation.x = Math.PI / 2;
  // 表の持ち手（裏の持ち手は写真に写っている）
  const pos = [], idx = [], K = 40, hw = .075;
  for (let i = 0; i <= K; i++) {
    const a = Math.PI * i / K, x = -Math.cos(a), y = Math.pow(Math.sin(a), .62), wx = hw * Math.sin(a) ** .5 * Math.sign(x || 1) * Math.abs(x) ** 2, nx = -Math.cos(a), ny = Math.sin(a), e = Math.max(.35, 1);
    for (const s of [-1, 1]) pos.push(x * .42 + s * hw * nx * e, H / 2 - .1 + y * .52 + s * hw * ny * Math.min(1, y * 1.2), D / 2 - .03 - .05 * y);
    if (i < K) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); g.computeVertexNormals();
  out.push(new Mesh(g, mat({ color: 0xd9aca0, side: DoubleSide }))); return out;
}

export async function open3d(box, id, onZoom = () => {}) {
  const P = await fetch(`/3d/p/${id}.json`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
  const mat = P.mat, sack = P.kind === 'b', faces = P.faces, canvas = box.querySelector('canvas'), still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const R = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  const load = new TextureLoader(), cloth = o => new MeshStandardMaterial({ roughness: .95, ...o });
  const tex = await Promise.all(faces.map(f => load.loadAsync(`/3d/t/${f.src}.webp`)));
  tex.forEach(t => { t.colorSpace = SRGBColorSpace; t.anisotropy = Math.min(8, R.capabilities.getMaxAnisotropy()); });
  const scene = new Scene(), cam = new PerspectiveCamera(30, 1, .1, 30), c = new Group();
  scene.add(new HemisphereLight(0xffffff, mat || sack ? 0xe4e6ea : 0xc9b9a2, mat || sack ? 1.9 : 1.55));
  const sun = new DirectionalLight(mat || sack ? 0xf4f8ff : 0xfff4e2, mat || sack ? 2.1 : 2.5); sun.position.set(-3.2, 3.2, 3); scene.add(sun);
  const back = new DirectionalLight(0xffffff, .5); back.position.set(3, 1, -4); scene.add(back);
  const geo = sack ? [] : faces.map((f, i) => mat ? matSide(P, f, i ? -1 : 1) : side(f, i ? -1 : 1));
  const mesh = sack ? bag(tex, cloth) : geo.map((g, i) => new Mesh(g, cloth({ map: tex[i] })));
  c.add(...mesh); scene.add(c); if (sack) { c.scale.setScalar(.92); mesh.forEach(m => { m.position.y -= .16; }); }
  // 床の影
  const k = document.createElement('canvas'); k.width = k.height = 128;
  const x = k.getContext('2d'), gr = x.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, 'rgba(70,50,30,.42)'); gr.addColorStop(.5, 'rgba(70,50,30,.16)'); gr.addColorStop(1, 'rgba(70,50,30,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const sh = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: new CanvasTexture(k), transparent: true, depthWrite: false }));
  const floor = new Group(); // マットは床（floor）の上で回す
  if (mat) { floor.add(c, sh); scene.add(floor); sh.position.z = -.05; sh.scale.set(mat[0] * 1.32, mat[1] * 1.5, 1); }
  else { sh.rotation.x = -Math.PI / 2; sh.position.y = -1.13; scene.add(sh); }
  cam.position.set(0, .5, mat ? 5.4 : 5.75); cam.lookAt(0, mat ? 0 : -.14, 0);

  const home = mat ? { y: -.32, x: .85 } : { y: -.45, x: .05 }, min = mat ? .05 : sack ? -1.3 : -.7, max = mat ? 1.3 : .9;
  let ry = still ? home.y : home.y - 1.75, rx = home.x, ty = home.y, tx = home.x, flip = 0, tflip = 0, bent = 0, dent = 0, dv = 0, hit = new Vector3(), face = 0, raf = 0, live = true, down = null, last = 0;
  // 拡大：z=倍率、off=画面のずれ（px）。指やマウスのある所を中心に大きくする
  const MAX = 3.5; let z = 1, tz = 1, ox = 0, oy = 0, tox = 0, toy = 0; const fingers = new Map(); let pinch = null;
  function zoomTo(n, px = 0, py = 0) { // px,py は画面の中心からの位置
    n = Math.max(1, Math.min(MAX, n)); move((tox + px) * n / tz - px, (toy + py) * n / tz - py, n); onZoom(n > 1.01, n < MAX - .01);
  }
  function move(a, b, n = tz) {
    const w = box.clientWidth / 2 * (n - 1), h = box.clientHeight / 2 * (n - 1);
    canvas.style.touchAction = n > 1.01 ? 'none' : 'pan-y'; // 等倍のときは、指の上下でページが動く
    tz = n; tox = Math.max(-w, Math.min(w, a)); toy = Math.max(-h, Math.min(h, b)); go();
  }
  const gap = () => { const [a, b] = [...fingers.values()], r = canvas.getBoundingClientRect(); return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2 - r.left - r.width / 2, y: (a.y + b.y) / 2 - r.top - r.height / 2 }; };
  canvas.onwheel = e => {
    const n = Math.max(1, Math.min(MAX, tz * Math.exp(-e.deltaY * (e.ctrlKey ? .012 : .0022))));
    if (n === tz) { if (e.ctrlKey) e.preventDefault(); return; } // これ以上変わらないときは、ページを動かす
    if (!e.ctrlKey && tz < 1.01) return; // 等倍のときのホイールは、ページを動かすのに使う
    e.preventDefault(); const r = canvas.getBoundingClientRect(); zoomTo(n, e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2);
  };
  function press() {
    const bend = mat ? Math.sin(flip) * .16 : 0; bent = bend;
    geo.forEach((g, n) => {
      const p = g.attributes.position.array, b = g.userData.base;
      for (let i = 0; i < p.length; i += 3) {
        const d = (b[i] - hit.x) ** 2 + (b[i + 1] - hit.y) ** 2;
        const w = dent * Math.exp(-d * (mat ? 22 : 6)) * (n === face ? 1 : -.12), pull = n === face ? w * .22 : 0;
        p[i] = b[i] + (hit.x - b[i]) * pull; p[i + 1] = b[i + 1] + (hit.y - b[i + 1]) * pull; p[i + 2] = b[i + 2] * (1 - w * (mat ? .95 : 1.05)) + bend * b[i] * b[i];
      }
      g.attributes.position.needsUpdate = true; g.computeVertexNormals();
    });
  }
  function draw(t) {
    raf = 0; if (!live) return;
    const dt = Math.min(.033, (t - last) / 1000 || .016); last = t;
    const e = 1 - Math.exp(-dt * (down ? 18 : 4.5)); ry += (ty - ry) * e; rx += (tx - rx) * e; flip += (tflip - flip) * Math.min(1, dt * 3.6); if (Math.abs(tflip - flip) < .002) flip = tflip;
    const q = 1 - Math.exp(-dt * (pinch ? 30 : 12)); z += (tz - z) * q; ox += (tox - ox) * q; oy += (toy - oy) * q;
    const zooming = Math.abs(tz - z) > .001 || Math.abs(tox - ox) > .2 || Math.abs(toy - oy) > .2;
    if (!zooming) { z = tz; ox = tox; oy = toy; }
    cam.zoom = z; cam.setViewOffset(box.clientWidth, box.clientHeight, ox, oy, box.clientWidth, box.clientHeight);
    const moving = Math.abs(dent) > .002 || Math.abs(dv) > .01 || down?.hold;
    if (moving) { const goal = down?.hold ? 1 : 0; dv += ((goal - dent) * 190 - dv * 13) * dt; dent += dv * dt; press(); } else if (dent || flip !== tflip || bent) { dent = dv = 0; press(); }
    if (mat) {
      floor.rotation.set(-rx, 0, ry); c.rotation.y = flip; c.position.z = Math.sin(flip) * mat[0] * .5;
    } else { c.rotation.set(rx, ry, 0); sh.scale.set(2.3 * Math.abs(Math.cos(ry)) + .9 * Math.abs(Math.sin(ry)) + .3, .9 * Math.abs(Math.cos(ry)) + 2.3 * Math.abs(Math.sin(ry)) + .3, 1); }
    R.render(scene, cam); box.dataset.frames = +(box.dataset.frames || 0) + 1;
    if (moving || zooming || Math.abs(ty - ry) > .001 || Math.abs(tx - rx) > .001 || flip !== tflip || bent) go();
  }
  const go = () => { if (!raf && live) raf = requestAnimationFrame(draw); };
  const size = () => { const w = box.clientWidth, h = box.clientHeight; R.setPixelRatio(Math.min(2, devicePixelRatio)); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); move(tox, toy); };
  const ro = new ResizeObserver(size); ro.observe(box);
  const ray = new Raycaster();
  canvas.onpointerdown = e => {
    canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size > 1) { down = null; if (fingers.size === 2) pinch = gap(); return go(); }
    const b = canvas.getBoundingClientRect();
    ray.setFromCamera(new Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), cam);
    const h = ray.intersectObjects(mesh)[0]; down = { x: e.clientX, y: e.clientY, far: 0, hold: !!h && !mat && !sack };
    if (h) { hit = c.worldToLocal(h.point.clone()); face = mesh.indexOf(h.object); } go();
  };
  canvas.onpointermove = e => {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && fingers.size === 2) { const n = gap(); zoomTo(tz * n.d / pinch.d, n.x, n.y); move(tox - (n.x - pinch.x), toy - (n.y - pinch.y)); pinch = n; return; }
    if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; down.far += Math.hypot(dx, dy); down.x = e.clientX; down.y = e.clientY;
    if (down.far > 6) down.hold = false; ty += dx * .011 / Math.sqrt(tz); tx = Math.max(min, Math.min(max, tx + dy * (mat ? -.008 : .008))); go();
  };
  canvas.onpointerup = canvas.onpointercancel = e => { fingers.delete(e.pointerId); if (fingers.size < 2) pinch = null; if (down?.hold && dent < .5) dv = Math.max(dv, 9); down = null; go(); };
  size();
  return {
    turn(back) { if (mat) { tflip = back ? Math.PI : 0; tx = home.x; return go(); } const goal = back ? Math.PI - .45 : -.45; ty = goal + Math.round((ty - goal) / (2 * Math.PI)) * 2 * Math.PI; tx = .05; go(); },
    zoom(k) { zoomTo(tz * k); },
    step(d) { ty += d; go(); },
    close() { live = false; cancelAnimationFrame(raf); ro.disconnect(); mesh.forEach(m => { m.geometry.dispose(); m.material.dispose(); }); tex.forEach(t => t.dispose()); R.dispose(); },
  };
}
