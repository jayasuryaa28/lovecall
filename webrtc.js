/* ══════════════════════════════════════════════════════════════════
   LUMINA — WebRTC ENGINE
   Peer connection, signaling, media management
══════════════════════════════════════════════════════════════════ */

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:global.stun.twilio.com:3478' },
  ],
  iceCandidatePoolSize: 10,
};

let peerConnection = null;
let remoteSocketId = null;
let isInitiator = false;
let qualityInterval = null;

// ── START CALL ────────────────────────────────────────────────────────
async function startCall(remoteUser) {
  remoteSocketId = remoteUser.socketId;

  // Navigate to call page
  navigate('call');
  setupCallUI(remoteUser);

  // Create peer connection
  peerConnection = new RTCPeerConnection(ICE_SERVERS);
  window.peerConnection = peerConnection;

  // Add local tracks
  if (state.localStream) {
    state.localStream.getTracks().forEach(track => {
      peerConnection.addTrack(track, state.localStream);
    });
  }

  // Remote track handler
  peerConnection.ontrack = (event) => {
    const [remoteStream] = event.streams;
    const remoteVideo = document.getElementById('remoteVideo');
    remoteVideo.srcObject = remoteStream;
    document.getElementById('remoteOverlay').classList.remove('visible');
    startQualityMonitor();
    startSpeakingDetection();
  };

  // ICE candidate handler
  peerConnection.onicecandidate = (event) => {
    if (event.candidate) {
      socket.emit('ice-candidate', { candidate: event.candidate, to: remoteSocketId });
    }
  };

  peerConnection.onconnectionstatechange = () => {
    const state_ = peerConnection.connectionState;
    updateConnectionQuality(state_);
  };

  peerConnection.oniceconnectionstatechange = () => {
    const iceState = peerConnection.iceConnectionState;
    if (iceState === 'disconnected' || iceState === 'failed') {
      document.getElementById('reconnectingOverlay').classList.remove('hidden');
    } else if (iceState === 'connected' || iceState === 'completed') {
      document.getElementById('reconnectingOverlay').classList.add('hidden');
    }
  };

  // Determine who creates the offer
  // The one who triggered startCall as response to user-joined is the user who was waiting
  // (they received user-joined), the other is the joiner who received room-joined with existingUsers
  isInitiator = !!remoteUser.existing; // marker set below

  if (!isInitiator) {
    // We are the joiner — wait for offer
    return;
  }

  // We are the host — create offer
  await createOffer();
}

// Actually: let's simplify — whoever calls startCall with a remote user that has socketId acts as initiator if they got 'user-joined'
// Override the startCall to use a flag based on socket event source

socket.on('user-joined', ({ userInfo }) => {
  // We are the HOST — we create the offer after setupCall
  remoteSocketId = userInfo.socketId;
  navigate('call');
  setupCallUI(userInfo);
  initPeerConnection(true);
});

socket.on('room-joined', ({ userCount, existingUsers }) => {
  if (userCount === 2 && existingUsers.length > 0) {
    const remoteUser = existingUsers[0];
    remoteSocketId = remoteUser.socketId;
    navigate('call');
    setupCallUI(remoteUser);
    initPeerConnection(false); // joiner waits for offer
  }
});

async function initPeerConnection(isHost) {
  if (peerConnection) peerConnection.close();
  peerConnection = new RTCPeerConnection(ICE_SERVERS);
  window.peerConnection = peerConnection;

  if (state.localStream) {
    state.localStream.getTracks().forEach(track => {
      peerConnection.addTrack(track, state.localStream);
    });
  }

  peerConnection.ontrack = (event) => {
    const [remoteStream] = event.streams;
    const remoteVideo = document.getElementById('remoteVideo');
    remoteVideo.srcObject = remoteStream;
    document.getElementById('remoteOverlay').classList.remove('visible');
    startQualityMonitor();
    startSpeakingDetection();
  };

  peerConnection.onicecandidate = (event) => {
    if (event.candidate && remoteSocketId) {
      socket.emit('ice-candidate', { candidate: event.candidate, to: remoteSocketId });
    }
  };

  peerConnection.onconnectionstatechange = () => updateConnectionQuality(peerConnection.connectionState);

  peerConnection.oniceconnectionstatechange = () => {
    const s = peerConnection.iceConnectionState;
    const overlay = document.getElementById('reconnectingOverlay');
    if (s === 'disconnected' || s === 'failed') overlay.classList.remove('hidden');
    else if (s === 'connected' || s === 'completed') overlay.classList.add('hidden');
  };

  if (isHost) {
    await createOffer();
  }
}

async function createOffer() {
  try {
    const offer = await peerConnection.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
    await peerConnection.setLocalDescription(offer);
    socket.emit('offer', { offer, to: remoteSocketId });
  } catch (err) {
    console.error('Offer error:', err);
  }
}

// ── SIGNALING HANDLERS ────────────────────────────────────────────────
socket.on('offer', async ({ offer, from }) => {
  if (!peerConnection) return;
  remoteSocketId = from;
  try {
    await peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await peerConnection.createAnswer();
    await peerConnection.setLocalDescription(answer);
    socket.emit('answer', { answer, to: from });
  } catch (err) { console.error('Answer error:', err); }
});

socket.on('answer', async ({ answer }) => {
  if (!peerConnection) return;
  try {
    await peerConnection.setRemoteDescription(new RTCSessionDescription(answer));
  } catch (err) { console.error('Set answer error:', err); }
});

socket.on('ice-candidate', async ({ candidate }) => {
  if (!peerConnection || !candidate) return;
  try {
    await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
  } catch (err) { console.error('ICE error:', err); }
});

// ── CALL UI SETUP ─────────────────────────────────────────────────────
function setupCallUI(remoteUser) {
  // Remote
  document.getElementById('remoteAvatar').textContent = remoteUser.avatar || '👤';
  document.getElementById('remoteName').textContent = remoteUser.name || 'Partner';
  document.getElementById('remoteOverlay').classList.add('visible');

  // Local
  document.getElementById('localName').textContent = state.userInfo.name;
  document.getElementById('localAvatarFallback').textContent = state.userInfo.avatar;

  const localVideo = document.getElementById('localVideo');
  if (state.localStream) {
    localVideo.srcObject = state.localStream;
  } else {
    document.getElementById('localAvatarFallback').classList.add('visible');
  }

  // Sync mute/cam state from waiting room
  state.isMuted = waitingMicMuted;
  state.isCamOff = waitingCamOff;
  if (state.isMuted) {
    document.getElementById('micBtn').classList.add('muted');
    document.getElementById('micBtn').querySelector('.icon-on').classList.add('hidden');
    document.getElementById('micBtn').querySelector('.icon-off').classList.remove('hidden');
  }
  if (state.isCamOff) {
    document.getElementById('camBtn').classList.add('cam-off');
    document.getElementById('camBtn').querySelector('.icon-on').classList.add('hidden');
    document.getElementById('camBtn').querySelector('.icon-off').classList.remove('hidden');
    document.getElementById('localAvatarFallback').classList.add('visible');
  }

  // Auto-hide dock on mobile after 4s
  let dockTimer = setTimeout(hideDock, 4000);
  const dock = document.getElementById('callDock');

  function hideDock() { dock.classList.add('hidden-dock'); }
  function showDock() {
    dock.classList.remove('hidden-dock');
    clearTimeout(dockTimer);
    dockTimer = setTimeout(hideDock, 4000);
  }

  document.getElementById('page-call').addEventListener('click', showDock);
  document.getElementById('page-call').addEventListener('touchstart', showDock, { passive: true });
}

// ── TRACK REPLACEMENT (screen share) ─────────────────────────────────
function replaceVideoTrack(newTrack) {
  if (!peerConnection) return;
  const sender = peerConnection.getSenders().find(s => s.track?.kind === 'video');
  if (sender) sender.replaceTrack(newTrack);
}

// ── PEER MEDIA STATE ──────────────────────────────────────────────────
socket.on('peer-media-state', ({ muted, videoOff }) => {
  // Visual indicators for remote user
  const overlay = document.getElementById('remoteOverlay');
  overlay.classList.toggle('visible', videoOff);
});

socket.on('peer-speaking', ({ speaking }) => {
  document.getElementById('speakingWaves').classList.toggle('active', speaking);
});

// ── QUALITY MONITOR ───────────────────────────────────────────────────
function updateConnectionQuality(connState) {
  const dot = document.querySelector('.quality-dot');
  const label = document.querySelector('.quality-label');
  if (!dot || !label) return;

  const map = {
    connected: ['', 'Connected'],
    connecting: ['fair', 'Connecting'],
    disconnected: ['poor', 'Disconnected'],
    failed: ['poor', 'Failed'],
    closed: ['poor', 'Closed'],
  };

  const [cls, text] = map[connState] || ['fair', connState];
  dot.className = 'quality-dot' + (cls ? ` ${cls}` : '');
  label.textContent = text;
}

function startQualityMonitor() {
  if (qualityInterval) clearInterval(qualityInterval);
  qualityInterval = setInterval(async () => {
    if (!peerConnection) return;
    try {
      const stats = await peerConnection.getStats();
      stats.forEach(report => {
        if (report.type === 'inbound-rtp' && report.kind === 'video') {
          const loss = report.packetsLost || 0;
          const dot = document.querySelector('.quality-dot');
          if (dot) {
            if (loss < 5) dot.className = 'quality-dot';
            else if (loss < 20) dot.className = 'quality-dot fair';
            else dot.className = 'quality-dot poor';
          }
        }
      });
    } catch (_) {}
  }, 3000);
}

// ── SPEAKING DETECTION ────────────────────────────────────────────────
function startSpeakingDetection() {
  if (!state.localStream) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const source = ctx.createMediaStreamSource(state.localStream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);
    let speaking = false;

    setInterval(() => {
      analyser.getByteFrequencyData(data);
      const avg = data.reduce((a, b) => a + b, 0) / data.length;
      const nowSpeaking = avg > 15;
      if (nowSpeaking !== speaking) {
        speaking = nowSpeaking;
        socket.emit('speaking', { speaking });
      }
    }, 200);
  } catch (_) {}
}