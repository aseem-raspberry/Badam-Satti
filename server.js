const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, "public")));

const PORT = 3000;

/* ---------- Game State ---------- */

let players = [];
let hands = {};
let table = {};
let turnIndex = 0;
let leaderboard = {};
let gameStarted = false;

const SUITS = ["H", "D", "C", "S"];
const RANKS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

function broadcastPlayerStatus() {
  io.emit("playerStatus", {
    count: players.length,
    players: players.map(p => p.name)
  });
}

function createDeck() {
  let deck = [];
  for (let s of SUITS) {
    for (let r of RANKS) {
      deck.push({ suit: s, rank: r });
    }
  }
  return deck;
}

function shuffle(deck) {
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
}

function removeAces(deck, numPlayers) {
  const toRemove = 52 % numPlayers;
  let removed = 0;
  for (let i = deck.length - 1; i >= 0 && removed < toRemove; i--) {
    if (deck[i].rank === 1) {
      deck.splice(i, 1);
      removed++;
    }
  }
}

function deal(deck) {
  const perPlayer = deck.length / players.length;
  players.forEach(p => hands[p.id] = []);
  let index = 0;
  for (let card of deck) {
    hands[players[index].id].push(card);
    index = (index + 1) % players.length;
  }
}

function findStartingPlayer() {
  for (let i = 0; i < players.length; i++) {
    if (hands[players[i].id].some(c => c.suit === "H" && c.rank === 7)) {
      return i;
    }
  }
  return 0;
}

function isLegalMove(card) {
  if (card.rank === 7) return true;
  if (!table[card.suit]) return false;
  const { min, max } = table[card.suit];
  return card.rank === min - 1 || card.rank === max + 1;
}

function applyMove(playerId, card) {
  hands[playerId] = hands[playerId].filter(
    c => !(c.suit === card.suit && c.rank === card.rank)
  );

  if (!table[card.suit]) {
    table[card.suit] = { min: 7, max: 7 };
  } else {
    table[card.suit].min = Math.min(table[card.suit].min, card.rank);
    table[card.suit].max = Math.max(table[card.suit].max, card.rank);
  }
}

function calculatePenalty(hand) {
  return hand.reduce((sum, c) => sum + c.rank, 0);
}

function nextTurn() {
  turnIndex = (turnIndex + 1) % players.length;
}

/* ---------- Socket Logic ---------- */

io.on("connection", socket => {

  socket.on("join", name => {
    if (gameStarted) return;

    players.push({ id: socket.id, name });
    leaderboard[name] = leaderboard[name] || 0;

    broadcastPlayerStatus();
  });

  socket.on("startGame", () => {
    if (players.length < 2) return;

    gameStarted = true;
    table = {};
    hands = {};

    let deck = createDeck();
    shuffle(deck);
    removeAces(deck, players.length);
    deal(deck);

    turnIndex = findStartingPlayer();

    players.forEach(p => {
      io.to(p.id).emit("hand", hands[p.id]);
    });

    io.emit("state", {
      table,
      turn: players[turnIndex].id,
      players,
      leaderboard,
      turnName: players[turnIndex].name
    });
  });

  socket.on("playCard", card => {
    const current = players[turnIndex];
    if (!current || socket.id !== current.id) return;
    if (!isLegalMove(card)) return;

    applyMove(current.id, card);

    if (hands[current.id].length === 0) {
      players.forEach(p => {
        if (p.id !== current.id) {
          leaderboard[p.name] += calculatePenalty(hands[p.id]);
        }
      });
      gameStarted = false;
      io.emit("roundEnd", leaderboard);
      return;
    }

    nextTurn();
    io.emit("state", {
      table,
      turn: players[turnIndex].id,
      players,
      leaderboard,
      turnName: players[turnIndex].name
    });

    io.to(current.id).emit("hand", hands[current.id]);
  });

  socket.on("pass", () => {
    if (players[turnIndex]?.id !== socket.id) return;
    nextTurn();
    io.emit("state", {
      table,
      turn: players[turnIndex].id,
      players,
      leaderboard,
      turnName: players[turnIndex].name
    });
  });

  socket.on("disconnect", () => {
    players = players.filter(p => p.id !== socket.id);
    broadcastPlayerStatus();
  });

  socket.on("chatMessage", (data) => {
    io.emit("chatMessage", data);
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Badam Satti running on port ${PORT}`);
});
