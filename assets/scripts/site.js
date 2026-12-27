// site.js : makes the whole site ONE page. the address bar says "fractal.fish" and never anything else, whichever part of the site
// you are looking at. the parts are called VIEWS:
//   landing        the huge word and the ENTER button
//   menu           the f.f in the corner, and the four tiles
//   writing, codes, photography, artifacts     the page behind each tile
// they are all in index.html. only one is on show at a time: <body data-view="..."> says which, and style.css hides the rest
// ("THE VIEWS" at the top of that file). this file changes data-view when you press ENTER, click a tile or press BACK.
//
// THE BACK BUTTON. a browser keeps a list of the pages you have visited, and its back button walks back along it. we add to that list
// ourselves, with history.pushState(), every time the view changes, without changing the address. then the back button works as
// you would expect (from a section back to the menu), because we hear about it: the "popstate" event.
// the one exception is the landing page: going back to it reloads the page, which starts the intro again from the beginning.
//
// LOADING. the menu needs three big scripts (grid.js is over a megabyte). the landing page does not, so they are not loaded until
// you press ENTER (loadMenuScripts, below): they download and get read while the landing page slides away, and the menu starts the
// moment it shows. that keeps the landing page quick to open, and keeps the slide smooth.


const MENU_SCRIPTS = [
  "assets/scripts/grid.js?v=29",
  "assets/scripts/light.js?v=29",
  "assets/scripts/art.js?v=29",
];

const VIEW_TITLES = {
  landing: "fractal.fish",
  menu: "fractal.fish",
  writing: "writing · fractal.fish",
  codes: "codes · fractal.fish",
  photography: "photography · fractal.fish",
  artifacts: "artifacts · fractal.fish",
};

let currentView = "landing";
let menuLoading = null;       // the promise for loading the menu's scripts (a promise is "something that will be ready later")
let menuStarted = false;      // have the pieces of the menu been started yet?


// loadMenuScripts: add a <script> tag for each of the menu's scripts (once), and give back a promise that is ready when all of them
// have arrived. "onerror" counts as arriving too: a script that fails to load must not leave you looking at a black page.
function loadMenuScripts() {
  if (!menuLoading) {
    menuLoading = Promise.all(MENU_SCRIPTS.map(src => new Promise(resolve => {
      const tag = document.createElement("script");
      tag.src = src;
      tag.onload = tag.onerror = resolve;
      document.head.append(tag);
    })));
  }
  return menuLoading;
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));


// showView: show one view. "remember" is false when we are only following the back button (the list of pages is already right).
async function showView(view, remember = true) {
  if (view === "landing") { location.reload(); return; }               // back to the start: begin again
  if (view === "menu" && !menuStarted) await Promise.race([loadMenuScripts(), wait(8000)]);   // (in the normal case they have arrived already. after 8 seconds we go on without them)

  document.body.dataset.view = view;
  document.title = VIEW_TITLES[view];
  if (remember) history.pushState({ view, came: currentView }, "");     // (no address: the address stays as it is)
  currentView = view;
  document.querySelectorAll(".page").forEach(page => { page.scrollTop = 0; });

  // the first time the menu is on show, start its pieces. they are started now, and not when the scripts arrive, because they measure
  // things on the screen (how big a tile is), and that only works when the tiles are showing.
  if (view === "menu" && !menuStarted) {
    menuStarted = true;
    for (const start of ["startCorner", "startGrids", "startLight", "startArt"]) {
      if (typeof window[start] === "function") window[start]();         // (a script that did not arrive is skipped)
    }
  }
}


// ---------- the buttons ----------
// a modifier key (ctrl, shift...) or the middle button is left alone, so "open in a new tab" still works.
const plainClick = event => event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;

// the tiles: every <a class="tile" data-view="writing"> opens that view
document.querySelectorAll("a[data-open]").forEach(link => {
  link.addEventListener("click", event => {
    if (!plainClick(event)) return;
    event.preventDefault();                                              // do not follow the link (it only points at "#writing" and so on)
    showView(link.dataset.open);
  });
});

// BACK: go back along the list if the menu is the page before this one, otherwise just show the menu
document.querySelectorAll("a[data-back]").forEach(link => {
  link.addEventListener("click", event => {
    if (!plainClick(event)) return;
    event.preventDefault();
    if (history.state && history.state.came === "menu") history.back();
    else showView("menu");
  });
});

// the browser's own back and forward buttons
addEventListener("popstate", event => {
  const view = event.state && event.state.view;
  if (view && view !== currentView) showView(view, false);
  else if (!view && currentView !== "landing") showView("landing", false);
});

history.replaceState({ view: "landing", came: null }, "");               // the page we start on is the landing page
