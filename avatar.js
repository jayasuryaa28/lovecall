/* ── AVATAR SYSTEM ───────────────────────────────────────────────────── */
const AVATARS = ['🦋', '🌸', '🌙', '⭐', '🔮', '🌊', '🦄', '🌺', '✨', '🎭', '🌹', '💎', '🦅', '🌻', '🐉', '🍀', '🎯', '🌈'];

let selectedAvatarCreate = AVATARS[0];
let selectedAvatarJoin = AVATARS[0];

function buildAvatarGrid(containerId, onSelect) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = '';
  AVATARS.forEach((emoji, i) => {
    const el = document.createElement('div');
    el.className = 'avatar-option' + (i === 0 ? ' selected' : '');
    el.textContent = emoji;
    el.addEventListener('click', () => {
      container.querySelectorAll('.avatar-option').forEach(a => a.classList.remove('selected'));
      el.classList.add('selected');
      onSelect(emoji);
    });
    container.appendChild(el);
  });
}

document.addEventListener('DOMContentLoaded', () => {
  buildAvatarGrid('createAvatarGrid', (e) => { selectedAvatarCreate = e; });
  buildAvatarGrid('joinAvatarGrid', (e) => { selectedAvatarJoin = e; });
});

function getSelectedAvatar(flow) {
  return flow === 'create' ? selectedAvatarCreate : selectedAvatarJoin;
}