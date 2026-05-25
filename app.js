/* ══════════════════════════════════════════════════════════════════
   LUMINA — MAIN APP LOGIC
   Navigation, room flow, socket management, UI utilities
══════════════════════════════════════════════════════════════════ */

// ── SOCKET ──────────────────────────────────────────────────────────
const socket = io({ transports: ['websocket', 'polling'] });

// ── STATE ────────────────────────────────────────────────────────────
const state = {
  currentPage: 'home',
  roomId: null,
  userInfo: { name: '', avatar: '🦋' },
  localStream: null,
  isMuted: false,
  isCamOff: false,
  isChatOpen: false,
  unreadMessages: 0,
  isScreenSharing: false,
  screenStream: null,
  settings: JSON.parse(localStorage.getItem('lumina-settings') || '{}'),
};

// ── NAVIGATION ───────────────────────────────────────────────────────
function navigate(page) {
  const current = document.getElementById(`page-${state.currentPage}`);
  const next = document.getElementById(`page-${page}`);
  if (!next) return;

  if (current) { current.style.display = 'none'; current.classList.remove('active'); }

  next.style.display = 'flex';
  next.classList.add('active');
  next.classList.remove('slide-in');
  void next.offsetWidth; // reflow
  next.classList.add('slide-in');

  state.currentPage = page;
  document.body.dataset.page = page;

  // Show/hide navbar
  const hideNavPages = ['waiting', 'call'];
  document.getElementById('navbar').style.display = hideNavPages.includes(page) ? 'none' : 'flex';

  // Page-specific setup
  if (page === 'create-room') onCreateRoomPage();
  if (page === 'chat') onChatPage();
}

// ── CREATE ROOM PAGE ─────────────────────────────────────────────────
function onCreateRoomPage() {
  socket.emit('generate-room-code');
}

socket.on('room-code-generated', ({ code }) => {
  document.getElementById('createRoomCode').textContent = code;
  state.pendingRoomCode = code;
});

function regenerateRoomCode() {
  document.getElementById('createRoomCode').textContent = '...';
  socket.emit('generate-room-code');
}

// ── ENTER ROOM ────────────────────────────────────────────────────────
async function enterRoom(flow) {
  const nameEl = document.getElementById(flow === 'create' ? 'createName' : 'joinName');
  const name = (nameEl?.value || '').trim() || 'Anonymous';
  const avatar = getSelectedAvatar(flow);

  let roomId;
  if (flow === 'create') {
    roomId = state.pendingRoomCode || document.getElementById('createRoomCode').textContent;
  } else {
    roomId = document.getElementById('joinRoomCode').value.trim().toUpperCase();
    if (!roomId) { showToast('Please enter a room code'); return; }
  }

  state.userInfo = { name, avatar };
  state.roomId = roomId;

  // Request camera/mic
  try {
    const constraints = getMediaConstraints();
    state.localStream = await navigator.mediaDevices.getUserMedia(constraints);
  } catch (err) {
    console.warn('Media not available:', err.message);
    // Proceed without media (audio-only or avatar mode)
    try {
      state.localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (_) {
      state.localStream = null;
    }
  }

  // Go to waiting room
  navigate('waiting');
  setupWaitingRoom();

  // Join socket room
  socket.emit('join-room', { roomId, userInfo: { name, avatar } });
}

function getMediaConstraints() {
  const q = state.settings.quality || 'hd';
  const video = {
    hd: { width: { ideal: 1280 }, height: { ideal: 720 } },
    fhd: { width: { ideal: 1920 }, height: { ideal: 1080 } },
    sd: { width: { ideal: 640 }, height: { ideal: 480 } },
  }[q] || { width: { ideal: 1280 }, height: { ideal: 720 } };

  return {
    audio: {
      echoCancellation: state.settings.echo !== false,
      noiseSuppression: state.settings.noise !== false,
      autoGainControl: true,
    },
    video,
  };
}

// ── WAITING ROOM ──────────────────────────────────────────────────────
function setupWaitingRoom() {
  document.getElementById('waitingAvatar').textContent = state.userInfo.avatar;
  document.getElementById('waitingName').textContent = state.userInfo.name;
  document.getElementById('waitingRoomCode').textContent = state.roomId;

  const videoEl = document.getElementById('localVideoWaiting');
  if (state.localStream) {
    videoEl.srcObject = state.localStream;
  }
}

function copyRoomCode() {
  navigator.clipboard.writeText(state.roomId).then(() => showToast('Code copied! ✓'));
}

function shareRoomCode() {
  if (navigator.share) {
    navigator.share({ title: 'Lumina Room', text: `Join my private room: ${state.roomId}` });
  } else {
    copyRoomCode();
  }
}

let waitingMicMuted = false;
let waitingCamOff = false;

function toggleWaitingMic() {
  waitingMicMuted = !waitingMicMuted;
  if (state.localStream) {
    state.localStream.getAudioTracks().forEach(t => t.enabled = !waitingMicMuted);
  }
  const btn = document.getElementById('waitingMicBtn');
  btn.classList.toggle('off', waitingMicMuted);
  showToast(waitingMicMuted ? 'Mic muted' : 'Mic on');
}

function toggleWaitingCam() {
  waitingCamOff = !waitingCamOff;
  if (state.localStream) {
    state.localStream.getVideoTracks().forEach(t => t.enabled = !waitingCamOff);
  }
  const btn = document.getElementById('waitingCamBtn');
  btn.classList.toggle('off', waitingCamOff);
  showToast(waitingCamOff ? 'Camera off' : 'Camera on');
}

// ── SOCKET: ROOM EVENTS ──────────────────────────────────────────────
socket.on('room-joined', ({ userCount, existingUsers }) => {
  if (userCount === 2 && existingUsers.length > 0) {
    // Partner already in room — initiate call
    startCall(existingUsers[0]);
  }
});

socket.on('user-joined', ({ userInfo }) => {
  // We're host, partner joined
  showToast(`${userInfo.name} joined the room`);
  startCall(userInfo);
});

socket.on('room-full', () => {
  showToast('Room is full (max 2 users)');
  navigate('home');
});

socket.on('user-left', () => {
  showToast('Partner left the call');
  document.getElementById('reconnectingOverlay').classList.remove('hidden');
  setTimeout(() => {
    if (state.settings.reconnect !== false) {
      document.getElementById('reconnectingOverlay').classList.add('hidden');
    }
  }, 5000);
});

// ── CALL CONTROLS ────────────────────────────────────────────────────
function toggleMic() {
  state.isMuted = !state.isMuted;
  if (state.localStream) {
    state.localStream.getAudioTracks().forEach(t => t.enabled = !state.isMuted);
  }
  const btn = document.getElementById('micBtn');
  btn.classList.toggle('muted', state.isMuted);
  btn.querySelector('.icon-on').classList.toggle('hidden', state.isMuted);
  btn.querySelector('.icon-off').classList.toggle('hidden', !state.isMuted);
  socket.emit('media-state', { muted: state.isMuted, videoOff: state.isCamOff });
  showToast(state.isMuted ? 'Microphone muted' : 'Microphone on');
}

function toggleCam() {
  state.isCamOff = !state.isCamOff;
  if (state.localStream) {
    state.localStream.getVideoTracks().forEach(t => t.enabled = !state.isCamOff);
  }
  const btn = document.getElementById('camBtn');
  btn.classList.toggle('cam-off', state.isCamOff);
  btn.querySelector('.icon-on').classList.toggle('hidden', state.isCamOff);
  btn.querySelector('.icon-off').classList.toggle('hidden', !state.isCamOff);

  // Show avatar fallback
  document.getElementById('localAvatarFallback').classList.toggle('visible', state.isCamOff);
  socket.emit('media-state', { muted: state.isMuted, videoOff: state.isCamOff });
  showToast(state.isCamOff ? 'Camera off' : 'Camera on');
}

async function toggleScreenShare() {
  if (!state.isScreenSharing) {
    try {
      state.screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      const screenTrack = state.screenStream.getVideoTracks()[0];
      replaceVideoTrack(screenTrack);
      state.isScreenSharing = true;
      document.getElementById('screenBtn').classList.add('active-screen');
      screenTrack.addEventListener('ended', () => stopScreenShare());
    } catch (err) { showToast('Screen share cancelled'); }
  } else {
    stopScreenShare();
  }
}

function stopScreenShare() {
  if (state.screenStream) {
    state.screenStream.getTracks().forEach(t => t.stop());
    state.screenStream = null;
  }
  if (state.localStream) {
    const videoTrack = state.localStream.getVideoTracks()[0];
    if (videoTrack) replaceVideoTrack(videoTrack);
  }
  state.isScreenSharing = false;
  document.getElementById('screenBtn').classList.remove('active-screen');
}

function endCall() {
  // Cleanup
  if (state.localStream) { state.localStream.getTracks().forEach(t => t.stop()); state.localStream = null; }
  if (state.screenStream) { state.screenStream.getTracks().forEach(t => t.stop()); state.screenStream = null; }
  if (window.peerConnection) { window.peerConnection.close(); window.peerConnection = null; }
  navigate('home');
  showToast('Call ended');
}

// ── CHAT TOGGLE ──────────────────────────────────────────────────────
function toggleChat() {
  state.isChatOpen = !state.isChatOpen;
  document.getElementById('chatPanel').classList.toggle('open', state.isChatOpen);
  if (state.isChatOpen) {
    state.unreadMessages = 0;
    document.getElementById('chatBadge').classList.add('hidden');
    document.getElementById('chatBadge').textContent = '0';
    document.getElementById('chatInput').focus();
  }
}

// ── CHAT PAGE ────────────────────────────────────────────────────────
function onChatPage() {
  // Reset UI
  document.getElementById('chatSetupCard').classList.remove('hidden');
  document.getElementById('standaloneChatInterface').classList.add('hidden');
}

// ── PANELS ───────────────────────────────────────────────────────────
function openPanel(name) {
  closePanel();
  const panel = document.getElementById(`panel-${name}`);
  const backdrop = document.getElementById('panelBackdrop');
  if (!panel) return;
  // Rebuild theme grid when opening themes panel
  if (name === 'themes') buildThemeGrid();
  backdrop.classList.add('active');
  panel.classList.add('active');
}

function closePanel() {
  document.getElementById('panelBackdrop').classList.remove('active');
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
}

// ── DRAGGABLE LOCAL VIDEO ────────────────────────────────────────────
function initDraggable() {
  const el = document.getElementById('localVideoWrap');
  if (!el) return;
  let startX, startY, startLeft, startTop, dragging = false;

  function onStart(x, y) {
    dragging = true;
    startX = x; startY = y;
    const rect = el.getBoundingClientRect();
    startLeft = rect.left; startTop = rect.top;
    el.style.transition = 'none';
  }

  function onMove(x, y) {
    if (!dragging) return;
    const dx = x - startX, dy = y - startY;
    let newLeft = startLeft + dx;
    let newTop = startTop + dy;
    newLeft = Math.max(8, Math.min(window.innerWidth - el.offsetWidth - 8, newLeft));
    newTop = Math.max(8, Math.min(window.innerHeight - el.offsetHeight - 8, newTop));
    el.style.left = newLeft + 'px';
    el.style.top = newTop + 'px';
    el.style.right = 'auto';
  }

  function onEnd() { dragging = false; el.style.transition = ''; }

  el.addEventListener('mousedown', e => { onStart(e.clientX, e.clientY); e.preventDefault(); });
  window.addEventListener('mousemove', e => onMove(e.clientX, e.clientY));
  window.addEventListener('mouseup', onEnd);

  el.addEventListener('touchstart', e => { const t = e.touches[0]; onStart(t.clientX, t.clientY); }, { passive: true });
  window.addEventListener('touchmove', e => { const t = e.touches[0]; onMove(t.clientX, t.clientY); }, { passive: true });
  window.addEventListener('touchend', onEnd);
}

// ── TOAST ─────────────────────────────────────────────────────────────
function showToast(msg, duration = 2800) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.remove('show'), duration);
}

// ── INIT ──────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  navigate('home');
  initDraggable();

  // Keyboard shortcut: Escape closes panels
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closePanel();
    if (e.key === 'Enter' && state.currentPage === 'call') {
      const chatInput = document.getElementById('chatInput');
      if (document.activeElement !== chatInput) return;
      sendChatMessage();
    }
  });
});

// Populate device selectors
async function populateDevices() {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const cameras = devices.filter(d => d.kind === 'videoinput');
    const mics = devices.filter(d => d.kind === 'audioinput');
    const speakers = devices.filter(d => d.kind === 'audiooutput');

    const populate = (selectId, list) => {
      const sel = document.getElementById(selectId);
      if (!sel) return;
      sel.innerHTML = list.map((d, i) => `<option value="${d.deviceId}">${d.label || `Device ${i + 1}`}</option>`).join('');
    };

    populate('settingCamera', cameras);
    populate('settingMic', mics);
    populate('settingSpeaker', speakers);
  } catch (_) {}
}

document.addEventListener('DOMContentLoaded', populateDevices);