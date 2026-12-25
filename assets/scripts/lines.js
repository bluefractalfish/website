// lines.js : draws the two lines out of individual characters, and moves
// each character separately when the window changes size.
//
// layout:
//        across (a row of ─)
//   ─────────────┼─────────
//                │ down (a column of │)
//   the square is the top-left part.

const SIZE = 20;       // character height in pixels (keep in sync with style.css)
const SHARE = 0.85;    // the square's side = this share of the smaller window side
const DELAY = 0.2;     // cascade speed: milliseconds of waiting per pixel of distance

const across = document.getElementById("across");
const down = document.getElementById("down");

// how wide is one character? measure it, so any font works.
// (this must happen after the font has loaded: a different font has a
// different width, and the line would come out with gaps)
let CHAR_WIDTH;

function measureCharacter() {
  const probe = document.createElement("span");
  probe.textContent = "─";
  probe.style.visibility = "hidden";
  across.append(probe);
  CHAR_WIDTH = probe.getBoundingClientRect().width;
  probe.remove();
}

// make sure a layer holds exactly `count` characters
function fill(layer, count, character) {
  while (layer.children.length < count) {
    const span = document.createElement("span");
    span.textContent = character;
    layer.append(span);
  }
  while (layer.children.length > count) {
    layer.lastChild.remove();
  }
}

function layout() {
  // the side of the square. both lines sit this far from the top / left edge,
  // so the panel they enclose is exactly side x side: always square.
  const side = Math.min(innerWidth, innerHeight) * SHARE;

  fill(across, Math.ceil(innerWidth / CHAR_WIDTH) + 1, "─");
  fill(down, Math.ceil(innerHeight / SIZE) + 1, "│");

  // the horizontal line: character i sits at x = i * width, all at the same height.
  // a character is centered in its box, so shift back half a box to put the
  // middle of the line exactly on `side`.
  [...across.children].forEach((span, i) => {
    const x = i * CHAR_WIDTH;
    span.style.transform = `translate(${x}px, ${side - SIZE / 2}px)`;
    // the cascade: characters near the crossing move first, the rest follow
    span.style.transitionDelay = Math.abs(x - side) * DELAY + "ms";
  });

  // the vertical line: the same idea, turned 90 degrees
  [...down.children].forEach((span, j) => {
    const y = j * SIZE;
    span.style.transform = `translate(${side - CHAR_WIDTH / 2}px, ${y}px)`;
    span.style.transitionDelay = Math.abs(y - side) * DELAY + "ms";
  });
}

// start: wait for the font, measure it, draw, then listen for resizes
document.fonts.load(SIZE + "px agave").then(() => {
  measureCharacter();
  layout();
  addEventListener("resize", layout);

  // switch animation on only after the first drawing, so the page opens still
  requestAnimationFrame(() => document.body.classList.add("animate"));
});
