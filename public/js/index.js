// Spatial Audio Engine (Web Audio API)
const AudioCtx = window.AudioContext || window.webkitAudioContext;
const audioCtx = new AudioCtx();

const GRID_COLUMNS = 4;

let firstCard = null;
let secondCard = null;
let lockBoard = false;

let totalPairs = 0;
let matchedPairs = 0;
let clicks = 0;

let timer = null;
let timeLeft = 0;

let gameRunning = false;
let gameStarted = false;
let gameOver = false;

let powerActive = false;
let powerUsed = false;

// Difficulty Config
const difficulty = {
  easy: { pairs: 4, time: 30 },
  medium: { pairs: 6, time: 60 },
  hard: { pairs: 8, time: 90 },
};

let currentDifficulty = "easy";

/* 
  ================
  Game Entry Point
  ================
*/
function beginTrainerGame() {
  const difficulty = $("#difficultySelect").val();

  setDifficulty(difficulty);

  $("#reset").addClass("show");
  $("#trainer_overlay").removeClass("show");

  gameStarted = true;
  startGame();
}

/* 
  ================
  Start Card Game
  ================
*/
async function startGame(pairCount = 6) {
  clearInterval(timer);
  resetState();

  gameRunning = true;
  powerUsed = false;

  const config = difficulty[currentDifficulty];

  totalPairs = config.pairs;
  timeLeft = config.time;

  updateHUD();

  $("#game_grid").empty();
  $("#game_grid").removeClass("caught");

  const pokemonList = await generatePokemonSet(totalPairs);

  if (pokemonList.length !== totalPairs) {
    console.error("Not enough Pokémon generated!", pokemonList);
    alert("Error loading Pokémon. Please refresh.");
    return;
  }

  const deck = shuffle(pokemonList, GRID_COLUMNS);

  // Play card riffle animation
  $("#deck_container").addClass("show");
  playSound("#riffleSound", 0.6);

  setTimeout(() => {
    $("#deck_container").removeClass("show");

    renderCards(deck);
  }, 1500);
}

/* 
  ==============
  Timer Function
  ==============
*/
function startTimer() {
  $("#timer").text(timeLeft);

  const tickHigh = new Audio("/audio/tick_high.mp3");
  const tickLow = new Audio("/audio/tick_low.mp3");

  tickHigh.volume = 0.8;
  tickLow.volume = 0.8;

  timer = setInterval(() => {
    // Alternating tick system
    const isEven = timeLeft % 2 === 0;

    if (isEven) {
      tickLow.pause();
      tickLow.currentTime = 0;

      tickHigh.currentTime = 0;
      tickHigh.play();
    } else {
      tickHigh.pause();
      tickHigh.currentTime = 0;

      tickLow.currentTime = 0;
      tickLow.play();
    }

    timeLeft--;

    if (timeLeft <= 0) {
      timeLeft = 0;
      $("#timer").text(timeLeft);

      tickHigh.pause();
      tickLow.pause();

      screenShake();
      endGame(false);

      return;
    }

    $("#timer").text(timeLeft);
  }, 1000);
}

/* 
  ========
  End Game
  ========
*/
function endGame(won) {
  gameRunning = false;
  gameOver = true;

  clearInterval(timer);
  lockBoard = true;

  if (won) {
    const config = difficulty[currentDifficulty];

    setTimeout(() => {
      startConfettiBurst(currentDifficulty);

      if (won && currentDifficulty === "hard") {
        legendaryExplosion();
      }
    }, 100);

    $("#game_overlay").html(`
      <div class="overlay-box win">
        <h1>🎉 You caught them all!</h1>
        <p>Great job, Trainer!</p>
        <button onclick="resetGame()">Play Again</button>
      </div>
    `);

    setTimeout(() => playSound("#winSound", 1), 200);
  } else {
    $("#game_overlay").html(`
      <div class="overlay-box lose">
        <h1>💀 Time's Up!</h1>
        <p>Better luck next time!</p>
        <button onclick="resetGame()">Retry</button>
      </div>
    `);

    setTimeout(() => playSound("#gameOver", 1), 200);
    $("#game_overlay").addClass("lose-animation");
    setTimeout(() => $("#game_overlay").removeClass("lose-animation"), 200);
  }

  $("#game_overlay").addClass("show");
}

/* 
  ==============
  Fetch Pokemons
  ==============
*/
async function generatePokemonSet(count) {
  const usedIds = new Set();
  const list = [];

  while (list.length < count) {
    const id = Math.floor(Math.random() * 1025) + 1;

    if (usedIds.has(id)) continue;
    usedIds.add(id);

    try {
      const res = await fetch(`https://pokeapi.co/api/v2/pokemon/${id}`);
      const data = await res.json();

      list.push({
        name: data.name,
        img:
          data.sprites.other["official-artwork"].front_default ||
          data.sprites.front_default,
      });
    } catch (err) {
      console.err("Failed to fetch Pokemon:", err);
    }
  }

  return list;
}

/*
  ====================
  Shuffle Pokemon Deck
  ====================
*/
function buildDeck(pokemonList, cols) {
  const pool = [...pokemonList, ...pokemonList];
  const deck = new Array(pool.length).fill(null);

  function isValid(candidate, index) {
    const row = Math.floor(index / cols);
    const col = index % cols;

    // check all nearby cells (1-step radius)
    const directions = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ];

    for (const [dr, dc] of directions) {
      const r = row + dr;
      const c = col + dc;

      if (r < 0 || c < 0 || c >= cols) continue;

      const neighborIndex = r * cols + c;
      const neighbor = deck[neighborIndex];

      if (neighbor && neighbor.name === candidate.name) {
        return false;
      }
    }

    return true;
  }

  function backtrack(index, remainingPool) {
    if (index === deck.length) return true;

    // shuffle candidates each attempt
    const shuffled = [...remainingPool].sort(() => Math.random() - 0.5);

    for (let i = 0; i < shuffled.length; i++) {
      const candidate = shuffled[i];

      if (!isValid(candidate, index)) continue;

      deck[index] = candidate;

      const nextPool = remainingPool.filter((_, idx) => idx !== i);

      if (backtrack(index + 1, nextPool)) {
        return true;
      }

      deck[index] = null; // undo
    }

    return false;
  }

  const success = backtrack(0, pool);

  if (!success) {
    console.warn("No perfect layout found — fallback used");
    return shuffle(pokemonList, cols);
  }

  return deck;
}

function shuffle(pokemonList, gridCols) {
  const pool = [...pokemonList, ...pokemonList];
  const deck = new Array(pool.length).fill(null);

  for (let i = 0; i < deck.length; i++) {
    let placed = false;

    for (let attempt = 0; attempt < pool.length; attempt++) {
      const idx = Math.floor(Math.random() * pool.length);
      const candidate = pool[idx];

      if (isValidPlacement(deck, candidate, i, gridCols)) {
        deck[i] = candidate;
        pool.splice(idx, 1);
        placed = true;
        break;
      }
    }

    // Fallback (If stuck due to constraints)
    if (!placed) {
      deck[i] = pool.pop();
    }
  }

  return deck;
}

function isValidPlacement(deck, candidate, index, cols) {
  const neighbors = getNeighbors(index, cols);

  for (const n of neighbors) {
    const card = deck[n];
    if (!card) continue;

    if (card.name === candidate.name) {
      return false;
    }
  }

  return true;
}

function getNeighbors(index, cols) {
  const neighbors = [];

  const row = Math.floor(index / cols);
  const col = index % cols;

  // Left
  if (col > 0) neighbors.push(index - 1);

  // Right
  if (col < cols - 1) neighbors.push(index + 1);

  // Top
  if (row > 0) neighbors.push(index - cols);

  // Bottom
  if (row < Math.floor((index + cols) / cols)) neighbors.push(index + cols);

  // Diagonals
  if (row > 0 && col > 0) neighbors.push(index - cols - 1);
  if (row > 0 && col < cols - 1) neighbors.push(index - cols + 1);
  if (row < Math.floor((index + cols) / cols) && col > 0)
    neighbors.push(index + cols - 1);
  if (row < Math.floor((index + cols) / cols) && col < cols - 1)
    neighbors.push(index + cols + 1);

  return neighbors;
}

/*
  ====================
  Render Pokemon Cards
  ====================
*/
function renderCards(deck) {
  $("#game_grid").empty();

  const total = deck.length;

  let finishedDeals = 0;

  deck.forEach((pokemon, index) => {
    const cardHTML = `
      <div class="pokemon-card" data-name="${pokemon.name}">

        <div class="pokemon-card-inner">

          <div class="pokemon-card-front">
            <div class="pokemon-card-name">${pokemon.name}</div>
            <img class="front_face" src="${pokemon.img}" />
          </div>

          <div class="pokemon-card-back">
            <div class="pokemon-logo top">PoKéMoN</div>

            <div class="swirl swirl-1"></div>
            <div class="swirl swirl-2"></div>

            <div class="pokeball-center">
              <img src="/img/back.webp" class="pokeball-core" />
            </div>

            <div class="pokemon-logo bottom">PoKéMoN</div>
          </div>

        </div>

      </div>
    `;

    const $card = $(cardHTML);
    $("#game_grid").append($card);

    //Timing Delay
    const delay = index * 90 + Math.sin(index * 0.8) * 25;

    setTimeout(() => {
      $card.addClass("deal");

      //Spatial sound
      const xRatio = total === 1 ? 0.5 : index / (total - 1);
      playCardSoundSpatial(xRatio, 2.5);

      if (index === total - 1) {
        setTimeout(() => startTimer(), 300);
      }
    }, delay);
  });

  attachCardEvents();
}

/* 
  ================
  Card Click Logic
  ================
*/
function attachCardEvents() {
  $(".pokemon-card").on("click", function () {
    if (!gameStarted || !gameRunning || gameOver) return;

    const $card = $(this);

    if (lockBoard || powerActive) return;
    if ($card.hasClass("flip") || $card.hasClass("matched")) return;

    clicks++;
    updateHUD();

    $card.addClass("flip");
    setTimeout(() => playSound("#flipSound", 0.3), 0);

    if (!firstCard) {
      firstCard = $card;
      return;
    }

    secondCard = $card;
    lockBoard = true;

    checkMatch();
  });
}

/* 
  =====================
  Power-Up (Reveal All)
  =====================
*/
function usePowerUp() {
  if (powerUsed || !gameRunning || gameOver) return;

  powerUsed = true;
  powerActive = true;

  $(".pokemon-card").addClass("flip");

  setTimeout(() => {
    $(".pokemon-card").each(function () {
      if (!$(this).hasClass("matched")) {
        $(this).removeClass("flip");
      }
    });

    powerActive = false;
    $("#power_up").addClass("disabled");
  }, 2000);
}

/* 
  ===========
  Match Check
  ===========
*/
function checkMatch() {
  const isMatch = firstCard.attr("data-name") == secondCard.attr("data-name");

  if (isMatch) {
    firstCard.removeClass("deal");
    secondCard.removeClass("deal");

    firstCard.addClass("matched").off("click");
    secondCard.addClass("matched").off("click");
    playSound("#matchSound", 0.7);

    matchedPairs++;

    updateHUD();

    if (matchedPairs == totalPairs) {
      $("#game_grid").addClass("caught");

      setTimeout(() => {
        endGame(true);
      }, 600);
    }

    resetTurn();
  } else {
    setTimeout(() => {
      firstCard.removeClass("flip");
      secondCard.removeClass("flip");

      resetTurn();
    }, 800);
  }
}

/* 
  ----------
  Reset Turn
  ----------
*/
function resetTurn() {
  firstCard = null;
  secondCard = null;
  lockBoard = false;
}

/* 
  ----------
  Reset Game
  ----------
*/
function resetState() {
  firstCard = null;
  secondCard = null;
  lockBoard = false;

  clicks = 0;
  matchedPairs = 0;
  totalPairs = 0;

  powerUsed = false;
  powerActive = false;
}

/* 
  ----------
  HUD Update
  ----------
*/
function updateHUD() {
  $("#clicks").text(clicks);
  $("#matched").text(matchedPairs);
  $("#total").text(totalPairs);
}

// UI Controls
function setDifficulty(level) {
  currentDifficulty = level;
}

/* 
  =====================
  Reset The Entire Game
  =====================
*/
function resetGame() {
  gameStarted = false;
  gameRunning = false;
  gameOver = false;

  $("#reset").removeClass("show");
  $("#game_overlay").removeClass("show");
  $("#trainer_overlay").addClass("show");

  $("#power_up").removeClass("disabled");

  $("#game_grid").empty();

  clearInterval(timer);
  $("#timer").text("0");

  resetState();
  updateHUD();
}

// Theme Toggle
function toggleTheme() {
  $("body").toggleClass("dark");
}

/* 
  --------------------------
  Raining Confetti Animation
  --------------------------
*/
function startConfettiBurst(difficultyLevel = "easy") {
  const duration = 2 * 1000;
  const end = Date.now() + duration;

  const isHard = difficultyLevel == "hard";

  (function frame() {
    confetti({
      particleCount: isHard ? 24 : 12,
      spread: isHard ? 90 : 60,
      startVelocity: isHard ? 50 : 30,
      scalar: isHard ? 1.0 : 1.1,
      shapes: ["rectangle", "square", "circle"],
      origin: { x: Math.random(), y: Math.random() * 0.5 },
      colors: [
        "#ffcb05",
        "#2a75bb",
        "#e3350d",
        "#ffffff",
        "#36fdf9",
        "#e37f0d",
        "#e30d94",
        "#0de35b",
      ],
    });

    if (Date.now() < end) {
      requestAnimationFrame(frame);
    }
  })();
}

/*
  ----------------------------------
  Explosion Win Effect for Hard Mode
  ----------------------------------
*/
function legendaryExplosion() {
  screenShake();
  let burstCount = 0;

  const interval = setInterval(() => {
    startConfettiBurst();

    burstCount++;
    if (burstCount > 3) clearInterval(interval);
  }, 250);
}

// Shake Effect After Game
function screenShake() {
  $("body").addClass("shake");

  setTimeout(() => {
    $("body").removeClass("shake");
  }, 450);
}

// Play Sound Function
function playSound(id, volume = 1) {
  const audio = $(id)[0];
  if (!audio) return;

  audio.currentTime = 0;
  audio.volume = volume;
  audio.play();
}

// Spatial Card Sound
function playCardSoundSpatial(xRatio, intensity = 1) {
  const audio = new Audio("/audio/card_flip.mp3");
  audio.volume = 0.15 * intensity;

  const source = audioCtx.createMediaElementSource(audio);

  const panner = audioCtx.createStereoPanner();
  panner.pan.value = xRatio * 2 - 1;

  source.connect(panner);
  panner.connect(audioCtx.destination);

  audio.play().catch(() => {
    // autoplay fallback safety
  });
}

// Game Initialization
$(document).ready(function () {
  updateHUD();
});
