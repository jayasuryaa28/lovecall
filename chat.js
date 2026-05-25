/* ══════════════════════════════════════════════════════════════════
   LUMINA — CHAT SYSTEM
   In-call chat + standalone private chat
══════════════════════════════════════════════════════════════════ */

const EMOJIS = ['😊','😍','🥰','😘','💕','❤️','🔥','✨','🎉','😂','🤣','😭','🙏','👏','💪','🎶','🌸','🦋','🌙','⭐','💎','🍀','🌈','💫','🤍','💜','💙','🩷'];

// ── IN-CALL CHAT ──────────────────────────────────────────────────────
let typingTimer = null;
let isTyping = false;

function sendChatMessage() {
  const input = document.getElementById('chatInput');
  const text = input.value.trim();
  if (!text || !state.roomId) return;

  const msg = { text, timestamp: Date.now() };
  renderChatBubble(msg, true);
  socket.emit('chat-message', {
    roomId: state.roomId,
    message: text,
    timestamp: msg.timestamp,
    encrypted: false,
  });
  input.value = '';
  stopTyping();
}

function renderChatBubble(msg, isMine) {
  const container = document.getElementById('chatMessages');
  const bubble = document.createElement('div');
  bubble.className = `msg-bubble ${isMine ? 'mine' : 'theirs'}`;
  const time = new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  bubble.innerHTML = `${escapeHtml(msg.text)}<span class="msg-meta">${time}</span>`;
  container.appendChild(bubble);
  container.scrollTop = container.scrollHeight;

  // Unread badge
  if (!isMine && !state.isChatOpen) {
    state.unreadMessages++;
    const badge = document.getElementById('chatBadge');
    badge.textContent = state.unreadMessages;
    badge.classList.remove('hidden');
  }
}

socket.on('chat-message', ({ message, timestamp, userInfo }) => {
  renderChatBubble({ text: message, timestamp }, false);
  showToast(`💬 ${userInfo?.name || 'Partner'}: ${message.substring(0, 30)}`);
});

// Typing indicator
document.addEventListener('DOMContentLoaded', () => {
  const chatInput = document.getElementById('chatInput');
  if (chatInput) {
    chatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendChatMessage();
        return;
      }
      handleTyping();
    });
  }
});

function handleTyping() {
  if (!isTyping) {
    isTyping = true;
    socket.emit('typing', { roomId: state.roomId, isTyping: true });
  }
  clearTimeout(typingTimer);
  typingTimer = setTimeout(stopTyping, 2000);
}

function stopTyping() {
  if (isTyping) {
    isTyping = false;
    socket.emit('typing', { roomId: state.roomId, isTyping: false });
  }
}

socket.on('peer-typing', ({ isTyping: partnerTyping }) => {
  const el = document.getElementById('chatTyping');
  if (!el) return;
  if (partnerTyping) {
    el.innerHTML = `<span>Partner is typing</span><div class="typing-dots"><span></span><span></span><span></span></div>`;
  } else {
    el.innerHTML = '';
  }
});

// Emoji picker
function toggleEmoji() {
  const picker = document.getElementById('emojiPicker');
  if (picker.classList.contains('hidden')) {
    picker.classList.remove('hidden');
    picker.innerHTML = EMOJIS.map(e =>
      `<button class="emoji-btn-item" onclick="insertEmoji('${e}')">${e}</button>`
    ).join('');
  } else {
    picker.classList.add('hidden');
  }
}

function insertEmoji(emoji) {
  const input = document.getElementById('chatInput');
  input.value += emoji;
  input.focus();
  document.getElementById('emojiPicker').classList.add('hidden');
}

// ── STANDALONE CHAT ───────────────────────────────────────────────────
let standaloneCode = null;
let scIsTyping = false;
let scTypingTimer = null;

function generateChatCode() {
  const name = document.getElementById('chatUserName').value.trim() || 'Anonymous';
  state.userInfo = { ...state.userInfo, name };
  socket.emit('generate-chat-code');
}

socket.on('chat-code-generated', ({ code }) => {
  standaloneCode = code;
  const display = document.getElementById('generatedCodeDisplay');
  document.getElementById('generatedCodeValue').textContent = code;
  display.classList.remove('hidden');
  showToast('Code generated! Share it with your partner.');
});

function joinChat() {
  const code = document.getElementById('chatJoinCode').value.trim();
  if (!code || code.length !== 5) { showToast('Enter a valid 5-digit code'); return; }
  const name = document.getElementById('chatUserName').value.trim() || 'Anonymous';
  state.userInfo = { ...state.userInfo, name };
  standaloneCode = code;
  socket.emit('join-chat', { code, userInfo: state.userInfo });
}

socket.on('chat-joined', ({ code }) => {
  standaloneCode = code;
  enterStandaloneChat({ name: 'Partner', avatar: '👤' });
});

socket.on('chat-partner-joined', ({ userInfo }) => {
  showToast(`${userInfo.name} joined the chat ✨`);
  enterStandaloneChat(userInfo);
});

socket.on('chat-not-found', () => showToast('Code not found. Check and try again.'));
socket.on('chat-full', () => showToast('This chat is full (max 2 users).'));

function enterStandaloneChat(partnerInfo) {
  document.getElementById('chatSetupCard').classList.add('hidden');
  const iface = document.getElementById('standaloneChatInterface');
  iface.classList.remove('hidden');
  document.getElementById('scPartnerAvatar').textContent = partnerInfo.avatar || '👤';
  document.getElementById('scPartnerName').textContent = partnerInfo.name || 'Partner';

  const scInput = document.getElementById('scInput');
  scInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); sendStandaloneMessage(); return; }
    handleScTyping();
  });
}

socket.on('chat-partner-left', () => {
  showToast('Partner left the chat');
  document.getElementById('scPartnerName').textContent = 'Partner left';
});

function sendStandaloneMessage() {
  const input = document.getElementById('scInput');
  const text = input.value.trim();
  if (!text || !standaloneCode) return;

  renderScBubble({ text, timestamp: Date.now() }, true);
  socket.emit('standalone-chat-message', {
    code: standaloneCode,
    message: text,
    userInfo: state.userInfo,
  });
  input.value = '';
  stopScTyping();
}

function renderScBubble(msg, isMine) {
  const container = document.getElementById('scMessages');
  const bubble = document.createElement('div');
  bubble.className = `sc-msg-bubble ${isMine ? 'mine' : 'theirs'}`;
  const time = new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  bubble.innerHTML = `${escapeHtml(msg.text)}<span class="msg-meta">${time}</span>`;
  container.appendChild(bubble);
  container.scrollTop = container.scrollHeight;
}

socket.on('standalone-chat-message', ({ message, userInfo, timestamp }) => {
  renderScBubble({ text: message, timestamp }, false);
});

function handleScTyping() {
  if (!scIsTyping) {
    scIsTyping = true;
    socket.emit('standalone-typing', { code: standaloneCode, isTyping: true });
  }
  clearTimeout(scTypingTimer);
  scTypingTimer = setTimeout(stopScTyping, 2000);
}

function stopScTyping() {
  if (scIsTyping) {
    scIsTyping = false;
    socket.emit('standalone-typing', { code: standaloneCode, isTyping: false });
  }
}

socket.on('standalone-peer-typing', ({ isTyping: t }) => {
  const el = document.getElementById('scTyping');
  if (!el) return;
  el.textContent = t ? 'Partner is typing...' : '';
});

function leaveStandaloneChat() {
  socket.disconnect();
  navigate('home');
  showToast('Chat ended');
}

// ── HELPERS ───────────────────────────────────────────────────────────
function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}