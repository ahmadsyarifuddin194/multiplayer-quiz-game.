const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const MAP_W = 800, MAP_H = 500;
const TOKEN_COUNT = 5;

app.use(express.static(path.join(__dirname, "public")));

// game state
let players = {}; // socketId -> {id, name, x, y, color, score}
let tokens = [];

function randInt(min, max){ return Math.floor(Math.random() * (max - min + 1)) + min; }
function spawnTokens(){ tokens = []; for(let i=0;i<TOKEN_COUNT;i++){ tokens.push({ id: `t${i}`, x: randInt(40, MAP_W-40), y: randInt(40, MAP_H-40), active: true }); } }
spawnTokens();

const QUESTIONS = [
  { id: 1, q: "Memecah masalah besar jadi bagian kecil disebut?", choices: ["Pola","Dekomposisi","Abstraksi","Algoritma"], a: 1 },
  { id: 2, q: "Mencari kesamaan atau pola disebut?", choices: ["Abstraksi","Pola","Algoritma","Dekomposisi"], a: 1 },
  { id: 3, q: "Mengabaikan detail yang tidak perlu disebut?", choices: ["Dekomposisi","Pola","Abstraksi","Algoritma"], a: 2 },
  { id: 4, q: "Susunan langkah-langkah solusi disebut?", choices: ["Algoritma","Pola","Abstraksi","Dekomposisi"], a: 0 }
];

io.on("connection", (socket) => {
  console.log("connect", socket.id);
  socket.emit("init", { tokens, map: { w: MAP_W, h: MAP_H } });
  socket.emit("leaderboard", getLeaderboard());

  socket.on("join", (name) => {
    players[socket.id] = {
      id: socket.id,
      name: (name||"Anon").slice(0,24),
      x: randInt(50, MAP_W-50),
      y: randInt(50, MAP_H-50),
      color: ["#ef4444","#3b82f6","#10b981","#f97316","#8b5cf6","#06b6d4"][randInt(0,5)],
      score: 0
    };
    io.emit("players", players);
    io.emit("leaderboard", getLeaderboard());
  });

  socket.on("move", (dir) => {
    const p = players[socket.id]; if(!p) return;
    const speed = 12;
    if(dir === "up") p.y = Math.max(10, p.y - speed);
    if(dir === "down") p.y = Math.min(MAP_H-10, p.y + speed);
    if(dir === "left") p.x = Math.max(10, p.x - speed);
    if(dir === "right") p.x = Math.min(MAP_W-10, p.x + speed);
    io.emit("players", players);

    for(const t of tokens){
      if(!t.active) continue;
      const dx = p.x - t.x, dy = p.y - t.y;
      if(Math.hypot(dx,dy) < 30){
        t.active = false;
        const q = QUESTIONS[Math.floor(Math.random()*QUESTIONS.length)];
        socket.emit("question", { tokenId: t.id, q });
        io.emit("tokens", tokens);
        break;
      }
    }
  });

  socket.on("answer", ({ tokenId, qid, choice }) => {
    const p = players[socket.id]; if(!p) return;
    const q = QUESTIONS.find(x=> x.id === qid);
    if(!q) return;
    const ok = (choice === q.a);
    if(ok){
      const pts = 200;
      p.score = (p.score||0) + pts;
      socket.emit("answerResult", { ok:true, pts });
    } else {
      socket.emit("answerResult", { ok:false, pts:0 });
    }
    io.emit("players", players);
    io.emit("leaderboard", getLeaderboard());
    setTimeout(()=>{
      const t = tokens.find(tt=> tt.id === tokenId);
      if(t){ t.x = randInt(40, MAP_W-40); t.y = randInt(40, MAP_H-40); t.active = true; io.emit("tokens", tokens); }
    }, 1200);
  });

  socket.on("disconnect", () => {
    delete players[socket.id];
    io.emit("players", players);
    io.emit("leaderboard", getLeaderboard());
    console.log("disconnect", socket.id);
  });
});

function getLeaderboard(){
  const arr = Object.values(players).map(p=>({ name: p.name, score: p.score || 0 }));
  arr.sort((a,b)=> b.score - a.score);
  return arr.slice(0,10);
}

setInterval(()=>{ io.emit("leaderboard", getLeaderboard()); io.emit("tokens", tokens); }, 5000);

const PORT = process.env.PORT || 3000;
server.listen(PORT, ()=> console.log(`Server listening on http://localhost:${PORT}`));
