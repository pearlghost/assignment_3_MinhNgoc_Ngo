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
  startTimer();

  $("#game_grid").empty();
  $("#game_grid").removeClass("caught");

  const pokemonList = await generatePokemonSet(totalPairs);

  if (pokemonList.length !== totalPairs) {
    console.error("Not enough Pokémon generated!", pokemonList);
    alert("Error loading Pokémon. Please refresh.");
    return;
  }

  const deck = shuffle([...pokemonList, ...pokemonList]);

  renderCards(deck);
}

/* 
  ==============
  Timer Function
  ==============
*/
function startTimer() {
  $("#timer").text(timeLeft);

  timer = setInterval(() => {
    const high = $("#tickHigh")[0];
    const low = $("#tickLow")[0];

    // Alternating tick system
    const isEven = timeLeft % 2 === 0;

    if (isEven) {
      low.pause();
      low.currentTime = 0;

      high.currentTime = 0;
      high.play();
    } else {
      high.pause();
      high.currentTime = 0;

      low.currentTime = 0;
      low.play();
    }

    timeLeft--;
    $("#timer").text(timeLeft);

    // STOP GAME
    if (timeLeft <= 0) {
      high.pause();
      low.pause();

      screenShake();
      endGame(false);
      return;
    }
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

    const res = await fetch(`https://pokeapi.co/api/v2/pokemon/${id}`);
    const data = await res.json();

    list.push({
      name: data.name,
      img:
        data.sprites.other["official-artwork"].front_default ||
        data.sprites.front_default,
    });
  }

  return list;
}

/*
  ====================
  Shuffle Pokemon Deck
  ====================
*/
function shuffle(cards) {
  //Fisher-Yates Shuffle
  for (let i = cards.length - 1; i > 0; i--) {
    //Pick a random index from 0 to i
    const randomIndex = Math.floor(Math.random() * (i + 1));

    //Swap elements
    [cards[i], cards[randomIndex]] = [cards[randomIndex], cards[i]];
  }

  //Fix adjacent identical cards
  for (let i = 0; i < cards.length - 1; i++) {
    if (cards[i].id === cards[i + 1].id) {
      // Find another card to swap with
      let swapIndex;

      do {
        swapIndex = Math.floor(Math.random() * cards.length);
      } while (
        cards[swapIndex].id === cards[i].id ||
        swapIndex === i ||
        swapIndex === i + 1
      );

      [cards[i + 1], cards[swapIndex]] = [cards[swapIndex], cards[i + 1]];
    }
  }

  return shuffled;
}

/*
  ====================
  Render Pokemon Cards
  ====================
*/
function renderCards(deck) {
  deck.forEach((pokemon, index) => {
    const cardHTML = `
      <div class="pokemon-card" data-name="${pokemon.name}">

        <div class="pokemon-card-inner">

          <div class="pokemon-card-front">
            <div class="pokemon-card-name">${pokemon.name}</div>
            <img class="front_face" src="${pokemon.img}" />
          </div>

          <div class="pokemon-card-back">
            <div class="pokemon-logo top>PoKéMoN</div>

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

    $("#game_grid").append(cardHTML);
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
    setTimeout(() => playSound("#flipSound", 0.2), 0);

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
      particleCount: isHard ? 10 : 6,
      spread: isHard ? 120 : 70,
      startVelocity: isHard ? 40 : 25,
      shapes: ["rectangle"],
      origin: { x: Math.random(), y: Math.random() * 0.6 },
      colors: ["#ffcb05", "#2a75bb", "#e3350d", "#ffffff"],
    });

    if (Math.random() < 0.2) {
      confetti({
        particleCount: isHard ? 24 : 12,
        spread: isHard ? 90 : 60,
        startVelocity: isHard ? 50 : 30,
        scalar: 1.2,
        shapes: ["square"],
        origin: { x: Math.random(), y: Math.random() * 0.7 },
        colors: ["#ff0000", "#bc0de3", "#36fdf9", "#e37f0d"],
      });
    }

    if (Math.random() > 0.7) {
      confetti({
        particleCount: 12,
        spread: 40,
        scalar: 1.1,
        shapes: ["circle"],
        colors: ["#e30d94", "#ffffff", "#000000", "#0de35b"],
        origin: { x: Math.random(), y: Math.random() * 0.5 },
      });
    }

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

// Game Initialization
$(document).ready(function () {
  updateHUD();
});
