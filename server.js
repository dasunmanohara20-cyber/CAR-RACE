const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('public'));

const TOTAL_LAPS = 3;
const players = {};
let raceState = 'waiting'; // waiting, countdown, racing
let finishOrder = [];
let raceTimer = null;

function publicPlayers() {
  return players;
}

function startCountdown() {
  if (raceState !== 'waiting') return;
  raceState = 'countdown';
  finishOrder = [];
  let n = 5;
  io.emit('countdown', n);
  raceTimer = setInterval(() => {
    n--;
    if (n > 0) {
      io.emit('countdown', n);
    } else {
      clearInterval(raceTimer);
      raceState = 'racing';
      io.emit('go');
    }
  }, 1000);
}

function resetRace() {
  raceState = 'waiting';
  finishOrder = [];
  let i = 0;
  for (const id in players) {
    players[id].laps = 0;
    players[id].finished = false;
    players[id].slot = i++;
  }
  io.emit('reset', players);
}

io.on('connection', (socket) => {
  socket.emit('hello', { id: socket.id, raceState: raceState, totalLaps: TOTAL_LAPS });

  socket.on('join', (info) => {
    const slot = Object.keys(players).length;
    players[socket.id] = {
      id: socket.id,
      name: String(info.name || 'Driver').slice(0, 12),
      car: ['sports', 'muscle', 'rally'].includes(info.car) ? info.car : 'sports',
      color: String(info.color || '#e63946').slice(0, 9),
      driver: Number(info.driver) || 0,
      x: 0, z: 0, angle: 0, speed: 0,
      laps: 0, finished: false,
      slot: slot
    };
    socket.emit('joined', { players: publicPlayers(), raceState: raceState });
    socket.broadcast.emit('playerJoined', players[socket.id]);
  });

  socket.on('startRace', () => {
    if (players[socket.id]) startCountdown();
  });

  socket.on('update', (d) => {
    const p = players[socket.id];
    if (!p) return;
    p.x = d.x; p.z = d.z; p.angle = d.angle; p.speed = d.speed;
    p.laps = d.laps;
  });

  socket.on('finished', () => {
    const p = players[socket.id];
    if (!p || p.finished || raceState !== 'racing') return;
    p.finished = true;
    finishOrder.push({ id: p.id, name: p.name });
    io.emit('finishBoard', finishOrder);
    const allDone = Object.values(players).every(q => q.finished);
    if (allDone) {
      setTimeout(resetRace, 8000);
    } else if (finishOrder.length === 1) {
      // first finisher: give everyone 45 seconds more, then reset
      setTimeout(() => { if (raceState === 'racing') resetRace(); }, 45000);
    }
  });

  socket.on('disconnect', () => {
    delete players[socket.id];
    io.emit('playerLeft', socket.id);
    if (Object.keys(players).length === 0) {
      clearInterval(raceTimer);
      raceState = 'waiting';
      finishOrder = [];
    }
  });
});

setInterval(() => {
  io.emit('state', players);
}, 50);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log('Server running on port ' + PORT);
});
