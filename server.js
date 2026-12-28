const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('public'));

const players = {};
const colors = ['#e63946', '#2a9d8f', '#f4a261', '#457b9d', '#9b5de5', '#f15bb5', '#00bbf9', '#fee440'];
let colorIndex = 0;

io.on('connection', (socket) => {
  const color = colors[colorIndex % colors.length];
  colorIndex++;

  players[socket.id] = {
    id: socket.id,
    name: 'Driver',
    color: color,
    x: 400 + Math.random() * 40,
    y: 560,
    angle: 0,
    laps: 0
  };

  socket.emit('init', { id: socket.id, players: players });
  socket.broadcast.emit('playerJoined', players[socket.id]);

  socket.on('setName', (name) => {
    if (!players[socket.id]) return;
    players[socket.id].name = String(name).slice(0, 12) || 'Driver';
    io.emit('playerRenamed', { id: socket.id, name: players[socket.id].name });
  });

  socket.on('update', (data) => {
    const p = players[socket.id];
    if (!p) return;
    p.x = data.x;
    p.y = data.y;
    p.angle = data.angle;
    p.laps = data.laps;
  });

  socket.on('disconnect', () => {
    delete players[socket.id];
    io.emit('playerLeft', socket.id);
  });
});

setInterval(() => {
  io.emit('state', players);
}, 50);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log('Server running on port ' + PORT);
});