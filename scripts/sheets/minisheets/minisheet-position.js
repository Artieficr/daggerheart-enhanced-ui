/**
 * Shared minisheet screen-anchoring logic (`_injectContainer`/collapse/
 * expand), used by all five minisheet files. All five minisheet types anchor bottom-left, with no
 * per-type centering or horizontal offset.
 */

// z-index:90 — above the Countdown Tracker (75, see countdown-tracker.css)
// and Party Overview (60), so anything popping out of the minisheet (the
// Effects & Conditions panel included) renders over those ambient widgets
// instead of under them — but still below Foundry's own --z-index-window
// (100), the tier every genuine Foundry ApplicationV2 window (an item
// sheet, a Dialog, the compendium browser, etc.) renders at or above, so a
// real window opened from the minisheet (right-click an item, say) is never
// left rendering behind it.
export function containerStyleFor() {
  return "position:fixed;bottom:var(--minisheet-lift, 0px);left:0;z-index:90;";
}

export function transformOriginFor() {
  return "bottom left";
}

export function scaleTransformFor(scale) {
  return `scale(${scale})`;
}

/**
 * Slides the minisheet into view. Set the element's own transition first: with "none" or no transition, it shows
 * at once.
 */
export function slideMinisheetIn(element) {
  setMinisheetFaded(element, false);
  element.style.transform = "";
}

/**
 * Slides the minisheet below the screen. The card hand and the panels that open above it can be taller than it is, so
 * all of it is hidden as well. What was open stays open for when the minisheet comes back.
 */
export function slideMinisheetOut(element) {
  element.style.transform = `translateY(calc(${element.offsetHeight + 58}px + var(--minisheet-lift, 0px)))`;
  setMinisheetFaded(element, true);
}

function setMinisheetFaded(element, faded) {
  const wrapper = element.querySelector(".minisheet-transform-wrapper");
  const animated = element.style.transition.startsWith("transform");
  wrapper.style.transition = animated ? "opacity 0.2s ease, visibility 0.3s" : "none";
  wrapper.style.opacity = faded ? "0" : "";
  wrapper.style.visibility = faded ? "hidden" : "";
}

/** Whether the minisheet in this container is on screen, rather than closed with its close tab. */
export function isMinisheetShown(element) {
  return element.querySelector(".minisheet-transform-wrapper")?.style.visibility !== "hidden";
}

/** Builds the #enhanced-ui-sheet container + its scaled inner wrapper. */
export function injectMinisheetContainer() {
  const container = document.createElement("div");
  container.id = "enhanced-ui-sheet";
  container.style.cssText = containerStyleFor();

  const scaleWrapper = document.createElement("div");
  scaleWrapper.classList.add("minisheet-transform-wrapper");
  scaleWrapper.style.transformOrigin = transformOriginFor();

  const scale = game.settings.get("daggerheart-enhanced-ui", "minisheetScale");
  scaleWrapper.style.transform = scaleTransformFor(scale);

  container.appendChild(scaleWrapper);
  document.body.appendChild(container);
  _resizeObserver?.observe(container);
  return container;
}

// ─── MACRO BAR ───────────────────────────────────────────────────────────────
// With "Keep Macro Bar Visible" on, the minisheet stays in the bottom-left corner while it fits beside the macro
// bar, and sits above the bar's height when it doesn't.

const MACROBAR_GAP = 8; // same as between Foundry's macro slots
const CLOSE_TAB_WIDTH = 20; // .toggle-minisheet.close

let _resizeObserver = null;

export function keepsMacrobar() {
  return game.settings.get("daggerheart-enhanced-ui", "keepMacrobar");
}

/** The space the macro bar takes up, with the Fear tracker when it's docked above the bar. Null when neither shows. */
function getMacrobarArea() {
  const rects = [...document.querySelectorAll("#hotbar, #ui-bottom #resources")]
    .map((el) => el.getBoundingClientRect())
    .filter((rect) => rect.height);
  if (!rects.length) return null;
  return { left: Math.min(...rects.map((r) => r.left)), top: Math.min(...rects.map((r) => r.top)) };
}

/** Moves the open minisheet clear of the macro bar, or back into the corner. A scene's environment goes above it. */
export function placeMinisheets() {
  const bar = keepsMacrobar() ? getMacrobarArea() : null;
  const clearance = bar ? Math.max(0, Math.round(window.innerHeight - bar.top + MACROBAR_GAP)) : 0;
  const scale = game.settings.get("daggerheart-enhanced-ui", "minisheetScale");

  const wrappers = [...document.querySelectorAll(".minisheet-transform-wrapper")];
  const environment = wrappers.find((wrapper) => wrapper.querySelector(".minisheet.environment"));
  const base = environment && wrappers.find((wrapper) => wrapper !== environment && wrapper.querySelector(".minisheet"));

  wrappers.forEach((wrapper) => {
    if (base && wrapper === environment) return;
    const container = wrapper.parentElement;
    const lifted = !!bar && wrapper.getBoundingClientRect().right + CLOSE_TAB_WIDTH * scale + MACROBAR_GAP > bar.left;
    container.classList.toggle("above-macrobar", lifted);
    container.style.setProperty("--minisheet-lift", `${lifted ? clearance : 0}px`);
    // A hand that opens to the right of the minisheet reaches over the macro bar even when the minisheet doesn't
    container.style.setProperty("--card-hand-lift", `${lifted ? 0 : clearance / scale}px`);
  });

  if (base) {
    // Heights instead of positions, because the minisheet can be mid-slide
    const effectsBar = base.querySelector(".effects-bar-container")?.getBoundingClientRect().height ?? 0;
    const lift = parseFloat(base.parentElement.style.getPropertyValue("--minisheet-lift")) + base.getBoundingClientRect().height + effectsBar + MACROBAR_GAP;
    environment.parentElement.classList.add("above-macrobar");
    environment.parentElement.style.setProperty("--minisheet-lift", `${Math.round(lift)}px`);
  }
}

/** Keeps the minisheet placed while the window, the sidebar, the macro bar or the minisheet itself change. */
export function registerMinisheetPlacement() {
  _resizeObserver = new ResizeObserver(() => placeMinisheets());
  const observeBar = () => document.querySelectorAll("#ui-bottom, #hotbar, #resources").forEach((el) => _resizeObserver.observe(el));
  observeBar();

  window.addEventListener("resize", placeMinisheets);
  Hooks.on("collapseSidebar", placeMinisheets);
  Hooks.on("renderHotbar", () => {
    observeBar();
    placeMinisheets();
  });

  // The system can dock the Fear tracker above the macro bar, or take it away, at any time
  const bottom = document.getElementById("ui-bottom");
  if (bottom) {
    new MutationObserver(() => {
      observeBar();
      placeMinisheets();
    }).observe(bottom, { childList: true });
  }

  // Foundry slides the macro bar sideways, with an animation, to keep it clear of the sidebar
  document.addEventListener("transitionend", (event) => {
    if (event.target.id === "hotbar") placeMinisheets();
  });
}
