import { escapeHTML } from "../core/utils.js?v=202701020217";
import { factsAtSlot, loadFactData } from "../models/funFactData.js?v=202701020217";
import { factForSlot, factSlot, slotStart } from "../models/funFacts.js?v=202701020217";

// The fun fact at the top of the Official side. The clock picks the fact, so it
// changes for everyone at :00, :15, :30 and :45 without a server.
const EARLIER = 6;

const clock = (slot) => new Date(slotStart(slot)).toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit" });

function renderFact(fact, slot) {
  return `
    <p class="fun-fact-type"><span>${escapeHTML(fact.type)}</span><time datetime="${new Date(slotStart(slot)).toISOString()}">${escapeHTML(clock(slot))}</time></p>
    <p class="fun-fact-text">${escapeHTML(fact.text)}</p>
    <a class="fun-fact-link" href="${escapeHTML(fact.link.href)}">${escapeHTML(fact.link.label)}</a>`;
}

export async function startFunFacts(box, { onNew = () => {} } = {}) {
  let data;
  try {
    data = await loadFactData();
  } catch (error) {
    console.error("Fun facts could not load", error);
    return;
  }

  const factsAt = (slot) => factsAtSlot(data, slot);
  if (!factsAt(factSlot()).length) return;

  box.className = "fun-fact";
  box.hidden = false;
  box.innerHTML = `
    <div class="fun-fact-head"><h3>Fun fact</h3><p>Next one in <strong data-fact-left></strong></p></div>
    <div class="fun-fact-bar" aria-hidden="true"><i></i></div>
    <div data-fact-now aria-live="polite"></div>
    <button type="button" class="pulse-action" data-open-alerts aria-haspopup="dialog">Get fun fact alerts</button>
    <details><summary>Earlier facts</summary><ul data-fact-earlier></ul></details>`;
  const left = box.querySelector("[data-fact-left]");
  const bar = box.querySelector(".fun-fact-bar i");
  const now = box.querySelector("[data-fact-now]");
  let shown = -1;

  function tick() {
    const time = Date.now();
    const slot = factSlot(time);
    if (slot !== shown) {
      const facts = factsAt(slot);
      const fact = factForSlot(facts, slot);
      now.innerHTML = `<div class="fun-fact-now">${renderFact(fact, slot)}</div>`;
      box.querySelector("[data-fact-earlier]").innerHTML = Array.from({ length: Math.min(EARLIER, facts.length - 1) }, (_, index) => slot - index - 1)
        .map((old) => `<li>${renderFact(factForSlot(facts, old), old)}</li>`)
        .join("");
      if (shown >= 0) onNew();
      shown = slot;
    }
    const seconds = Math.ceil((slotStart(slot + 1) - time) / 1000);
    left.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    bar.style.transform = `scaleX(${1 - (slotStart(slot + 1) - time) / (slotStart(slot + 1) - slotStart(slot))})`;
  }

  tick();
  setInterval(tick, 1000);
}
