// Läuft auf dem Deck Balancer: meldet die Erweiterung an und reicht Anfrage und Antwort weiter.
const hello = () => window.postMessage({ db: 'hello', version: chrome.runtime.getManifest().version }, location.origin);
window.addEventListener('message', async e => {
  if (e.source !== window || e.origin !== location.origin || !e.data) return;
  if (e.data.db === 'ping') hello();
  if (e.data.db === 'ask') { const ok = await chrome.runtime.sendMessage({ type: 'ask', prompt: e.data.prompt, ai: e.data.ai, fresh: !!e.data.fresh }).catch(() => null); if (!ok) window.postMessage({ db: 'failed' }, location.origin); }
});
chrome.runtime.onMessage.addListener(m => { if (m.type === 'answer') window.postMessage({ db: 'answer', text: m.text }, location.origin); });
hello();
