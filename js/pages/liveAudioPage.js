import { setupLayout } from "../core/layout.js?v=202701020337";
import { setDocumentTitle } from "../core/utils.js?v=202701020337";

setupLayout("live-audio.html");
setDocumentTitle("Flemingdon Musalla Live");

const root = document.getElementById("page-root");
root.innerHTML = `
  <section class="section-panel live-audio-hero">
    <div>
      <span class="eyebrow">Lantern of Knowledge Academy</span>
      <h1>Flemingdon Musalla Live</h1>
      <p>Listen to live broadcasts and recordings published by the Musalla.</p>
      <div class="live-audio-actions">
        <a class="button primary" href="https://emasjidlive.co.uk/recordings/flemindonmusalla" target="_blank" rel="noopener noreferrer">Browse published recordings</a>
        <a class="button secondary" href="https://emasjidlive.co.uk/listen/flemindonmusalla" target="_blank" rel="noopener noreferrer">Open live channel</a>
      </div>
    </div>
    <span class="live-audio-live-label"><span class="lsl-audio-live-mark" aria-hidden="true"></span>Official player</span>
  </section>

  <section class="section-panel live-audio-player-section" aria-labelledby="live-audio-player-title">
    <div class="live-audio-section-heading">
      <div><span class="eyebrow">Flemingdon Musalla</span><h2 id="live-audio-player-title">Live Player</h2></div>
      <span class="muted">The stream appears when the Musalla microphone is on.</span>
    </div>
    <div class="live-audio-player-frame">
      <iframe
        title="Flemingdon Musalla live audio player"
        src="https://emasjidlive.co.uk/miniplayer/flemindonmusalla?theme=light"
        loading="eager"
        referrerpolicy="strict-origin-when-cross-origin"
        allow="encrypted-media"
      ></iframe>
    </div>
    <p class="live-audio-recording-note">Only recordings published by the Musalla are available to replay.</p>
  </section>
`;
