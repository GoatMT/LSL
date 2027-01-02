// Shared parts of the All-Time Stats and Records pages: tabs, filters, links that remember
// the filters, and ranking where equal numbers share a place.
import { escapeHTML, initials } from "../core/utils.js?v=202701020337";

const attribute = (name, value) => `data-${name}="${escapeHTML(value)}"`;

export function tabRow(label, tabs, selected) {
  return `
    <div class="book-views" role="group" aria-label="${escapeHTML(label)}">
      ${tabs.map((tab) => `<button type="button" ${attribute("tab", tab.value)} aria-pressed="${tab.value === selected}">${escapeHTML(tab.label)}</button>`).join("")}
    </div>`;
}

export function pickField({ name, label, options, value, normal }) {
  return `
    <label class="book-field${String(value) === String(normal) ? "" : " is-set"}">
      <span>${escapeHTML(label)}</span>
      <select ${attribute("filter", name)}>
        ${options.map((option) => `<option value="${escapeHTML(option.value)}"${String(option.value) === String(value) ? " selected" : ""}>${escapeHTML(option.label)}</option>`).join("")}
      </select>
    </label>`;
}

export function searchField(label, placeholder, value) {
  return `
    <label class="book-field book-search">
      <span>${escapeHTML(label)}</span>
      <input type="search" data-book-search placeholder="${escapeHTML(placeholder)}" value="${escapeHTML(value)}" autocomplete="off">
    </label>`;
}

export function teamCrest(team, name = team?.name || "") {
  return team?.logo
    ? `<img class="book-crest" src="${escapeHTML(team.logo)}" alt="" loading="lazy" decoding="async" style="background-color:${escapeHTML(team.logoBg || "#ffffff")}">`
    : `<span class="book-crest" aria-hidden="true">${escapeHTML(initials(name, 3))}</span>`;
}

// Filters live in the address, so a link or a refresh opens the same view.
// Anything that is not one of the allowed choices falls back to the normal one.
export function readView(normal, allowed, search = window.location.search) {
  const params = new URLSearchParams(search);
  return Object.fromEntries(
    Object.entries(normal).map(([key, value]) => {
      const given = params.get(key);
      if (given === null) return [key, value];
      return [key, !allowed[key] || allowed[key].includes(given) ? given : value];
    })
  );
}

export function saveView(state, normal) {
  const params = new URLSearchParams();
  Object.entries(normal).forEach(([key, value]) => {
    if (String(state[key]) !== String(value)) params.set(key, state[key]);
  });
  const query = params.toString();
  const { pathname, hash } = window.location;
  window.history.replaceState(null, "", `${pathname}${query ? `?${query}` : ""}${hash || ""}`);
}

// Rows must already be in order. Equal numbers share a place: 1, 2, 2, 4.
export function sharePlaces(rows, valueOf) {
  let place = 0;
  return rows.map((row, index) => {
    if (!index || valueOf(row) !== valueOf(rows[index - 1])) place = index + 1;
    return { ...row, place };
  });
}

export function ordinal(number) {
  const tens = number % 100;
  const ending = tens > 10 && tens < 14 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[number % 10] || "th";
  return `${number}${ending}`;
}

export const plural = (count, one, many = `${one}s`) => (count === 1 ? one : many);

export function joinWords(items) {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

// "Kareem" finds "Karéem", and capital letters do not matter.
export function plainText(value = "") {
  return String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}
