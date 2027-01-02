// Everything shown here came from visitors' browsers, so it is only ever added
// as text, never as HTML.
const REFRESH = 30_000;
const ACTIONS = { visit: "opened the app", player: "chose an account", review: "reviewed a game" };
const SERIES = [["visitors", "Visitors"], ["reviews", "Games reviewed"]];

const $ = (selector) => document.querySelector(selector);
const number = new Intl.NumberFormat();
const regions = new Intl.DisplayNames(undefined, { type: "region" });
const plural = (n, one, many = `${one}s`) => `${number.format(n)} ${n === 1 ? one : many}`;
const percent = (part, whole) => (whole ? `${Math.round((100 * part) / whole)}%` : "–");

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.flat().filter((child) => child != null));
  return node;
}
function svg(tag, attributes, ...children) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}
const styled = (node, styles) => (Object.assign(node.style, styles), node);

const dayText = (ms) => new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const hourText = (h) => `${String(h).padStart(2, "0")}:00`;
const timeText = (ms) => new Date(ms).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
function ago(ms) {
  const minutes = Math.floor((Date.now() - ms) / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return dayText(ms);
}

function flag(code) {
  if (!code) return null;
  const image = el("img", { className: "flag", src: `/flags/${code.toLowerCase()}.svg`, alt: "" });
  image.addEventListener("error", () => image.remove());
  return image;
}
const country = (code) => (code ? [flag(code), regions.of(code)] : ["Unknown"]);

// ── Chess.com pictures ──
// Asked for one at a time, which is what Chess.com wants, and kept for the session.
const LICHESS = "lichess:";
const bare = (name) => (name.startsWith(LICHESS) ? name.slice(LICHESS.length) : name);
const AVATARS = "https://images.chesscomfiles.com/";
const faces = new Map();
let line = Promise.resolve();
function face(name) {
  if (name.startsWith(LICHESS)) return Promise.resolve({}); // no pictures there
  const key = name.toLowerCase();
  if (!faces.has(key)) {
    const saved = sessionStorage.getItem(`face:${key}`);
    faces.set(key, saved ? Promise.resolve(JSON.parse(saved)) : (line = line.then(async () => {
      const res = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(key)}`).catch(() => null);
      if (!res?.ok) return {};
      const data = await res.json();
      const found = {
        avatar: data.avatar?.startsWith(AVATARS) ? data.avatar : null,
        country: data.country?.match(/\/([A-Z]{2})$/)?.[1] ?? null,
        title: data.title ?? null,
      };
      sessionStorage.setItem(`face:${key}`, JSON.stringify(found));
      return found;
    }).catch(() => ({}))));
  }
  return faces.get(key);
}
function avatar(name) {
  const holder = el("span", { className: "avatar" }, name ? bare(name)[0].toUpperCase() : "?");
  if (name) face(name).then((found) => {
    if (found.avatar) holder.replaceChildren(el("img", { src: found.avatar, alt: "" }));
  });
  return holder;
}
function account(name) {
  const base = name.startsWith(LICHESS) ? "https://lichess.org/@/" : "https://www.chess.com/member/";
  const link = el("a", { href: base + encodeURIComponent(bare(name)), target: "_blank", rel: "noreferrer" }, bare(name));
  const extras = el("span", { className: "extras" }, name.startsWith(LICHESS) ? "Lichess" : "");
  face(name).then((found) => {
    if (found.title) link.before(el("b", { className: "title" }, found.title));
    if (found.country) extras.append(flag(found.country));
  });
  return el("span", { className: "who" }, avatar(name), link, extras);
}

// ── Pieces of the page ──
function fill(id, ...content) {
  const section = $(id);
  section.querySelectorAll(":scope > :not(h2, .note)").forEach((node) => node.remove());
  section.append(...content.flat());
}
const empty = (text = "Nothing yet in this period.") => el("p", { className: "empty" }, text);

/** Columns are [heading, row => content, is it a number]. Content may be a list of nodes. */
function table(rows, columns) {
  if (rows.length === 0) return empty();
  const cell = (tag, content, numeric) => el(tag, { className: numeric ? "num" : "" }, [content].flat());
  return el("div", { className: "scroll", tabIndex: 0 },
    el("table", {},
      el("thead", {}, el("tr", {}, columns.map(([title, , numeric]) => cell("th", title, numeric)))),
      el("tbody", {}, rows.map((row) =>
        el("tr", {}, columns.map(([, get, numeric]) => cell("td", numeric ? number.format(get(row)) : get(row), numeric)))))));
}
const asTable = (...args) => el("details", {}, el("summary", {}, "Show as a table"), table(...args));

/** Ranked rows, each with a bar for its share of `whole`. */
function ranking(rows, whole, name) {
  if (rows.length === 0) return empty();
  const most = Math.max(...rows.map((row) => row.visitors));
  return el("ol", { className: "ranking", tabIndex: 0 }, rows.map((row) => el("li", {},
    el("span", { className: "name" }, name(row)),
    el("b", {}, number.format(row.visitors)),
    el("small", {}, percent(row.visitors, whole)),
    el("span", { className: "meter" }, styled(el("i"), { width: `${(100 * row.visitors) / most}%` })))));
}

function spark(values) {
  const most = Math.max(1, ...values);
  const points = values.map((v, i) => `${(100 * i) / Math.max(1, values.length - 1)},${30 - (28 * v) / most}`).join(" ");
  const box = svg("svg", { viewBox: "0 0 100 32", preserveAspectRatio: "none", class: "spark", "aria-hidden": "true" });
  if (values.length > 1) box.append(svg("polyline", { points, "vector-effect": "non-scaling-stroke" }));
  return box;
}

function change(now, before) {
  if (before === undefined) return null;
  if (before === 0) return now ? el("span", { className: "change up" }, "New") : null;
  const by = Math.round((100 * (now - before)) / before);
  if (by === 0) return el("span", { className: "change" }, "No change");
  return el("span", { className: `change ${by > 0 ? "up" : "down"}` }, `${by > 0 ? "▲" : "▼"} ${Math.abs(by)}%`);
}

/** The smallest round number at or above the highest value, so the axis reads easily. */
function ceiling(value) {
  if (value <= 4) return 4;
  const size = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 4, 6, 8, 10].map((n) => n * size).find((n) => n >= value);
}

function trafficChart(rows, label) {
  const top = ceiling(Math.max(...rows.flatMap((row) => SERIES.map(([key]) => row[key]))));
  const x = (i) => (rows.length === 1 ? 50 : (100 * i) / (rows.length - 1));
  const y = (value) => 100 - (100 * value) / top;
  const box = svg("svg", { viewBox: "0 0 100 100", preserveAspectRatio: "none", "aria-hidden": "true" });
  for (const at of [0, 50, 100]) box.append(svg("line", { x1: 0, x2: 100, y1: at, y2: at, class: "grid" }));
  for (const [key] of SERIES) {
    const points = rows.map((row, i) => `${x(i)},${y(row[key])}`);
    if (key === "visitors") box.append(svg("polygon", { points: [`${x(0)},100`, ...points, `${x(rows.length - 1)},100`].join(" "), class: "area" }));
    box.append(svg("polyline", { points: points.join(" "), class: `line ${key}` }));
  }
  const cursor = el("div", { className: "cursor", hidden: true });
  const dots = SERIES.map(([key]) => el("i", { className: `dot ${key}`, hidden: rows.length > 1 }));
  const tip = el("div", { className: "tip", hidden: true });
  const plot = el("div", { className: "plot", tabIndex: 0, role: "img", ariaLabel: "Visitors and games reviewed over time. Use the arrow keys to read each point." },
    box, cursor, ...dots, tip);

  let current = rows.length - 1;
  const point = (i) => {
    current = Math.min(rows.length - 1, Math.max(0, i));
    const row = rows[current];
    styled(cursor, { left: `${x(current)}%` }).hidden = false;
    SERIES.forEach(([key], n) => { styled(dots[n], { left: `${x(current)}%`, top: `${y(row[key])}%` }).hidden = false; });
    tip.replaceChildren(el("b", {}, label(row)), ...SERIES.map(([key, name]) =>
      el("span", {}, el("i", { className: `key ${key}` }), `${name} `, el("b", {}, number.format(row[key])))));
    styled(tip, { left: `${x(current)}%`, transform: `translateX(${x(current) > 60 ? "calc(-100% - 12px)" : "12px"})` }).hidden = false;
    plot.ariaLabel = `${label(row)}: ${plural(row.visitors, "visitor")}, ${plural(row.reviews, "game")} reviewed`;
  };
  const leave = () => { for (const node of [cursor, tip, ...(rows.length > 1 ? dots : [])]) node.hidden = true; };
  if (rows.length === 1) { point(0); leave(); }
  plot.addEventListener("pointermove", (event) => {
    const { left, width } = plot.getBoundingClientRect();
    point(Math.round(((event.clientX - left) / width) * (rows.length - 1)));
  });
  plot.addEventListener("pointerleave", leave);
  plot.addEventListener("focus", () => plot.matches(":focus-visible") && point(current));
  plot.addEventListener("blur", leave);
  plot.addEventListener("keydown", (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (step) { event.preventDefault(); point(current + step); }
  });

  const ends = rows.length > 2 ? [rows[0], rows[Math.floor((rows.length - 1) / 2)], rows.at(-1)] : rows;
  return [
    el("div", { className: "legend" }, SERIES.map(([key, name]) => el("span", {}, el("i", { className: `key ${key}` }), name))),
    el("div", { className: "chart" },
      el("div", { className: "scale" }, [top, top / 2, 0].map((v) => el("span", {}, number.format(v)))),
      plot,
      el("div", { className: "axis" }, ends.map((row) => el("span", {}, label(row))))),
    asTable(rows, [["When", label], ["Visitors", (r) => r.visitors, true], ["Visits", (r) => r.visits, true], ["Reviews", (r) => r.reviews, true]]),
  ];
}

function heatmap(cells, days) {
  const counts = new Map(cells.map((cell) => [`${cell.weekday}-${cell.hour}`, cell.visitors]));
  const most = Math.max(0, ...counts.values());
  const week = [1, 2, 3, 4, 5, 6, 0];
  const name = (weekday, style) => new Date(2023, 0, 1 + weekday).toLocaleDateString(undefined, { weekday: style });
  const readout = el("p", { className: "readout" });
  const peak = cells.reduce((best, cell) => (cell.visitors > (best?.visitors ?? 0) ? cell : best), null);
  const summary = peak
    ? `Busiest: ${name(peak.weekday, "long")} at ${hourText(peak.hour)}, ${plural(peak.visitors, "visitor")}`
    : "Nothing yet in this period.";
  readout.textContent = summary;
  const grid = el("div", { className: "heat" },
    week.flatMap((weekday) => [
      el("span", {}, name(weekday, "short")),
      ...Array.from({ length: 24 }, (_, hour) => {
        const visitors = counts.get(`${weekday}-${hour}`) ?? 0;
        const cell = el("i", { title: `${name(weekday, "long")} ${hourText(hour)}: ${plural(visitors, "visitor")}` });
        // Four steps from faint to full, so that a quiet hour still shows.
        if (visitors) cell.className = `l${Math.ceil((4 * visitors) / most)}`;
        cell.addEventListener("pointerenter", () => { readout.textContent = cell.title; });
        return cell;
      }),
    ]),
    el("span"), ...[0, 6, 12, 18].map((hour) => el("small", {}, hourText(hour))));
  grid.addEventListener("pointerleave", () => { readout.textContent = summary; });
  return [
    el("p", { className: "sub" }, `Last ${days} days, in your local time`), grid,
    el("div", { className: "heat-foot" }, readout,
      el("span", { className: "steps" }, "Less", ...["", "l1", "l2", "l3", "l4"].map((c) => el("i", { className: c })), "More")),
    asTable([...cells].sort((a, b) => b.visitors - a.visitors), [
      ["Day", (c) => name(c.weekday, "long")], ["Hour", (c) => hourText(c.hour)], ["Visitors", (c) => c.visitors, true]]),
  ];
}

function funnel({ visitors, players, reviewers }) {
  if (!visitors) return empty();
  return el("ol", { className: "funnel" },
    [["Opened the app", visitors], ["Had an account chosen", players], ["Reviewed a game", reviewers]].map(([name, value]) =>
      el("li", {},
        styled(el("i"), { width: `${Math.max(2, (100 * value) / visitors)}%` }),
        el("span", {}, name), el("b", {}, number.format(value)), el("small", {}, percent(value, visitors)))));
}

function activity(rows) {
  if (rows.length === 0) return empty();
  return el("ol", { className: "feed", tabIndex: 0 }, rows.map((row) => el("li", {},
    el("span", { className: `mark ${row.type}` }, avatar(row.username)),
    el("span", {},
      el("span", {}, el("b", {}, row.username ? bare(row.username) : "Someone"), ` ${ACTIONS[row.type]}`),
      el("small", {}, flag(row.country), [row.country && regions.of(row.country), row.device].filter(Boolean).join(" · "))),
    el("time", { title: timeText(row.at) }, ago(row.at)))));
}

let latest;
let days = 7;
function show(data) {
  const { summary, previous, timeline } = data;
  const label = (row) => (data.hourly ? hourText(new Date(row.at).getHours()) : dayText(row.at));
  const series = (key) => spark(timeline.map((row) => row[key]));
  const tile = (name, value, ...more) => el("article", {}, el("h3", {}, name), el("strong", {}, number.format(value)), ...more);
  $("#tiles").replaceChildren(
    tile("Visitors", summary.visitors, change(summary.visitors, previous?.visitors), series("visitors")),
    tile("Visits", summary.visits, change(summary.visits, previous?.visits), series("visits")),
    tile("Games reviewed", summary.reviews, change(summary.reviews, previous?.reviews), series("reviews")),
    tile("Came back another day", summary.returning, el("span", { className: "change" }, `${percent(summary.returning, summary.visitors)} of visitors`)));
  $("#tiles").title = previous ? "Arrows compare with the same length of time just before" : "";

  const people = ["Visitors", (row) => row.visitors, true];
  const games = ["Reviews", (row) => row.reviews, true];
  const last = ["Last seen", (row) => ago(row.last)];
  fill("#traffic", ...trafficChart(timeline, label));
  fill("#activity", activity(data.recent));
  fill("#heat", ...heatmap(data.heat, data.heatDays));
  fill("#funnel", funnel(summary));
  fill("#countries", ranking(data.countries, summary.visitors, (row) => country(row.country)));
  fill("#devices", ranking(data.devices, summary.visitors, (row) => row.device));
  fill("#referrers", data.referrers.length
    ? ranking(data.referrers, summary.visitors, (row) => row.referrer)
    : empty("No links from other sites yet. People opened the address directly."));
  fill("#accounts", table(data.accounts, [
    ["Account", (row) => account(row.username)], ["Typed by", (row) => row.typed, true], people, games, last]));
  fill("#ips", table(data.ips, [
    ["IP address", (row) => row.ip], ["Country", (row) => country(row.country)], ["Browsers", (row) => row.visitors, true],
    ["Visits", (row) => row.visits, true], games, last]));
}

function status(text, on) {
  $("#live").classList.toggle("on", on);
  $("#live span").textContent = text;
}

let request = 0;
async function load({ quiet = false } = {}) {
  const mine = ++request;
  for (const button of document.querySelectorAll("#range button")) {
    button.setAttribute("aria-pressed", String(Number(button.dataset.days) === days));
  }
  if (!quiet) $("main").classList.add("loading");
  try {
    const res = await fetch(`/admin/api/stats?days=${days}&offset=${new Date().getTimezoneOffset()}`);
    if (res.status === 401) return location.replace("/admin/login");
    if (!res.ok) throw new Error(`The server answered with an error (${res.status}).`);
    const text = await res.text();
    if (mine !== request) return;
    const data = JSON.parse(text);
    // A quiet refresh with nothing new leaves the page, and any scrolling, alone.
    if (!quiet || text !== latest) show(data);
    latest = text;
    status(`Live · ${number.format(data.summary.active)} active in the last 30 min`, true);
    $("main").hidden = false;
    $("#error").hidden = true;
  } catch (error) {
    if (mine !== request) return;
    status("Not connected", false);
    $("#error").textContent = `Could not load the numbers. ${error.message}`;
    $("#error").hidden = false;
  }
  $("main").classList.remove("loading");
}

$("#range").addEventListener("click", (event) => {
  if (!event.target.dataset.days) return;
  days = Number(event.target.dataset.days);
  load();
});
$("#logout").addEventListener("click", async () => {
  await fetch("/admin/api/logout", { method: "POST", headers: { "Content-Type": "application/json" } }).catch(() => {});
  sessionStorage.clear();
  location.replace("/admin/login");
});
setInterval(() => document.visibilityState === "visible" && load({ quiet: true }), REFRESH);
document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && load({ quiet: true }));
load();
