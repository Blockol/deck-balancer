// Merkt sich einen laufenden Auftrag und verbindet den Tab der Website mit dem Chat-Tab.
const URLS = { chatgpt: 'https://chatgpt.com/', gemini: 'https://gemini.google.com/app' }, S = chrome.storage.session;
chrome.runtime.onMessage.addListener((m, from, reply) => { run(m, from.tab).then(reply, () => reply(null)); return true; });
async function run(m, tab) {
  if (!tab) return null;
  if (m.type === 'ask' && tab.url.startsWith('https://blockol.github.io/deck-balancer/')) {
    if (typeof m.prompt !== 'string' || m.prompt.length > 20000 || !URLS[m.ai]) return null;
    const chat = await chrome.tabs.create({ url: 'about:blank', index: tab.index + 1 });
    await S.set({ job: { site: tab.id, chat: chat.id, prompt: m.prompt } });
    await chrome.tabs.update(chat.id, { url: URLS[m.ai] });
    return true;
  }
  const { job } = await S.get('job');
  if (!job || job.chat !== tab.id) return null;                         // andere Chat-Tabs bleiben unberührt
  if (m.type === 'ready') { const first = !job.sent; if (first) await S.set({ job: { ...job, sent: true } }); return { prompt: first ? job.prompt : '' }; }
  if (m.type === 'answer') {
    await chrome.tabs.sendMessage(job.site, { type: 'answer', text: String(m.text).slice(0, 20000) });
    const t = await chrome.tabs.update(job.site, { active: true }); await chrome.windows.update(t.windowId, { focused: true });
    return true;
  }
  return null;
}
