// lava.js : a white lava lamp behind a page: one large, shapeless blob ("the glob") sitting over a word or logo, slowly
// changing shape. it is built from several soft blobs that stay close together, drift around each other, reach out and
// pull back in, so the whole thing bulges, stretches and folds like real lava.
//
// THE TWO SITES USE THE SAME FILE. each lava lamp is a <canvas class="lava"> and its tag tells it what to do, with these optional notes:
//   data-over="some-id"   the glob sits over the element with this id (the title, a logo). leave it out: the middle of the page.
//   data-scale="1.5"      how big the glob is, compared to normal (1). 1.5 is half as big again, 0.5 is half the size.
//   data-bubbles="16"     how many small bubbles keep rising out of the glob (see BUBBLES below). leave it out: no bubbles.
//
// THE MOUSE
//   - move the mouse over the page: the glob leans towards it, and bulges out to meet it when it gets close.
//   - click: a drop breaks off the glob, floats out towards where you clicked, and slowly drifts back and melts in again.
//   - drag (press, move, hold): the glob follows the mouse, stretching like taffy, and settles back when you let go.
//
// HOW IT WORKS, in five steps:
//   1. there is a list of blobs. each has a size and its own slow rhythm. its position comes from sin():
//      sin() goes smoothly up and down between -1 and 1, for ever, so a blob drifts up, down, left and
//      right without ever jumping. every blob circles the "home" of the glob (the middle of the name, or wherever
//      the mouse has pulled it), a different distance away and at a different speed, so they never line up the same way twice.
//   2. imagine a grid of points laid over the screen (300 points along its longer side). every point keeps a number.
//      each blob adds a bump to the numbers around it: big near its middle, falling to 0 at some distance (see "reach").
//      because the numbers ADD UP, blobs that are near each other lift the numbers in between them, so they melt into
//      one shape with smooth bridges and bulges. the mouse has a bump of its own, and so does every drop.
//   3. the edge of the glob is the line where the numbers are exactly LEVEL: high numbers inside, low outside. we find
//      that line with an old trick called "marching squares": look at every little square of 4 neighbouring points, and
//      where the numbers cross LEVEL between two of them, put a point on the line (in the right place between them,
//      worked out exactly). joining the points up gives the outline of the glob, as a closed loop.
//   4. we do NOT paint the grid of numbers as a picture (that would look blurry when stretched over the screen). we only
//      keep the outline: a list of points. it is drawn as smooth curves, which are a vector shape, so the edge is
//      razor sharp at any size, on any screen.
//   5. the canvas is as big as the real screen (counting every physical pixel of a sharp "retina" screen), and the
//      outline is filled in white.
//
// BUBBLES (only when the page asks for them with data-bubbles)
//   a bubble is one more small blob. it is born inside the glob, pushes out through its edge (the glob stretches to hold on to it,
//   then pinches it off), floats away across the page, wobbling from side to side, and shrinks until it pops. a new one
//   is born as soon as an old one pops, so there is always a stream of them. a bubble is just another bump added to the
//   numbers (step 2), so it melts into the glob and into other bubbles in exactly the same way as the blobs do.
//
// LAVA STRENGTH (for other scripts)
//   this file also gives the page one function, lavaStrength(x, y). give it a place on the screen, in pixels, and it says how
//   much lava is there: 0 well clear of it, 0.5 right at its edge, 1 deep inside. light.js uses it so that its pixels react to the lava.
//
// people who asked their computer for less motion get one still picture instead of the movement.


// ---------- settings: change these to taste ----------

const BLOBS = 6;                   // how many small blobs make up the glob
const SMALLEST = 0.055;            // the smallest is this wide (half-width, as a share of the longer side of the window)...
const LARGEST = 0.09;              // ...and the biggest this wide
const ROAM = 1;                    // how far the blobs wander from the middle. 1 keeps them together, 2 stretches the glob much more
const SPEED = 1;                   // 1 is slow and calm. 2 is twice as fast
const DETAIL = 300;                // the grid of numbers is this many points along its longer side. fewer = faster and less exact
const FRAME_MS = 33;               // draw a new picture at most this often (33 means about 30 times a second)
const LEVEL = 0.35;                // the number at which the glob's edge sits. higher makes the glob smaller
const OUTLINE_ONLY = false;        // false: a solid white glob. true: just its edge, as a thin white line
const LINE_WIDTH = 2;              // how thick that line is, in pixels

// the mouse. "pull" is how far the middle of the glob moves towards the mouse: 0 = not at all, 1 = right under it.
const HOVER_PULL = 0.1;            // the mouse is just over the page
const DRAG_PULL = 1;               // the mouse is pressed and moving
const POINTER_SIZE = 0.05;         // the size of the mouse's own little blob (like SMALLEST and LARGEST)
const HOVER_BULGE = 0.28;          // how strongly it lifts the glob when just hovering. keep it under LEVEL, so the mouse alone shows nothing
const DRAG_BULGE = 1;              // ...and while dragging. at 1 the mouse carries a blob of its own, which the glob stretches out to

// the bubbles (they only exist on a page that has data-bubbles on its canvas)
const BUBBLE_SMALLEST = 0.014;     // the size of the smallest bubble (like SMALLEST: a share of the longer side of the window)...
const BUBBLE_LARGEST = 0.034;      // ...and of the biggest
const BUBBLE_SECONDS = [5, 11];    // how long a bubble lives, from its birth to its pop: somewhere between these two (seconds)
const BUBBLE_DISTANCE = [0.12, 0.5];   // how far it floats from the glob (a share of the longer side)
const BUBBLE_WOBBLE = 0.025;       // how far it wobbles sideways as it floats (a share of the longer side)
const BUBBLE_SPREAD = 1.2;         // bubbles float away within this many radians (about 70 degrees) either side of straight towards the middle of the page
const LIVELY = 1.6;                // on a page with bubbles the glob itself is also livelier: its blobs move this many times faster

// the drops that break off when you click
const DROP_SECONDS = 16;           // how long a drop lives: out, a short float, and back in
const DROP_SIZE = 0.9;             // the size of a drop, compared to an average blob of the glob
const DROP_DISTANCE = 0.4;         // a drop travels at least this far (a share of the longer side), so it always breaks away
const MAX_DROPS = 5;               // how many drops can be out at once


// ---------- the lava lamp ----------

const randomBetween = (low, high) => low + Math.random() * (high - low);           // a random number from low to high

// every lamp on the page adds its own "how much lava is here" function to this list. lavaStrength() asks all of them and
// takes the biggest answer (a lamp that is not on show always says 0).
const lamps = [];
function lavaStrength(x, y) {
  let most = 0;
  for (const lamp of lamps) most = Math.max(most, lamp(x, y));
  return most;
}

function startLava(canvas) {
  const paint = canvas.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // make the blobs. every blob gets its own random size and its own slow rhythm.
  // a "period" is how many seconds one full trip round takes.
  const blobs = [];
  for (let i = 0; i < BLOBS; i++) {
    blobs.push({
      size: randomBetween(SMALLEST, LARGEST),
      sideways: randomBetween(0.03, 0.09) * ROAM,         // how far it drifts left and right of home (a share of the window width)
      upDown: randomBetween(0.06, 0.16) * ROAM,           // ...and up and down (a share of the window height)
      sidewaysSpeed: 2 * Math.PI / randomBetween(25, 60), // 2 * pi is one full turn of sin(). dividing by the period gives the speed
      sidewaysStart: randomBetween(0, 2 * Math.PI),       // where in its rhythm it starts, so the blobs do not move together
      upDownSpeed: 2 * Math.PI / randomBetween(20, 50),
      upDownStart: randomBetween(0, 2 * Math.PI),
      breathSpeed: 2 * Math.PI / randomBetween(12, 30),   // the size also swells and shrinks a little: that makes it organic
      breathStart: randomBetween(0, 2 * Math.PI),
    });
  }
  const averageSize = blobs.reduce((sum, blob) => sum + blob.size, 0) / BLOBS;

  // the bubbles. a page asks for them with data-bubbles="16" (a number of bubbles). every bubble has a life: it is born at
  // "born", and "life" seconds later it pops, and then it is born again with new random numbers (see rebirth below).
  const bubbleCount = parseInt(canvas.dataset.bubbles) || 0;
  const livelier = bubbleCount > 0 ? LIVELY : 1;          // (a page without bubbles keeps its calm glob)
  const bubbles = [];
  for (let i = 0; i < bubbleCount; i++) {
    bubbles.push({});
    rebirth(bubbles[i], 0);
  }

  // give a bubble a new life that starts at the time "when". it floats away from the glob in a direction a bit different from
  // the last one: roughly towards the middle of the page (that is where the room is, when the glob sits in a corner).
  function rebirth(bubble, when) {
    bubble.born = when;
    bubble.life = randomBetween(BUBBLE_SECONDS[0], BUBBLE_SECONDS[1]);
    bubble.size = randomBetween(BUBBLE_SMALLEST, BUBBLE_LARGEST);
    bubble.distance = randomBetween(BUBBLE_DISTANCE[0], BUBBLE_DISTANCE[1]);
    bubble.angleOffset = randomBetween(-BUBBLE_SPREAD, BUBBLE_SPREAD);       // measured from "straight towards the middle"
    bubble.freeAngle = randomBetween(0, 2 * Math.PI);                         // (used instead when the glob is itself in the middle)
    bubble.wobbleSpeed = 2 * Math.PI / randomBetween(2, 5);                   // one wobble to and fro takes 2 to 5 seconds
    bubble.wobbleStart = randomBetween(0, 2 * Math.PI);
    bubble.wobble = randomBetween(0.4, 1);                                    // some bubbles wobble more than others
  }
  const scale = parseFloat(canvas.dataset.scale) || 1;    // data-scale: how big the glob is. 1 when the page does not say

  // the grid of numbers: "columns" by "rows" points cover the screen (shaped like the window, so a blob is round, not
  // stretched), with DETAIL points along the longer side. we also keep PAD extra points all round, outside the screen,
  // so that a glob which is partly off the screen still has a proper outline.
  const PAD = 3;
  let columns, rows, width, height, numbers;

  function resize() {
    const longer = Math.max(innerWidth, innerHeight);
    columns = Math.max(2, Math.round(DETAIL * innerWidth / longer));
    rows = Math.max(2, Math.round(DETAIL * innerHeight / longer));
    width = columns + 2 * PAD;                            // the whole grid, with the extra points
    height = rows + 2 * PAD;
    numbers = new Float32Array(width * height);
    // the canvas gets one pixel for every REAL pixel of the screen (a sharp screen has more than one per css pixel)...
    canvas.width = Math.round(innerWidth * devicePixelRatio);
    canvas.height = Math.round(innerHeight * devicePixelRatio);
    // ...and from now on we draw in "grid" units: the point (3, 2) means 3 columns across and 2 rows down, whatever the real size
    paint.setTransform(canvas.width / columns, 0, 0, canvas.height / rows, 0, 0);
  }


  // ---------- the mouse ----------
  // everything about the mouse is kept in this one object. x and y are in pixels of the little canvas.
  const mouse = {
    goalX: 0, goalY: 0,            // where the mouse really is
    x: 0, y: 0,                    // where our blob is: it follows the real mouse a little late, which keeps it smooth
    inside: false,                 // is the mouse over the page?
    pressed: false, dragging: false,
    pressX: 0, pressY: 0, pressTime: 0,
    bulge: 0,                      // how strong the mouse's blob is right now (it eases towards what it should be)
    pull: 0,                       // how far the glob leans towards the mouse right now (also eases)
  };
  const home = { x: 0, y: 0 };     // the middle of the glob. the blobs circle it. the mouse can pull it away from its resting place (the name)
  const drops = [];                // the drops that have broken off (see breakOff)

  // turn a position on the screen (in pixels of the window) into a position on the little canvas
  const toCanvasX = x => x / innerWidth * columns;
  const toCanvasY = y => y / innerHeight * rows;

  addEventListener("pointermove", event => {
    mouse.goalX = toCanvasX(event.clientX);
    mouse.goalY = toCanvasY(event.clientY);
    if (!mouse.inside) { mouse.x = mouse.goalX; mouse.y = mouse.goalY; }       // the first time, appear at once (do not slide in from the corner)
    mouse.inside = true;
    // pressed and moved more than 8 pixels: that is a drag, not a click
    if (mouse.pressed && Math.hypot(event.clientX - mouse.pressX, event.clientY - mouse.pressY) > 8) mouse.dragging = true;
  });

  addEventListener("pointerdown", event => {
    if (event.target.closest("a")) return;                // pressing a link is for the link, not the glob
    mouse.pressed = true;
    mouse.dragging = false;
    mouse.pressX = event.clientX;
    mouse.pressY = event.clientY;
    mouse.pressTime = performance.now();
  });

  addEventListener("pointerup", event => {
    // pressed and let go without moving, quickly: that is a click. a drop breaks off.
    if (mouse.pressed && !mouse.dragging && performance.now() - mouse.pressTime < 600) breakOff(event.clientX, event.clientY);
    mouse.pressed = false;
    mouse.dragging = false;
  });

  addEventListener("pointercancel", () => { mouse.pressed = false; mouse.dragging = false; });
  document.documentElement.addEventListener("pointerleave", () => { mouse.inside = false; });

  // a drop breaks off the glob and floats out towards the place that was clicked (at least DROP_DISTANCE away), then
  // drifts back and melts in again. its position is "home plus a trip along a line", and a curve decides how
  // far along the line it is: fast out, a slow float, a slow return. see dropPosition() below.
  function breakOff(clientX, clientY) {
    const longer = Math.max(columns, rows);
    let dx = toCanvasX(clientX) - home.x, dy = toCanvasY(clientY) - home.y;
    let distance = Math.hypot(dx, dy);
    if (distance < 1) { dx = Math.cos(randomBetween(0, 2 * Math.PI)); dy = Math.sin(randomBetween(0, 2 * Math.PI)); distance = 1; }   // clicked on the exact middle: pick any direction
    drops.push({ born: seconds, directionX: dx / distance, directionY: dy / distance, distance: Math.max(distance, DROP_DISTANCE * longer) });
    if (drops.length > MAX_DROPS) drops.shift();          // too many: the oldest melts away
  }


  // bump: add one blob's bump to the numbers of every point it can reach (only the square around it, to save work).
  // x and y are where the blob is, in grid units (0 to columns across the screen, 0 to rows down it). the point in
  // column i, row j of the grid sits at (i - PAD + 0.5, j - PAD + 0.5).
  function bump(x, y, reach, strength) {
    const firstRow = Math.max(0, Math.floor(y + PAD - reach)), lastRow = Math.min(height - 1, Math.ceil(y + PAD + reach));
    const firstColumn = Math.max(0, Math.floor(x + PAD - reach)), lastColumn = Math.min(width - 1, Math.ceil(x + PAD + reach));
    for (let row = firstRow; row <= lastRow; row++) {
      for (let column = firstColumn; column <= lastColumn; column++) {
        const dx = column - PAD + 0.5 - x, dy = row - PAD + 0.5 - y;
        const far = (dx * dx + dy * dy) / (reach * reach);                 // 0 in the middle, 1 at the edge of its reach
        if (far < 1) numbers[row * width + column] += strength * (1 - far) ** 3;      // big in the middle, falling smoothly to 0
      }
    }
  }


  // addBump: bump(), and write the bump down in a list. the list is how lavaStrength() (below) can tell, for any place on the screen,
  // how much lava is there: it adds up the same bumps again, for that one place.
  const sources = [];                                     // x, y, reach, strength of every bump of the last picture, four numbers each, one after another
  function addBump(x, y, reach, strength) {
    bump(x, y, reach, strength);
    sources.push(x, y, reach, strength);
  }

  // how much lava is at a place on the screen (in pixels of the window): 0 well clear of it, 0.5 at its edge, 1 deep inside.
  // the edge is where the numbers add up to LEVEL, so we measure from 30% of LEVEL (0) to 170% of LEVEL (1).
  let showing = true;                                     // is this lamp on show? (set by frame() below)
  function strengthAt(clientX, clientY) {
    if (!showing) return 0;
    const x = toCanvasX(clientX), y = toCanvasY(clientY);
    let sum = 0;
    for (let i = 0; i < sources.length; i += 4) {
      const dx = x - sources[i], dy = y - sources[i + 1], reach = sources[i + 2];
      const far = (dx * dx + dy * dy) / (reach * reach);
      if (far < 1) sum += sources[i + 3] * (1 - far) ** 3;
    }
    return Math.min(1, Math.max(0, (sum - 0.3 * LEVEL) / (1.4 * LEVEL)));
  }
  lamps.push(strengthAt);


  // ---------- the outline ----------
  // findOutlines: the marching squares trick (see step 3 above). it returns a list of closed loops, and a loop is a list of
  // points [x, y] on the edge of the glob. usually there is one loop. when a drop has broken off there are two.
  function findOutlines() {
    // every little square of 4 neighbouring points has 4 sides. a side is where the line can cross, and we give each
    // side a number (a "key"): the side that runs RIGHT from the point with index n is 2n, and the side that runs DOWN
    // from it is 2n + 1. neighbouring squares share a side, so they agree on the key.
    const links = new Map();                              // for each crossing: the (two) crossings it is joined to

    function join(one, two) {
      if (!links.has(one)) links.set(one, []);
      if (!links.has(two)) links.set(two, []);
      links.get(one).push(two);
      links.get(two).push(one);
    }

    for (let row = 0; row < height - 1; row++) {
      for (let column = 0; column < width - 1; column++) {
        const index = row * width + column;
        // which corners of this square are inside the glob? (a = top left, b = top right, c = bottom right, d = bottom left)
        const a = numbers[index] >= LEVEL, b = numbers[index + 1] >= LEVEL;
        const c = numbers[index + width + 1] >= LEVEL, d = numbers[index + width] >= LEVEL;
        const shape = (a ? 1 : 0) | (b ? 2 : 0) | (c ? 4 : 0) | (d ? 8 : 0);
        if (shape === 0 || shape === 15) continue;        // all outside or all inside: the line does not pass through here

        const top = index * 2, left = index * 2 + 1, right = (index + 1) * 2 + 1, bottom = (index + width) * 2;
        // the line enters the square through one side and leaves through another. which two sides depends on the shape:
        // for example shape 1 means only the top left corner is inside, so the line cuts that corner off: left side to top side.
        switch (shape) {
          case 1: case 14: join(left, top); break;
          case 2: case 13: join(top, right); break;
          case 3: case 12: join(left, right); break;
          case 4: case 11: join(right, bottom); break;
          case 6: case 9: join(top, bottom); break;
          case 7: case 8: join(left, bottom); break;
          default: {                                      // 5 and 10: two corners inside, diagonally opposite. look at the middle to decide how they join
            const middleInside = (numbers[index] + numbers[index + 1] + numbers[index + width + 1] + numbers[index + width]) / 4 >= LEVEL;
            if ((shape === 5) === middleInside) { join(top, right); join(left, bottom); }
            else { join(left, top); join(right, bottom); }
          }
        }
      }
    }

    // where exactly does the line cross a side? between its two points, in proportion to how close their numbers are to LEVEL
    function crossing(key) {
      const index = key >> 1;                             // (that is: divide by 2, dropping the remainder)
      const column = index % width, row = (index - column) / width;
      const goesRight = (key & 1) === 0;
      const from = numbers[index], to = numbers[goesRight ? index + 1 : index + width];
      const along = (LEVEL - from) / (to - from);         // 0 at the first point, 1 at the second
      return goesRight ? [column + along - PAD + 0.5, row - PAD + 0.5] : [column - PAD + 0.5, row + along - PAD + 0.5];
    }

    // follow the links from crossing to crossing until we are back where we started: that is one loop
    const loops = [];
    const used = new Set();
    for (const start of links.keys()) {
      if (used.has(start)) continue;
      const loop = [];
      let previous = -1, current = start;
      while (current !== undefined && !used.has(current)) {
        used.add(current);
        loop.push(crossing(current));
        const [one, two] = links.get(current);
        const next = one !== previous ? one : two;        // go to the neighbour we did not just come from
        previous = current;
        current = next;
      }
      loops.push(loop);
    }
    return loops;
  }

  // add one loop to the path we are drawing, as smooth curves. a curve is drawn from the middle of one side of the outline to the
  // middle of the next, bending towards the point between them. so there are no corners anywhere.
  function smoothLoop(loop) {
    const count = loop.length;
    if (count < 3) return;
    const middle = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const first = middle(loop[count - 1], loop[0]);
    paint.moveTo(first[0], first[1]);
    for (let i = 0; i < count; i++) {
      const end = middle(loop[i], loop[(i + 1) % count]);
      paint.quadraticCurveTo(loop[i][0], loop[i][1], end[0], end[1]);
    }
    paint.closePath();
  }


  // where the glob rests when the mouse leaves it alone: the middle of the element named by data-over (see the top of this
  // file). we look again twice a second, because the page can be resized and the element can move. (asking the page where an
  // element is makes it work out its layout, so we do not ask on every picture.) if there is no such element, the glob
  // rests in the middle of the screen.
  const over = document.getElementById(canvas.dataset.over || "");
  let place = null, placeTime = 0;
  function restingPlace() {
    if (!place || performance.now() - placeTime > 500) {
      const box = over ? over.getBoundingClientRect() : null;
      place = box && box.width ? { x: toCanvasX(box.left + box.width / 2), y: toCanvasY(box.top + box.height / 2) }
                               : { x: columns / 2, y: rows / 2 };
      placeTime = performance.now();
    }
    return place;
  }


  // ---------- one picture ----------
  // "how far along its trip is this drop", from 0 (inside the glob) to 1 (out at the end of the line). the power 0.5 makes
  // the first part of the trip fast, so the drop pops out and breaks away quickly, and then the float and the return are slow.
  function dropProgress(drop) {
    const age = (seconds - drop.born) / DROP_SECONDS;     // 0 when it breaks off, 1 when it is back in
    return Math.sin(Math.PI * Math.pow(Math.min(1, Math.max(0, age)), 0.5));
  }

  // draw one picture, for the time "seconds"
  function draw() {
    const longer = Math.max(columns, rows);
    const unit = longer * scale;                          // sizes are shares of this. (distances, like how far a drop travels, use "longer")
    numbers.fill(0);
    sources.length = 0;                                   // (the list of bumps is made again for every picture, see addBump)

    // the blobs of the glob. a blob reaches 1.85 times its size, and the glob is where the numbers add up to LEVEL
    for (const blob of blobs) {
      const time = seconds * livelier;                    // (a page with bubbles has a livelier glob: its time runs faster)
      const size = blob.size * (1 + 0.15 * livelier * Math.sin(time * blob.breathSpeed + blob.breathStart)) * unit;
      const x = home.x + columns * blob.sideways * Math.sin(time * blob.sidewaysSpeed + blob.sidewaysStart);
      const y = home.y + rows * blob.upDown * Math.sin(time * blob.upDownSpeed + blob.upDownStart);
      addBump(x, y, size * 1.85, 1);
    }

    // the drops
    for (let i = drops.length - 1; i >= 0; i--) {
      if (seconds - drops[i].born > DROP_SECONDS) { drops.splice(i, 1); continue; }      // it is back in: forget it
      const trip = dropProgress(drops[i]) * drops[i].distance;
      addBump(home.x + drops[i].directionX * trip, home.y + drops[i].directionY * trip, averageSize * DROP_SIZE * unit * 1.85, 1);
    }

    // the bubbles. "age" goes from 0 (just born, inside the glob) to 1 (pops). a bubble travels along a line that points away
    // from the glob (see the note at "rebirth"): fast at first, as it pushes out through the glob's edge, then slower and
    // slower (the "1 - (1 - age) ** 2" curve), and wobbles to and fro across that line. it is small when born, biggest in the
    // middle of its life and small again when it pops (that is what sin(pi * age) does: 0, up to 1, back to 0).
    const towardsMiddle = Math.atan2(rows / 2 - home.y, columns / 2 - home.x);
    const farFromMiddle = Math.hypot(rows / 2 - home.y, columns / 2 - home.x) > 0.08 * longer;
    for (const bubble of bubbles) {
      let age = (seconds - bubble.born) / bubble.life;
      if (age >= 1) { rebirth(bubble, seconds); age = 0; }
      if (age < 0) continue;                                // (not born yet)
      const direction = farFromMiddle ? towardsMiddle + bubble.angleOffset : bubble.freeAngle;   // glob in the middle of the page: any direction
      const trip = bubble.distance * longer * (1 - (1 - age) ** 2);
      const sideways = BUBBLE_WOBBLE * longer * bubble.wobble * Math.sin(seconds * bubble.wobbleSpeed + bubble.wobbleStart) * Math.sin(Math.PI * age);
      const size = bubble.size * unit * Math.sin(Math.PI * age) ** 0.7;
      if (size < 0.5) continue;                             // too small to see (and too small for the grid to hold)
      addBump(home.x + Math.cos(direction) * trip - Math.sin(direction) * sideways,
              home.y + Math.sin(direction) * trip + Math.cos(direction) * sideways, size * 1.85, 1);
    }

    // the mouse's own blob
    if (mouse.bulge > 0.01) addBump(mouse.x, mouse.y, POINTER_SIZE * unit * 1.85, mouse.bulge);

    // set the outermost ring of points to 0 ("outside"). the glob is allowed to be partly off the screen, and this makes
    // sure its outline always closes up, a little way beyond the edge of the screen where nobody can see it.
    for (let i = 0; i < width; i++) { numbers[i] = 0; numbers[(height - 1) * width + i] = 0; }
    for (let j = 0; j < height; j++) { numbers[j * width] = 0; numbers[j * width + width - 1] = 0; }

    // wipe the old picture, find the outline of the glob and draw it
    paint.clearRect(0, 0, columns, rows);
    paint.beginPath();
    for (const loop of findOutlines()) smoothLoop(loop);
    paint.fillStyle = paint.strokeStyle = "white";
    if (OUTLINE_ONLY) {
      paint.lineWidth = LINE_WIDTH * columns / innerWidth;       // (the thickness is in pixels. our units are bigger than a pixel, so convert)
      paint.lineJoin = "round";
      paint.stroke();
    } else {
      paint.fill("evenodd");                                     // "evenodd" makes a hole where one outline is inside another
    }
  }

  // move the mouse's blob and the glob's home a little, for a step of "dt" seconds. every number here eases towards
  // where it should be: "1 - Math.exp(-dt / t)" is the share of the way to go in this step, and t is how many seconds the
  // easing takes (bigger t = slower, lazier).
  function update(dt) {
    const ease = t => 1 - Math.exp(-dt / t);
    mouse.x += (mouse.goalX - mouse.x) * ease(0.08);
    mouse.y += (mouse.goalY - mouse.y) * ease(0.08);
    mouse.bulge += ((mouse.dragging ? DRAG_BULGE : mouse.inside ? HOVER_BULGE : 0) - mouse.bulge) * ease(0.2);
    mouse.pull += ((mouse.dragging ? DRAG_PULL : mouse.inside ? HOVER_PULL : 0) - mouse.pull) * ease(0.4);
    // the glob's home: its resting place, plus the share of the way to the mouse that "pull" says. it follows lazily.
    const rest = restingPlace();
    home.x += (rest.x + (mouse.x - rest.x) * mouse.pull - home.x) * ease(mouse.dragging ? 0.4 : 0.8);
    home.y += (rest.y + (mouse.y - rest.y) * mouse.pull - home.y) * ease(mouse.dragging ? 0.4 : 0.8);
  }


  // ---------- start ----------
  let seconds = randomBetween(0, 600);                    // the time of the lamp. it starts somewhere different every visit, so it is never the same twice
  for (const bubble of bubbles) bubble.born = seconds - Math.random() * bubble.life;   // the first bubbles start part of the way through their lives, so the stream is already flowing
  resize();
  Object.assign(home, restingPlace());                    // start at the resting place
  draw();
  addEventListener("resize", () => {
    resize();
    place = null;                                         // (forget where we thought the resting place was: the window changed)
    Object.assign(home, restingPlace());
    draw();
  });
  if (still) return;                                      // one still picture is enough

  // from now on, draw a new picture over and over. requestAnimationFrame means "call me just before the screen is
  // drawn next". we skip frames that come sooner than FRAME_MS after the last one, to save the computer some work.
  let last = null;
  function frame(now) {
    // a lamp that is not on show (its canvas is inside something with display: none) does nothing. when it comes on show
    // it starts at its resting place at once, because the thing it sits over (the f.f) may have only just appeared
    const visible = canvas.checkVisibility ? canvas.checkVisibility() : true;
    if (visible !== showing) {
      showing = visible;
      if (visible) { place = null; Object.assign(home, restingPlace()); last = now; }
    }
    if (!visible) { requestAnimationFrame(frame); return; }
    if (last === null) last = now;
    if (now - last >= FRAME_MS && !document.hidden) {    // (nobody can see a hidden tab, so do not draw)
      const dt = Math.min(0.1, (now - last) / 1000);     // seconds since the last picture (never more than 0.1: after a pause, do not jump)
      last = now;
      seconds += dt * SPEED;
      update(dt);
      draw();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// every <canvas class="lava"> gets its own lava lamp. (the single-page site has two: one behind the landing page and
// one behind the menu. only the one that is on show does any work.)
document.querySelectorAll("canvas.lava").forEach(startLava);
