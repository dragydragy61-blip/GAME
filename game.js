(() => {
  const tg = window.Telegram?.WebApp;
  tg?.ready();
  tg?.expand();
  tg?.setHeaderColor?.("#0e2744");
  tg?.setBackgroundColor?.("#07162a");

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const bestEl = document.getElementById("best");
  const startBtn = document.getElementById("startBtn");
  const restartBtn = document.getElementById("restartBtn");
  const overlay = document.getElementById("overlay");
  const controlButtons = [...document.querySelectorAll(".control-btn")];

  const W = canvas.width;
  const H = canvas.height;
  const LANE_COUNT = 3;
  const LANE_W = W / LANE_COUNT;
  const BASE_SPEED = 270;
  const GROUND_Y = H - 88;

  const state = {
    running: false,
    score: 0,
    best: Number(localStorage.getItem("runner_best") || 0),
    speed: BASE_SPEED,
    obstacleTimer: 0,
    obstacleDelay: 0.9,
    lastTime: 0,
    player: {
      lane: 1,
      x: LANE_W * 1.5,
      y: GROUND_Y,
      w: 42,
      h: 60,
      vy: 0,
      jumping: false,
      ducking: false
    },
    obstacles: [],
    roadOffset: 0
  };

  bestEl.textContent = String(state.best);

  function resetGame() {
    state.running = true;
    state.score = 0;
    state.speed = BASE_SPEED;
    state.obstacleTimer = 0;
    state.obstacleDelay = 0.9;
    state.lastTime = 0;
    state.player.lane = 1;
    state.player.x = laneToX(state.player.lane);
    state.player.y = GROUND_Y;
    state.player.vy = 0;
    state.player.jumping = false;
    state.player.ducking = false;
    state.obstacles = [];
    overlay.classList.add("hidden");
    restartBtn.classList.add("hidden");
    scoreEl.textContent = "0";
    requestAnimationFrame(loop);
  }

  function laneToX(lane) {
    return lane * LANE_W + LANE_W / 2;
  }

  function spawnObstacle() {
    const lane = Math.floor(Math.random() * LANE_COUNT);
    const type = Math.random() < 0.7 ? "block" : "barrier";

    if (type === "block") {
      state.obstacles.push({
        lane,
        x: laneToX(lane),
        y: -80,
        w: 54,
        h: 54,
        type
      });
    } else {
      state.obstacles.push({
        lane,
        x: laneToX(lane),
        y: -70,
        w: 64,
        h: 20,
        type
      });
    }
  }

  function moveLane(dir) {
    if (!state.running) return;
    state.player.lane = Math.max(0, Math.min(LANE_COUNT - 1, state.player.lane + dir));
  }

  function jump() {
    if (!state.running) return;
    if (!state.player.jumping) {
      state.player.vy = -560;
      state.player.jumping = true;
      state.player.ducking = false;
    }
  }

  function duck(active) {
    if (!state.running) return;
    if (state.player.jumping) return;
    state.player.ducking = active;
  }

  function playerRect() {
    const h = state.player.ducking ? 34 : state.player.h;
    const y = state.player.y - h;
    return {
      x: state.player.x - state.player.w / 2,
      y,
      w: state.player.w,
      h
    };
  }

  function intersects(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  function gameOver() {
    state.running = false;
    state.best = Math.max(state.best, Math.floor(state.score));
    localStorage.setItem("runner_best", String(state.best));
    bestEl.textContent = String(state.best);
    restartBtn.classList.remove("hidden");
    overlay.classList.remove("hidden");
    overlay.innerHTML = `
      <h1>Столкновение</h1>
      <p>Твой результат: ${Math.floor(state.score)}</p>
      <p class="hint">Нажми "Играть снова" или кнопку ниже.</p>
      <button id="startBtnAgain" class="btn">Снова</button>
    `;
    document.getElementById("startBtnAgain")?.addEventListener("click", resetGame, { once: true });
    tg?.HapticFeedback?.notificationOccurred?.("error");
  }

  function update(dt) {
    if (!state.running) return;

    state.speed += dt * 2.4;
    state.score += dt * (state.speed / 20);
    scoreEl.textContent = String(Math.floor(state.score));

    state.player.x += (laneToX(state.player.lane) - state.player.x) * Math.min(1, dt * 16);

    if (state.player.jumping) {
      state.player.vy += 1400 * dt;
      state.player.y += state.player.vy * dt;
      if (state.player.y >= GROUND_Y) {
        state.player.y = GROUND_Y;
        state.player.vy = 0;
        state.player.jumping = false;
      }
    }

    state.obstacleTimer += dt;
    if (state.obstacleTimer >= state.obstacleDelay) {
      state.obstacleTimer = 0;
      state.obstacleDelay = Math.max(0.45, 0.95 - state.score / 2500);
      spawnObstacle();
    }

    for (const obs of state.obstacles) {
      obs.y += state.speed * dt;
    }
    state.obstacles = state.obstacles.filter((o) => o.y < H + 120);

    const p = playerRect();
    for (const obs of state.obstacles) {
      const r = {
        x: obs.x - obs.w / 2,
        y: obs.y - obs.h / 2,
        w: obs.w,
        h: obs.h
      };
      if (intersects(p, r)) {
        gameOver();
        break;
      }
    }

    state.roadOffset = (state.roadOffset + state.speed * dt) % 40;
  }

  function drawRoad() {
    ctx.fillStyle = "#0c3051";
    ctx.fillRect(0, 0, W, H);

    for (let i = 1; i < LANE_COUNT; i++) {
      const x = i * LANE_W;
      ctx.strokeStyle = "rgba(255,255,255,0.2)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let y = -40 + state.roadOffset; y < H; y += 40) {
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 18);
      }
      ctx.stroke();
    }
  }

  function drawPlayer() {
    const h = state.player.ducking ? 34 : state.player.h;
    const x = state.player.x - state.player.w / 2;
    const y = state.player.y - h;
    ctx.fillStyle = "#f3f7fb";
    ctx.fillRect(x, y, state.player.w, h);
    ctx.fillStyle = "#1a8ee0";
    ctx.fillRect(x + 8, y + 8, state.player.w - 16, h - 16);
  }

  function drawObstacles() {
    for (const obs of state.obstacles) {
      const x = obs.x - obs.w / 2;
      const y = obs.y - obs.h / 2;
      if (obs.type === "block") {
        ctx.fillStyle = "#ff7b48";
        ctx.fillRect(x, y, obs.w, obs.h);
      } else {
        ctx.fillStyle = "#ffdb58";
        ctx.fillRect(x, y, obs.w, obs.h);
      }
    }
  }

  function draw() {
    drawRoad();
    drawObstacles();
    drawPlayer();
  }

  function loop(ts) {
    if (!state.running) {
      draw();
      return;
    }
    const dt = Math.min(0.033, (ts - (state.lastTime || ts)) / 1000);
    state.lastTime = ts;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  function onKeyDown(e) {
    if (e.key === "ArrowLeft" || e.key.toLowerCase() === "a") moveLane(-1);
    if (e.key === "ArrowRight" || e.key.toLowerCase() === "d") moveLane(1);
    if (e.key === "ArrowUp" || e.key === " ") jump();
    if (e.key === "ArrowDown" || e.key.toLowerCase() === "s") duck(true);
  }

  function onKeyUp(e) {
    if (e.key === "ArrowDown" || e.key.toLowerCase() === "s") duck(false);
  }

  function setupTouch() {
    let startX = 0;
    let startY = 0;
    let active = false;
    canvas.addEventListener("touchstart", (e) => {
      const t = e.touches[0];
      active = true;
      startX = t.clientX;
      startY = t.clientY;
    }, { passive: true });
    canvas.addEventListener("touchend", (e) => {
      if (!active) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);
      if (Math.max(absX, absY) < 20) {
        jump();
      } else if (absX > absY) {
        moveLane(dx > 0 ? 1 : -1);
      } else {
        if (dy < 0) jump();
        else {
          duck(true);
          setTimeout(() => duck(false), 220);
        }
      }
      active = false;
    }, { passive: true });
  }

  controlButtons.forEach((btn) => {
    const action = btn.dataset.action;
    btn.addEventListener("click", () => {
      if (action === "left") moveLane(-1);
      if (action === "right") moveLane(1);
      if (action === "jump") jump();
      if (action === "duck") {
        duck(true);
        setTimeout(() => duck(false), 220);
      }
    });
  });

  startBtn.addEventListener("click", resetGame);
  restartBtn.addEventListener("click", resetGame);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  setupTouch();
  draw();
})();
