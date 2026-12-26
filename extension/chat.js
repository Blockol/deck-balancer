// Läuft im Chat, aber nur in dem Tab, den der Deck Balancer geöffnet hat.
// Fügt die Anfrage ein. Gesendet und kopiert wird nur vom Menschen; die Antwort wird nie selbstständig ausgelesen.
const wait = ms => new Promise(r => setTimeout(r, ms));
const isDeck = t => (t.match(/^\W*\d\s*[x×]\s*\S/gmi) || []).length >= 5 && !t.includes('Antworte genau so');
chrome.runtime.sendMessage({ type: 'ready' }).then(async job => {
  if (!job) return;
  const bar = document.createElement('div'), root = bar.attachShadow({ mode: 'closed' }), text = document.createElement('span'), btn = document.createElement('button');
  bar.id = 'deck-balancer-helfer';
  bar.style.cssText = 'position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:2147483647';
  text.setAttribute('role', 'status'); btn.textContent = 'Kopierte Antwort übernehmen';
  const css = document.createElement('style');
  css.textContent = 'div{display:flex;gap:14px;align-items:center;max-width:90vw;padding:12px 16px;background:#0a1230;color:#f1f6ff;border:1.5px solid #63e2ff;border-radius:8px;font:15px/1.4 system-ui,sans-serif;box-shadow:0 4px 24px #0008}button{font:inherit;color:#fff;background:#1c4fc0;border:0;border-radius:6px;padding:7px 12px;cursor:pointer}';
  const box = document.createElement('div'); box.append(text, btn); root.append(css, box); document.documentElement.append(bar);
  const say = t => { text.textContent = 'Deck Balancer: ' + t; };

  if (job.prompt) {
    say('Ich füge deine Anfrage ein …');
    let field = null; for (let k = 0; k < 120 && !field; k++) { field = document.querySelector('#prompt-textarea, rich-textarea [contenteditable="true"], div[contenteditable="true"], main textarea'); if (!field) await wait(250); }
    if (field) { await wait(400); field.focus(); document.execCommand('insertText', false, job.prompt); await wait(200); }
    const there = field && (field.value || field.innerText || '').includes('Yu-Gi-Oh');
    say(there ? 'Drücke auf Senden. Ist die Antwort fertig, klicke darunter auf Kopieren.' : 'Füge die Anfrage mit Strg+V ein und sende sie. Klicke danach unter der Antwort auf Kopieren.');
  } else say('Klicke unter der fertigen Antwort auf Kopieren.');

  let done = false;
  const take = async (t, loud) => {
    if (done) return;
    if (!isDeck(t)) { if (loud) say('In der Zwischenablage ist noch kein Deck. Klicke zuerst unter der Antwort auf Kopieren.'); return; }
    done = true; const ok = await chrome.runtime.sendMessage({ type: 'answer', text: t }).catch(() => null); done = false;
    say(ok ? 'Übernommen. Du kannst diesen Tab schließen.' : 'Der Deck Balancer ist nicht mehr offen. Öffne ihn und füge die Antwort dort ein.');
  };
  const clipboard = () => { // liest nur, was der Mensch gerade kopiert hat
    const old = document.activeElement, a = document.createElement('textarea'); a.style.cssText = 'position:fixed;top:0;left:-999px'; document.body.append(a); a.focus();
    document.execCommand('paste'); const v = a.value; a.remove(); old?.focus?.({ preventScroll: true }); return v;
  };
  btn.onclick = () => take(clipboard(), true);
  document.addEventListener('click', async e => {
    const b = e.isTrusted && e.target.closest?.('button,[role="button"]'); if (!b) return;
    if (/copy|kopier/i.test([b.dataset.testId, b.dataset.testid, b.getAttribute('aria-label'), b.title, b.textContent.slice(0, 40)].join(' '))) { await wait(500); take(clipboard()); }
  }, true);
  document.addEventListener('copy', e => { if (e.isTrusted) take(String(getSelection())); });
}).catch(() => {});
