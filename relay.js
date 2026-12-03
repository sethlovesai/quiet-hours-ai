/**
 * Relay: tailored automation as six small cubes, each hovering over its own
 * pad, linked step to step by dashed runs on the ground. Each run starts at a
 * dim port by its pad. The cube under the pointer lights and lifts; a pulse
 * leaves its port and travels down every run after it, and each cube it
 * reaches rises a little, staggered outwards from the one touched. The cubes
 * before it stay where they were. The slider is the stagger, in ms per step.
 *
 * The pattern: one of many. Tweens for the lift and the pulse, a stagger by
 * distance, and a hit test on each cube's rest centre on screen, so a cube
 * rising out from under the pointer cannot change the choice.
 */
const {
  Cam, clamp, facing, fit, hull, lerp, prism, proj, ringAt, rings, seg,
  tdone, tset, tval, tween, disposer, flatDot, mk, place, pointer, put, register, solid,
} = HL;

const N = 6, HS = 7.5, CH = 15, PH = 9, PT = 1.4, LIFT = 7, NEXT = 3.5, HOP = 220;
// the steps, in flow order: an uneven staircase that runs left to right across the frame
const POS = [[0, 72], [38, 72], [38, 38], [80, 38], [80, 4], [116, 4]];
// rest hover above each pad: a gentle, uneven wave
const REST = [5, 2.5, 6, 3, 7, 3.5];

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let step = value;

  // fitted with the highest cube lifted, so no pose leaves the frame
  const C = Cam(45, 0.5, 2.35);
  const top = Math.max(...REST) + LIFT + CH;
  const box = POS.flatMap(([x, y]) => [[x - PH, y - PH, 0], [x + PH, y + PH, 0], [x - PH, y + PH, 0], [x + PH, y - PH, 0], [x - HS, y - HS, top]]);
  fit(C, box, 200, 170);
  const P = proj(C), front = facing(C);
  const g = mk("g", {}, svg);

  // What covers the ground: each pad, and each cube over every height it can take. A pulse travels only
  // the stretch of its run that none of them covers, so it never slides under a solid.
  const covers = POS.flatMap(([x, y], i) => {
    const pr = rings(x - PH, y - PH, x + PH, y + PH, 3, 1.2)[0], cr = rings(x - HS, y - HS, x + HS, y + HS, 2.6, 1.3)[0];
    return [hull(ringAt(P, pr, 0).concat(ringAt(P, pr, PT))), hull(ringAt(P, cr, REST[i]).concat(ringAt(P, cr, REST[i] + LIFT + CH)))];
  });
  const inside = ([px, py], h) => h.every((a, k) => { const b = h[(k + 1) % h.length]; return (b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]) >= 0; })
    || h.every((a, k) => { const b = h[(k + 1) % h.length]; return (b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]) <= 0; });
  function open1(ax, ay, bx, by) {
    let best = [0.4, 0.6], cur = -1;
    for (let k = 0; k <= 60; k++) {
      const u = k / 60, free = !covers.some((h) => inside(P(lerp(ax, bx, u), lerp(ay, by, u), 0), h));
      if (free && cur < 0) cur = u;
      if ((!free || k === 60) && cur >= 0) { const end = free ? u : u - 1 / 60; if (end - cur > best[1] - best[0]) best = [cur, end]; cur = -1; }
    }
    return [best[0] + 0.03, best[1] - 0.03];
  }

  // The ground layer: dashed runs between pad centres, and one port dot per run.
  // Painted first, so every pad and cube covers what lies under it.
  const runs = [];
  const ground = mk("g", {}, g);
  for (let j = 0; j < N - 1; j++) {
    const [ax, ay] = POS[j], [bx, by] = POS[j + 1], [u0, u1] = open1(ax, ay, bx, by);
    mk("path", { d: seg(P(ax, ay, 0), P(bx, by, 0)), class: "nf dash" }, ground);
    const from = [lerp(ax, bx, u0), lerp(ay, by, u0)], to = [lerp(ax, bx, u1), lerp(ay, by, u1)];
    const dot = flatDot(ground, C, 1.4, "dot off");
    runs.push({ from, to, dot, u: tween(0), last: -1 });
  }

  // Pads and cubes, back to front by x + y.
  const order = POS.map((_, i) => i).sort((a, b) => POS[a][0] + POS[a][1] - (POS[b][0] + POS[b][1]));
  const cubes = new Array(N);
  for (const i of order) {
    const [x, y] = POS[i];
    const [po, pi] = rings(x - PH, y - PH, x + PH, y + PH, 3, 1.2);
    const pad = solid(g);
    put(pad, prism(P, front, po, pi, 0, PT));
    pad.sil.classList.add("lo");
    const [co, ci] = rings(x - HS, y - HS, x + HS, y + HS, 2.6, 1.3);
    const el = solid(g);
    cubes[i] = { el, co, ci, z: tween(REST[i]), last: -1 };
  }

  function drawCube(i, z) {
    const c = cubes[i];
    if (Math.abs(z - c.last) < 0.01) return;
    c.last = z;
    put(c.el, prism(P, front, c.co, c.ci, z, z + CH));
  }
  function drawRun(r, u) {
    if (Math.abs(u - r.last) < 0.001) return;
    r.last = u;
    place(r.dot, P(lerp(r.from[0], r.to[0], u), lerp(r.from[1], r.to[1], u), 0));
  }

  // Hit: the cube whose REST centre on screen is nearest the pointer, within reach.
  const centres = POS.map(([x, y], i) => P(x, y, REST[i] + CH / 2));
  const reach = Math.hypot(...[0, 1].map((k) => P(HS, 0, 0)[k] - P(0, 0, 0)[k])) * 1.9;
  function hit([sx, sy]) {
    let best = -1, bd = reach;
    centres.forEach(([cx, cy], i) => { const d = Math.hypot(sx - cx, sy - cy); if (d < bd) { bd = d; best = i; } });
    return best;
  }

  const B = register(stage, (_dt, now) => {
    let moving = false;
    cubes.forEach((c, i) => { drawCube(i, tval(c.z, now)); if (!tdone(c.z, now)) moving = true; });
    runs.forEach((r) => { drawRun(r, tval(r.u, now)); if (!tdone(r.u, now)) moving = true; });
    return moving;
  });
  bag.add(B.unregister);

  let act = -2;
  const pad2 = (n) => String(n).padStart(2, "0");
  /** Lights step a and sends the pulse down the runs after it; -1 lets the flow settle back. */
  function setActive(a) {
    if (a === act) return;
    const now = performance.now(), from = a >= 0 ? a : Math.max(act, 0);
    act = a;
    cubes.forEach((c, i) => {
      const d = Math.abs(i - from);
      const z = a < 0 || i < a ? REST[i] : i === a ? REST[i] + LIFT : REST[i] + NEXT;
      tset(c.z, z, now, i > a && a >= 0 ? (d - 1) * step + HOP : d * step);
      c.el.sil.classList.toggle("hi", a < 0 ? i === 0 : i === a);
    });
    runs.forEach((r, j) => {
      const on = a >= 0 && j >= a;
      tset(r.u, on ? 1 : 0, now, Math.abs(j - from) * step);
      r.dot.setAttribute("class", on ? "dot m" : "dot off");
    });
    read.textContent = a < 0 ? "rest" : a === N - 1 ? pad2(N) : pad2(a + 1) + "→" + pad2(N);
    B.wake();
  }
  setActive(-1);

  bag.add(pointer(stage, { move: (p) => setActive(hit(p)), leave: () => setActive(-1) }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => { step = clamp(v, 0, 200); },
    destroy: bag.dispose,
  };
}

hairline({
  name: "relay",
  means: "Six steps of a workflow: the one under the pointer lights, and a pulse runs down the line to every step after it.",
  rules: [1, 2, 4, 8],
  range: [30, 60, 100],
  tour: [[130, 150], [220, 160], [300, 130], null],
  mount,
});
