// art.js : the ARTIFACTS tile of the menu: a flat white composition on flat black, in the spirit of Russian constructivism and
// retro futurism: discs, half discs, rings, long bars, wedges, an orbit with its moon, a burst of rays, and a couple of thick
// gestural strokes. it is made of pure shapes, all one flat white (no gradients, no shading), and it reacts to the mouse.
//
// HOW IT WORKS, in four steps:
//   1. the picture is an <svg> whose coordinates are cells, like the other tiles: it goes from 0 to 8 across and down, so the
//      shapes always sit on an 8 x 8 grid, whatever size the tile has on the screen.
//   2. there are a fixed number of shapes (SLOTS below). every shape has a kind (disc, bar, wedge...), and a place, a turn and a
//      size. compose() picks them at random, with places on half-cell steps and turns that are the classic diagonals
//      (0, 15, 30, 45, 60, 90 degrees), which is what makes it look composed and not scattered.
//   3. MOVEMENT. a shape never jumps: every picture, its place, turn and size move a fraction of the way to where compose() said they
//      should be (the same easing as everywhere else: "1 - Math.exp(-dt / t)"). so when the composition is rearranged, the shapes
//      glide to their new places. on top of that every shape drifts a little on its own, slowly, out of step with the others.
//   4. THE MOUSE. while the mouse is over the tile (or near it) every shape reacts:
//        - PARALLAX: each shape has a "depth", and slides across the tile by an amount that depends on it, so the shapes move
//          against each other as the mouse moves, like layers of paper.
//        - TURN: the shapes turn a little, one way or the other, as the mouse goes left and right.
//        - SWELL: a shape close to the mouse grows.
//        - the composition is rearranged when the mouse arrives, and also every so often.
//
// this file does not start by itself: site.js calls startArt() when the menu opens.
// people who asked their computer for less motion get one still composition.


// ---------- settings: change these to taste ----------

const ART_SIZE = 8;                // the picture is 8 cells across and down (the viewBox below uses the same number)
const ART_PARALLAX = 0.5;          // how far (in cells) the deepest shapes slide when the mouse goes from the middle to the edge
const ART_TURN = 24;               // how far (in degrees) a shape turns when the mouse goes from the middle to the edge
const ART_SWELL = 0.3;             // how much a shape right under the mouse grows (0.3 = a third bigger)
const ART_REACH = 3;               // how far from the mouse (in cells) a shape feels it
const ART_DRIFT = 0.14;            // how far (in cells) a shape wanders on its own
const ART_REARRANGE = [14, 26];    // the composition rearranges itself after somewhere between these many seconds
const ART_FRAME_MS = 33;           // draw a new picture at most this often (33 is about 30 times a second)

// the shapes. every line is one shape: its kind, the smallest and biggest size it may have (in cells), and its depth for the parallax
// (the bigger the number, the further it slides). the order is the order of drawing: later shapes are drawn on top.
const ART_SLOTS = [
  ["half",   1.3, 2.1, 0.3],     // a half disc, the heavy shape of the composition
  ["ring",   1.0, 1.8, 0.6],
  ["bar",    2.5, 4.2, 0.9],     // the long thin bars (their "size" is half their length)
  ["bar",    1.8, 3.2, 1.2],
  ["block",  0.9, 1.5, 0.5],     // a solid rectangle
  ["wedge",  0.9, 1.6, 1.0],     // a triangle, like a prow
  ["orbit",  1.3, 2.2, 0.8],     // a tilted ring with a small moon on it
  ["burst",  1.2, 2.2, 0.4],     // rays, like a rising sun
  ["stroke", 1.2, 2.2, 0.7],     // a thick brush stroke
  ["stroke", 0.9, 1.6, 1.1],
  ["disc",   0.25, 0.55, 1.3],   // two dots and a small block
  ["disc",   0.15, 0.35, 0.2],
  ["block",  0.3, 0.6, 1.4],
];
const ART_TURNS = [0, 0, 15, -15, 30, -30, 45, -45, 60, 90];    // the turns a shape may be given (some twice, so the flat ones are more common)


// ---------- the shapes ----------
// a shape is drawn around the point (0, 0) and then moved and turned by its group's "transform". every kind says how to draw itself
// at a given size: artDraw[kind](element, size, shape) sets what the element looks like. (SVG shapes are made with createElementNS: the
// "NS" says they are svg, not html.)

const artSVG = "http://www.w3.org/2000/svg";
const artMake = (tag, attributes) => {
  const element = document.createElementNS(artSVG, tag);
  for (const name in attributes) element.setAttribute(name, attributes[name]);
  return element;
};
const artSet = (element, attributes) => { for (const name in attributes) element.setAttribute(name, attributes[name]); };

// for every kind: how to build its parts once, and how to set their sizes (size is in cells; "s" is the shape, which remembers its random thickness)
const artKinds = {
  disc:   { build: () => [artMake("circle", {})],
            draw: ([c], size) => artSet(c, { r: size }) },
  ring:   { build: () => [artMake("circle", { fill: "none", stroke: "white" })],
            draw: ([c], size, s) => artSet(c, { r: size, "stroke-width": s.thick }) },
  bar:    { build: () => [artMake("rect", {})],
            draw: ([r], size, s) => artSet(r, { x: -size, y: -s.thick / 2, width: 2 * size, height: s.thick }) },
  block:  { build: () => [artMake("rect", {})],
            draw: ([r], size, s) => artSet(r, { x: -size / 2, y: -size * s.aspect / 2, width: size, height: size * s.aspect }) },
  wedge:  { build: () => [artMake("polygon", {})],
            draw: ([p], size) => artSet(p, { points: `${-size},${size * 0.6} ${size},${size * 0.6} 0,${-size}` }) },
  half:   { build: () => [artMake("path", {})],
            draw: ([p], size) => artSet(p, { d: `M ${-size} 0 A ${size} ${size} 0 0 1 ${size} 0 Z` }) },
  orbit:  { build: () => [artMake("ellipse", { fill: "none", stroke: "white" }), artMake("circle", {})],
            draw: ([e, moon], size, s) => { artSet(e, { rx: size, ry: size * 0.32, "stroke-width": s.thick }); artSet(moon, { cx: size, r: size * 0.13 }); } },
  burst:  { build: () => [0, 1, 2, 3, 4, 5, 6].map(() => artMake("line", { stroke: "white", "stroke-linecap": "butt" })),
            draw: (lines, size, s) => lines.forEach((l, i) => {
              const angle = (-80 + i * 160 / 6) * Math.PI / 180;             // seven rays fanned out over 160 degrees, pointing up
              artSet(l, { x1: 0, y1: 0, x2: Math.sin(angle) * size, y2: -Math.cos(angle) * size, "stroke-width": s.thick });
            }) },
  stroke: { build: () => [artMake("path", { fill: "none", stroke: "white", "stroke-linecap": "round" })],
            draw: ([p], size, s) => artSet(p, { d: `M ${-size} ${size * 0.3} Q ${-size * 0.2} ${-size * 1.1} ${size} ${-size * 0.1}`, "stroke-width": s.thick * 2.4 }) },
};


// ---------- the tile ----------

function startArt() {
  const holder = document.getElementById("grid-artifacts");
  if (!holder) return;
  holder.innerHTML = '<svg viewBox="0 0 8 8" aria-hidden="true" style="overflow:hidden"></svg>';     // (overflow:hidden: a shape that reaches past the square is cut off at its edge)
  const picture = holder.firstElementChild;

  // make the shapes. each one is a group (<g>) holding its parts. "s" remembers everything about the shape: its kind, the random numbers that
  // make it different from the others (thickness, drift), where it is now (x, y, turn, size) and where it is heading (goalX...)
  const shapes = ART_SLOTS.map(([kind, smallest, biggest, depth]) => {
    const group = artMake("g", { fill: "white" });
    const parts = artKinds[kind].build();
    parts.forEach(part => group.append(part));
    picture.append(group);
    return {
      kind, smallest, biggest, depth, group, parts,
      thick: 0.1 + Math.random() * 0.14,                // how thick its lines and bars are (in cells)
      aspect: 0.4 + Math.random() * 0.5,                // for a block: how tall it is, compared to how wide
      turnWay: Math.random() < 0.5 ? -1 : 1,            // which way it turns when the mouse goes right
      // its own slow drift: a rhythm for x, y and the turn, each with a start, so the shapes move out of step
      rhythm: [0, 1, 2].map(() => ({ speed: 2 * Math.PI / (6 + Math.random() * 10), start: Math.random() * 2 * Math.PI })),
      x: 4, y: 4, turn: 0, size: 0.01,                  // where it is now: it starts as nothing in the middle, and grows into place
      goalX: 4, goalY: 4, goalTurn: 0, goalSize: 1,     // where it is heading
      swell: 1,                                         // how much it is swollen by the mouse right now
    };
  });

  // compose: give every shape a new place, turn and size to head for. places are on half-cell steps, inside the picture.
  const pick = list => list[Math.floor(Math.random() * list.length)];
  function compose() {
    for (const s of shapes) {
      s.goalX = 0.75 + Math.floor(Math.random() * 14) / 2;                 // 0.75, 1.25 ... 7.25
      s.goalY = 0.75 + Math.floor(Math.random() * 14) / 2;
      s.goalTurn = pick(ART_TURNS);
      s.goalSize = s.smallest + Math.random() * (s.biggest - s.smallest);
    }
  }

  // where the tile is on the screen (we ask the page once, and again when the window changes, because asking makes it work out its layout)
  let box = holder.getBoundingClientRect();
  addEventListener("resize", () => { box = holder.getBoundingClientRect(); });

  // ---------- the mouse ----------
  // x and y are where the mouse is, in cells (eased, so the shapes follow it smoothly). "influence" is 0 when the mouse is far away and
  // 1 when it is over the tile: every reaction is multiplied by it, so the shapes ease back to rest when the mouse leaves.
  const mouse = { goalX: 4, goalY: 4, x: 4, y: 4, near: false, influence: 0 };
  let seconds = 0, lastCompose = 0;

  addEventListener("pointermove", event => {
    mouse.goalX = (event.clientX - box.left) / box.width * ART_SIZE;
    mouse.goalY = (event.clientY - box.top) / box.height * ART_SIZE;
    const near = mouse.goalX > -ART_REACH && mouse.goalX < ART_SIZE + ART_REACH && mouse.goalY > -ART_REACH && mouse.goalY < ART_SIZE + ART_REACH;
    if (near && !mouse.near && seconds - lastCompose > 4) { compose(); lastCompose = seconds; }     // the mouse arrives: rearrange (but not more than once in 4 seconds)
    mouse.near = near;
  });
  document.documentElement.addEventListener("pointerleave", () => { mouse.near = false; });

  // ---------- one picture ----------
  function draw(dt) {
    const ease = time => 1 - Math.exp(-dt / time);                       // the share of the way to go in this step. "time" is how lazy it is (seconds)
    mouse.x += (mouse.goalX - mouse.x) * ease(0.15);
    mouse.y += (mouse.goalY - mouse.y) * ease(0.15);
    mouse.influence += ((mouse.near ? 1 : 0) - mouse.influence) * ease(0.4);
    const sideways = Math.max(-1, Math.min(1, (mouse.x - ART_SIZE / 2) / (ART_SIZE / 2)));      // -1 at the left edge, 0 in the middle, 1 at the right edge
    const down = Math.max(-1, Math.min(1, (mouse.y - ART_SIZE / 2) / (ART_SIZE / 2)));

    for (const s of shapes) {
      // glide towards the goals
      s.x += (s.goalX - s.x) * ease(0.7);
      s.y += (s.goalY - s.y) * ease(0.7);
      s.turn += (s.goalTurn - s.turn) * ease(0.7);
      s.size += (s.goalSize - s.size) * ease(0.7);

      // the shape's own drift, and the reactions to the mouse
      const [driftX, driftY, driftTurn] = s.rhythm.map(r => Math.sin(seconds * r.speed + r.start));
      const near = Math.max(0, 1 - Math.hypot(mouse.x - s.x, mouse.y - s.y) / ART_REACH) ** 2;       // 1 right under the mouse, 0 far away
      s.swell += ((1 + ART_SWELL * near * mouse.influence) - s.swell) * ease(0.25);

      const x = s.x + ART_DRIFT * driftX + ART_PARALLAX * s.depth * sideways * mouse.influence;
      const y = s.y + ART_DRIFT * driftY + ART_PARALLAX * s.depth * down * mouse.influence;
      const turn = s.turn + 4 * driftTurn + ART_TURN * s.turnWay * sideways * mouse.influence;

      artKinds[s.kind].draw(s.parts, Math.max(0.01, s.size * s.swell), s);
      s.group.setAttribute("transform", `translate(${x.toFixed(3)} ${y.toFixed(3)}) rotate(${turn.toFixed(2)})`);
    }
  }

  // ---------- start ----------
  compose();
  shapes.forEach(s => { s.x = s.goalX; s.y = s.goalY; s.turn = s.goalTurn; s.size = s.goalSize; });    // the first picture is already composed: nothing glides in at the start
  draw(0.016);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;    // one still picture is enough

  // from now on, draw a new picture over and over (see light.js for the same loop, explained). a tile that is not on show draws nothing.
  let last = null, nextCompose = ART_REARRANGE[0] + Math.random() * (ART_REARRANGE[1] - ART_REARRANGE[0]);
  function frame(now) {
    if (last === null) last = now;
    if (now - last >= ART_FRAME_MS && (!holder.checkVisibility || holder.checkVisibility())) {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      seconds += dt;
      if (seconds > nextCompose) {                                       // time to rearrange
        compose();
        lastCompose = seconds;
        nextCompose = seconds + ART_REARRANGE[0] + Math.random() * (ART_REARRANGE[1] - ART_REARRANGE[0]);
      }
      draw(dt);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
