// Tells our own server how the app is used (see server/). Nothing is sent to
// anyone else, and the footer says what is kept.

const VISITOR_KEY = "chess-review:visitor";
const USERNAME_KEY = "chess-review:username";

type Event = "visit" | "player" | "review";

/** Never throws and never waits: the app must work the same without it. */
export function track(type: Event, details: { typed?: boolean; referrer?: string } = {}) {
  try {
    let visitor = localStorage.getItem(VISITOR_KEY);
    if (!visitor) {
      visitor = crypto.randomUUID();
      localStorage.setItem(VISITOR_KEY, visitor);
    }
    const body = JSON.stringify({ type, visitor, username: localStorage.getItem(USERNAME_KEY), ...details });
    navigator.sendBeacon("/api/event", new Blob([body], { type: "application/json" }));
  } catch {
    // Storage or beacons are blocked.
  }
}

let visited = false;

/** Once per page load. */
export function trackVisit() {
  if (visited) return;
  visited = true;
  let referrer: string | undefined;
  try {
    const { hostname } = new URL(document.referrer);
    if (hostname !== location.hostname) referrer = hostname;
  } catch {
    // Opened directly.
  }
  track("visit", { referrer });
}
