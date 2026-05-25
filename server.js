const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const crypto = require('crypto');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
  transports: ['websocket', 'polling']
});

app.use(express.static(path.join(__dirname, 'public')));

// In-memory room store — no DB, no persistence
const rooms = new Map();      // roomId -> { users: Map<socketId, userInfo>, createdAt }
const chatRooms = new Map();  // chatCode -> { users: Set<socketId>, createdAt }

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const part = (len) => Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return Math.random() > 0.5 ? `${part(3)}-${part(3)}` : `${part(4)}-${part(4)}`;
}

function generateChatCode() {
  return Array.from({ length: 5 }, () => Math.floor(Math.random() * 10)).join('');
}

function cleanupRooms() {
  const now = Date.now();
  for (const [id, room] of rooms) {
    if (room.users.size === 0 && now - room.createdAt > 30000) rooms.delete(id);
  }
  for (const [code, chat] of chatRooms) {
    if (chat.users.size === 0 && now - chat.createdAt > 30000) chatRooms.delete(code);
  }
}
setInterval(cleanupRooms, 60000);

io.on('connection', (socket) => {
  // ─── ROOM GENERATION ───────────────────────────────────
  socket.on('generate-room-code', () => {
    let code;
    do { code = generateRoomCode(); } while (rooms.has(code));
    socket.emit('room-code-generated', { code });
  });

  // ─── VIDEO ROOM JOIN ────────────────────────────────────
  socket.on('join-room', ({ roomId, userInfo }) => {
    if (!rooms.has(roomId)) {
      rooms.set(roomId, { users: new Map(), createdAt: Date.now() });
    }
    const room = rooms.get(roomId);

    if (room.users.size >= 2) {
      socket.emit('room-full');
      return;
    }

    room.users.set(socket.id, { ...userInfo, socketId: socket.id });
    socket.join(roomId);
    socket.data.roomId = roomId;

    const otherUsers = [...room.users.values()].filter(u => u.socketId !== socket.id);

    socket.emit('room-joined', {
      roomId,
      userCount: room.users.size,
      existingUsers: otherUsers
    });

    if (otherUsers.length > 0) {
      socket.to(roomId).emit('user-joined', { userInfo: { ...userInfo, socketId: socket.id } });
    }
  });

  // ─── WebRTC SIGNALING ───────────────────────────────────
  socket.on('offer', ({ offer, to }) => {
    socket.to(to).emit('offer', { offer, from: socket.id });
  });
  socket.on('answer', ({ answer, to }) => {
    socket.to(to).emit('answer', { answer, from: socket.id });
  });
  socket.on('ice-candidate', ({ candidate, to }) => {
    socket.to(to).emit('ice-candidate', { candidate, from: socket.id });
  });

  // ─── CALL EVENTS ────────────────────────────────────────
  socket.on('media-state', ({ muted, videoOff }) => {
    const roomId = socket.data.roomId;
    if (roomId) socket.to(roomId).emit('peer-media-state', { socketId: socket.id, muted, videoOff });
  });

  socket.on('speaking', ({ speaking }) => {
    const roomId = socket.data.roomId;
    if (roomId) socket.to(roomId).emit('peer-speaking', { socketId: socket.id, speaking });
  });

  // ─── CHAT MESSAGES (during call) ────────────────────────
  socket.on('chat-message', ({ roomId, message, timestamp, encrypted }) => {
    socket.to(roomId).emit('chat-message', {
      from: socket.id,
      message, timestamp, encrypted,
      userInfo: rooms.get(roomId)?.users.get(socket.id)
    });
  });

  socket.on('typing', ({ roomId, isTyping }) => {
    socket.to(roomId).emit('peer-typing', { socketId: socket.id, isTyping });
  });

  // ─── STANDALONE CHAT ────────────────────────────────────
  socket.on('generate-chat-code', () => {
    let code;
    do { code = generateChatCode(); } while (chatRooms.has(code));
    chatRooms.set(code, { users: new Set([socket.id]), createdAt: Date.now() });
    socket.data.chatCode = code;
    socket.join(`chat-${code}`);
    socket.emit('chat-code-generated', { code });
  });

  socket.on('join-chat', ({ code, userInfo }) => {
    if (!chatRooms.has(code)) {
      socket.emit('chat-not-found');
      return;
    }
    const chat = chatRooms.get(code);
    if (chat.users.size >= 2) {
      socket.emit('chat-full');
      return;
    }
    chat.users.add(socket.id);
    socket.data.chatCode = code;
    socket.join(`chat-${code}`);
    socket.emit('chat-joined', { code });
    socket.to(`chat-${code}`).emit('chat-partner-joined', { userInfo });
  });

  socket.on('standalone-chat-message', ({ code, message, userInfo }) => {
    socket.to(`chat-${code}`).emit('standalone-chat-message', { message, userInfo, timestamp: Date.now() });
  });

  socket.on('standalone-typing', ({ code, isTyping }) => {
    socket.to(`chat-${code}`).emit('standalone-peer-typing', { isTyping });
  });

  // ─── DISCONNECT ─────────────────────────────────────────
  socket.on('disconnect', () => {
    const roomId = socket.data.roomId;
    if (roomId && rooms.has(roomId)) {
      const room = rooms.get(roomId);
      room.users.delete(socket.id);
      io.to(roomId).emit('user-left', { socketId: socket.id });
      if (room.users.size === 0) rooms.delete(roomId);
    }

    const chatCode = socket.data.chatCode;
    if (chatCode && chatRooms.has(chatCode)) {
      const chat = chatRooms.get(chatCode);
      chat.users.delete(socket.id);
      io.to(`chat-${chatCode}`).emit('chat-partner-left');
      if (chat.users.size === 0) chatRooms.delete(chatCode);
    }
  });
});

// Serve all pages as SPA fallback
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`🌟 Lumina server running on http://localhost:${PORT}`));