/* Suika Game — Smooth Sub-Stepped 2D Circle Physics, Cute Glossy Fruits & iPhone Touch */

(() => {
  const WORLD_W = 380;
  const WORLD_H = 520;
  const WALL_PAD = 8;
  const FLOOR_Y = WORLD_H - 8;
  const DROP_Y = 48;
  const DANGER_Y = 104;
  const DANGER_LIMIT = 2.4; // seconds above danger line before Game Over
  const DROP_COOLDOWN = 0.42; // seconds between drops
  const GRAVITY = 1350;
  const SUBSTEPS = 6;
  const STORAGE_BEST = 'suika_best_score_v1';

  // 11 Fruit Tiers (authentic balanced radii for 380px wide container)
  const FRUITS = [
    { name: '櫻桃',   emoji: '🍒', r: 15,  score: 2,   main: '#ef233c', light: '#ff8fa3', dark: '#8d0801', leaf: '#22c55e', pattern: 'cherry' },
    { name: '草莓',   emoji: '🍓', r: 21,  score: 5,   main: '#ff3864', light: '#ff9ebb', dark: '#9e1946', leaf: '#4ade80', pattern: 'strawberry' },
    { name: '葡萄',   emoji: '🍇', r: 27,  score: 10,  main: '#8b5cf6', light: '#d8b4fe', dark: '#4c1d95', leaf: '#22c55e', pattern: 'grape' },
    { name: '橘子',   emoji: '🍊', r: 34,  score: 18,  main: '#fb923c', light: '#fed7aa', dark: '#c2410c', leaf: '#16a34a', pattern: 'citrus' },
    { name: '柿子',   emoji: '🍅', r: 42,  score: 28,  main: '#f97316', light: '#fdba74', dark: '#9a3412', leaf: '#15803d', pattern: 'persimmon' },
    { name: '蘋果',   emoji: '🍎', r: 50,  score: 40,  main: '#dc2626', light: '#fca5a5', dark: '#7f1d1d', leaf: '#4ade80', pattern: 'apple' },
    { name: '梨子',   emoji: '🍐', r: 58,  score: 56,  main: '#bef264', light: '#ecfccb', dark: '#4d7c0f', leaf: '#22c55e', pattern: 'pear' },
    { name: '水蜜桃', emoji: '🍑', r: 67,  score: 76,  main: '#f472b6', light: '#fbcfe8', dark: '#be185d', leaf: '#4ade80', pattern: 'peach' },
    { name: '鳳梨',   emoji: '🍍', r: 77,  score: 100, main: '#facc15', light: '#fef08a', dark: '#a16207', leaf: '#16a34a', pattern: 'pineapple' },
    { name: '哈密瓜', emoji: '🍈', r: 88,  score: 130, main: '#4ade80', light: '#bbf7d0', dark: '#15803d', leaf: '#86efac', pattern: 'melon' },
    { name: '大西瓜', emoji: '🍉', r: 102, score: 180, main: '#16a34a', light: '#86efac', dark: '#14532d', leaf: '#4ade80', pattern: 'watermelon' }
  ];

  // DOM
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const nextCanvas = document.getElementById('nextCanvas');
  const nextCtx = nextCanvas.getContext('2d');
  const jarFrame = document.getElementById('jarFrame');
  const calloutLayer = document.getElementById('calloutLayer');

  const scoreVal = document.getElementById('scoreVal');
  const bestVal = document.getElementById('bestVal');
  const evoStrip = document.getElementById('evoStrip');

  const overlay = document.getElementById('overlay');
  const overlayTitle = document.getElementById('overlayTitle');
  const overlayDesc = document.getElementById('overlayDesc');
  const resultBox = document.getElementById('resultBox');
  const resScore = document.getElementById('resScore');
  const resBest = document.getElementById('resBest');
  const resMaxFruit = document.getElementById('resMaxFruit');

  const btnPlay = document.getElementById('btnPlay');
  const btnMusic = document.getElementById('btnMusic');
  const btnSound = document.getElementById('btnSound');
  const btnRestart = document.getElementById('btnRestart');

  const audio = new window.SuikaAudio();

  // Build Evolution Ladder Strip
  evoStrip.innerHTML = FRUITS.map((f, i) =>
    `<span class="evo-item" title="${f.name}">${f.emoji}${i < FRUITS.length - 1 ? '<span class="evo-arrow">›</span>' : ''}</span>`
  ).join('');

  // Setup crisp HiDPI canvases mapped to logical coordinates
  let renderScale = 1;
  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const w = Math.max(200, Math.round(rect.width * dpr));
    const h = Math.max(260, Math.round(rect.height * dpr));
    canvas.width = w;
    canvas.height = h;
    renderScale = w / WORLD_W;
    ctx.setTransform(w / WORLD_W, 0, 0, h / WORLD_H, 0, 0);

    // Next preview canvas
    nextCanvas.width = Math.round(44 * dpr);
    nextCanvas.height = Math.round(44 * dpr);
    nextCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // State
  let state = 'idle'; // 'idle' | 'playing' | 'gameover'
  let bodies = [];
  let nextId = 1;
  let score = 0;
  let bestScore = Number(localStorage.getItem(STORAGE_BEST) || 0);
  let maxTierReached = 0;

  let currentTier = 0;
  let nextTier = 1;
  let aimX = WORLD_W / 2;
  let dropCooldown = 0;
  let dangerTimer = 0;
  let isPointerDown = false;
  let clock = 0;

  let particles = [];
  let rings = [];
  let popups = [];

  function syncAudioButtons() {
    btnMusic.classList.toggle('active', audio.musicEnabled);
    btnMusic.classList.toggle('muted', !audio.musicEnabled);
    btnSound.textContent = audio.sfxEnabled ? '🔊' : '🔇';
    btnSound.classList.toggle('active', audio.sfxEnabled);
    btnSound.classList.toggle('muted', !audio.sfxEnabled);
  }

  function randomDropTier() {
    // Authentic Suika spawn pool: Cherry(0) .. Persimmon(4), weighted toward smaller fruits
    const weights = [26, 26, 22, 16, 10];
    const total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    for (let i = 0; i < weights.length; i++) {
      r -= weights[i];
      if (r <= 0) return i;
    }
    return 0;
  }

  function clampAimX(x, tier) {
    const r = FRUITS[tier].r;
    return Math.max(WALL_PAD + r + 2, Math.min(WORLD_W - WALL_PAD - r - 2, x));
  }

  function updateHUD() {
    scoreVal.textContent = score.toLocaleString();
    if (score > bestScore) {
      bestScore = score;
      try { localStorage.setItem(STORAGE_BEST, String(bestScore)); } catch (_) {}
    }
    bestVal.textContent = bestScore.toLocaleString();
    drawNextPreview();
  }

  function showCallout(text, color = '#fde047') {
    const el = document.createElement('div');
    el.className = 'callout';
    el.textContent = text;
    el.style.color = color;
    calloutLayer.appendChild(el);
    setTimeout(() => el.remove(), 1020);
  }

  function startGame() {
    audio.unlock();
    bodies = [];
    particles = [];
    rings = [];
    popups = [];
    score = 0;
    maxTierReached = 0;
    currentTier = randomDropTier();
    nextTier = randomDropTier();
    aimX = WORLD_W / 2;
    dropCooldown = 0.12;
    dangerTimer = 0;
    state = 'playing';

    overlay.classList.remove('visible');
    jarFrame.classList.remove('danger-glow');
    updateHUD();
    audio.setMood('chill');
  }

  function triggerGameOver() {
    state = 'gameover';
    jarFrame.classList.remove('danger-glow');
    audio.setMood('none');
    audio.gameOver();
    updateHUD();

    overlayTitle.textContent = '滿出來啦！';
    overlayDesc.textContent = '水果超出警戒紅線了，再挑戰一次合出大西瓜吧！';
    resScore.textContent = score.toLocaleString();
    resBest.textContent = bestScore.toLocaleString();
    resMaxFruit.textContent = FRUITS[maxTierReached].emoji;
    resultBox.classList.remove('hidden');
    btnPlay.textContent = '再玩一局';
    overlay.classList.add('visible');
  }

  function spawnFruit(tier, x, y, vx = 0, vy = 0, fromMerge = false) {
    const def = FRUITS[tier];
    const body = {
      id: nextId++,
      tier,
      r: def.r,
      mass: def.r * def.r * 0.01,
      x: Math.max(WALL_PAD + def.r, Math.min(WORLD_W - WALL_PAD - def.r, x)),
      y: Math.min(FLOOR_Y - def.r, y),
      vx,
      vy,
      angle: (Math.random() - 0.5) * 0.4,
      angVel: (Math.random() - 0.5) * 0.8,
      age: fromMerge ? 0.6 : 0,
      popScale: fromMerge ? 0.35 : 1,
      merged: false
    };
    bodies.push(body);
    if (tier > maxTierReached) maxTierReached = tier;
    return body;
  }

  function dropCurrentFruit() {
    if (state !== 'playing' || dropCooldown > 0) return;
    const x = clampAimX(aimX, currentTier);
    spawnFruit(currentTier, x, DROP_Y, (Math.random() - 0.5) * 8, 40, false);
    audio.drop();

    currentTier = nextTier;
    nextTier = randomDropTier();
    aimX = clampAimX(aimX, currentTier);
    dropCooldown = DROP_COOLDOWN;
    updateHUD();
  }

  function spawnJuiceBurst(x, y, tier, isJackpot = false) {
    const f = FRUITS[tier];
    const count = isJackpot ? 34 : 10 + tier * 2;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = (isJackpot ? 110 : 75) + Math.random() * (isJackpot ? 240 : 150);
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 60,
        size: (isJackpot ? 5 : 3.2) + Math.random() * 4.5,
        color: isJackpot
          ? `hsl(${(i * 35) % 360}, 95%, 65%)`
          : i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? f.light : f.main,
        star: i % 2 === 0,
        life: 1
      });
    }
    rings.push({
      x,
      y,
      r: f.r * 0.4,
      maxR: isJackpot ? 185 : f.r * 1.9,
      color: isJackpot ? '#fde047' : f.light,
      life: 1
    });
  }

  function stepPhysics(dt) {
    const subDt = dt / SUBSTEPS;
    const mergesToProcess = [];

    for (let s = 0; s < SUBSTEPS; s++) {
      // Integrate velocity & position
      for (const b of bodies) {
        if (b.merged) continue;
        b.vy += GRAVITY * subDt;
        b.vx *= 0.999;
        b.vy *= 0.999;
        b.x += b.vx * subDt;
        b.y += b.vy * subDt;
        b.angle += b.angVel * subDt;
        b.angVel *= 0.992;

        // Walls & Floor
        const minX = WALL_PAD + b.r;
        const maxX = WORLD_W - WALL_PAD - b.r;
        if (b.x < minX) {
          b.x = minX;
          if (b.vx < 0) b.vx = -b.vx * 0.25;
        } else if (b.x > maxX) {
          b.x = maxX;
          if (b.vx > 0) b.vx = -b.vx * 0.25;
        }

        const maxY = FLOOR_Y - b.r;
        if (b.y > maxY) {
          if (b.vy > 190 && s === 0) audio.bounce(Math.min(1, b.vy / 650));
          b.y = maxY;
          if (b.vy > 0) b.vy = -b.vy * 0.2;
          // Floor rolling friction
          b.vx *= 0.96;
          b.angVel = b.vx / b.r;
        }
      }

      // Circle-Circle collisions + Merge Detection
      const n = bodies.length;
      for (let i = 0; i < n; i++) {
        const a = bodies[i];
        if (a.merged) continue;
        for (let j = i + 1; j < n; j++) {
          const b = bodies[j];
          if (b.merged) continue;

          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const minDist = a.r + b.r;
          const distSq = dx * dx + dy * dy;

          if (distSq < minDist * minDist) {
            // Same tier -> Merge!
            if (a.tier === b.tier) {
              a.merged = true;
              b.merged = true;
              mergesToProcess.push({ a, b });
              continue;
            }

            const dist = Math.sqrt(distSq) || 0.001;
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = minDist - dist;

            // Positional correction weighted by inverse mass
            const invA = 1 / a.mass;
            const invB = 1 / b.mass;
            const invSum = invA + invB;
            const push = (overlap * 0.82) / invSum;
            a.x -= nx * push * invA;
            a.y -= ny * push * invA;
            b.x += nx * push * invB;
            b.y += ny * push * invB;

            // Relative velocity along normal
            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const velAlongNormal = rvx * nx + rvy * ny;

            if (velAlongNormal < 0) {
              const restitution = 0.2;
              const jImp = (-(1 + restitution) * velAlongNormal) / invSum;
              const ix = jImp * nx;
              const iy = jImp * ny;
              a.vx -= ix * invA;
              a.vy -= iy * invA;
              b.vx += ix * invB;
              b.vy += iy * invB;

              // Tangential rolling impulse
              const tx = -ny;
              const ty = nx;
              const vt = rvx * tx + rvy * ty;
              const jt = (-vt * 0.16) / invSum;
              a.vx -= jt * tx * invA;
              a.vy -= jt * ty * invA;
              b.vx += jt * tx * invB;
              b.vy += jt * ty * invB;
              a.angVel += (vt / a.r) * 0.08;
              b.angVel -= (vt / b.r) * 0.08;
            }
          }
        }
      }
    }

    // Apply Merges
    if (mergesToProcess.length > 0) {
      bodies = bodies.filter((b) => !b.merged);
      for (const { a, b } of mergesToProcess) {
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;

        if (a.tier === FRUITS.length - 1) {
          // DOUBLE WATERMELON JACKPOT! Clear both with huge celebration
          score += 360;
          spawnJuiceBurst(mx, my, a.tier, true);
          audio.watermelonFanfare();
          showCallout('🍉 雙西瓜奇蹟！+360', '#fde047');
          popups.push({ x: mx, y: my, text: '+360', color: '#fde047', life: 1 });
        } else {
          const nextT = a.tier + 1;
          const gained = FRUITS[nextT].score;
          score += gained;
          const created = spawnFruit(nextT, mx, my, (a.vx + b.vx) * 0.2, Math.min(-45, (a.vy + b.vy) * 0.2), true);

          // Gentle outward pop nudge to neighboring fruits
          for (const other of bodies) {
            if (other.id === created.id) continue;
            const dx = other.x - mx;
            const dy = other.y - my;
            const d = Math.hypot(dx, dy) || 1;
            if (d < created.r * 2.2) {
              const force = (1 - d / (created.r * 2.2)) * 90;
              other.vx += (dx / d) * force;
              other.vy += (dy / d) * force - 25;
            }
          }

          spawnJuiceBurst(mx, my, nextT, nextT === FRUITS.length - 1);
          popups.push({ x: mx, y: my - 10, text: `+${gained}`, color: FRUITS[nextT].light, life: 1 });

          if (nextT === FRUITS.length - 1) {
            audio.watermelonFanfare();
            showCallout('🍉 合成大西瓜！！', '#4ade80');
          } else {
            audio.merge(nextT);
            if (nextT >= 7) {
              showCallout(`${FRUITS[nextT].emoji} ${FRUITS[nextT].name}！`, FRUITS[nextT].light);
            }
          }
        }
      }
      updateHUD();
    }
  }

  function update(dt) {
    clock += dt;

    // Visual effects update
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 460 * dt;
      p.life -= dt * 1.8;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      rings[i].life -= dt * 2.4;
      if (rings[i].life <= 0) rings.splice(i, 1);
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      popups[i].y -= 48 * dt;
      popups[i].life -= dt * 1.25;
      if (popups[i].life <= 0) popups.splice(i, 1);
    }

    if (state !== 'playing') return;

    if (dropCooldown > 0) dropCooldown = Math.max(0, dropCooldown - dt);

    for (const b of bodies) {
      b.age += dt;
      if (b.popScale < 1) b.popScale = Math.min(1, b.popScale + dt * 5.2);
    }

    stepPhysics(dt);

    // Check Danger Line (only settled fruits older than 1.2s)
    let overLine = false;
    for (const b of bodies) {
      if (b.age > 1.2 && b.y - b.r < DANGER_Y) {
        overLine = true;
        break;
      }
    }

    if (overLine) {
      dangerTimer += dt;
      jarFrame.classList.add('danger-glow');
      audio.setMood('urgent');
      if (dangerTimer >= DANGER_LIMIT) {
        triggerGameOver();
      }
    } else {
      dangerTimer = Math.max(0, dangerTimer - dt * 2.5);
      if (dangerTimer <= 0.05) {
        jarFrame.classList.remove('danger-glow');
        audio.setMood('chill');
      }
    }
  }

  /* ==================== Kawaii Glossy Fruit Renderer ==================== */

  function drawFruitOnContext(c, tier, x, y, r, angle = 0, scale = 1) {
    const f = FRUITS[tier];
    const rad = r * scale;
    if (rad <= 1) return;

    c.save();
    c.translate(x, y);
    c.rotate(angle);

    // Outer ambient glow
    const glow = c.createRadialGradient(0, 0, rad * 0.4, 0, 0, rad * 1.16);
    glow.addColorStop(0, f.main + '55');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = glow;
    c.beginPath();
    c.arc(0, 0, rad * 1.16, 0, Math.PI * 2);
    c.fill();

    // Main spherical body gradient
    const grad = c.createRadialGradient(-rad * 0.32, -rad * 0.34, rad * 0.1, 0, 0, rad);
    grad.addColorStop(0, f.light);
    grad.addColorStop(0.48, f.main);
    grad.addColorStop(1, f.dark);
    c.fillStyle = grad;
    c.beginPath();
    c.arc(0, 0, rad, 0, Math.PI * 2);
    c.fill();

    // Pattern details clipped inside fruit circle
    c.save();
    c.beginPath();
    c.arc(0, 0, rad, 0, Math.PI * 2);
    c.clip();

    if (f.pattern === 'watermelon') {
      c.strokeStyle = 'rgba(6, 78, 59, 0.58)';
      c.lineWidth = Math.max(3, rad * 0.09);
      for (const offset of [-0.62, -0.22, 0.22, 0.62]) {
        c.beginPath();
        c.moveTo(rad * offset, -rad);
        c.quadraticCurveTo(rad * offset * 1.25, 0, rad * offset, rad);
        c.stroke();
      }
    } else if (f.pattern === 'melon') {
      c.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      c.lineWidth = 2;
      for (let k = -3; k <= 3; k++) {
        c.beginPath();
        c.moveTo(-rad, k * rad * 0.32);
        c.lineTo(rad, k * rad * 0.32 + rad * 0.6);
        c.moveTo(-rad, k * rad * 0.32 + rad * 0.6);
        c.lineTo(rad, k * rad * 0.32);
        c.stroke();
      }
    } else if (f.pattern === 'pineapple') {
      c.strokeStyle = 'rgba(161, 98, 7, 0.36)';
      c.lineWidth = 2;
      for (let k = -3; k <= 3; k++) {
        c.beginPath();
        c.moveTo(-rad, k * rad * 0.36);
        c.lineTo(rad, k * rad * 0.36 + rad);
        c.moveTo(-rad, k * rad * 0.36 + rad);
        c.lineTo(rad, k * rad * 0.36);
        c.stroke();
      }
    } else if (f.pattern === 'strawberry') {
      c.fillStyle = 'rgba(254, 240, 138, 0.72)';
      const dots = [[-0.45, -0.25], [0.45, -0.22], [-0.35, 0.36], [0.35, 0.38], [0, 0.56], [-0.6, 0.1], [0.6, 0.1]];
      for (const [dx, dy] of dots) {
        c.beginPath();
        c.ellipse(rad * dx, rad * dy, rad * 0.06, rad * 0.09, 0, 0, Math.PI * 2);
        c.fill();
      }
    } else if (f.pattern === 'grape') {
      c.fillStyle = 'rgba(255, 255, 255, 0.16)';
      for (const [dx, dy] of [[-0.36, -0.28], [0.32, -0.3], [0, 0.38]]) {
        c.beginPath();
        c.arc(rad * dx, rad * dy, rad * 0.28, 0, Math.PI * 2);
        c.fill();
      }
    } else if (f.pattern === 'peach') {
      c.strokeStyle = 'rgba(190, 24, 93, 0.28)';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(0, -rad);
      c.quadraticCurveTo(rad * 0.14, -rad * 0.3, 0, rad * 0.12);
      c.stroke();
    }
    c.restore();

    // Cute Rim Outline
    c.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    c.lineWidth = 1.6;
    c.beginPath();
    c.arc(0, 0, rad, 0, Math.PI * 2);
    c.stroke();

    // Glossy Specular Highlight
    c.fillStyle = 'rgba(255, 255, 255, 0.52)';
    c.beginPath();
    c.ellipse(-rad * 0.3, -rad * 0.36, rad * 0.26, rad * 0.14, -0.55, 0, Math.PI * 2);
    c.fill();

    // Small cute leaf / stem on top
    if (rad >= 14) {
      c.fillStyle = f.leaf;
      c.beginPath();
      c.ellipse(rad * 0.16, -rad * 0.92, rad * 0.24, rad * 0.11, -0.38, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#713f12';
      c.lineWidth = Math.max(1.5, rad * 0.06);
      c.beginPath();
      c.moveTo(0, -rad * 0.88);
      c.quadraticCurveTo(rad * 0.05, -rad * 1.12, -rad * 0.08, -rad * 1.14);
      c.stroke();
    }

    // Cute kawaii face
    const eyeY = rad * 0.04;
    const eyeX = rad * 0.3;
    const eyeR = Math.max(1.7, rad * 0.085);

    c.fillStyle = '#1e1b4b';
    c.beginPath();
    c.arc(-eyeX, eyeY, eyeR, 0, Math.PI * 2);
    c.arc(eyeX, eyeY, eyeR, 0, Math.PI * 2);
    c.fill();

    // Eye sparkles
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(-eyeX - eyeR * 0.3, eyeY - eyeR * 0.3, eyeR * 0.38, 0, Math.PI * 2);
    c.arc(eyeX - eyeR * 0.3, eyeY - eyeR * 0.3, eyeR * 0.38, 0, Math.PI * 2);
    c.fill();

    // Rosy cheeks
    c.fillStyle = 'rgba(251, 113, 133, 0.5)';
    c.beginPath();
    c.ellipse(-eyeX * 1.38, eyeY + rad * 0.16, rad * 0.12, rad * 0.065, 0, 0, Math.PI * 2);
    c.ellipse(eyeX * 1.38, eyeY + rad * 0.16, rad * 0.12, rad * 0.065, 0, 0, Math.PI * 2);
    c.fill();

    // Smile
    c.strokeStyle = '#1e1b4b';
    c.lineWidth = Math.max(1.3, rad * 0.055);
    c.lineCap = 'round';
    c.beginPath();
    c.arc(0, eyeY + rad * 0.1, rad * 0.14, 0.15 * Math.PI, 0.85 * Math.PI);
    c.stroke();

    c.restore();
  }

  function drawNextPreview() {
    nextCtx.clearRect(0, 0, 44, 44);
    drawFruitOnContext(nextCtx, nextTier, 22, 24, 14, 0, 1);
  }

  function drawStar(x, y, r, color, alpha) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const rad = i % 2 === 0 ? r : r * 0.3;
      const a = (i * Math.PI) / 4;
      const px = x + Math.cos(a) * rad;
      const py = y + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function render() {
    ctx.clearRect(0, 0, WORLD_W, WORLD_H);

    // Subtle glass jar walls & floor highlight
    const bgGrad = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    bgGrad.addColorStop(0, '#1e143d');
    bgGrad.addColorStop(1, '#100a24');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Inner glass container panel below danger line
    ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.fillRect(WALL_PAD, DANGER_Y, WORLD_W - WALL_PAD * 2, FLOOR_Y - DANGER_Y);

    // Danger line
    const dangerActive = dangerTimer > 0.05;
    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = dangerActive ? 2.6 : 1.6;
    ctx.strokeStyle = dangerActive
      ? `rgba(248, 113, 113, ${0.55 + Math.abs(Math.sin(clock * 9)) * 0.45})`
      : 'rgba(251, 191, 36, 0.35)';
    ctx.beginPath();
    ctx.moveTo(WALL_PAD, DANGER_Y);
    ctx.lineTo(WORLD_W - WALL_PAD, DANGER_Y);
    ctx.stroke();
    ctx.restore();

    // Danger countdown bar if overflowing
    if (dangerActive) {
      const pct = Math.min(1, dangerTimer / DANGER_LIMIT);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
      ctx.fillRect(WALL_PAD, DANGER_Y - 6, WORLD_W - WALL_PAD * 2, 5);
      ctx.fillStyle = '#fb7185';
      ctx.fillRect(WALL_PAD, DANGER_Y - 6, (WORLD_W - WALL_PAD * 2) * pct, 5);
    }

    // Drop Aiming Guide & Hanging Fruit
    if (state === 'playing' && dropCooldown <= 0) {
      const x = clampAimX(aimX, currentTier);
      ctx.save();
      ctx.setLineDash([5, 6]);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x, DROP_Y + FRUITS[currentTier].r);
      ctx.lineTo(x, FLOOR_Y);
      ctx.stroke();
      ctx.restore();

      drawFruitOnContext(ctx, currentTier, x, DROP_Y, FRUITS[currentTier].r, 0, 1);
    }

    // All Physics Fruits
    for (const b of bodies) {
      drawFruitOnContext(ctx, b.tier, b.x, b.y, b.r, b.angle, b.popScale);
    }

    // Shockwave Rings
    for (const rg of rings) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, rg.life);
      ctx.strokeStyle = rg.color;
      ctx.lineWidth = 4 * rg.life;
      const curR = rg.r + (rg.maxR - rg.r) * (1 - rg.life);
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, curR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Juice / Star Particles
    for (const p of particles) {
      if (p.star) {
        drawStar(p.x, p.y, p.size * p.life * 1.3, p.color, p.life);
      } else {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Floating +SCORE popups
    for (const pop of popups) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pop.life);
      ctx.font = '900 18px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = pop.color;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
      ctx.shadowBlur = 6;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }

    // Jar U-frame border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(WALL_PAD, DANGER_Y);
    ctx.lineTo(WALL_PAD, FLOOR_Y);
    ctx.lineTo(WORLD_W - WALL_PAD, FLOOR_Y);
    ctx.lineTo(WORLD_W - WALL_PAD, DANGER_Y);
    ctx.stroke();
  }

  // Touch & Mouse Controls (Slide to aim, Release to drop!)
  function clientToWorldX(clientX) {
    const rect = canvas.getBoundingClientRect();
    return ((clientX - rect.left) / rect.width) * WORLD_W;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (state !== 'playing') return;
    e.preventDefault();
    audio.unlock();
    isPointerDown = true;
    canvas.setPointerCapture?.(e.pointerId);
    aimX = clampAimX(clientToWorldX(e.clientX), currentTier);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (state !== 'playing') return;
    if (isPointerDown || e.pointerType === 'mouse') {
      aimX = clampAimX(clientToWorldX(e.clientX), currentTier);
    }
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!isPointerDown || state !== 'playing') return;
    e.preventDefault();
    isPointerDown = false;
    aimX = clampAimX(clientToWorldX(e.clientX), currentTier);
    dropCurrentFruit();
  });

  canvas.addEventListener('pointercancel', () => {
    isPointerDown = false;
  });

  canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  // Buttons
  btnPlay.addEventListener('click', startGame);
  btnRestart.addEventListener('click', startGame);

  btnMusic.addEventListener('click', () => {
    audio.toggleMusic();
    syncAudioButtons();
  });

  btnSound.addEventListener('click', () => {
    audio.toggleSfx();
    syncAudioButtons();
  });

  // Init
  resizeCanvas();
  syncAudioButtons();
  updateHUD();

  window.addEventListener('resize', resizeCanvas);
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(resizeCanvas).observe(jarFrame);
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();
