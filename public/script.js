const socket = io();

const login = document.getElementById("login");
const game = document.getElementById("game");
const joinBtn = document.getElementById("join");
const startBtn = document.getElementById("start");
const passBtn = document.getElementById("pass");
const nameInput = document.getElementById("name");

const playerNameDisplay = document.getElementById("player-name-display");

const chatMessages = document.getElementById("chat-messages");
const chatInput = document.getElementById("chat-input");
const sendChatBtn = document.getElementById("send-chat");
const emojiBtn = document.getElementById("emoji-btn");
const emojiPicker = document.getElementById("emoji-picker");
const emojiItems = document.querySelectorAll(".emoji-item");

const handDiv = document.getElementById("hand");
const tableDiv = document.getElementById("table");
const turnDiv = document.getElementById("turn");
const leaderboardDiv = document.getElementById("leaderboard");

let myHand = [];
let myId = null;
let myName = "";

/* ---------- Helpers ---------- */

function isLegalMove(card, table) {
  if (card.rank === 7) return true;
  if (!table[card.suit]) return false;
  const { min, max } = table[card.suit];
  return card.rank === min - 1 || card.rank === max + 1;
}

const suitMap = {
  H: { symbol: "♥", color: "red", order: 1 },     // red
  C: { symbol: "♣", color: "black", order: 2 },  // black
  D: { symbol: "♦", color: "red", order: 3 },    // red
  S: { symbol: "♠", color: "black", order: 4 }   // black
};

function rankLabel(rank) {
  if (rank === 1) return "A";
  if (rank === 11) return "J";
  if (rank === 12) return "Q";
  if (rank === 13) return "K";
  return rank;
}

function sortHand(hand) {
  return hand.sort((a, b) => {
    const suitDiff = suitMap[a.suit].order - suitMap[b.suit].order;
    if (suitDiff !== 0) return suitDiff;
    return a.rank - b.rank;
  });
}

function appendMessage(sender, text) {
  const div = document.createElement("div");
  const senderSpan = document.createElement("span");
  senderSpan.className = "chat-message-sender";
  senderSpan.innerText = sender + ":";
  div.appendChild(senderSpan);
  div.appendChild(document.createTextNode(text));
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

/* ---------- UI Actions ---------- */

function joinGame() {
  const name = nameInput.value.trim();
  if (!name) return;
  myName = name;
  socket.emit("join", name);
  login.classList.add("hidden");
  game.classList.remove("hidden");
  playerNameDisplay.innerText = `Hello, ${name}`;
}

joinBtn.onclick = joinGame;

nameInput.addEventListener("keydown", e => {
  if (e.key === "Enter") {
    joinGame();
  }
});

startBtn.onclick = () => socket.emit("startGame");
passBtn.onclick = () => socket.emit("pass");

/* ---------- Chat Actions ---------- */

function sendChat() {
  const text = chatInput.value.trim();
  if (!text) return;
  socket.emit("chatMessage", { sender: myName, text });
  chatInput.value = "";
}

sendChatBtn.onclick = sendChat;

chatInput.addEventListener("keydown", e => {
  if (e.key === "Enter") {
    sendChat();
  }
});

emojiBtn.onclick = () => {
  emojiPicker.classList.toggle("hidden");
};

emojiItems.forEach(item => {
  item.onclick = () => {
    chatInput.value += item.innerText;
    emojiPicker.classList.add("hidden");
    chatInput.focus();
  };
});

/* ---------- Socket ---------- */

socket.on("connect", () => {
  myId = socket.id;
});

socket.on("playerStatus", data => {
  turnDiv.innerText = `Players (${data.count}): ${data.players.join(", ")}`;
});

socket.on("hand", hand => {
  myHand = sortHand(hand);
  renderHand([]); // Clear highlights, state event will re-evaluate and highlight.
});

socket.on("state", state => {
  renderTable(state.table);
  /*if (state.turn === myId) {
    turnDiv.innerText += " | Your turn";
  }*/

  // keep whatever base text is already (Players ...), remove any previous turn suffix
  const baseText = turnDiv.innerText.replace(/\s*\|\s*(?:.*?'s turn|Your turn)$/, "");

  // Prefer a server-provided name (state.turnName). Fall back to "You" when it's this client.
  const turnName = state.turnName || (state.turn === myId ? "You" : null);

  if (turnName) {
    turnDiv.innerText = `${baseText} | ${turnName}'s turn`;
    if (state.turn === myId) {
      turnDiv.classList.add("my-turn");
    } else {
      turnDiv.classList.remove("my-turn");
    }
  } else {
    turnDiv.innerText = baseText;
    turnDiv.classList.remove("my-turn");
  }

  let legalMoves = [];
  if (state.turn === myId) {
    legalMoves = myHand.filter(card => isLegalMove(card, state.table));
    passBtn.disabled = legalMoves.length > 0;
  } else {
    passBtn.disabled = true;
  }

  renderHand(legalMoves);
  renderLeaderboard(state.leaderboard, state.turnName);
});

socket.on("chatMessage", data => {
  appendMessage(data.sender, data.text);
});

socket.on("roundEnd", leaderboard => {
  alert("Round over");
  renderLeaderboard(leaderboard);
});

/* ---------- Rendering ---------- */

function renderHand(legalMoves = []) {
  handDiv.innerHTML = "";
  const legalMoveSet = new Set(legalMoves.map(c => `${c.suit}-${c.rank}`));

  myHand.forEach(card => {
    const cardEl = renderCard(card, true);
    if (legalMoveSet.has(`${card.suit}-${card.rank}`)) {
      cardEl.classList.add('playable');
    }
    handDiv.appendChild(cardEl);
  });
}

function renderTable(table) {
  tableDiv.innerHTML = "";

  Object.keys(table).forEach(suit => {
    const col = document.createElement("div");
    col.className = "suit-column";

    /*
    const header = document.createElement("div");
    header.className = "suit-header";
    header.innerText = suitMap[suit].symbol;
    header.style.color = suitMap[suit].color; // set red or black based on suit
    col.appendChild(header);
*/
    const { min, max } = table[suit];
    for (let r = min; r <= max; r++) {
      const cardEl = renderCard({ suit, rank: r }, false);
      if (r === min) cardEl.classList.add("first-card"); // mark top card
      if (r === max) cardEl.classList.add("last-card");  // optional: mark bottom card
      col.appendChild(cardEl);
    }

    tableDiv.appendChild(col);
  });
}

function renderCard(card, clickable) {
  const div = document.createElement("div");
  div.className = `card ${suitMap[card.suit].color}`;

  const topLeft = document.createElement("div");
  topLeft.className = "corner top-left";
  topLeft.innerHTML = `${rankLabel(card.rank)}<br>${suitMap[card.suit].symbol}`;

  const bottomRight = document.createElement("div");
  bottomRight.className = "corner bottom-right";
  bottomRight.innerHTML = `${rankLabel(card.rank)}<br>${suitMap[card.suit].symbol}`;

  const center = document.createElement("div");
  center.className = "center-suit";
  center.innerText = suitMap[card.suit].symbol;

  div.appendChild(topLeft);
  div.appendChild(center);
  div.appendChild(bottomRight);

  if (clickable) {
    div.onclick = () => socket.emit("playCard", card);
  }

  return div;
}

function renderLeaderboard(lb, activeName) {
  leaderboardDiv.innerHTML = "";
  Object.keys(lb).forEach(name => {
    const li = document.createElement("li");
    li.innerText = `${name}: ${lb[name]}`;
    if (name === activeName) {
      li.classList.add('active-player');
      li.innerText += " (Playing)";
    }
    leaderboardDiv.appendChild(li);
  });
}
