// Works out the fun fact for each Toronto day with the same code as the website.
// scripts/copy-to-functions.mjs keeps that code in ./site, because Firebase only
// uploads this folder. Scores and awards are read from the live website each time.
let modules;

function loadModules() {
  modules ??= Promise.all([
    import("./site/js/core/config.js"),
    import("./site/js/core/dataLoader.js"),
    import("./site/js/models/funFactData.js"),
    import("./site/js/models/funFacts.js"),
  ]);
  return modules;
}

async function funFactAt(time, siteUrl) {
  const [{ SITE }, { clearDataCache }, { loadFactData, factAtSlot }, { factSlot }] = await loadModules();
  SITE.dataPath = new URL("data", siteUrl).href;
  clearDataCache();
  const data = await loadFactData();
  if (!data.complete) throw new Error("The website's data could not be read, so no fun fact was sent.");
  const slot = factSlot(time);
  const fact = factAtSlot(data, slot);
  return fact && { slot, type: fact.type, text: fact.text };
}

module.exports = { funFactAt };
