/* ══════════════════════════════════════════════
   LUMINA — COMPONENTS.JS
   Premium UI Components + Effects
══════════════════════════════════════════════ */

// ─────────────────────────────────────────────
// DOM READY
// ─────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initFloatingHearts();
  initRippleEffects();
  initMagneticButtons();
  initInputEffects();
  initTiltCards();
  initKeyboardShortcuts();
});

// ─────────────────────────────────────────────
// FLOATING HEARTS
// ─────────────────────────────────────────────
function initFloatingHearts() {
  const container = document.getElementById('floatingHearts');
  if (!container) return;

  const hearts = ['❤️','💕','💖','💘','💞','💓'];

  function createHeart() {
    const heart = document.createElement('div');

    heart.className = 'floating-heart';
    heart.textContent = hearts[Math.floor(Math.random() * hearts.length)];

    heart.style.left = Math.random() * 100 + '%';
    heart.style.animationDuration = (6 + Math.random() * 5) + 's';
    heart.style.fontSize = (14 + Math.random() * 12) + 'px';

    container.appendChild(heart);

    setTimeout(() => {
      heart.remove();
    }, 12000);
  }

  setInterval(createHeart, 1400);
}

// ─────────────────────────────────────────────
// RIPPLE EFFECT
// ─────────────────────────────────────────────
function initRippleEffects() {
  document.addEventListener('click', (e) => {

    const btn = e.target.closest('button');
    if (!btn) return;

    const ripple = document.createElement('span');
    ripple.className = 'ripple-effect';

    const rect = btn.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);

    ripple.style.width = ripple.style.height = size + 'px';
    ripple.style.left = (e.clientX - rect.left - size / 2) + 'px';
    ripple.style.top = (e.clientY - rect.top - size / 2) + 'px';

    btn.appendChild(ripple);

    setTimeout(() => {
      ripple.remove();
    }, 600);
  });
}

// ─────────────────────────────────────────────
// MAGNETIC BUTTON EFFECT
// ─────────────────────────────────────────────
function initMagneticButtons() {

  const buttons = document.querySelectorAll(
    '.hero-btn, .primary-btn, .icon-btn'
  );

  buttons.forEach(btn => {

    btn.addEventListener('mousemove', (e) => {

      const rect = btn.getBoundingClientRect();

      const x = e.clientX - rect.left - rect.width / 2;
      const y = e.clientY - rect.top - rect.height / 2;

      btn.style.transform = `
        translate(${x * 0.08}px, ${y * 0.08}px)
      `;
    });

    btn.addEventListener('mouseleave', () => {
      btn.style.transform = '';
    });

  });
}

// ─────────────────────────────────────────────
// INPUT EFFECTS
// ─────────────────────────────────────────────
function initInputEffects() {

  const inputs = document.querySelectorAll('.luxury-input');

  inputs.forEach(input => {

    input.addEventListener('focus', () => {
      input.parentElement?.classList.add('focused');
    });

    input.addEventListener('blur', () => {
      input.parentElement?.classList.remove('focused');
    });

    input.addEventListener('input', () => {

      if (input.value.trim() !== '') {
        input.classList.add('filled');
      } else {
        input.classList.remove('filled');
      }

    });

  });

}

// ─────────────────────────────────────────────
// GLASS CARD TILT EFFECT
// ─────────────────────────────────────────────
function initTiltCards() {

  const cards = document.querySelectorAll('.glass-card');

  cards.forEach(card => {

    card.addEventListener('mousemove', (e) => {

      const rect = card.getBoundingClientRect();

      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      const centerX = rect.width / 2;
      const centerY = rect.height / 2;

      const rotateX = (y - centerY) / 25;
      const rotateY = (centerX - x) / 25;

      card.style.transform = `
        perspective(1000px)
        rotateX(${rotateX}deg)
        rotateY(${rotateY}deg)
        translateY(-3px)
      `;

    });

    card.addEventListener('mouseleave', () => {

      card.style.transform = `
        perspective(1000px)
        rotateX(0deg)
        rotateY(0deg)
        translateY(0px)
      `;

    });

  });

}

// ─────────────────────────────────────────────
// KEYBOARD SHORTCUTS
// ─────────────────────────────────────────────
function initKeyboardShortcuts() {

  document.addEventListener('keydown', (e) => {

    // ESC close panels
    if (e.key === 'Escape') {

      document.querySelectorAll('.panel-overlay.open')
        .forEach(panel => panel.classList.remove('open'));

    }

    // ENTER shortcuts
    if (e.key === 'Enter') {

      const page = document.body.dataset.page;

      if (page === 'create-room') {
        enterRoom('create');
      }

      if (page === 'join-room') {
        enterRoom('join');
      }

    }

  });

}

// ─────────────────────────────────────────────
// GLOBAL LOADER
// ─────────────────────────────────────────────
function showLoader(text = 'Loading...') {

  let loader = document.getElementById('globalLoader');

  if (!loader) {

    loader = document.createElement('div');
    loader.id = 'globalLoader';

    loader.innerHTML = `
      <div class="loader-backdrop">
        <div class="loader-box">
          <div class="loader-spinner"></div>
          <div class="loader-text">${text}</div>
        </div>
      </div>
    `;

    document.body.appendChild(loader);
  }

  loader.classList.add('visible');
}

function hideLoader() {

  const loader = document.getElementById('globalLoader');

  if (loader) {
    loader.classList.remove('visible');
  }

}

// ─────────────────────────────────────────────
// COPY TEXT
// ─────────────────────────────────────────────
function copyText(text) {

  navigator.clipboard.writeText(text)
    .then(() => {
      if (window.showToast) {
        showToast('Copied ✓', 'success');
      }
    })
    .catch(() => {
      console.log('Copy failed');
    });

}

// ─────────────────────────────────────────────
// FULLSCREEN
// ─────────────────────────────────────────────
function toggleFullscreen() {

  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.();
  } else {
    document.exitFullscreen?.();
  }

}

// ─────────────────────────────────────────────
// MOBILE VIBRATION
// ─────────────────────────────────────────────
function vibrate(ms = 30) {

  if (navigator.vibrate) {
    navigator.vibrate(ms);
  }

}

// ─────────────────────────────────────────────
// RANDOM ROOM CODE
// ─────────────────────────────────────────────
function generateLocalRoomCode() {

  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  function random(len) {

    let out = '';

    for (let i = 0; i < len; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }

    return out;
  }

  return `${random(3)}-${random(3)}`;
}

// ─────────────────────────────────────────────
// SAFE HTML ESCAPE
// ─────────────────────────────────────────────
function escapeHtml(text) {

  const div = document.createElement('div');
  div.textContent = text;

  return div.innerHTML;
}

// ─────────────────────────────────────────────
// SIMPLE SOUND EFFECT
// ─────────────────────────────────────────────
function playPopSound() {

  try {

    const ctx = new (
      window.AudioContext ||
      window.webkitAudioContext
    )();

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.type = 'sine';
    osc.frequency.value = 500;

    gain.gain.setValueAtTime(
      0.05,
      ctx.currentTime
    );

    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      ctx.currentTime + 0.2
    );

    osc.start();
    osc.stop(ctx.currentTime + 0.2);

  } catch (err) {
    console.log(err);
  }

}

// ─────────────────────────────────────────────
// CONNECTION STATUS
// ─────────────────────────────────────────────
window.addEventListener('offline', () => {

  if (window.showToast) {
    showToast('No Internet Connection', 'error', 5000);
  }

});

window.addEventListener('online', () => {

  if (window.showToast) {
    showToast('Connection Restored ✓', 'success');
  }

});

// ─────────────────────────────────────────────
// AUTO THEME APPLY
// ─────────────────────────────────────────────
(function applySavedTheme() {

  const savedTheme = localStorage.getItem('lumina-theme');

  if (savedTheme) {
    document.body.dataset.theme = savedTheme;
  }

})();

// ─────────────────────────────────────────────
// EXPORTS
// ─────────────────────────────────────────────
window.showLoader = showLoader;
window.hideLoader = hideLoader;
window.copyText = copyText;
window.toggleFullscreen = toggleFullscreen;
window.vibrate = vibrate;
window.escapeHtml = escapeHtml;
window.playPopSound = playPopSound;
window.generateLocalRoomCode = generateLocalRoomCode;