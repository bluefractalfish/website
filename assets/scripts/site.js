// site.js : makes the whole site ONE page. the address bar says "fractal.fish" and never anything else, whichever part of the site
// you are looking at. the parts are called VIEWS:
//   landing        the huge word and the ENTER button
//   menu           the f.f in the corner, and a calm lava lamp
//   writing, codes, photography, artifacts     the four sections (nothing links to them while the menu has no tiles)
// they are all in index.html. only one is on show at a time: <body data-view="..."> says which, and style.css hides the rest
// ("THE VIEWS" at the top of that file). this file changes data-view when you press ENTER, click a link with data-open, or press BACK.
//
// THE BACK BUTTON. a browser keeps a list of the pages you have visited, and its back button walks back along it. we add to that list
// ourselves, with history.pushState(), every time the view changes, without changing the address. then the back button works as
// you would expect (from a section back to the menu), because we hear about it: the "popstate" event.
// the one exception is the landing page: going back to it reloads the page, which starts the intro again from the beginning.


const VIEW_TITLES = {
  landing: "fractal.fish",
  menu: "fractal.fish",
  writing: "writing · fractal.fish",
  codes: "codes · fractal.fish",
  photography: "photography · fractal.fish",
  artifacts: "artifacts · fractal.fish",
};

let currentView = "landing";
let menuStarted = false;      // has the f.f of the menu been started yet?


// showView: show one view. "remember" is false when we are only following the back button (the list of pages is already right).
function showView(view, remember = true) {
  if (view === "landing") { location.reload(); return; }               // back to the start: begin again

  document.body.dataset.view = view;
  document.title = VIEW_TITLES[view];
  if (remember) history.pushState({ view, came: currentView }, "");     // (no address: the address stays as it is)
  currentView = view;
  document.querySelectorAll(".page").forEach(page => { page.scrollTop = 0; });

  // the first time the menu is on show, draw its f.f. it is drawn now, and not when the page loads, because it measures
  // its letters on the screen, and that only works while the logo is showing.
  if (view === "menu" && !menuStarted) {
    menuStarted = true;
    startCorner();                                                       // (ff.js)
  }
}


// ---------- the buttons ----------
// a modifier key (ctrl, shift...) or the middle button is left alone, so "open in a new tab" still works.
const plainClick = event => event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;

// every <a data-open="writing"> opens that view (the menu has no such links at the moment)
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
