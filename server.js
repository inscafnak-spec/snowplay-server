const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: true } });
app.use(express.static(path.join(__dirname)));
app.get('/health', (_req, res) => res.json({ ok: true, app: 'SnowPlay 2027' }));
const rooms = new Map();
const code = () => Math.random().toString(36).slice(2, 8).toUpperCase();
const rand = n => Math.random() * n;
function makePlayer(id, name) {
  const x = 70 + rand(620), y = 70 + rand(320);
  return { id, name: String(name || 'Oyuncu').slice(0, 14), x, y, angle: rand(Math.PI * 2), body: [], score: 3,
    color: ['#f5c968','#75d6bd','#f28b82','#a99bff','#78c8ff','#ff9bd2'][Math.floor(rand(6))], input: { x: x + 50, y, boost: false } };
}
function newRoom(owner) {
  let id = code(); while (rooms.has(id)) id = code();
  const room = { id, players: new Map(), food: Array.from({length:100}, () => ({x:rand(740)+10,y:rand(440)+10})), timer: null };
  room.players.set(owner.id, makePlayer(owner.id, owner.name)); rooms.set(id, room); return room;
}
function enterRoom(socket, room, name) {
  if (!room) return false;
  if (!room.players.has(socket.id)) room.players.set(socket.id, makePlayer(socket.id, name));
  socket.join(room.id); socket.data.room = room.id; return true;
}
function tick(room) {
  for (const p of room.players.values()) {
    p.angle = Math.atan2(p.input.y - p.y, p.input.x - p.x);
    const speed = p.input.boost && p.score > 4 ? 3.7 : 2.25;
    if (p.input.boost && p.score > 4 && Math.random() < .15) p.score -= .15;
    p.x = Math.max(8, Math.min(752, p.x + Math.cos(p.angle) * speed));
    p.y = Math.max(8, Math.min(452, p.y + Math.sin(p.angle) * speed));
    p.body.unshift({x:p.x,y:p.y}); while (p.body.length > Math.max(24, p.score * 7)) p.body.pop();
    for (let i=room.food.length-1;i>=0;i--) if (Math.hypot(room.food[i].x-p.x,room.food[i].y-p.y)<13) {
      p.score += 1; room.food.splice(i,1); room.food.push({x:rand(740)+10,y:rand(440)+10});
    }
  }
  // Head-to-body collisions: reset the affected player, keeping the room running.
  for (const p of room.players.values()) {
    let hit = p.x < 9 || p.x > 751 || p.y < 9 || p.y > 451;
    for (const q of room.players.values()) {
      const body = q.body.slice(q.id === p.id ? 18 : 0);
      if (body.some(pt => Math.hypot(pt.x-p.x,pt.y-p.y)<8)) hit = true;
    }
    if (hit) { p.x=70+rand(620); p.y=70+rand(320); p.body=[]; p.score=3; }
  }
  io.to(room.id).emit('state', { players:[...room.players.values()].map(p=>({id:p.id,name:p.name,x:p.x,y:p.y,body:p.body,color:p.color,score:p.score})), food:room.food });
}
function startRoom(room) { if (!room.timer) room.timer=setInterval(()=>tick(room),50); }
function cleanup(socket) {
  const rid=socket.data.room; if (!rid) return;
  const room=rooms.get(rid); if (!room) return;
  room.players.delete(socket.id); socket.leave(rid); socket.data.room=null;
  if (!room.players.size) { if(room.timer)clearInterval(room.timer); rooms.delete(rid); }
}
io.on('connection', socket => {
  socket.on('room:create', (data, cb) => {
    const room=newRoom({id:socket.id,name:data?.name}); enterRoom(socket,room,data?.name);
    cb?.({ok:true,code:room.id});
  });
  socket.on('room:join', (data, cb) => {
    const room=rooms.get(String(data?.code||'').toUpperCase());
    if(!room) return cb?.({ok:false,error:'Bu oda bulunamadı veya artık açık değil.'});
    enterRoom(socket,room,data?.name); startRoom(room); cb?.({ok:true,code:room.id});
    io.to(room.id).emit('notice', `${data?.name||'Bir oyuncu'} odaya katıldı.`);
  });
  socket.on('game:start', data => { const room=rooms.get(data?.room); if(room) startRoom(room); });
  socket.on('input', data => { const room=rooms.get(data?.room); const p=room?.players.get(socket.id); if(p){p.input={x:Number(data.x)||p.x+1,y:Number(data.y)||p.y,boost:!!data.boost};} });
  socket.on('room:leave', cleanup); socket.on('disconnect',()=>cleanup(socket));
});
const PORT=process.env.PORT||3000;
server.listen(PORT,()=>console.log(`SnowPlay 2027 çalışıyor: http://localhost:${PORT}`));
