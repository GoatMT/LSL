// Old shared links keep their filters. A merged section takes priority over the old fragment.
const target = new URL(document.getElementById("destination").href);
target.search = location.search;
if (!target.hash) target.hash = location.hash;
location.replace(target.href);
