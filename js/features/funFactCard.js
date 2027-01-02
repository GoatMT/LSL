import { escapeHTML } from "../core/utils.js?v=202701020337";
import { factAtSlot, loadFactData } from "../models/funFactData.js?v=202701020337";
import { factSlot, slotStart } from "../models/funFacts.js?v=202701020337";

export async function startFunFacts(box, { onNew = () => {} } = {}) {
  if (!box) return;
  let data;
  try {
    data = await loadFactData();
  } catch (error) {
    console.error("Fun facts could not load", error);
    return;
  }
  if (!data.complete) return;

  const dateLabel = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto", month: "short", day: "numeric",
  });
  let shown;
  function refresh() {
    if (!box.isConnected) return;
    const slot = factSlot();
    if (slot !== shown) {
      const fact = factAtSlot(data, slot);
      if (!fact) return;
      box.className = "fun-fact";
      box.innerHTML = `
        <div class="fun-fact-head"><h3>Daily fun fact</h3><p>${escapeHTML(dateLabel.format(slotStart(slot)))}</p></div>
        <div class="fun-fact-now" aria-live="polite">
          <p class="fun-fact-type"><span>${escapeHTML(fact.type)}</span></p>
          <p class="fun-fact-text">${escapeHTML(fact.text)}</p>
          <a class="fun-fact-link" href="${escapeHTML(fact.link.href)}">${escapeHTML(fact.link.label)}</a>
        </div>
        <button type="button" class="pulse-action" data-open-alerts aria-haspopup="dialog">Get daily alerts</button>`;
      box.hidden = false;
      if (shown !== undefined) onNew();
      shown = slot;
    }
    setTimeout(refresh, Math.max(100, slotStart(slot + 1) - Date.now()));
  }
  refresh();
}
