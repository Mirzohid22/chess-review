const $ = (selector) => document.querySelector(selector);
const MESSAGES = {
  wrong: "That password isn't right. Try again.",
  wait: "Too many tries. Wait 15 minutes, then try again.",
  unset: "No admin password has been set yet. Run setup.sh on the server to choose one.",
};

// The end of Morphy's Opera Game, 1858: Rd8 mate.
const POSITION = "1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5";
[...POSITION.replaceAll("/", "").replace(/\d/g, (n) => " ".repeat(Number(n)))].forEach((piece) => {
  const square = document.createElement("i");
  if (piece !== " ") {
    const image = new Image();
    image.alt = "";
    image.src = `/chess/pieces/${piece === piece.toUpperCase() ? "w" : "b"}${piece.toUpperCase()}.svg`;
    image.addEventListener("error", () => image.remove());
    square.append(image);
  }
  $("#board").append(square);
});

const password = $("#password");
const message = (text) => {
  $("#message").textContent = text;
  password.setAttribute("aria-invalid", String(Boolean(text)));
};

$("#reveal").addEventListener("click", () => {
  const show = password.type === "password";
  password.type = show ? "text" : "password";
  $("#reveal").textContent = show ? "Hide" : "Show";
  $("#reveal").setAttribute("aria-pressed", String(show));
  password.focus();
});
password.addEventListener("input", () => message(""));
password.addEventListener("keyup", (event) => {
  if (event.getModifierState?.("CapsLock")) message("Caps Lock is on.");
});

$("#form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!password.value) {
    message("Enter the password.");
    return password.focus();
  }
  const submit = $("#submit");
  submit.disabled = true;
  submit.classList.add("busy");
  message("");
  try {
    const res = await fetch("/admin/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: password.value }),
    });
    if (res.ok) return location.replace("/admin");
    const { error } = await res.json().catch(() => ({}));
    message(MESSAGES[error] ?? `The server answered with an error (${res.status}). Try again in a minute.`);
  } catch {
    message("Could not reach the server. Check your connection.");
  }
  submit.disabled = false;
  submit.classList.remove("busy");
  $("#form").animate(
    [0, -8, 7, -4, 0].map((x) => ({ transform: `translateX(${x}px)` })),
    matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 300
  );
  password.select();
});
