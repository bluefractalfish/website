// light.js : the PHOTOGRAPHY tile of the menu: an 8 x 8 grid of flat, colored, square pixels. the colors keep shifting, and the
// pixels react to the lava lamp and to the mouse.
//
// HOW IT WORKS, in four steps:
//   1. the grid is one picture (an <svg>) with 64 squares (<rect>), one for each pixel. the picture's coordinates are cells:
//      the pixel in column 3 and row 2 lives around the point (3.5, 2.5), and the whole grid goes from 0 to 8 across and down.
//      so we never have to think about how many real screen pixels the grid is: the css makes it any size it likes, and the
//      picture scales with it.
//   2. COLOR. every pixel has a color given by a "hue": its place on the color wheel, in degrees (0 = red, 120 = green,
//      240 = blue, 360 = red again). the hue depends on the time and on where the pixel is, so a slow rainbow flows across
//      the grid. sin() is used again to make it wobble: sin() goes smoothly up and down between -1 and 1 for ever.
//   3. THE LAVA. lava.js gives the page a function, lavaStrength(x, y): give it a place on the screen and it says how much lava
//      is there (0 = none, 1 = deep inside the blob). we ask it for the middle of every pixel, about 30 times a second.
//      a pixel with lava over it swells, turns lighter and its color jumps round the wheel, so you can watch the blob
//      and its bubbles drift over the grid and light the pixels up as they pass.
//   4. THE MOUSE. a pixel near the mouse swells and slides towards it. press the mouse button and the pull gets stronger and reaches
//      further. click and a ripple runs out from where you clicked: every pixel the ripple passes swells and changes color for a moment.
//      (every change is eased: a pixel moves a fraction of the way to where it should be, every picture, so it glides.)
//
// this file does not start by itself: site.js calls startLight() when the menu opens.
// people who asked their computer for less motion get one still picture.


// ---------- settings: change these to taste ----------

const LIGHT_SIZE = 8;              // 8 columns and 8 rows. (the viewBox in the code below and the css use the same number)
const LIGHT_REST_SIZE = 0.84;      // how much of its cell a pixel fills when left alone. 1 touches its neighbours, 0.7 leaves a wide gap
const LIGHT_HUE_SPEED = 14;        // how fast the colors move round the color wheel (degrees per second)
const LIGHT_SATURATION = 90;       // how strong the colors are (0 is gray, 100 is the most vivid)
const LIGHT_LIGHTNESS = 55;        // how light the colors are (0 is black, 100 is white)
const LIGHT_FRAME_MS = 33;         // draw a new picture at most this often (33 is about 30 times a second)

// the lava
const LIGHT_LAVA_SWELL = 0.18;     // how much a pixel grows when it is deep inside the blob (as a share of a cell)
const LIGHT_LAVA_HUE = 150;        // and how far its color jumps round the color wheel (degrees)
const LIGHT_LAVA_LIGHT = 14;       // and how much lighter it gets

// the mouse
const LIGHT_REACH = 2.4;           // how far from the mouse (in cells) pixels feel it
const LIGHT_SWELL = 0.42;          // how much a pixel right under the mouse grows (as a share of a cell)
const LIGHT_PULL = 0.3;            // how far a pixel right next to the mouse slides towards it (in cells)
const LIGHT_PRESS = 1.6;           // while the button is pressed, the swell and the pull are this many times stronger
const LIGHT_RIPPLE_SECONDS = 1.6;  // how long a ripple lasts
const LIGHT_RIPPLE_SPEED = 5;      // how fast it spreads (cells per second)
const LIGHT_RIPPLE_SWELL = 0.35;   // how much a pixel swells while the ripple passes through it


// ---------- the grid ----------

function startLight() {
  const holder = document.getElementById("grid-photography");
  if (!holder) return;

  // the picture: 64 rects. "overflow: visible" in the css lets swollen pixels reach a little outside the grid.
  holder.innerHTML = '<svg viewBox="0 0 8 8" aria-hidden="true">' + "<rect/>".repeat(LIGHT_SIZE * LIGHT_SIZE) + "</svg>";

  // every pixel remembers where it is in the grid, and its size and slide right now (they ease towards where they should be)
  const pixels = [...holder.querySelectorAll("rect")].map((rect, i) => ({
    rect, column: i % LIGHT_SIZE, row: Math.floor(i / LIGHT_SIZE),
    size: LIGHT_REST_SIZE, slideX: 0, slideY: 0, hueShift: 0, lava: 0,
  }));

  // where the grid is on the screen. asking the page makes it work out its layout, so we ask once, and again when the window changes.
  let box = holder.getBoundingClientRect();
  addEventListener("resize", () => { box = holder.getBoundingClientRect(); });

  // ---------- the mouse ----------
  const mouse = { x: 0, y: 0, near: false, pressed: false };    // x and y are in cells. "near" says if it is close enough to matter
  const ripples = [];                                           // the ripples running now: { x, y, born }

  // where is the mouse, in cells of the grid?
  function whereIs(event) {
    const x = (event.clientX - box.left) / box.width * LIGHT_SIZE;
    const y = (event.clientY - box.top) / box.height * LIGHT_SIZE;
    const near = x > -LIGHT_REACH && x < LIGHT_SIZE + LIGHT_REACH && y > -LIGHT_REACH && y < LIGHT_SIZE + LIGHT_REACH;
    return { x, y, near };
  }

  addEventListener("pointermove", event => Object.assign(mouse, whereIs(event)));
  addEventListener("pointerdown", event => {
    Object.assign(mouse, whereIs(event));
    if (!mouse.near) return;
    mouse.pressed = true;
    ripples.push({ x: mouse.x, y: mouse.y, born: seconds });
    if (ripples.length > 6) ripples.shift();                    // never more than 6 at once
  });
  addEventListener("pointerup", () => { mouse.pressed = false; });
  addEventListener("pointercancel", () => { mouse.pressed = false; });
  document.documentElement.addEventListener("pointerleave", () => { mouse.near = false; mouse.pressed = false; });

  // ---------- one picture ----------
  let seconds = 0;                                              // the time of the grid, in seconds

  // draw: work out, for every pixel, where it should be, and move it a fraction of the way there.
  // "ease" is that fraction: it is 0 when no time has passed, and gets closer to 1 the longer it has been
  function draw(dt) {
    const ease = 1 - Math.exp(-dt / 0.12);
    const strength = mouse.pressed ? LIGHT_PRESS : 1;
    const reach = LIGHT_REACH * (mouse.pressed ? 1.4 : 1);
    const hasLava = typeof lavaStrength === "function";         // (lava.js gives us this function: see the top of that file)

    for (const pixel of pixels) {
      const middleX = pixel.column + 0.5, middleY = pixel.row + 0.5;      // the middle of its cell

      // at rest a pixel breathes a little: its size goes up and down by a few hundredths of a cell, out of step with the others
      let size = LIGHT_REST_SIZE + 0.03 * Math.sin(seconds * 0.7 + pixel.column * 1.3 + pixel.row * 0.9);
      let slideX = 0, slideY = 0, hueShift = 0;

      // the lava: how much of the blob is over the middle of this pixel? (the middle of the cell, in cells, turned into pixels of the screen)
      const lava = hasLava ? lavaStrength(box.left + middleX / LIGHT_SIZE * box.width, box.top + middleY / LIGHT_SIZE * box.height) : 0;
      pixel.lava += (lava - pixel.lava) * ease;                 // eased, so a pixel does not flick on and off as the edge of the blob crosses it
      size += LIGHT_LAVA_SWELL * pixel.lava;
      hueShift += LIGHT_LAVA_HUE * pixel.lava;

      // the mouse: "closeness" is 1 right under the mouse and falls to 0 at "reach" cells away. it is squared so it
      // starts gently and gets stronger the nearer you come
      if (mouse.near) {
        const toX = mouse.x - middleX, toY = mouse.y - middleY;
        const distance = Math.hypot(toX, toY);
        const closeness = Math.max(0, 1 - distance / reach) ** 2;
        size += LIGHT_SWELL * strength * closeness;
        if (distance > 0.001) {                                           // slide towards the mouse: the direction is (toX, toY) divided by its length
          slideX = toX / distance * LIGHT_PULL * strength * closeness;
          slideY = toY / distance * LIGHT_PULL * strength * closeness;
        }
        hueShift += 50 * closeness;                                       // and the color turns a bit
      }

      // the ripples: each one is a ring that moves outwards. "wave" is 1 for a pixel the ring is passing and falls to 0 either
      // side of it (that is what the exp() does), and it fades as the ripple gets old
      for (const ripple of ripples) {
        const age = seconds - ripple.born;
        if (age > LIGHT_RIPPLE_SECONDS) continue;
        const gap = Math.hypot(middleX - ripple.x, middleY - ripple.y) - age * LIGHT_RIPPLE_SPEED;   // how far the pixel is from the ring
        const wave = Math.exp(-gap * gap / (2 * 0.7 * 0.7)) * (1 - age / LIGHT_RIPPLE_SECONDS);
        size += LIGHT_RIPPLE_SWELL * wave;
        hueShift += 90 * wave;
      }

      // glide a fraction of the way there
      pixel.size += (size - pixel.size) * ease;
      pixel.slideX += (slideX - pixel.slideX) * ease;
      pixel.slideY += (slideY - pixel.slideY) * ease;
      pixel.hueShift += (hueShift - pixel.hueShift) * ease;

      // the color: a rainbow that flows with the time, wobbling a little, plus whatever the lava, mouse and ripples added
      const hue = seconds * LIGHT_HUE_SPEED + pixel.column * 22 + pixel.row * 14
                + 40 * Math.sin(seconds * 0.4 + pixel.column * 0.9 - pixel.row * 0.7) + pixel.hueShift;
      const lightness = LIGHT_LIGHTNESS + 8 * Math.sin(seconds * 0.6 + pixel.column * 0.5 + pixel.row * 0.8) + LIGHT_LAVA_LIGHT * pixel.lava;

      // put it on the screen. x and y are the top left corner of the square, so we move back by half its size
      const rect = pixel.rect;
      rect.setAttribute("x", middleX + pixel.slideX - pixel.size / 2);
      rect.setAttribute("y", middleY + pixel.slideY - pixel.size / 2);
      rect.setAttribute("width", pixel.size);
      rect.setAttribute("height", pixel.size);
      rect.setAttribute("fill", `hsl(${((hue % 360) + 360) % 360}, ${LIGHT_SATURATION}%, ${Math.min(90, lightness)}%)`);
    }
  }

  // ---------- start ----------
  seconds = performance.now() / 1000;
  draw(10);                                                     // the first picture: a big "dt" makes every pixel jump to where it belongs at once
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;   // one still picture is enough

  // from now on, draw a new picture over and over. requestAnimationFrame means "call me just before the screen is drawn next"
  // (and it stops by itself when the tab is hidden, so it costs nothing then). we skip pictures that come sooner than
  // LIGHT_FRAME_MS after the last one, to save the computer some work. a grid that is not on show (the menu is closed)
  // draws nothing.
  let last = null;
  function frame(now) {
    if (last === null) last = now;
    if (now - last >= LIGHT_FRAME_MS && (!holder.checkVisibility || holder.checkVisibility())) {
      const dt = Math.min(0.1, (now - last) / 1000);            // seconds since the last picture (never more than 0.1: after a pause, do not jump)
      last = now;
      seconds = now / 1000;
      draw(dt);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
