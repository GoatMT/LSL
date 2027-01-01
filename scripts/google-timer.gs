// Starts the LSL alert sender every 5 minutes, using Google's free timer.
// GitHub's own timer is often late or skips runs, so this one does the work.
//
// Paste this into a new project on script.google.com. Full steps:
// docs/guides/PULSE-SETUP.md, Part B, step 5.
//
// The GitHub token goes in Project Settings > Script Properties, with the name
// GITHUB_TOKEN. Never write it in this code: the code is public on GitHub.

const WORKFLOW = "https://api.github.com/repos/GoatMT/LSL/actions/workflows/notifications.yml";

// Choose "start" and press Run, once.
function start() {
  sendAlerts();
  stop();
  ScriptApp.newTrigger("sendAlerts").timeBased().everyMinutes(5).create();
  console.log("It works. Alerts now run by themselves every 5 minutes. You can close this page.");
}

// Choose "stop" and press Run to turn the timer off.
function stop() {
  ScriptApp.getProjectTriggers().forEach((trigger) => ScriptApp.deleteTrigger(trigger));
}

function sendAlerts() {
  const press = () => askGitHub("post", "/dispatches", { ref: "main", inputs: { test: "false", auto: "true" } });
  let answer = press();
  // GitHub turns a workflow off after 60 days without changes. This turns it back on.
  if (/disabled/i.test(answer.text)) {
    askGitHub("put", "/enable");
    answer = press();
  }
  if (answer.status < 300) return;
  // GitHub is having trouble. The next run tries again.
  if (answer.status >= 500 || answer.status === 429) {
    console.warn(`GitHub did not answer properly (${answer.status}).`);
    return;
  }
  const help = {
    401: "The GitHub token is wrong or has expired. Make a new one and save it in Script Properties.",
    403: "The GitHub token is not allowed to do this. It needs Actions: Read and write.",
    404: "The GitHub token cannot see the LSL project. Under Repository access, choose LSL.",
    422: "GitHub still has the old notifications.yml. Upload the newest website files first.",
  }[answer.status] || "GitHub refused.";
  throw new Error(`${help} (${answer.status} ${answer.text.slice(0, 200)})`);
}

function askGitHub(method, path, body) {
  const token = (PropertiesService.getScriptProperties().getProperty("GITHUB_TOKEN") || "").trim();
  if (!token) throw new Error("Add GITHUB_TOKEN in Project Settings > Script Properties first.");
  const response = UrlFetchApp.fetch(WORKFLOW + path, {
    method,
    contentType: "application/json",
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" },
    payload: body ? JSON.stringify(body) : undefined,
    muteHttpExceptions: true,
  });
  return { status: response.getResponseCode(), text: response.getContentText() };
}
