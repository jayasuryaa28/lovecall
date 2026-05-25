/* ============================================
   LOVECALL — UI UTILITIES
   ============================================ */

// ─── SCREEN MANAGEMENT ───
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const el = document.getElementById(id);
  if (el) el.classList.add('active');
}

// ─── PANEL MANAGEMENT ───
function openPanel(id) {
  document.getElementById(id)?.classList.add('open');
  if (id === 'themes-panel') renderThemeGrid();
  if (id === 'settings-panel') populateSettingsDevices();
}
function closePanel(id) {
  document.getElementById(id)?.classList.remove('open');
}
// Close panels on overlay click
document.querySelectorAll('.panel-overlay').forEach(panel => {
  panel.addEventListener('click', e => {
    if (e.target === panel) panel.classList.remove('open');
  });
});

// ─── TOAST NOTIFICATIONS ───
function showToast(message, type = '', duration = 3000) {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast${type ? ' ' + type : ''}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.animation = 'none';
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
    toast.style.transition = '0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

// ─── MOBILE NAV ───
function toggleMobileNav() {
  document.getElementById('mobile-nav')?.classList.toggle('open');
}

// ─── AVATAR SETUP ───
const AVATARS = ['🌸', '🌙', '⭐', '🦋', '🌊', '🔥', '🌿', '💎',
                  '🦊', '🐺', '🦁', '🐉', '🌺', '🍀', '🌈', '✨',
                  '🎭', '🎨', '🎵', '🎯', '🚀', '⚡', '🌑', '❄️'];

function renderAvatarGrid(selectedId = 'avatar-grid') {
  const grid = document.getElementById(selectedId);
  if (!grid) return;
  const current = window.selectedAvatar || AVATARS[0];
  grid.innerHTML = AVATARS.map(av => `
    <div class="avatar-opt ${av === current ? 'selected' : ''}"
         onclick="selectAvatar('${av}')" title="${av}">${av}</div>
  `).join('');
}

function selectAvatar(av) {
  window.selectedAvatar = av;
  document.querySelectorAll('.avatar-opt').forEach(el => {
    el.classList.toggle('selected', el.textContent === av);
  });
}

window.selectedAvatar = AVATARS[0];

// ─── SETTINGS ───
function saveSettings() {
  const nick = document.getElementById('settings-nickname')?.value.trim();
  if (nick) {
    window.userNickname = nick;
    localStorage.setItem('lc-nick', nick);
  }
  // Quality
  const q = document.getElementById('settings-quality')?.value;
  if (q) localStorage.setItem('lc-quality', q);

  localStorage.setItem('lc-noise', document.getElementById('toggle-noise')?.checked);
  localStorage.setItem('lc-echo', document.getElementById('toggle-echo')?.checked);

  closePanel('settings-panel');
  showToast('Settings saved ✓', 'success');
}

function populateSettingsDevices() {
  if (!navigator.mediaDevices?.enumerateDevices) return;
  navigator.mediaDevices.enumerateDevices().then(devices => {
    const cams = devices.filter(d => d.kind === 'videoinput');
    const mics = devices.filter(d => d.kind === 'audioinput');
    const speakers = devices.filter(d => d.kind === 'audiooutput');

    const fill = (selectId, list) => {
      const el = document.getElementById(selectId);
      if (!el) return;
      el.innerHTML = list.length
        ? list.map((d, i) => `<option value="${d.deviceId}">${d.label || `Device ${i+1}`}</option>`).join('')
        : '<option>No devices found</option>';
    };
    fill('settings-camera', cams);
    fill('settings-mic', mics);
    fill('settings-speaker', speakers);
  }).catch(() => {});

  // Restore saved settings
  const nick = localStorage.getItem('lc-nick') || window.userNickname || '';
  const nickEl = document.getElementById('settings-nickname');
  if (nickEl) nickEl.value = nick;

  const noiseEl = document.getElementById('toggle-noise');
  if (noiseEl) noiseEl.checked = localStorage.getItem('lc-noise') !== 'false';
  const echoEl = document.getElementById('toggle-echo');
  if (echoEl) echoEl.checked = localStorage.getItem('lc-echo') !== 'false';
}

// ─── COPY / SHARE ───
function copyRoomCode() {
  const code = document.getElementById('display-room-code')?.textContent;
  if (!code || code === '----') return;
  navigator.clipboard.writeText(code).then(() => showToast('Code copied! 📋', 'success'));
}

function shareRoomCode() {
  const code = document.getElementById('display-room-code')?.textContent;
  if (!code || code === '----') return;
  if (navigator.share) {
    navigator.share({ title: 'Join my LoveCall', text: `Join my private call with code: ${code}`, url: window.location.href });
  } else {
    copyRoomCode();
  }
}

// ─── CALL TIMER ───
let timerInterval = null;
let timerStart = 0;
let callDurationSecs = 0;

function startTimer() {
  timerStart = Date.now();
  timerInterval = setInterval(() => {
    callDurationSecs = Math.floor((Date.now() - timerStart) / 1000);
    const m = String(Math.floor(callDurationSecs / 60)).padStart(2, '0');
    const s = String(callDurationSecs % 60).padStart(2, '0');
    const el = document.getElementById('call-timer');
    if (el) el.textContent = `${m}:${s}`;
  }, 1000);
}

function stopTimer() {
  clearInterval(timerInterval);
  timerInterval = null;
}

function getCallDuration() {
  const m = Math.floor(callDurationSecs / 60);
  const s = callDurationSecs % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

// ─── DRAGGABLE PiP ───
function initPiPDrag() {
  const pip = document.getElementById('local-pip');
  if (!pip) return;
  let dragging = false, startX, startY, startLeft, startTop;

  pip.addEventListener('mousedown', e => {
    dragging = true;
    startX = e.clientX; startY = e.clientY;
    const rect = pip.getBoundingClientRect();
    startLeft = rect.left; startTop = rect.top;
    pip.style.transition = 'none';
    pip.style.cursor = 'grabbing';
  });

  document.addEventListener('mousemove', e => {
    if (!dragging) return;
    const dx = e.clientX - startX, dy = e.clientY - startY;
    const newLeft = Math.max(0, Math.min(window.innerWidth - pip.offsetWidth, startLeft + dx));
    const newTop = Math.max(0, Math.min(window.innerHeight - pip.offsetHeight, startTop + dy));
    pip.style.right = 'auto';
    pip.style.bottom = 'auto';
    pip.style.left = newLeft + 'px';
    pip.style.top = newTop + 'px';
  });

  document.addEventListener('mouseup', () => {
    dragging = false;
    pip.style.cursor = 'grab';
    pip.style.transition = '';
  });

  // Touch
  pip.addEventListener('touchstart', e => {
    const t = e.touches[0];
    dragging = true;
    startX = t.clientX; startY = t.clientY;
    const rect = pip.getBoundingClientRect();
    startLeft = rect.left; startTop = rect.top;
  }, { passive: true });

  document.addEventListener('touchmove', e => {
    if (!dragging) return;
    const t = e.touches[0];
    const dx = t.clientX - startX, dy = t.clientY - startY;
    const newLeft = Math.max(0, Math.min(window.innerWidth - pip.offsetWidth, startLeft + dx));
    const newTop = Math.max(0, Math.min(window.innerHeight - pip.offsetHeight, startTop + dy));
    pip.style.right = 'auto'; pip.style.bottom = 'auto';
    pip.style.left = newLeft + 'px'; pip.style.top = newTop + 'px';
  }, { passive: true });

  document.addEventListener('touchend', () => { dragging = false; });
}

// ─── SHOW CALL ENDED ───
function showCallEnded(reason = 'Call ended') {
  stopTimer();
  const duration = getCallDuration();
  const overlay = document.createElement('div');
  overlay.className = 'call-ended-overlay';
  overlay.innerHTML = `
    <div style="font-size:3rem">💔</div>
    <h2>${reason}</h2>
    <p>Call duration</p>
    <div class="call-ended-duration">${duration}</div>
    <p style="color:var(--text-muted);font-size:0.8rem">All messages have been permanently deleted</p>
    <button class="btn-primary" onclick="location.reload()">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m3 12 2-2m0 0 7-7 7 7M5 10v10a1 1 0 0 0 1 1h3m10-11 2 2m-2-2v10a1 1 0 0 1-1 1h-3m-6 0a1 1 0 0 0 1-1v-4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v4a1 1 0 0 0 1 1m-6 0h6"/></svg>
      Return Home
    </button>
  `;
  document.body.appendChild(overlay);
}

// ─── EXPOSE ───
window.showScreen = showScreen;
window.openPanel = openPanel;
window.closePanel = closePanel;
window.showToast = showToast;
window.toggleMobileNav = toggleMobileNav;
window.renderAvatarGrid = renderAvatarGrid;
window.selectAvatar = selectAvatar;
window.saveSettings = saveSettings;
window.copyRoomCode = copyRoomCode;
window.shareRoomCode = shareRoomCode;
window.startTimer = startTimer;
window.stopTimer = stopTimer;
window.showCallEnded = showCallEnded;
window.initPiPDrag = initPiPDrag;
window.AVATARS = AVATARS;