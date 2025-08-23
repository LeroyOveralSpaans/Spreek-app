// messageStore.js — single source of truth for chat messages

const ChatMsg = { id: '', role: '', content: '' };

const seen = new Set();
const messages = [];

function addMessage(msg) {
  const id = msg.id ?? hash(msg.role + '|' + msg.content.trim());
  if (seen.has(id)) return;
  seen.add(id);
  messages.push({ ...msg, id });
}

function updateLastAssistant(text) {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'assistant') {
      messages[i] = { ...messages[i], content: text, id: messages[i].id };
      return;
    }
  }
  addMessage({ role: 'assistant', content: text });
}

function hash(s) {
  let h = 0, i = 0; 
  while (i < s.length) h = (h << 5) - h + s.charCodeAt(i++) | 0;
  return 'm_' + (h >>> 0).toString(16);
}

// Make available globally
window.addMessage = addMessage;
window.updateLastAssistant = updateLastAssistant;
window.messages = messages;
