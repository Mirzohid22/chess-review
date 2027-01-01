// Everything shown here came from visitors' browsers, so it is only ever added
// as text, never as HTML.
const $ = (selector) => document.querySelector(selector);
const number = new Intl.NumberFormat();
const regions = new Intl.DisplayNames(undefined, { type: "region" });
const ACTIONS = { visit: "Opened the app", player: "Chose an account", review: "Reviewed a game" };

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((child) => child != null));
  return node;
}

const day = (iso) => new Date(`${iso}T00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const hour = (h) => `${String(h).padStart(2, "0")}:00`;
const time = (ms) => new Date(ms).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

function country(code) {
  if (!code) return ["Unknown"];
  const flag = el("img", { src: `/flags/${code.toLowerCase()}.svg`, alt: "" });
  flag.addEventListener("error", () => flag.remove());
  return [flag, regions.of(code)];
}

const account = (name) =>
  name ? [el("a", { href: `https://www.chess.com/member/${encodeURIComponent(name)}`, target: "_blank", rel: "noreferrer" }, name)] : ["–"];

/** Columns are [heading, row => content, is it a number]. Content may be a list of nodes. */
function table(rows, columns) {
  if (rows.length === 0) return el("p", { className: "empty" }, "Nothing yet in this period.");
  const cell = (tag, content, numeric) => el(tag, { className: numeric ? "num" : "" }, ...[content].flat());
  return el("div", { className: "scroll" },
    el("table", {},
      el("thead", {}, el("tr", {}, ...columns.map(([title, , numeric]) => cell("th", title, numeric)))),
      el("tbody", {}, ...rows.map((row) =>
        el("tr", {}, ...columns.map(([, get, numeric]) => cell("td", numeric ? number.format(get(row)) : get(row), numeric)))))));
}

function bars(rows, label) {
  const max = Math.max(1, ...rows.map((row) => row.visitors));
  const tip = el("div", { className: "tip", hidden: true });
  const plot = el("div", { className: "bars" }, ...rows.map((row, i) => {
    const text = `${label(row)}: ${number.format(row.visitors)} ${row.visitors === 1 ? "visitor" : "visitors"}`;
    const bar = el("i");
    bar.style.height = `${(100 * row.visitors) / max}%`;
    const button = el("button", { type: "button", ariaLabel: text }, bar);
    const show = () => {
      tip.textContent = text;
      tip.hidden = false;
      // Keep the label inside the chart at either end.
      tip.style.left = `${Math.min(85, Math.max(15, (100 * (i + 0.5)) / rows.length))}%`;
    };
    const hide = () => { tip.hidden = true; };
    for (const name of ["pointerenter", "focus"]) button.addEventListener(name, show);
    for (const name of ["pointerleave", "blur"]) button.addEventListener(name, hide);
    return button;
  }));
  const ends = rows.length > 1 ? [rows[0], rows[Math.floor(rows.length / 2)], rows.at(-1)] : rows;
  return [
    el("div", { className: "chart" },
      el("span", { className: "max" }, number.format(max)), plot, tip,
      el("div", { className: "axis" }, ...ends.map((row) => el("span", {}, label(row))))),
    el("details", {}, el("summary", {}, "Show as a table"),
      table(rows, [["When", label], ["Visitors", (row) => row.visitors, true]])),
  ];
}

function fill(id, ...content) {
  const section = $(id);
  section.querySelectorAll(":scope > :not(h2, .note)").forEach((node) => node.remove());
  section.append(...content);
}

function show(data) {
  const { visitors, returning, visits, reviews, active } = data.summary;
  const tiles = [
    ["Visitors", visitors],
    ["Came back another day", returning],
    ["Visits", visits],
    ["Games reviewed", reviews],
    ["Active in last 30 min", active],
  ];
  $("#summary").replaceChildren(
    ...tiles.map(([name, value]) => el("div", {}, el("dt", {}, name), el("dd", {}, number.format(value)))));

  const people = ["Visitors", (row) => row.visitors, true];
  const games = ["Reviews", (row) => row.reviews, true];
  const last = ["Last seen", (row) => time(row.last)];
  const place = ["Country", (row) => country(row.country)];
  fill("#by-day", ...bars(data.days, (row) => day(row.day)));
  fill("#by-hour", ...bars(data.hours, (row) => hour(row.hour)));
  fill("#countries", table(data.countries, [place, people, games]));
  fill("#accounts", table(data.accounts, [
    ["Account", (row) => account(row.username)], ["Typed by", (row) => row.typed, true], people, games, last]));
  fill("#devices", table(data.devices, [["Device", (row) => row.device], people]));
  fill("#referrers", table(data.referrers, [["Site", (row) => row.referrer], people]));
  fill("#ips", table(data.ips, [
    ["IP address", (row) => row.ip], place, ["Browsers", (row) => row.visitors, true],
    ["Visits", (row) => row.visits, true], games, last]));
  fill("#recent", table(data.recent, [
    ["Time", (row) => time(row.at)], ["What", (row) => ACTIONS[row.type]], ["Account", (row) => account(row.username)],
    place, ["Device", (row) => row.device], ["IP address", (row) => row.ip ?? "Erased"]]));
}

let latest = 0;
async function load(days) {
  const request = ++latest;
  for (const button of document.querySelectorAll("#range button")) {
    button.setAttribute("aria-pressed", String(Number(button.dataset.days) === days));
  }
  $("main").classList.add("loading");
  try {
    const res = await fetch(`/admin/api/stats?days=${days}&offset=${new Date().getTimezoneOffset()}`);
    if (!res.ok) throw new Error(`The server answered with an error (${res.status}).`);
    const data = await res.json();
    if (request !== latest) return;
    show(data);
    $("main").hidden = false;
    $("#error").hidden = true;
  } catch (error) {
    if (request !== latest) return;
    $("#error").textContent = `Could not load the numbers. ${error.message}`;
    $("#error").hidden = false;
  }
  $("main").classList.remove("loading");
}

$("#range").addEventListener("click", (event) => {
  const { days } = event.target.dataset;
  if (days) load(Number(days));
});
load(7);
