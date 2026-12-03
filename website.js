/**
 * Website: an intelligent site, as a browser window standing on a flat base.
 * The page holds three sections, each a thin plate on the window's face: a
 * hero, a column of text, and a chat widget in the lower corner. Reading the
 * page with the pointer is scrolling it: the section under the pointer lifts
 * off the page toward the reader, the scroll thumb runs to it, and the chat
 * widget, when chosen, opens into a tiny conversation whose bubbles spread
 * out from the corner, the assistant's typing dots carried along. The slider
 * is how far a section lifts, in world units.
 *
 * The pattern: one of many. Tweens for which section, a stagger by distance
 * from the launcher for the bubbles, and a hit test on the page's rest plane,
 * split into fixed regions, so a lifting plate never moves its own hit area.
 */
const {
  Cam, fillet, fit, lerp, poly, prism, proj, rings, rrect, seg, facing,
  tween, tset, tval, tdone, disposer, mk, place, pointer, put, register, solid,
} = HL;

const WW = 150, WH = 104, WT = 4, Z0 = 4, TK = 1.6, CHROME = 92;
const REST = [2, 1, 3.5];                       // hero, text, chat sit off the page by different amounts
const THUMB = [76, 76, 42, 20], TL = 24;        // the scroll thumb's centre: rest, hero, text, chat
const BOX = [[8, 52, 142, 86, 4], [8, 8, 84, 46, 3]];
const SHUT = [124, 8, 142, 22, 7], OPEN = [94, 8, 142, 50, 4];
const BUB = [[98, 40, 124, 45, 0], [112, 31, 138, 36, 1], [98, 22, 116, 27, 0]]; // [u0, v0, u1, v1, right-anchored]
const DOTS0 = [[129.5, 15], [133, 15], [136.5, 15]], DOTS1 = [[103.5, 24.5], [107, 24.5], [110.5, 24.5]];
const STEP = 45;

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let lift = value;

  // Fitted to the base and the window with a section lifted at the slider's far end.
  const C = Cam(45, 0.5, 1.55);
  const MAXY = REST[2] + 14 + TK;
  fit(C, [[-12, -14, 0], [162, 30, 0], [162, -14, 0], [-12, 30, 0], [0, -WT, Z0 + WH], [WW, -WT, Z0 + WH], [OPEN[0], MAXY, Z0 + OPEN[1]], [8, MAXY, Z0 + 8]], 200, 166);
  const P = proj(C), front = facing(C);
  const on = (u, v, y) => P(u, y, Z0 + v);
  const rr = (u0, v0, u1, v1, r, y) => poly(rrect(u0, v0, u1, v1, r, 4).map((q) => on(q.u, q.v, y)));
  const g = mk("g", {}, svg);

  // The base: a low rounded plate the window stands in.
  const [bo, bi] = rings(-12, -14, 162, 30, 10, 1.6);
  put(solid(g), prism(P, front, bo, bi, 0, Z0));

  // The window: a thin slab, its back then its face, the chrome along the top.
  const win = fillet([[0, 0], [WW, 0], [WW, WH], [0, WH]], [5, 5, 7, 7], 5);
  mk("path", { d: poly(win.map(([u, v]) => on(u, v, -WT))), class: "lo" }, g);
  mk("path", { d: poly(win.map(([u, v]) => on(u, v, 0))), class: "sil" }, g);
  mk("path", { d: seg(on(1.5, CHROME, 0), on(WW - 1.5, CHROME, 0)), class: "nf lo" }, g);
  mk("path", { d: rr(30, CHROME + 3, 118, CHROME + 9, 3, 0), class: "nf lo" }, g);
  [8, 13, 18].forEach((u) => place(mk("circle", { r: 1.2, class: "dot off" }, g), on(u, CHROME + 6, 0)));
  const thumb = mk("path", { class: "nf" }, g);

  // The sections' footprints, dashed on the page, behind the plates that leave them.
  BOX.forEach(([u0, v0, u1, v1, r]) => mk("path", { d: rr(u0, v0, u1, v1, r, 0), class: "nf dash" }, g));

  /** A section plate: its back (dim), its face (the silhouette), and what is printed on it. */
  const plate = () => ({ back: mk("path", { class: "lo" }, g), face: mk("path", { class: "sil" }, g) });
  const secs = REST.map((r) => ({ ...plate(), z: tween(r), last: null }));
  const ink = [mk("path", { class: "nf" }, g), mk("path", { class: "nf lo" }, g), mk("path", { class: "nf" }, g), mk("path", { class: "nf lo" }, g)];
  const bubs = BUB.map(() => ({ el: mk("path", { class: "nf" }, g), b: tween(0) }));
  const input = mk("path", { class: "nf lo" }, g);
  const dots = DOTS0.map(() => mk("circle", { r: 1.1, class: "dot m" }, g));
  const open = tween(0), th = tween(THUMB[0]);
  secs[2].face.classList.add("hi");             // at rest, the eye starts at the assistant

  /** Draws a plate's back and face at its lift; returns the face's height off the page. */
  function slab(s, [u0, v0, u1, v1, r], y) {
    s.back.setAttribute("d", rr(u0, v0, u1, v1, r, y));
    s.face.setAttribute("d", rr(u0, v0, u1, v1, r, y + TK));
    return y + TK;
  }

  function drawHero(y) {
    const f = slab(secs[0], BOX[0], y);
    ink[0].setAttribute("d", rr(18, 73, 92, 79, 3, f) + rr(18, 56, 44, 61, 2.5, f));
    ink[1].setAttribute("d", seg(on(18, 67, f), on(80, 67, f)) + rr(102, 58, 134, 80, 3, f));
  }
  function drawText(y) {
    const f = slab(secs[1], BOX[1], y);
    ink[2].setAttribute("d", seg(on(15, 39, f), on(52, 39, f)));
    ink[3].setAttribute("d", [76, 70, 74, 58].map((e, k) => seg(on(15, 31 - k * 6, f), on(e, 31 - k * 6, f))).join(""));
  }
  function drawChat(y, o, now) {
    const box = SHUT.map((a, k) => lerp(a, OPEN[k], o));
    const f = slab(secs[2], box, y);
    BUB.forEach(([u0, v0, u1, v1, right], k) => {
      const b = tval(bubs[k].b, now), w = (u1 - u0) * b;
      bubs[k].el.setAttribute("d", b < 0.04 ? "" : right ? rr(u1 - w, v0, u1, v1, 2.5 * b, f) : rr(u0, v0, u0 + w, v1, 2.5 * b, f));
    });
    input.setAttribute("d", o < 0.5 ? "" : rr(98, 12, lerp(98, 138, (o - 0.5) * 2), 17, 2.5, f));
    dots.forEach((el, k) => place(el, on(lerp(DOTS0[k][0], DOTS1[k][0], o), lerp(DOTS0[k][1], DOTS1[k][1], o), f)));
  }

  let lastT = null;
  const B = register(stage, (_dt, now) => {
    let moving = false;
    const busy = (tw) => { if (!tdone(tw, now)) moving = true; return tval(tw, now); };
    const ys = secs.map((s) => busy(s.z)), o = busy(open), t = busy(th);
    bubs.forEach((bb) => busy(bb.b));
    const key = [...ys, o, t, ...bubs.map((bb) => tval(bb.b, now))].join();
    if (key !== lastT) {
      lastT = key;
      drawHero(ys[0]); drawText(ys[1]); drawChat(ys[2], o, now);
      thumb.setAttribute("d", seg(on(146.5, t - TL / 2, 0), on(146.5, t + TL / 2, 0)));
    }
    return moving;
  });
  bag.add(B.unregister);

  // The page's rest plane, y = 0, solved for (u, v): it never moves, so a lifting plate cannot move its hit area.
  const o0 = on(0, 0, 0), eu = [on(1, 0, 0)[0] - o0[0], on(1, 0, 0)[1] - o0[1]], ev = [on(0, 1, 0)[0] - o0[0], on(0, 1, 0)[1] - o0[1]];
  const det = eu[0] * ev[1] - eu[1] * ev[0];
  function hit([x, y]) {
    const qx = x - o0[0], qy = y - o0[1];
    const u = (qx * ev[1] - qy * ev[0]) / det, v = (eu[0] * qy - eu[1] * qx) / det;
    if (u < -6 || u > WW + 6 || v < -2 || v > CHROME) return -1;
    return v >= 49 ? 0 : u < 89 ? 1 : 2;
  }

  let act = -1;
  const NAMES = ["hero", "copy", "chat"];
  function setActive(a) {
    if (a === act) return;
    const now = performance.now(), was = act;
    act = a;
    secs.forEach((s, i) => {
      tset(s.z, REST[i] + (i === a ? lift : 0), now, 0);
      s.face.classList.toggle("hi", a < 0 ? i === 2 : i === a);
    });
    tset(th, THUMB[a + 1], now, 0);
    if ((a === 2) !== (was === 2)) {
      const opening = a === 2;
      tset(open, opening ? 1 : 0, now, opening ? 0 : 120);
      // bubbles spread out from the launcher: nearest first on opening, farthest first on closing
      bubs.forEach((bb, k) => tset(bb.b, opening ? 1 : 0, now, opening ? 180 + (BUB.length - 1 - k) * STEP : k * STEP));
    }
    read.textContent = a < 0 ? "rest" : NAMES[a];
    B.wake();
  }

  bag.add(pointer(stage, { move: (p) => setActive(hit(p)), leave: () => setActive(-1) }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => {
      lift = v;
      if (act >= 0) { secs[act].z = tween(REST[act] + lift); B.wake(); }
    },
    destroy: bag.dispose,
  };
}

hairline({
  name: "website",
  means: "A page on a stand: the section under the pointer lifts off it, and the chat in the corner opens into a short conversation.",
  rules: [1, 2, 5, 10],
  range: [3, 8, 14],
  tour: [[192, 126], [148, 178], [236, 202], null],
  mount,
});
