// Merkt sich einen laufenden Auftrag und je KI den zuletzt genutzten Chat, und verbindet den Tab der Website mit dem Chat-Tab.
const START = { chatgpt: 'https://chatgpt.com/', gemini: 'https://gemini.google.com/app' }, S = chrome.storage.session, L = chrome.storage.local;
const CHAT = { chatgpt: /^https:\/\/chatgpt\.com\/(?:g\/[\w-]+\/)?c\/[\w-]+/, gemini: /^https:\/\/gemini\.google\.com\/(?:u\/\d+\/)?app\/\w+/ };
chrome.runtime.onMessage.addListener((m, from, reply) => { run(m, from.tab).then(reply, () => reply(null)); return true; });
async function run(m, tab) {
  if (!tab) return null;
  if (m.type === 'ask' && tab.url.startsWith('https://blockol.github.io/deck-balancer/')) {
    if (typeof m.prompt !== 'string' || m.prompt.length > 20000 || !START[m.ai]) return null;
    const known = !m.fresh && (await L.get('chats')).chats?.[m.ai], job = { site: tab.id, ai: m.ai, prompt: m.prompt };
    const open = known && (await chrome.tabs.query({ url: START[m.ai].replace(/app$/, '') + '*' })).find(t => t.url.startsWith(known));
    if (open) {                                                         // der Chat ist noch offen: dort weitermachen
      await S.set({ job: { ...job, chat: open.id, sent: true } });
      const t = await chrome.tabs.update(open.id, { active: true }); await chrome.windows.update(t.windowId, { focused: true });
      if (await chrome.tabs.sendMessage(open.id, { type: 'job', prompt: m.prompt }).catch(() => null)) return true;
      await S.set({ job: { ...job, chat: open.id } }); await chrome.tabs.reload(open.id); // Erweiterung wurde inzwischen neu geladen
      return true;
    }
    const chat = await chrome.tabs.create({ url: 'about:blank', index: tab.index + 1 });
    await S.set({ job: { ...job, chat: chat.id } });
    await chrome.tabs.update(chat.id, { url: known || START[m.ai] });    // gibt es den Chat nicht mehr, zeigt die KI einen neuen
    return true;
  }
  const { job } = await S.get('job');
  if (!job || job.chat !== tab.id) return null;                         // andere Chat-Tabs bleiben unberührt
  if (m.type === 'ready') { const first = !job.sent; if (first) await S.set({ job: { ...job, sent: true } }); return { prompt: first ? job.prompt : '' }; }
  if (m.type === 'answer') {
    const here = ((await chrome.tabs.get(tab.id)).url.match(CHAT[job.ai]) || [])[0];
    if (here) await L.set({ chats: { ...(await L.get('chats')).chats, [job.ai]: here } });
    await chrome.tabs.sendMessage(job.site, { type: 'answer', text: String(m.text).slice(0, 20000) });
    const t = await chrome.tabs.update(job.site, { active: true }); await chrome.windows.update(t.windowId, { focused: true });
    return true;
  }
  return null;
}
