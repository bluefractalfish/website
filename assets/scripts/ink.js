// ink.js : the "wet ink" effect, for any word.
//
// WHAT IT DOES
//   put class="ink" on any element that holds a word:      <a class="ink" href="#menu">ENTER</a>
//   and this file turns the word into pictures of letters (NB International, in capitals), then:
//     - the letters are always a little sticky: letters that are close bridge into each other, like
//       wet ink, while the letters themselves stay perfectly sharp.
//     - when the mouse is over the word, the ink spreads: the letters get stickier and move apart,
//       smoothly. when the mouse leaves, it smoothly settles again. (the keyboard does the same: tab to it.)
//   the size of the word is its font-size in css (the letters are drawn 1em tall).
//   by default the ink spreads when the mouse is over the word itself. to make it spread when the mouse is over something bigger (a whole
//   tile that holds the word), put data-ink-host on that bigger element:   <a class="tile" data-ink-host> <span class="ink">WRITING</span> ... </a>
//
// WHY PICTURES AND NOT TEXT
//   a filter can only change a picture of letters if the letters are drawn as shapes, and some browsers
//   are set to ignore a website's fonts, which would turn real text into a default font. drawn letters
//   are the same for everybody. "aria-label" holds the real word, so screen readers still read it.
//
// THE PARTS, in order: settings, the bleed machine, the filter, turning a word into letters, the letter
// drawings (NBI, made by a small script from the font file), start.


// ---------- settings: change these to taste ----------

// the stickiness is a blur size, like STICK_RADIUS in ff.js: bigger = the ink spreads further.
// the space between letters is in em (1 = the height of the text).
const INK_STICK_REST = 0.06;      // the word when the mouse is away...
const INK_STICK_HOVER = 0.14;     // ...and when the mouse is over it
const INK_SPACE_REST = 0.02;
const INK_SPACE_HOVER = 0.021;
const INK_SECONDS = 0.5;          // how long the spreading takes (a steady, smooth change)


// ---------- the bleed machine ----------
// startBleed() looks after one filter. you tell it, with setOpen(), whether the ink should be open (the mouse
// is over the word) or closed, and it moves the filter smoothly there, one small step every time the screen is drawn.
//
//   options.filter    the id of the svg filter to control (it needs at least one feGaussianBlur)
//   options.textSize  a function that gives the size of the text in pixels (the blur is measured against it)
//   options.rest      the blur radius when closed (like STICK_RADIUS)
//   options.hover     the blur radius when open
//   options.extra     optional: a function that is called with "open" (0 to 1) every time the picture is updated
function startBleed(options) {
  const { filter, textSize, rest, hover, extra } = options;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;   // people who want no motion get jumps
  const blurs = [...document.querySelectorAll(`#${filter} feGaussianBlur`)];

  let progress = 0, goal = 0;                  // how open the ink is, and how open it is heading (0 to 1)
  let openNow = 0, last = null, running = false;

  // write the current numbers into the filter
  function paint() {
    const size = textSize();
    blurs.forEach(blur => blur.setAttribute("stdDeviation", (rest + (hover - rest) * openNow) * size / 2.28));
    if (extra) extra(openNow);
  }

  // one step. "now" is the time in milliseconds, given to us by requestAnimationFrame
  // (it means "call me just before the screen is drawn next", about 60 times a second).
  // "progress" moves at a steady speed towards the goal, and "openNow" is progress bent into an
  // S-curve ("smoothstep": slow at the start, quicker in the middle, slow at the end). a quick pass of the mouse
  // just stops half way and turns round smoothly.
  function frame(now) {
    const step = last === null ? 0 : (now - last) / 1000 / INK_SECONDS;
    last = now;
    progress += Math.sign(goal - progress) * Math.min(step, Math.abs(goal - progress));
    openNow = progress * progress * (3 - 2 * progress);
    paint();
    if (progress !== goal) requestAnimationFrame(frame);
    else { running = false; last = null; }
  }

  function setOpen(open) {
    goal = open;
    if (calm) { progress = goal; openNow = goal; paint(); return; }
    if (!running) { running = true; requestAnimationFrame(frame); }
  }

  paint();                                     // the closed look, to start with
  addEventListener("resize", paint);           // the blur is measured in pixels, so redo it when the size changes
  return { setOpen };
}


// ---------- the filter ----------
// every inked word gets its own copy of this filter (its blur sizes are different), built here.
// it is the "sticky" idea from ff.js, with one addition: it lays the sharp letters back on top, so only
// the joins are new.
//   1. blur the letters (feGaussianBlur), then turn the cloud into a solid shape that is a bit bigger than the
//      letters (feColorMatrix: "0 0 0 40 -4" means: solidity = 40 times the cloud, minus 4, so anything with
//      more than 10% cloud turns solid). gaps between close letters fill in.
//   2. blur and sharpen again, harder ("0 0 0 40 -35": more than 87% cloud), which shrinks the shapes back
//      to their normal size. the bridges stay, because they were thicker than the gaps.
//   3. lay the original sharp letters on top (feMerge).
let inkCount = 0;
function makeInkFilter() {
  const id = "ink-filter-" + (++inkCount);
  const white = "0 0 0 0 1   0 0 0 0 1   0 0 0 0 1";
  const holder = document.createElement("div");
  holder.innerHTML = `
    <svg width="0" height="0" style="position:absolute" aria-hidden="true">
      <filter id="${id}" color-interpolation-filters="sRGB" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur in="SourceGraphic" stdDeviation="1"/>
        <feColorMatrix type="matrix" values="${white}   0 0 0 40 -4"/>
        <feGaussianBlur stdDeviation="1"/>
        <feColorMatrix type="matrix" values="${white}   0 0 0 40 -35" result="bridges"/>
        <feMerge>
          <feMergeNode in="bridges"/>
          <feMergeNode in="SourceGraphic"/>
        </feMerge>
      </filter>
    </svg>`;
  document.body.append(holder.firstElementChild);
  return id;
}


// ---------- a word, as letters ----------
// one letter: a little picture. NBI[letter].d is its outline and .w its width, 1000 = the height of a capital.
function letterHTML(letter) {
  if (letter === " ") return `<span class="gap"></span>`;
  const glyph = NBI[letter];
  if (!glyph) return "";                       // a letter we have no drawing of is left out
  return `<span><svg viewBox="0 -1000 ${glyph.w} 1000" style="width:${glyph.w / 1000}em"><path d="${glyph.d}"/></svg></span>`;
}

function inkWord(element) {
  const text = element.textContent.trim();
  if (!text) return;
  if (!element.hasAttribute("aria-label")) element.setAttribute("aria-label", text);

  // replace the text by the row of letters
  const word = document.createElement("span");
  word.className = "ink-word";
  word.setAttribute("aria-hidden", "true");
  word.innerHTML = [...text.toUpperCase()].map(letterHTML).join("");
  element.textContent = "";
  element.append(word);

  // give it its own filter, and a bleed machine to move that filter
  const filterId = makeInkFilter();
  word.style.filter = `url(#${filterId})`;
  const bleed = startBleed({
    filter: filterId,
    textSize: () => parseFloat(getComputedStyle(element).fontSize),
    rest: INK_STICK_REST,
    hover: INK_STICK_HOVER,
    // the space between the letters is a css variable (--space) that style.css uses
    extra: open => element.style.setProperty("--space", (INK_SPACE_REST + (INK_SPACE_HOVER - INK_SPACE_REST) * open) + "em"),
  });

  const host = element.closest("[data-ink-host]") || element;         // what the mouse has to be over (see the top of this file)
  host.addEventListener("pointerenter", () => bleed.setOpen(1));
  host.addEventListener("pointerleave", () => bleed.setOpen(0));
  host.addEventListener("focus", () => bleed.setOpen(1));              // the keyboard spreads the ink too
  host.addEventListener("blur", () => bleed.setOpen(0));
  element.classList.add("ink-ready");          // style.css shows the word now (until then it is hidden, so the plain text never flashes)
}


// ---------- the letter drawings ----------
// NB International, drawn as outlines with a capital letter 1000 units tall. a small script made this from
// the font file; you never need to edit it by hand. to use another character, it has to be in this list.
const NBI = {"A":{"w":859,"d":"M262 -331H598Q606 -331 604 -338L438 -858Q436 -863 430 -863Q425 -863 423 -858L256 -338Q253 -331 262 -331ZM343 -1000H518Q524 -1000 527 -993L858 -7Q861 0 851 0H717Q713 0 710 -7L645 -210Q644 -217 635 -217H223Q217 -217 214 -210L148 -7Q145 0 141 0H8Q-1 0 0 -7L335 -993Q338 -1000 343 -1000Z"},"B":{"w":764,"d":"M454 -881H142Q135 -881 135 -874V-583Q135 -576 142 -575H454Q512 -577 560 -617Q607 -657 607 -721Q607 -784 567 -832Q526 -881 454 -881ZM463 -454H142Q135 -454 135 -447V-128Q135 -121 142 -121H454Q529 -121 579 -170Q629 -219 630 -284Q630 -348 580 -401Q530 -454 463 -454ZM0 -993Q0 -1000 8 -1000H480Q594 -1000 668 -917Q741 -834 741 -716Q741 -649 708 -598Q675 -548 630 -530Q623 -528 623 -523Q623 -517 630 -515Q681 -494 723 -425Q764 -356 764 -284Q764 -158 682 -79Q601 0 473 0H8Q1 0 0 -7Z"},"C":{"w":858,"d":"M851 -313Q858 -313 858 -305Q858 -220 766 -112Q720 -58 637 -22Q553 14 449 14Q222 14 111 -125Q0 -264 0 -497Q0 -731 120 -872Q240 -1014 449 -1014Q557 -1014 642 -976Q727 -938 770 -883Q859 -770 858 -694Q858 -687 851 -687H726Q719 -687 716 -694Q646 -893 449 -893Q301 -893 222 -789Q143 -685 142 -500Q142 -314 222 -210Q302 -106 449 -107Q562 -107 628 -168Q693 -229 716 -305Q717 -312 726 -313Z"},"D":{"w":818,"d":"M374 -879H142Q135 -879 135 -872V-128Q135 -121 142 -121H374Q518 -121 597 -216Q676 -311 676 -490Q676 -669 596 -774Q515 -879 374 -879ZM0 -993Q0 -1000 7 -1000H374Q591 -999 705 -860Q818 -721 818 -490Q818 -258 705 -129Q592 0 374 0H7Q0 0 0 -7Z"},"E":{"w":698,"d":"M0 -993Q0 -1000 7 -1000H690Q697 -1000 698 -993V-886Q698 -879 690 -879H142Q135 -879 135 -872V-583Q135 -576 142 -575H632Q639 -575 639 -568V-462Q639 -455 632 -454H142Q135 -454 135 -447V-128Q135 -121 142 -121H690Q697 -121 698 -114V-7Q698 0 690 0H7Q0 0 0 -7Z"},"F":{"w":646,"d":"M0 -993Q0 -1000 8 -1000H639Q646 -1000 646 -993V-886Q646 -879 639 -879H142Q135 -879 135 -872V-583Q135 -576 142 -575H581Q588 -575 588 -568V-462Q588 -455 581 -454H142Q135 -454 135 -447V-7Q135 0 128 0H8Q1 0 0 -7Z"},"G":{"w":890,"d":"M890 -7Q890 0 883 0H779Q771 0 770 -8L755 -108Q755 -112 750 -114Q745 -115 743 -111Q707 -62 624 -24Q541 14 449 14Q223 14 111 -125Q0 -264 0 -497Q0 -731 120 -872Q240 -1014 449 -1014Q625 -1014 722 -932Q819 -850 854 -726Q856 -719 847 -718H716Q709 -718 707 -726Q675 -809 607 -851Q540 -893 449 -893Q301 -893 221 -789Q141 -685 141 -500Q141 -314 221 -210Q301 -107 451 -107Q601 -107 678 -186Q756 -265 755 -433Q755 -440 748 -440H456Q449 -440 449 -447V-554Q449 -561 456 -561H883Q890 -561 890 -554Z"},"H":{"w":734,"d":"M607 -1000H727Q734 -1000 734 -993V-7Q734 0 727 0H607Q600 0 599 -7V-447Q599 -454 592 -454H142Q135 -454 135 -449V-7Q135 0 128 0H7Q0 0 0 -7V-993Q0 -1000 7 -1000H128Q135 -1000 135 -993V-583Q135 -576 142 -575H592Q599 -575 599 -583V-993Q600 -1000 607 -1000Z"},"I":{"w":135,"d":"M7 -1000H128Q135 -1000 135 -993V-7Q135 0 128 0H7Q0 0 0 -7V-993Q0 -1000 7 -1000Z"},"J":{"w":565,"d":"M7 -313H128Q135 -313 135 -305V-282Q135 -154 203 -121Q234 -107 282 -107Q379 -107 404 -160Q429 -213 431 -282V-993Q431 -1000 438 -1000H558Q565 -1000 565 -993V-282Q565 -144 502 -64Q439 14 286 14Q134 14 67 -67Q0 -148 0 -282V-305Q0 -313 7 -313Z"},"K":{"w":765,"d":"M135 -371V-7Q135 0 128 0H8Q1 0 0 -7V-993Q0 -1000 8 -1000H128Q135 -1000 135 -993V-568Q135 -560 141 -565L577 -993Q584 -1000 588 -1000H750Q753 -1000 755 -997Q756 -994 755 -993L372 -614Q368 -610 372 -602L763 -7Q770 0 759 0H618Q614 0 607 -7L277 -508Q275 -514 268 -508L141 -382Q135 -377 135 -371Z"},"L":{"w":646,"d":"M0 -7V-993Q0 -1000 8 -1000H128Q135 -1000 135 -993V-128Q135 -121 142 -121H639Q646 -121 646 -114V-7Q646 0 639 0H8Q0 0 0 -7Z"},"M":{"w":1014,"d":"M777 -1000H1007Q1014 -1000 1014 -993V-7Q1014 0 1007 0H886Q879 0 879 -7V-858Q879 -865 873 -865Q867 -865 865 -859L615 -7Q612 0 603 0H411Q402 0 399 -7L149 -859Q146 -865 141 -865Q135 -865 135 -858V-7Q135 0 128 0H7Q0 0 0 -7V-993Q0 -1000 7 -1000H237Q243 -1000 247 -993L500 -141Q501 -135 507 -135Q512 -135 514 -141L767 -993Q771 -1000 777 -1000Z"},"N":{"w":807,"d":"M679 -1000H800Q807 -1000 807 -993V-7Q807 0 800 0H591Q584 0 580 -7L149 -861Q146 -868 141 -865Q135 -862 135 -858V-7Q135 0 128 0H7Q0 0 0 -7V-993Q0 -1000 7 -1000H217Q223 -1000 227 -993L657 -141Q661 -135 666 -135Q672 -135 672 -142V-993Q672 -1000 679 -1000Z"},"O":{"w":896,"d":"M755 -500Q755 -686 675 -790Q595 -893 448 -893Q301 -893 221 -789Q141 -685 141 -500Q141 -315 221 -211Q301 -107 449 -107Q596 -107 675 -211Q755 -315 755 -500ZM896 -500Q896 -267 781 -126Q666 14 449 14Q232 14 115 -126Q-1 -267 0 -500Q0 -733 115 -874Q230 -1014 448 -1014Q666 -1014 781 -874Q896 -734 896 -500Z"},"P":{"w":712,"d":"M404 -879H141Q135 -879 135 -872V-526Q135 -519 141 -519H404Q472 -519 524 -571Q576 -624 576 -696Q576 -768 524 -824Q472 -879 404 -879ZM0 -993Q0 -1000 7 -1000H422Q540 -1000 626 -911Q712 -822 712 -697Q712 -571 626 -484Q540 -397 422 -397H141Q135 -397 135 -390V-7Q135 0 128 0H7Q0 0 0 -7Z"},"Q":{"w":927,"d":"M676 -790Q596 -893 449 -893Q301 -893 222 -789Q143 -685 142 -500Q142 -314 222 -210Q302 -106 449 -107Q526 -107 581 -134Q588 -137 581 -144L432 -290Q429 -293 431 -295Q432 -297 435 -297H571Q576 -297 583 -290L666 -207Q671 -203 673 -207Q756 -313 756 -499Q756 -686 676 -790ZM0 -500Q0 -733 116 -874Q232 -1014 449 -1014Q666 -1014 782 -874Q897 -733 897 -493Q897 -253 770 -114Q766 -108 770 -104L925 50Q928 51 926 54Q925 57 922 57H788Q784 57 777 50L686 -40Q683 -42 678 -40Q581 15 449 14Q232 14 116 -126Q0 -266 0 -500Z"},"R":{"w":722,"d":"M404 -879H141Q135 -879 135 -872V-526Q135 -519 141 -519H410Q476 -521 526 -573Q576 -624 576 -696Q576 -768 524 -824Q472 -879 404 -879ZM0 -993Q0 -1000 7 -1000H422Q540 -1000 626 -911Q712 -822 712 -696Q712 -605 664 -533Q617 -460 542 -424Q537 -422 540 -415L721 -7Q724 0 714 0H596Q587 0 582 -7L411 -390Q408 -397 402 -397H141Q135 -397 135 -390V-7Q135 0 128 0H7Q0 0 0 -7Z"},"S":{"w":758,"d":"M578 -726Q578 -798 517 -846Q457 -893 368 -893Q278 -893 218 -846Q159 -799 159 -723Q159 -646 234 -616Q288 -593 375 -583Q461 -573 519 -559Q576 -545 636 -513Q758 -449 758 -282Q758 -161 664 -74Q571 14 387 14Q202 14 101 -69Q0 -153 0 -274Q0 -281 7 -282H133Q141 -282 141 -273Q141 -212 205 -159Q269 -107 379 -107Q488 -107 552 -157Q616 -207 616 -290Q616 -373 542 -408Q481 -437 402 -445Q323 -454 279 -462Q236 -470 184 -491Q132 -512 98 -540Q64 -567 40 -617Q17 -665 17 -729Q17 -858 121 -936Q225 -1014 366 -1014Q508 -1014 611 -939Q714 -864 720 -726Q720 -719 713 -718H585Q578 -719 578 -726Z"},"T":{"w":712,"d":"M288 -7V-874Q285 -879 281 -879H7Q0 -879 0 -886V-993Q0 -1000 7 -1000H704Q711 -1000 712 -993V-886Q712 -879 704 -879H430Q423 -879 423 -872V-7Q423 0 416 0H295Q288 0 288 -7Z"},"U":{"w":710,"d":"M135 -993V-339Q135 -247 200 -177Q266 -107 356 -107Q446 -107 510 -177Q575 -247 575 -339V-993Q575 -1000 582 -1000H703Q709 -1000 710 -993V-339Q709 -191 607 -89Q504 14 356 14Q209 14 104 -89Q-1 -191 0 -339V-993Q0 -1000 7 -1000H128Q135 -1000 135 -993Z"},"V":{"w":863,"d":"M524 0H343Q338 0 335 -7L0 -993Q-1 -1000 8 -1000H141Q145 -1000 148 -993L426 -141Q427 -135 433 -135Q438 -135 441 -141L714 -993Q717 -1000 721 -1000H855Q865 -1000 862 -993L531 -7Q529 0 524 0Z"},"W":{"w":1236,"d":"M934 -142 1091 -993Q1094 -1000 1098 -1000H1227Q1237 -1000 1236 -993L1040 -7Q1037 0 1031 0H815Q811 0 808 -7L625 -856Q624 -862 618 -862Q613 -862 611 -856L427 -7Q425 0 420 0H205Q199 0 196 -7L0 -993Q-1 -1000 8 -1000H138Q142 -1000 145 -993L301 -142Q303 -137 308 -137Q314 -137 316 -142L491 -993Q494 -1000 499 -1000H737Q742 -1000 744 -993L920 -142Q922 -137 927 -137Q933 -137 934 -142Z"},"X":{"w":822,"d":"M816 0H671Q666 0 662 -7L417 -382Q411 -392 403 -382L160 -7Q156 0 149 0H6Q-3 0 1 -7L328 -494Q332 -500 328 -506L1 -993Q-3 -1000 6 -1000H149Q156 -1000 160 -993L403 -618Q410 -608 417 -618L662 -993Q667 -1000 675 -1000H816Q825 -1000 820 -993L494 -506Q490 -500 494 -494L820 -7Q825 0 816 0Z"},"Y":{"w":822,"d":"M479 -431V-7Q479 0 472 0H351Q344 0 344 -7V-431Q344 -433 336 -445L1 -993Q-3 -1000 6 -1000H149Q156 -1000 160 -993L404 -588Q411 -578 417 -588L662 -993Q667 -1000 676 -1000H817Q825 -1000 821 -993L483 -445Q479 -438 479 -431Z"},"Z":{"w":710,"d":"M0 -7V-107Q0 -119 4 -125L546 -870Q551 -879 543 -879H7Q0 -879 0 -886V-993Q0 -1000 7 -1000H703Q710 -1000 710 -993V-893Q710 -879 707 -875L164 -128Q160 -121 166 -121H703Q710 -121 710 -114V-7Q710 0 703 0H7Q0 0 0 -7Z"},"0":{"w":760,"d":"M562 -205Q618 -305 618 -501Q618 -696 562 -795Q507 -893 381 -893Q255 -893 199 -795Q144 -696 144 -500Q144 -304 199 -205Q255 -105 381 -105Q507 -105 562 -205ZM381 16Q0 15 0 -499Q0 -1014 380 -1014Q760 -1014 760 -499Q760 15 381 16Z"},"1":{"w":403,"d":"M268 -915V-993Q268 -1000 275 -1000H396Q403 -1000 403 -993V-7Q403 0 396 0H275Q268 0 268 -7V-676Q268 -696 255 -707Q241 -718 224 -718H7Q0 -718 0 -726V-825Q0 -832 7 -832H183Q218 -832 243 -856Q268 -879 268 -915Z"},"2":{"w":656,"d":"M0 -7V-107Q0 -119 6 -125L400 -510Q522 -626 521 -713Q519 -779 472 -836Q423 -893 338 -893Q254 -893 202 -843Q151 -792 152 -726Q152 -719 145 -718H24Q17 -718 17 -726Q17 -852 105 -933Q194 -1014 338 -1014Q481 -1014 569 -927Q656 -840 656 -716Q656 -592 554 -479Q530 -451 499 -420L186 -132Q183 -130 184 -126Q186 -121 191 -121H649Q656 -121 656 -114V-7Q656 0 649 0H7Q0 0 0 -7Z"},"3":{"w":659,"d":"M263 -568Q263 -575 270 -575H320Q401 -575 451 -620Q501 -665 501 -732Q501 -798 451 -846Q399 -895 322 -893Q244 -892 192 -840Q140 -789 142 -726Q142 -719 135 -718H14Q7 -718 7 -726Q6 -852 94 -932Q183 -1012 322 -1013Q460 -1014 548 -935Q635 -856 636 -733Q637 -646 587 -592Q537 -538 496 -526Q489 -524 488 -519Q488 -513 496 -511Q548 -494 603 -431Q659 -369 659 -270Q659 -144 567 -64Q476 14 322 14Q169 14 85 -68Q0 -150 0 -270Q0 -277 7 -277H128Q135 -277 135 -270Q135 -206 183 -156Q232 -107 319 -107Q406 -107 465 -154Q524 -201 524 -276Q524 -352 466 -404Q408 -455 320 -454H270Q263 -454 263 -462Z"},"4":{"w":788,"d":"M169 -350H474Q481 -350 481 -356V-774Q481 -781 475 -779Q469 -778 467 -775L162 -359Q160 -356 162 -353Q164 -350 169 -350ZM490 -1000H610Q617 -1000 617 -993V-356Q617 -350 623 -350H781Q788 -350 788 -343V-236Q788 -229 781 -229H623Q617 -229 617 -221V-7Q617 0 610 0H488Q481 0 481 -7V-221Q481 -228 474 -229H7Q0 -229 0 -236V-335Q0 -347 4 -356L476 -993Q480 -1000 490 -1000Z"},"5":{"w":690,"d":"M615 -1000Q622 -1000 622 -993V-886Q622 -879 615 -879H197Q190 -879 190 -872L159 -638Q159 -634 160 -630Q162 -626 171 -633Q249 -694 343 -694Q499 -694 594 -597Q690 -501 690 -338Q690 -176 599 -81Q508 14 343 14Q251 14 180 -17Q110 -47 72 -94Q-1 -190 0 -270Q0 -277 7 -277H137Q144 -277 145 -270Q145 -218 194 -162Q242 -107 340 -107Q437 -107 497 -171Q556 -234 556 -340Q556 -445 496 -509Q436 -574 353 -574Q270 -574 223 -551Q177 -527 144 -476Q139 -469 128 -469H17Q10 -469 10 -476L72 -990Q74 -999 83 -1000Z"},"6":{"w":706,"d":"M564 -339Q564 -449 511 -511Q458 -574 353 -574Q248 -574 196 -511Q143 -449 142 -339Q142 -230 196 -168Q250 -105 354 -105Q458 -105 510 -168Q563 -230 564 -339ZM0 -339Q0 -443 54 -545L291 -993Q294 -1000 301 -1000H426Q436 -1000 433 -993L276 -683Q275 -679 278 -675Q282 -671 286 -673Q309 -689 370 -689Q516 -689 611 -592Q706 -495 706 -338Q706 -182 611 -83Q516 15 352 15Q189 15 94 -83Q0 -182 0 -339Z"},"7":{"w":646,"d":"M646 -993V-897Q646 -883 642 -872L318 -7Q316 0 310 0H179Q171 0 173 -7L508 -872Q511 -879 503 -879H7Q0 -879 0 -886V-993Q0 -1000 7 -1000H639Q646 -1000 646 -993Z"},"8":{"w":679,"d":"M471 -846Q420 -893 339 -893Q257 -893 207 -846Q157 -799 157 -732Q157 -665 208 -620Q259 -575 339 -575Q420 -575 471 -620Q521 -665 521 -732Q521 -798 471 -846ZM544 -276Q544 -352 485 -404Q427 -455 339 -455Q251 -455 193 -404Q135 -352 135 -276Q135 -200 193 -154Q252 -107 339 -107Q426 -107 485 -154Q544 -201 544 -276ZM0 -270Q0 -413 117 -488Q142 -504 156 -508Q170 -512 171 -519Q171 -524 163 -526Q122 -538 72 -592Q22 -646 23 -733Q23 -855 111 -935Q199 -1014 339 -1014Q479 -1014 568 -935Q656 -856 656 -733Q656 -646 606 -592Q556 -538 515 -526Q508 -524 508 -519Q508 -513 522 -509Q560 -497 614 -444Q643 -416 661 -370Q679 -325 679 -270Q679 -144 587 -64Q495 14 339 14Q183 14 92 -65Q0 -144 0 -270Z"},"9":{"w":706,"d":"M142 -659Q142 -549 196 -487Q250 -424 354 -424Q458 -424 511 -487Q564 -549 564 -659Q564 -768 511 -831Q458 -893 353 -893Q248 -893 196 -831Q143 -768 142 -659ZM337 -309Q191 -309 96 -406Q0 -503 0 -660Q0 -817 95 -915Q190 -1014 354 -1014Q517 -1014 612 -915Q706 -817 706 -659Q706 -555 652 -453L415 -6Q411 1 405 1H280Q268 1 273 -6L431 -316Q433 -320 429 -323Q425 -327 420 -325Q396 -309 337 -309Z"},".":{"w":184,"d":"M178 0H7Q0 0 0 -7V-180Q0 -187 7 -187H178Q184 -187 184 -180V-7Q184 0 178 0Z"},",":{"w":184,"d":"M69 0H7Q0 0 0 -7V-180Q0 -187 7 -187H178Q184 -187 184 -180V-8Q184 72 135 123Q85 175 7 175Q0 175 0 168V89Q1 83 16 83Q31 83 53 62Q76 41 76 7Q76 0 69 0Z"},"!":{"w":184,"d":"M178 0H7Q0 0 0 -7V-180Q0 -187 7 -187H178Q184 -187 184 -180V-7Q184 0 178 0ZM137 -295H46Q40 -295 40 -302L26 -718V-993Q26 -1000 33 -1000H152Q159 -1000 159 -993V-718L145 -302Q144 -295 137 -295Z"},"?":{"w":646,"d":"M408 0H237Q230 0 230 -7V-180Q230 -187 237 -187H408Q415 -187 415 -180V-7Q415 0 408 0ZM0 -740Q0 -861 88 -938Q176 -1014 320 -1014Q463 -1014 555 -930Q646 -846 646 -723Q646 -635 603 -572Q571 -526 490 -480Q465 -466 416 -442Q395 -431 390 -405V-304Q390 -297 383 -297H263Q256 -297 256 -304V-416Q256 -509 354 -551Q453 -592 483 -630Q513 -669 513 -729Q513 -789 460 -841Q406 -893 319 -893Q232 -893 183 -849Q135 -804 135 -740V-726Q135 -719 128 -718H7Q0 -718 0 -726Z"},"-":{"w":458,"d":"M451 -295H7Q0 -295 0 -302V-416Q0 -423 7 -423H451Q458 -423 458 -416V-302Q458 -295 451 -295Z"},":":{"w":184,"d":"M178 -531H7Q0 -531 0 -538V-712Q0 -718 7 -718H178Q184 -718 184 -712V-538Q184 -531 178 -531ZM178 0H7Q0 0 0 -7V-180Q0 -187 7 -187H178Q184 -187 184 -180V-7Q184 0 178 0Z"},";":{"w":184,"d":"M178 -531H7Q0 -531 0 -538V-712Q0 -718 7 -718H178Q184 -718 184 -712V-538Q184 -531 178 -531ZM69 0H7Q0 0 0 -7V-180Q0 -187 7 -187H178Q184 -187 184 -180V-8Q184 72 135 123Q85 175 7 175Q0 175 0 168V89Q1 83 16 83Q31 83 53 62Q76 41 76 7Q76 0 69 0Z"},"'":{"w":128,"d":"M107 -612H21Q15 -612 15 -619L0 -768V-993Q0 -1000 7 -1000H121Q128 -1000 128 -993V-768L114 -619Q114 -612 107 -612Z"},"/":{"w":453,"d":"M113 0H8Q-2 0 0 -10L332 -996Q335 -1000 339 -1000H445Q455 -999 453 -990L120 -4Q118 0 113 0Z"},"&":{"w":812,"d":"M479 -788Q478 -839 439 -870Q400 -900 340 -900Q279 -900 240 -870Q200 -839 200 -782Q199 -725 295 -633Q300 -629 307 -632Q420 -673 449 -705Q479 -736 479 -788ZM541 -172Q548 -179 541 -184L266 -484Q263 -488 255 -485Q135 -426 135 -316Q135 -227 196 -171Q257 -114 363 -114Q468 -114 541 -172ZM805 0Q720 0 642 -78Q638 -83 632 -78Q510 14 347 14Q185 14 92 -79Q0 -172 0 -301Q0 -469 176 -571Q189 -578 179 -588L144 -628Q73 -705 73 -793Q73 -882 146 -948Q220 -1014 338 -1014Q456 -1014 531 -946Q607 -878 607 -783Q607 -688 548 -635Q490 -583 388 -550Q378 -547 385 -537L610 -294Q618 -283 618 -294Q629 -316 629 -361V-484Q629 -491 636 -492H757Q764 -492 764 -484V-361Q764 -266 720 -190Q714 -182 720 -179L743 -160Q747 -157 753 -153Q759 -148 764 -146Q768 -144 775 -139Q782 -135 805 -135Q812 -135 812 -128V-7Q812 0 805 0Z"},"+":{"w":720,"d":"M419 -288V-7Q419 0 411 0H292Q285 0 285 -7V-288Q285 -295 278 -295H7Q0 -295 0 -302V-416Q0 -423 7 -423H278Q285 -423 285 -431V-712Q285 -718 292 -718H411Q418 -718 419 -712V-431Q419 -424 426 -423H713Q720 -423 720 -416V-302Q720 -295 713 -295H426Q419 -295 419 -288Z"},"(":{"w":288,"d":"M287 274Q291 281 283 282H188Q182 282 178 274Q100 153 49 -20Q-49 -357 49 -699Q100 -872 178 -993Q182 -1000 188 -1000H283Q291 -1000 287 -993Q107 -712 107 -359Q107 -7 287 274Z"},")":{"w":288,"d":"M1 -993Q-3 -1000 6 -1000H101Q106 -1000 110 -993Q189 -872 239 -699Q338 -361 239 -20Q189 153 110 274Q106 281 101 282H6Q-3 282 1 274Q182 -7 182 -359Q182 -712 1 -993Z"},"@":{"w":1272,"d":"M664 -617Q563 -616 496 -546Q429 -477 406 -359Q383 -241 423 -172Q461 -103 563 -103Q664 -103 729 -171Q794 -240 816 -359Q866 -617 664 -617ZM554 295Q269 295 113 98Q-43 -98 16 -404Q50 -599 157 -739Q366 -1014 739 -1014Q859 -1014 965 -971Q1197 -877 1255 -644Q1287 -519 1259 -368Q1239 -267 1201 -189Q1162 -112 1113 -69Q1014 15 924 14Q871 14 841 -23Q812 -60 805 -95Q800 -106 794 -96Q753 -42 686 -14Q619 15 552 14Q389 14 316 -88Q245 -190 274 -365Q303 -541 416 -637Q529 -732 691 -733Q755 -733 800 -706Q845 -679 860 -653Q866 -641 876 -656L895 -712Q898 -718 907 -718H1012Q1020 -718 1018 -712L907 -172Q902 -146 914 -124Q925 -102 958 -102Q1027 -102 1088 -182Q1147 -261 1172 -390Q1196 -518 1169 -623Q1119 -819 916 -895Q821 -930 696 -930Q572 -929 463 -882Q270 -798 167 -578Q122 -483 103 -377Q74 -172 139 -43Q217 115 375 175Q461 207 563 207Q664 207 781 172Q898 137 992 85Q999 81 1000 89L981 178Q978 186 974 189Q911 232 791 264Q672 295 554 295Z"},"#":{"w":737,"d":"M456 -580H310Q304 -580 301 -572L264 -417Q261 -408 271 -408H419Q423 -408 426 -415L462 -571Q465 -580 456 -580ZM7 -580Q0 -580 0 -587V-671Q0 -678 7 -678H226Q233 -678 234 -683L302 -996Q305 -1000 310 -1000H388Q397 -1000 395 -990L328 -686Q325 -678 335 -678H480Q487 -678 489 -684L557 -996Q558 -1000 564 -1000H642Q652 -1000 649 -990L583 -686Q581 -678 589 -678H730Q737 -678 737 -671V-587Q737 -580 730 -580H564Q558 -580 555 -572L519 -416Q516 -408 526 -408H730Q737 -408 737 -401V-317Q737 -310 730 -309H500Q494 -309 493 -304L426 -4Q425 0 419 0H343Q333 0 335 -10L401 -302Q404 -309 395 -309H245Q241 -309 239 -302L172 -4Q169 0 165 0H88Q78 0 81 -10L145 -301Q148 -309 138 -309H7Q0 -309 0 -317V-401Q0 -408 7 -408H164Q171 -408 172 -415L207 -571Q209 -579 200 -580Z"},"%":{"w":1010,"d":"M210 -926Q92 -926 92 -731Q92 -535 210 -535Q328 -535 328 -731Q328 -926 210 -926ZM210 -1014Q419 -1015 419 -731Q419 -447 209 -447Q0 -447 0 -731Q0 -1015 210 -1014ZM683 -269Q683 -74 801 -74Q919 -74 919 -269Q919 -465 801 -465Q683 -465 683 -269ZM800 -553Q1010 -553 1010 -269Q1010 15 801 14Q591 14 591 -269Q591 -552 800 -553ZM755 -1000H854Q865 -1000 861 -988L255 -3Q252 0 250 0H153Q142 0 148 -11L750 -997Q752 -1000 755 -1000Z"},"\"":{"w":370,"d":"M107 -612H21Q15 -612 15 -619L0 -768V-993Q0 -1000 7 -1000H121Q128 -1000 128 -993V-768L114 -619Q114 -612 107 -612ZM348 -612H263Q256 -612 256 -619L241 -768V-993Q241 -1000 248 -1000H362Q369 -1000 370 -993V-768L355 -619Q355 -612 348 -612Z"},"_":{"w":720,"d":"M713 0H7Q0 0 0 -7V-114Q0 -121 7 -121H713Q720 -121 720 -114V-7Q720 0 713 0Z"},"*":{"w":461,"d":"M269 -827V-825L271 -827ZM191 -827H188L191 -825ZM181 -993Q181 -1000 188 -1000H273Q280 -1000 280 -993V-920L270 -836Q269 -827 282 -831L357 -865L425 -886Q432 -889 435 -882L461 -801Q462 -795 457 -793L387 -770L296 -750Q289 -747 294 -741L353 -679L396 -618Q401 -612 394 -608L326 -558Q320 -555 314 -561L273 -618L236 -683Q231 -694 225 -683L187 -617L145 -560Q140 -554 134 -557L65 -606Q59 -610 64 -617L107 -678L165 -741Q169 -747 163 -750L74 -770L4 -793Q-1 -795 0 -801L26 -882Q29 -889 36 -886L104 -865L179 -831Q183 -828 188 -829Q191 -831 190 -836L181 -920Z"},"=":{"w":650,"d":"M643 -451H7Q0 -451 0 -459V-571Q0 -578 7 -578H643Q650 -578 650 -571V-459Q650 -451 643 -451ZM643 -144H7Q0 -144 0 -150V-264Q0 -271 7 -271H643Q650 -271 650 -264V-150Q650 -144 643 -144Z"},"<":{"w":650,"d":"M0 -277V-436Q0 -440 4 -443L640 -717Q650 -721 650 -710V-599Q650 -596 646 -594L118 -361Q115 -359 115 -356Q115 -354 118 -352L646 -125Q650 -122 650 -119V-8Q650 3 640 -1L4 -270Q0 -273 0 -277Z"},">":{"w":650,"d":"M650 -436V-277Q650 -273 646 -270L10 -1Q0 3 0 -8V-119Q0 -122 4 -125L533 -352Q535 -354 535 -356Q535 -359 533 -361L4 -594Q0 -596 0 -599V-710Q0 -721 10 -717L646 -443Q650 -440 650 -436Z"},"$":{"w":758,"d":"M159 -729Q159 -617 319 -591Q326 -589 327 -596V-883Q326 -892 319 -889Q250 -878 204 -833Q158 -788 159 -729ZM437 -119Q437 -110 445 -112Q524 -126 570 -173Q616 -221 616 -286Q616 -352 571 -388Q525 -423 445 -438Q438 -440 437 -433ZM327 -118V-450Q327 -454 322 -454Q160 -477 82 -554Q17 -619 17 -734Q17 -849 105 -924Q193 -999 319 -1011Q326 -1011 327 -1018V-1132Q327 -1139 332 -1139H430Q437 -1139 437 -1132V-1012Q437 -1008 442 -1007Q559 -987 637 -915Q714 -844 720 -726Q720 -719 713 -718H585Q578 -718 578 -726Q578 -780 542 -822Q506 -865 445 -882Q438 -885 437 -877V-581Q437 -574 445 -574Q582 -551 662 -498Q758 -433 758 -282Q757 -172 680 -88Q602 -4 445 11Q438 11 437 17V135Q437 142 430 142H332Q327 142 327 135V19Q327 12 319 11Q169 -1 84 -83Q-1 -164 0 -274Q0 -281 7 -282H133Q141 -282 141 -273Q141 -222 189 -173Q236 -125 319 -111Q327 -112 327 -118Z"}};
const NBI_SPACE = 335;   // the width of a space, in the same units


// ---------- start ----------
// every element with class="ink" becomes a word of wet ink. this line must stay last: it needs the
// letter drawings above (NBI), and a "const" cannot be used before the line that makes it has run.
document.querySelectorAll(".ink").forEach(inkWord);
