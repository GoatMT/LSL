import { COMBINE_DAY } from "../core/seasonDates.js?v=202701011652";

// Countdown to Combine Day, used on the home page and signup.html.
const UNITS = [["Days", 86_400], ["Hours", 3_600], ["Minutes", 60], ["Seconds", 1]];

export function countdownParts(now = new Date(), isoDate = COMBINE_DAY) {
  const [year, month, day] = isoDate.split("-").map(Number);
  let left = Math.floor((new Date(year, month - 1, day) - now) / 1000);
  if (left <= 0) return null;
  return UNITS.map(([label, size]) => {
    const value = Math.floor(left / size);
    left %= size;
    return { label, value };
  });
}

function finishedText(now = new Date()) {
  const [year, month, day] = COMBINE_DAY.split("-").map(Number);
  return now < new Date(year, month - 1, day + 1) ? "Combine Day is today!" : "Combine Day has passed.";
}

const digits = (part) => (part.label === "Days" ? String(part.value) : String(part.value).padStart(2, "0"));

export function renderCombineCountdown() {
  const parts = countdownParts();
  if (!parts) return `<p class="countdown-done">${finishedText()}</p>`;
  return `
    <div class="countdown" role="timer" aria-label="${parts[0].value} days until Combine Day" data-countdown>
      ${parts.map((part) => `<div aria-hidden="true"><strong data-unit="${part.label}">${digits(part)}</strong><span>${part.label}</span></div>`).join("")}
    </div>`;
}

export function startCountdown(root = document) {
  const box = root.querySelector("[data-countdown]");
  if (!box) return;
  const timer = setInterval(() => {
    if (!box.isConnected) {
      clearInterval(timer);
      return;
    }
    const parts = countdownParts();
    if (!parts) {
      clearInterval(timer);
      box.outerHTML = renderCombineCountdown();
      return;
    }
    parts.forEach((part) => {
      const number = box.querySelector(`[data-unit="${part.label}"]`);
      if (number.textContent === digits(part)) return;
      number.textContent = digits(part);
      // Restart the small tick animation.
      number.classList.remove("is-ticking");
      void number.offsetWidth;
      number.classList.add("is-ticking");
    });
  }, 1000);
}
