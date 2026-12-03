/**
 * Inbox: an AI receptionist as a phone standing on a small plinth, a chat
 * thread of three bubbles on its screen and a speech bubble floating beside
 * it, typing. The pointer is a customer messaging: while it stays, a new
 * bubble rises into the bottom of the thread every so often, the thread slides
 * up a slot, and the oldest bubble lifts off the screen and lands flat on the
 * plinth as a booking card. Each step is one 700ms tween; the slider is the
 * wait between messages, in ms.
 *
 * The pattern: one of many, in time. A tween per message, a rest pose that is
 * already a thread mid-conversation, and a hit area taken from the rest pose.
 */
const {
  Cam, clamp, fillet, fit, lerp, poly, prism, proj, rings, rrect, seg, facing,
  tween, tset, tval, tdone, mk, place, pointer, put, register, disposer, solid,
} = HL;

const PX = 14, PB = 4, PY0 = 6, PY1 = 38, PH = 58;           // phone: face plane, thickness, width, height
const W = 17, H = 8, HC = 11, SLOT = 11, Z0 = 8, MAXP = 4;    // bubble size, card depth, thread slots
const YL = PY1 - 3.9, YR = PY0 + 4;                           // where left and right bubbles start
const CX = 42, CY = 22, JIT = [[0, 0], [1.2, -1.4], [-0.8, 1.1], [1.0, 0.9]];
const FX = 8, FY = -7, FZ = 34, FW = 20, FH = 13;             // the floating speech bubble

const bubbleShape = fillet([[0, -2.4], [3.4, 0], [W, 0], [W, H], [0, H]], [0.5, 0.8, 2.6, 2.6, 2.6], 4);
const cardShape = fillet([[0, 0.01], [3.4, 0], [W, 0], [W, HC], [0, HC]], [2.4, 0.01, 2.4, 2.4, 2.4], 4);

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let dwell = value;
  const C = Cam(45, 0.5, 2.9);
  fit(C, [[0, 0, -6], [60, 44, -6], [60, 0, -6], [0, 44, -6], [PX - PB, PY0, PH], [PX - PB, PY1, PH], [FX, FY - FW, FZ + FH + 1]], 200, 166);
  const P = proj(C), front = facing(C);
  const g = mk("g", {}, svg);

  // The plinth.
  const [bo, bi] = rings(0, 0, 60, 44, 8, 2);
  put(solid(g), prism(P, front, bo, bi, -6, 0));

  // The speech bubble beside the phone: a thick bubble, tail toward the phone, three typing dots.
  const fShape = fillet([[0, 0], [FW - 7, 0], [FW + 2, -4], [FW, 3.2], [FW, FH], [0, FH]], [3.4, 1, 0.6, 1, 3.4, 3.4], 4);
  const onF = (x) => fShape.map(([u, v]) => P(x, FY - FW + u, FZ + v));
  mk("path", { d: poly(onF(FX - 3)), class: "lo" }, g);
  const float = mk("path", { d: poly(onF(FX)), class: "sil hi" }, g);
  [-4.5, 0, 4.5].forEach((d) => place(mk("circle", { r: 1.15, class: "dot m" }, g), P(FX, FY - FW / 2 + d, FZ + FH / 2)));

  // The phone: a filleted slab on its edge; screen, speaker slot and the thread's header rule on its face.
  const body = fillet([[0, 0], [PY1 - PY0, 0], [PY1 - PY0, PH], [0, PH]], [5.5, 5.5, 5.5, 5.5], 5);
  mk("path", { d: poly(body.map(([u, v]) => P(PX - PB, PY0 + u, v))), class: "lo" }, g);
  mk("path", { d: poly(body.map(([u, v]) => P(PX, PY0 + u, v))), class: "sil" }, g);
  const onFace = (ring) => poly(ring.map((q) => P(PX, q.u, q.v)));
  mk("path", { d: onFace(rrect(PY0 + 2.4, 3.6, PY1 - 2.4, PH - 6, 3.4, 5)), class: "nf lo" }, g);
  mk("path", { d: onFace(rrect(PY0 + 12, PH - 3.2, PY1 - 12, PH - 1.8, 0.7, 3)), class: "nf lo" }, g);
  mk("path", { d: seg(P(PX, PY0 + 2.4, 47), P(PX, PY1 - 2.4, 47)), class: "nf lo" }, g);
  const threadG = mk("g", {}, g);

  // The pile of booking cards on the plinth, in front of the phone; the top one carries a dot.
  const pileG = mk("g", {}, g), pile = [];
  const pileAt = (k) => [CX + JIT[k][0], CY + JIT[k][1], k * 1.4];
  const tick = mk("circle", { r: 1.1, class: "dot m" }, pileG);
  function addCard() {
    const k = pile.length, [cx, cy, z] = pileAt(k);
    const [o, i] = rings(cx - HC / 2, cy - W / 2, cx + HC / 2, cy + W / 2, 2.4, 0.8);
    const el = solid(pileG);
    put(el, prism(P, front, o, i, z, z + 1.2));
    pile.push(el);
    pileG.append(tick);
    place(tick, P(cx + 2.5, cy + 5, z + 1.2));
  }
  addCard(); addCard();
  const morph = mk("path", { class: "sil" }, g);

  // A bubble on the screen: side 1 hangs from the left edge (the customer), 0 from the right (the reply).
  const bubbleWorld = (side, z, k) => ([u, v]) => [PX + 0.05, side ? YL - u * k : YR + u * k, z + v * k];
  function makeBubble(side) {
    return { side, o: mk("path", { class: "nf sil" }, threadG), line: mk("path", { class: "nf lo" }, threadG) };
  }
  function drawBubble(b, z, k) {
    const w = bubbleWorld(b.side, z, k);
    b.o.setAttribute("d", poly(bubbleShape.map((p) => P(...w(p)))));
    b.line.setAttribute("d", seg(P(...w([3.4, H / 2])), P(...w([W - (b.side ? 6 : 4), H / 2]))));
  }
  const thread = [makeBubble(1), makeBubble(0), makeBubble(1)];  // newest first
  thread.forEach((b, i) => drawBubble(b, Z0 + SLOT * i, 1));
  morph.setAttribute("d", "");

  let lit = float, over = false, cyc = null, nextAt = 0, msgs = 3, booked = 2;
  function light(el) { if (el !== lit) { lit.classList.remove("hi"); el.classList.add("hi"); lit = el; } }
  function say() { read.textContent = over ? `msg ${msgs} · booked ${booked}` : "rest"; }

  function start(now) {
    const nb = makeBubble(thread[0].side ? 0 : 1);
    const old = thread[2];
    old.o.remove(); old.line.remove();
    cyc = { nb, old, slot: Math.min(pile.length, MAXP - 1), tw: tween(0) };
    tset(cyc.tw, 1, now, 0);
    light(nb.o);
  }
  function frame(t) {
    drawBubble(cyc.nb, lerp(4, Z0, t), lerp(0.25, 1, t));
    drawBubble(thread[0], Z0 + SLOT * t, 1);
    drawBubble(thread[1], Z0 + SLOT * (1 + t), 1);
    // the oldest bubble, from its place at the top of the thread to a card lying on the pile
    const from = bubbleWorld(cyc.old.side, Z0 + SLOT * 2, 1), [cx, cy, z] = pileAt(cyc.slot);
    // first it lifts straight off the screen, then tips forward and drops flat; the card keeps the bubble's handedness
    const lift = clamp(t / 0.3, 0, 1), fall = clamp((t - 0.3) / 0.7, 0, 1), m = cyc.old.side ? -1 : 1;
    const pts = bubbleShape.map((p, i) => {
      const a = from(p), c = cardShape[i];
      const a2 = [a[0] + 9 * lift, a[1], a[2]];
      const b = [cx + (c[1] - HC / 2), cy + m * (c[0] - W / 2), z + 1.2];
      return P(lerp(a2[0], b[0], fall), lerp(a2[1], b[1], fall), lerp(a2[2], b[2], fall));
    });
    morph.setAttribute("d", poly(pts));
  }
  function finish(now) {
    thread.pop(); thread.unshift(cyc.nb);
    morph.setAttribute("d", "");
    if (pile.length < MAXP) addCard();
    msgs++; booked++; cyc = null; nextAt = now + dwell;
    say();
  }

  const B = register(stage, (_dt, now) => {
    if (cyc) {
      frame(tval(cyc.tw, now));
      if (tdone(cyc.tw, now)) finish(now);
    }
    if (!cyc && over && now >= nextAt) start(now);
    if (!cyc && !over) light(float);
    return !!cyc || over;
  });
  bag.add(B.unregister);

  // The hit area: the box round the rest pose, which never moves.
  const rest = [[0, 0, -6], [60, 44, -6], [60, 0, 0], [0, 44, 0], [PX, PY0, PH], [PX, PY1, PH], [FX, FY - FW, FZ + FH], [FX, FY, FZ]].map((p) => P(...p));
  const xs = rest.map((p) => p[0]), ys = rest.map((p) => p[1]);
  const box = [Math.min(...xs) - 6, Math.min(...ys) - 6, Math.max(...xs) + 6, Math.max(...ys) + 6];
  const inside = ([x, y]) => x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3];

  bag.add(pointer(stage, {
    move: (p) => { const was = over; over = inside(p); if (over !== was) { say(); B.wake(); } },
    leave: () => { over = false; say(); B.wake(); },
  }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => { dwell = v; },
    destroy: bag.dispose,
  };
}

hairline({
  name: "inbox",
  means: "A phone keeps a chat thread going; while a customer messages, the oldest bubble drops onto the base as a booking card.",
  rules: [4, 5, 8, 10],
  range: [2600, 1700, 1000],
  tour: [[232, 72], [167, 137], [224, 241], null],
  mount,
});
