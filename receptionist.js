/**
 * Receptionist: an AI salon receptionist at 2am. A phone stands on the left
 * under a crescent moon; message cubes leave its screen on a conveyor that
 * never stops, and slide into a booking tray on the right, where each one
 * flattens into a booking card on the stack. The pointer is the next
 * customer: the cubes it touches on the track are pushed, and rush to the
 * tray on a spring. The slider is how much faster a pushed cube travels.
 *
 * The pattern: dilate time, inverted. Ambient motion on the belt, a spring
 * per cube for its speed, a 700ms tween for the cube becoming a card, and a
 * hit test on the belt's top plane, which never moves.
 */
const {
  Cam, circ, facing, fillet, fit, lerp, open, poly, prism, proj, rings, rrect, run, seg, unproj,
  spring, stepS, tween, tset, tval, tdone, reducedMotion, flatDot, mk, place, pointer, put, register, disposer, solid,
} = HL;

const BS = 8, BE = 118, BY0 = 7, BY1 = 27, BZ = 6, CY = 17, CS = 11, GAP = 15, SPACE = 30, V = 5, R = 13;
const TX0 = 124, TX1 = 168, TY0 = 1, TY1 = 33, TZ = 5, SX = 146, MAXC = 6, CW = 14, CD = 10, CT = 1.6;
const JIT = [[0, 0], [1.4, -1], [-1, 1.2], [1.6, 0.6], [-1.3, -0.8], [0.7, 1.3]];
const PT = 4, PW = 34, PHT = 60, MY = 2, MZ = 76, LIFT = 7;

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let boost = value;
  const C = Cam(45, 0.5, 1.9);
  fit(C, [[-PT, 0, 0], [0, PW, 0], [-PT, 0, PHT], [-2, MY - 9, MZ + 9], [-2, MY + 9, MZ + 9], [TX1, TY1, 0], [TX1, TY0, 0], [BS - 4, BY0 - 2, 0]], 200, 166);
  const P = proj(C), front = facing(C);
  const g = mk("g", {}, svg);

  // The moon: a crescent cut from two circles, standing upright, with its thickness behind it.
  const ou = 3.4, ov = 2.8, mr = 7.4;
  const outer = run(circ(9, 44), (q) => Math.hypot(q.u - ou, q.v - ov) > mr);
  const inner = run(circ(mr, 44).map((q) => ({ u: q.u + ou, v: q.v + ov })), (q) => Math.hypot(q.u, q.v) < 9);
  const cres = outer.concat(inner.slice().reverse()).map((q) => [q.u, q.v]);
  mk("path", { d: poly(cres.map(([u, v]) => P(-4.5, MY + u, MZ + v))), class: "lo" }, g);
  const moon = mk("path", { d: poly(cres.map(([u, v]) => P(-2, MY + u, MZ + v))), class: "sil hi" }, g);

  // The phone: a filleted slab standing on its edge, screen and speaker slot on the face that looks down the belt.
  const body = fillet([[0, 0], [PW, 0], [PW, PHT], [0, PHT]], [6, 6, 6, 6], 5);
  mk("path", { d: poly(body.map(([u, v]) => P(-PT, u, v))), class: "lo" }, g);
  mk("path", { d: poly(body.map(([u, v]) => P(0, u, v))), class: "sil" }, g);
  const onFace = (ring) => poly(ring.map((q) => P(0, q.u, q.v)));
  mk("path", { d: onFace(rrect(2.6, 4, PW - 2.6, PHT - 6, 3.6, 5)), class: "nf lo" }, g);
  mk("path", { d: onFace(rrect(13, 56.6, 21, 58.2, 0.8, 3)), class: "nf lo" }, g);

  // The conveyor: far rail, belt, its roller seams, the cubes, then the near rail in front of them.
  const slab = (x0, y0, x1, y1, r, b, z0, z1) => { const [o, i] = rings(x0, y0, x1, y1, r, b); put(solid(g), prism(P, front, o, i, z0, z1)); };
  slab(BS - 4, BY0 - 2, BE + 2, BY0, 1, 0.5, 0, BZ + 2);
  slab(BS - 4, BY0, BE + 2, BY1, 3, 1.2, 0, BZ);
  const seams = mk("path", { class: "nf lo" }, g);
  const cubesG = mk("g", {}, g);
  slab(BS - 4, BY1, BE + 2, BY1 + 2, 1, 0.5, 0, BZ + 2);

  // The tray, its stack of cards, the mark on the top card, then the cubes landing on it.
  slab(TX0, TY0, TX1, TY1, 5, 2, 0, TZ);
  const cardsG = mk("g", {}, g), landG = mk("g", {}, g);
  const mark = mk("g", {}, cardsG), markL = mk("path", { class: "nf lo" }, mark), markD = flatDot(mark, C, 0.7, "dot m");
  const stack = [];
  const slotAt = (k) => [SX + JIT[k][0], CY + JIT[k][1], TZ + k * CT];
  function addCard() {
    const k = stack.length, [cx, cy, z0] = slotAt(k), [o, i] = rings(cx - CW, cy - CD, cx + CW, cy + CD, 2.5, 1);
    const el = solid(cardsG);
    put(el, prism(P, front, o, i, z0, z0 + CT));
    stack.push(el);
    cardsG.append(mark);
    const zt = z0 + CT;
    markL.setAttribute("d", seg(P(cx - 9, cy - 4, zt), P(cx + 4, cy - 4, zt)) + seg(P(cx - 9, cy, zt), P(cx - 2, cy, zt)));
    place(markD, P(cx + 8, cy + 4, zt));
  }
  addCard(); addCard();

  // A message cube: a rounded cube with three typing dots on its lid.
  function cube(x, grown) {
    const el = solid(cubesG), dots = [0, 1, 2].map(() => flatDot(el.g, C, 0.75, "dot m"));
    return { x, el, dots, pushed: false, sp: spring(V), up: spring(0), grow: tween(grown ? 1 : 0) };
  }
  function drawCube(c, cx, cy, hx, hy, z0, h) {
    const [o, i] = rings(cx - hx, cy - hy, cx + hx, cy + hy, 2.5, 1);
    put(c.el, prism(P, front, o, i, z0, z0 + Math.max(0.6, h)));
    c.dots.forEach((d, k) => place(d, P(cx, cy + (k - 1) * 3 * (hy / (CS / 2)), z0 + h)));
  }

  const belt = [18, 41, 74, 100].map((x) => cube(x, true)), landing = [];
  let over = null, travel = 0, answered = 6, sent = 2, lit = moon, said = "", last = null;

  function light(el) {
    if (el === lit) return;
    lit.classList.remove("hi"); el.classList.add("hi"); lit = el;
  }

  const B = register(stage, (dt, now) => {
    const rm = reducedMotion();
    travel += rm ? 0 : V * dt;
    const s = travel % 9; let d = "";
    for (let x = BS - 2 + s; x < BE; x += 9) d += seg(P(x, BY0 + 1, BZ), P(x, BY1 - 1, BZ));
    seams.setAttribute("d", d);

    // Speed: a pushed cube's spring heads for the boosted rate; a cube pushes the ones in front of it.
    const onTrack = over && over[0] < BE + 6;
    for (const c of belt) {
      // The touch: a cube under the customer lifts off the belt, the nearer the higher, and is pushed.
      const near = onTrack ? Math.max(0, 1 - Math.abs(c.x - over[0]) / R) : 0;
      if (near > 0) { c.pushed = true; last = c; }
      c.sp.t = c.pushed ? V * boost : V;
      c.up.t = LIFT * near;
      stepS(c.sp, dt); stepS(c.up, dt);
      c.x = rm ? (c.pushed ? Math.max(c.x, BE - 2) : c.x) : c.x + c.sp.x * dt;
    }
    for (let i = 1; i < belt.length; i++) belt[i].x = Math.max(belt[i].x, belt[i - 1].x + GAP);

    // A cube at the belt's end leaves it and starts becoming a card on the next free slot.
    while (belt.length && belt[belt.length - 1].x >= BE - 2) {
      const c = belt.pop();
      c.slot = Math.min(stack.length + landing.length, MAXC - 1);
      c.m = tween(0); tset(c.m, 1, now, 0);
      landG.append(c.el.g);
      landing.push(c);
    }
    if (!rm && (!belt.length || belt[0].x > BS + SPACE)) {
      const c = cube(BS, false);
      cubesG.prepend(c.el.g); tset(c.grow, 1, now, 0);
      belt.unshift(c); answered++;
    }

    for (const c of belt) drawCube(c, c.x, CY, CS / 2, CS / 2, BZ + Math.max(0, c.up.x), CS * tval(c.grow, now));
    for (let i = landing.length - 1; i >= 0; i--) {
      const c = landing[i], t = tval(c.m, now), [cx, cy, z0] = slotAt(c.slot);
      drawCube(c, lerp(c.x, cx, t), lerp(CY, cy, t), lerp(CS / 2, CW, t), lerp(CS / 2, CD, t), lerp(BZ + Math.max(0, c.up.x), z0, t), lerp(CS, CT, t));
      if (!tdone(c.m, now)) continue;
      c.el.g.remove(); landing.splice(i, 1); sent++;
      if (stack.length < MAXC) addCard();
    }

    // The one bright stroke: the moon at rest, else the cube nearest the customer, else the top card.
    let pick = moon;
    if (over) {
      let best = null;
      for (const c of belt) if (Math.abs(c.x - over[0]) < R && (!best || Math.abs(c.x - over[0]) < Math.abs(best.x - over[0]))) best = c;
      const flying = last && (belt.includes(last) || landing.includes(last));
      pick = best ? best.el.sil : flying ? last.el.sil : stack[stack.length - 1].sil;
    }
    light(pick);
    const text = over ? `answered ${answered} · sent ${sent}` : "rest";
    if (text !== said) { read.textContent = text; said = text; }
    return !rm || landing.length > 0;
  });
  bag.add(B.unregister);

  bag.add(pointer(stage, {
    move: (p) => {
      const w = unproj(C, p[0], p[1], BZ);
      over = w[0] > -8 && w[0] < TX1 + 6 && w[1] > -10 && w[1] < TY1 + 10 ? w : null;
      B.wake();
    },
    leave: () => { over = null; B.wake(); },
  }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => { boost = v; },
    destroy: bag.dispose,
  };
}

hairline({
  name: "receptionist",
  means: "At 2am a phone sends messages down a belt to a booking tray; the customer's touch rushes them in as booking cards.",
  rules: [1, 4, 5, 8],
  range: [2, 4, 8],
  tour: [[125, 192], [217, 237], [284, 268], null],
  mount,
});
