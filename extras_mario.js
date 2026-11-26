// extras_mario.js — Марио-надстройка. Вместо extras.js. Подключить ПОСЛЕ основного <script>:
// <script src="extras_mario.js"></script>
(() => {
  const CFG = {
    keepPhotoStage1: true,
    maxJumpHeight: 185,
    baitTriggerX: 2150,
    baitBackDistance: 145, // больше шагов назад до появления стрелки
    baitImgSrc: "bait_prank.jpg",
    baitDurationFrames: 210 // ~3.5 сек при 60 fps
  };
  const st = {
    coins: 0, goombas: 0, blocks: 0, bumps: 0, score: 0,
    backFrames: 0,
    alertShown: false, alertTimer: 0,
    baitArmX: null, baitArrowActive: false, baitTriggered: false, baitTimer: 0,
    lastX: 0, lastCount: 0, said: 0, done: false, ach: {}
  };
  let coins = [], blocks = [], mobs = [], pops = [], bubble = null, toastT = 0, jy = 0, jv = 0, ac;

  const baitImg = new Image();
  let baitImgLoaded = false;
  baitImg.onload = () => { baitImgLoaded = true; };
  baitImg.onerror = () => { baitImgLoaded = false; };
  baitImg.src = CFG.baitImgSrc;

  const heroX = () => Math.min(180, W * 0.24);
  const gY = () => Math.round(H * 0.74);
  const sx = (x) => x - worldX + heroX();
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const mod = (a, n) => ((a % n) + n) % n;

  function beep(f1, f2, d = 0.12, type = "square") {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), g = ac.createGain(), n = ac.currentTime;
      o.type = type; o.frequency.setValueAtTime(f1, n); o.frequency.exponentialRampToValueAtTime(f2, n + d);
      g.gain.setValueAtTime(0.06, n); g.gain.exponentialRampToValueAtTime(0.001, n + d);
      o.connect(g).connect(ac.destination); o.start(); o.stop(n + d);
    } catch (e) {}
  }

  // ---------- стили + джойстик + подсказка поворота экрана ----------
  const css = document.createElement("style");
  css.textContent = `
    .xhud{position:fixed;top:62px;left:12px;z-index:10;background:#000a;border:2px solid #fff;padding:6px 10px;border-radius:6px;
      font:800 13px monospace;color:#fff;pointer-events:none;letter-spacing:.04em}
    .xtoast{position:fixed;top:104px;left:50%;transform:translate(-50%,-20px);opacity:0;transition:.3s;z-index:40;background:#e52521;
      color:#fff;padding:9px 16px;border:3px solid #fff;border-radius:6px;font:800 14px monospace;pointer-events:none;white-space:nowrap}
    .xtoast.on{opacity:1;transform:translate(-50%,0)}
    .xrotate{display:none;position:fixed;top:140px;left:50%;transform:translateX(-50%);z-index:25;background:rgba(15,23,42,.92);
      border:2px solid #fbbf24;color:#fde68a;padding:8px 14px;border-radius:12px;font:700 12.5px sans-serif;pointer-events:none;
      text-align:center;box-shadow:0 8px 24px rgba(0,0,0,.45)}
    .xrotate.show{display:block}
    .xjoy-wrap{position:relative;width:86px;height:86px;border-radius:50%;background:rgba(18,24,48,.82);
      border:2px solid rgba(255,255,255,.25);display:flex;align-items:center;justify-content:center;pointer-events:auto;
      touch-action:none;box-shadow:0 8px 20px rgba(0,0,0,.4)}
    .xjoy-knob{width:38px;height:38px;border-radius:50%;background:linear-gradient(145deg,#fbbf24,#f59e0b);
      border:2px solid #fff;transform:translate(0px,0px);transition:transform .04s linear;pointer-events:none}
    .xjoy-labels{position:absolute;inset:0;display:flex;align-items:center;justify-content:space-between;padding:0 8px;
      font:800 11px monospace;color:rgba(255,255,255,.45);pointer-events:none}
    #finalOverlay{background:rgba(6,9,20,.4)!important;backdrop-filter:none!important}`;
  document.head.append(css);

  const hud = Object.assign(document.createElement("div"), { className: "xhud" });
  const toastEl = Object.assign(document.createElement("div"), { className: "xtoast" });
  const rotateEl = Object.assign(document.createElement("div"), {
    className: "xrotate",
    textContent: "📱 Переверни экран вертикально, так удобнее играть!"
  });
  document.body.append(hud, toastEl, rotateEl);

  function checkOrientation() {
    const isLandscape = window.innerWidth > window.innerHeight && window.innerHeight < 560;
    rotateEl.classList.toggle("show", isLandscape);
  }
  window.addEventListener("resize", checkOrientation);
  window.addEventListener("orientationchange", checkOrientation);
  checkOrientation();

  const touchControls = document.getElementById("touchControls");
  if (runBtn) runBtn.style.display = "none";

  const joyWrap = document.createElement("div");
  joyWrap.className = "xjoy-wrap";
  joyWrap.innerHTML = `<div class="xjoy-labels"><span>◀</span><span>▶</span></div><div class="xjoy-knob" id="joyKnob"></div>`;
  touchControls.insertBefore(joyWrap, dashBtn);
  const joyKnob = document.getElementById("joyKnob");

  let joyPointerId = null;
  window._joyActive = false;

  function updateJoystick(clientX) {
    const rect = joyWrap.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const maxR = 24;
    const dx = Math.max(-maxR, Math.min(maxR, clientX - centerX));
    joyKnob.style.transform = `translate(${dx}px, 0px)`;
    if (Math.abs(dx) < 6) {
      setMoveDirection(0);
    } else {
      setMoveDirection(dx > 0 ? 1 : -1);
    }
  }

  function resetJoystick() {
    joyPointerId = null;
    window._joyActive = false;
    joyKnob.style.transform = "translate(0px, 0px)";
    setMoveDirection(0);
  }

  joyWrap.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    joyPointerId = e.pointerId;
    window._joyActive = true;
    joyWrap.setPointerCapture(e.pointerId);
    updateJoystick(e.clientX);
  });

  joyWrap.addEventListener("pointermove", (e) => {
    if (e.pointerId !== joyPointerId) return;
    e.stopPropagation();
    updateJoystick(e.clientX);
  });

  joyWrap.addEventListener("pointerup", (e) => {
    if (e.pointerId === joyPointerId) {
      e.stopPropagation();
      resetJoystick();
    }
  });

  joyWrap.addEventListener("pointercancel", (e) => {
    if (e.pointerId === joyPointerId) resetJoystick();
  });

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space" || ["KeyW", "KeyJ", "KeyZ", "ArrowUp"].includes(e.code)) {
      if (e.code === "Space") e.preventDefault();
      jump();
    }
  });

  canvas.addEventListener("pointerdown", (e) => {
    if (e.target === canvas) {
      jump();
    }
  });

  function toast(t) { toastEl.textContent = t; toastEl.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove("on"), 2400); }
  function award(k, t) { if (!st.ach[k]) { st.ach[k] = 1; toast("🏆 " + t); beep(523, 1046, 0.3); } }
  function say(text, ms = 220, who = "hero") { bubble = { text, t: ms, who }; }
  function refresh() {
    hud.textContent = `🪙×${String(st.coins).padStart(2, "0")}  👾×${st.goombas}  ⭐${String(st.score).padStart(6, "0")}`;
  }

  function init() {
    coins = [];
    [500, 900, 1550, 2000, 2500, 3200, 3600, 4300, 4700].forEach((gx) => {
      for (let i = 0; i < 5; i++) coins.push({ x: gx + i * 45, h: 70 + 80 * Math.sin((Math.PI * i) / 4), got: false, ph: i });
    });
    blocks = [800, 1650, 2400, 3300, 3800, 4600].map((x) => ({ x, type: "c", used: false, bump: 0 }));
    mobs = [1120, 1950, 3450, 4850].map((x, i) => ({ x, cd: 0, sq: 0, gone: false, ph: i }));
    pops = []; bubble = null; jy = 0; jv = 0;
    Object.assign(st, {
      coins: 0, goombas: 0, blocks: 0, bumps: 0, score: 0,
      backFrames: 0,
      alertShown: false, alertTimer: 0,
      baitArmX: null, baitArrowActive: false, baitTriggered: false, baitTimer: 0,
      lastX: 0, lastCount: 0, said: 0, done: false, ach: {}
    });
    refresh();
  }
  init();

  function jump() {
    if (paused || finished || jy > 0) return;
    jy = 0.01;
    jv = 13.8;
    beep(300, 700, 0.18);
  }

  const CHATTER = ["Itsa me, именинница! 🎉", "Мама мия, крипы!", "Прыгай НА них, а не В них", "Сундук близко, не тормози!"];
  const STAGE_SAY = ["", "Закат… быстрее! 🌇", "Ночной замок впереди 🏰", "Сундук уже виден! 💰"];

  function squash(m) {
    m.sq = 25; st.goombas++; st.score += 100;
    spawnExplosion(sx(m.x), gY() - 20, 12); beep(200, 80, 0.12);
    award("g1", "Топ-топ! 👣");
    if (st.goombas >= 3) award("g7", "Грибной геноцид");
    refresh();
  }

  function update() {
    if (worldX < st.lastX - 1000) init();
    st.lastX = Math.max(st.lastX, worldX);
    if (paused) return;
    if (bubble && --bubble.t <= 0) bubble = null;
    if (st.alertTimer > 0) st.alertTimer--;
    if (st.baitTimer > 0) st.baitTimer--;

    if (jy > 0 || jv > 0) {
      jy += jv;
      jv -= 0.68;
      if (jy >= CFG.maxJumpHeight) {
        jy = CFG.maxJumpHeight;
        if (jv > 0) jv = 0;
      }
      if (jy <= 0) { jy = 0; jv = 0; }
    }

    // 1. Всплывает оповещение на пути ко 2-й карточке
    if (!finished && collectedCount === 1 && !st.alertShown && worldX >= CFG.baitTriggerX) {
      st.alertShown = true;
      st.alertTimer = 150;
      st.baitArmX = worldX;
      toast("незабранный важный обьект позади!");
    }

    // 2. Когда прошла побольше шагов назад после оповещения — появляется стрелка вести дальше назад
    if (!finished && st.baitArmX !== null && !st.baitTriggered && (st.baitArmX - worldX) >= CFG.baitBackDistance) {
      st.baitArrowActive = true;
    }

    // 3. Когда стрелка уже появилась и она ведёт дальше назад — всплывает только фото, которое затем исчезает
    if (!finished && st.baitArrowActive && !st.baitTriggered && moveDir < 0) {
      st.baitArrowActive = false;
      st.baitTriggered = true;
      st.baitTimer = CFG.baitDurationFrames;
      beep(660, 240, 0.22, "sawtooth");
    }

    if (moveDir < 0 && !finished) {
      st.backFrames++;
      if (st.backFrames === 130 && !st.baitTriggered) {
        say("ало ты маршрут перепутала", 220, "hero");
      }
    } else {
      st.backFrames = 0;
    }

    if (collectedCount !== st.lastCount) {
      st.lastCount = collectedCount;
      if (STAGE_SAY[collectedCount]) say(STAGE_SAY[collectedCount], 200, "hero");
    }
    if (isMoving || dashTimer > 0) st.said++;
    if (st.said > 480 && !bubble && !finished) { st.said = 0; say(pick(CHATTER), 180, "hero"); }

    const hl = worldX - 14, hr = worldX + 75, g = gY();

    for (const c of coins) {
      if (!c.got && Math.abs(c.x - worldX) < 30 && c.h > jy - 8 && c.h < jy + 120) {
        c.got = true; st.coins++; st.score += 50; refresh(); beep(988, 1319, 0.15);
        if (st.coins === 15) award("k15", "Охотник за монетами 🪙");
        if (st.coins === 40) award("k40", "Золотая лихорадка 💰");
      }
    }
    for (const b of blocks) {
      if (b.bump > 0) b.bump--;
      if (!b.used && jv > 0 && jy + 114 >= 150 && Math.abs(b.x - worldX) < 40) {
        b.used = true; b.bump = 8; jv = -2; jy = 36; st.blocks++;
        pops.push({ x: b.x, t: 30, e: "coin" });
        st.coins++; st.score += 200; beep(988, 1319, 0.15);
        refresh();
      }
    }
    for (const m of mobs) {
      if (m.gone) continue;
      if (m.sq > 0) { if (--m.sq === 0) m.gone = true; continue; }
      if (m.cd > 0) m.cd--;
      if (sx(m.x) < W + 60 && sx(m.x) > -200) m.x -= 1.1;

      const over = m.x + 14 > hl && m.x - 14 < hr;
      if (!over) continue;

      if (jy > 32 && jv > 0) continue;

      if (dashTimer > 0) squash(m);
      else if (jv < 0 && jy > 18 && jy <= 85) { squash(m); jv = 9; }
      else if (jy <= 32 && m.cd === 0) {
        m.cd = 45;
        st.bumps++;
        m.x = Math.max(m.x, hr + 420);
        jv = Math.max(jv, 6.5);
        shakeTime = 8;
        beep(150, 60, 0.2, "sawtooth");

        if (st.bumps === 1) {
          say("я конечно хоть и животное , но даже я вижу что ты дура должна нажимать на кнопку прыжка обож", 280, "dog");
        } else if (st.bumps === 2) {
          say("аа я вообще дура мирса же не просто так добавил кнопку прыжка может мне уже начать её использовать", 280, "hero");
        } else {
          say(pick(["Опять в него?! Кнопка прыжка там 👉", "Прыгай НА них, а не В них", "Мама мия, кнопка прыжка же есть!"]), 200, "hero");
        }
      }
    }
    for (let i = pops.length - 1; i >= 0; i--) if (--pops[i].t <= 0) pops.splice(i, 1);
  }

  // Всплывающее оповещение на пути ко 2-й карточке
  function drawBaitPopupBanner() {
    if (st.alertTimer <= 0) return;
    const text = "незабранный важный обьект позади!";
    ctx.save();
    ctx.globalAlpha = Math.min(1, st.alertTimer / 20);
    ctx.font = "800 12.5px monospace";
    const bw = Math.min(W - 24, ctx.measureText(text).width + 28);
    const bh = 32;
    const bx = (W - bw) / 2;
    const by = 104;

    ctx.fillStyle = "rgba(185, 28, 28, 0.95)";
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.fillText(text, W / 2, by + 20);
    ctx.restore();
  }

  // Стрелка вести дальше назад после прохода большего числа шагов
  function drawBaitArrow(g, t) {
    if (!st.baitArrowActive || st.baitTriggered) return;
    const pulse = Math.sin(t * 0.014) * 6;
    const ax = heroX() + 24 + pulse;
    const ay = g - 152;

    ctx.save();
    ctx.fillStyle = "#fbbf24";
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 2.5;
    ctx.font = "800 22px monospace";
    ctx.textAlign = "center";
    ctx.strokeText("←", ax, ay);
    ctx.fillText("←", ax, ay);

    ctx.font = "800 11px monospace";
    const hint = "ВЕДИ НАЗАД";
    const hw = ctx.measureText(hint).width + 14;
    ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
    ctx.beginPath();
    ctx.roundRect(ax - hw / 2, ay - 36, hw, 18, 6);
    ctx.fill();
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#fde68a";
    ctx.fillText(hint, ax, ay - 23);
    ctx.restore();
  }

  // Только само фото без текста
  function drawBaitPopup() {
    if (st.baitTimer <= 0) return;
    const pw = 176, ph = 112;
    const px = Math.min(W - pw - 14, heroX() + 18);
    const py = Math.max(115, gY() - 250);

    ctx.save();
    ctx.globalAlpha = Math.min(1, st.baitTimer / 20);
    ctx.fillStyle = "#0f172a";
    ctx.strokeStyle = "#f43f5e";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 10);
    ctx.fill();
    ctx.stroke();

    if (baitImgLoaded) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(px + 4, py + 4, pw - 8, ph - 8, 7);
      ctx.clip();
      ctx.drawImage(baitImg, px + 4, py + 4, pw - 8, ph - 8);
      ctx.restore();
    } else if (imgLoaded) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(px + 4, py + 4, pw - 8, ph - 8, 7);
      ctx.clip();
      ctx.drawImage(girlImg, px + 4, py + 4, pw - 8, ph - 8);
      ctx.restore();
    }

    ctx.restore();
  }

  function goomba(x, g, m, t) {
    ctx.save(); ctx.translate(x, g);
    if (m.sq) {
      ctx.fillStyle = "#a0522d"; ctx.fillRect(-18, -9, 36, 9);
      ctx.fillStyle = "#000"; ctx.fillRect(-12, -5, 6, 2); ctx.fillRect(6, -5, 6, 2);
    } else {
      const s = Math.floor(t / 150) % 2;
      ctx.fillStyle = "#000"; ctx.fillRect(-18 + s * 3, -6, 14, 6); ctx.fillRect(4 - s * 3, -6, 14, 6);
      ctx.fillStyle = "#a0522d"; ctx.beginPath(); ctx.arc(0, -18, 18, Math.PI, 0); ctx.fill(); ctx.fillRect(-18, -18, 36, 8);
      ctx.fillStyle = "#f8d8a8"; ctx.fillRect(-8, -10, 16, 6);
      ctx.fillStyle = "#fff"; ctx.fillRect(-13, -26, 9, 10); ctx.fillRect(4, -26, 9, 10);
      ctx.fillStyle = "#000"; ctx.fillRect(-8, -22, 4, 6); ctx.fillRect(4, -22, 4, 6);
      ctx.strokeStyle = "#000"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-15, -31); ctx.lineTo(-3, -25); ctx.moveTo(15, -31); ctx.lineTo(3, -25); ctx.stroke();
    }
    ctx.restore();
  }

  function coinSprite(x, y, t, ph) {
    ctx.save();
    ctx.fillStyle = "#fbbf24"; ctx.strokeStyle = "#92400e"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x, y, Math.abs(Math.cos(t * 0.008 + ph)) * 8 + 2, 11, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function drawWorld(g, t) {
    for (const c of coins) {
      if (c.got) continue;
      const x = sx(c.x);
      if (x > -20 && x < W + 20) coinSprite(x, g - c.h, t, c.ph);
    }
    for (const b of blocks) {
      const x = sx(b.x);
      if (x < -30 || x > W + 30) continue;
      const y = g - 186 - (b.bump > 0 ? 6 : 0);
      ctx.save();
      ctx.fillStyle = b.used ? "#8b5a2b" : "#fc9838"; ctx.fillRect(x - 18, y, 36, 36);
      ctx.strokeStyle = "#000"; ctx.lineWidth = 3; ctx.strokeRect(x - 18, y, 36, 36);
      if (!b.used) { ctx.fillStyle = "#7c3a00"; ctx.font = "bold 24px monospace"; ctx.textAlign = "center"; ctx.fillText("?", x, y + 27); }
      ctx.restore();
    }
    for (const p of pops) {
      const x = sx(p.x), y = g - 195 - (30 - p.t) * 2.5;
      ctx.save(); ctx.globalAlpha = p.t / 30; ctx.textAlign = "center"; ctx.font = "24px serif";
      if (p.e === "coin") coinSprite(x, y, t, 0); else ctx.fillText(p.e, x, y);
      ctx.restore();
    }
    for (const m of mobs) {
      if (m.gone) continue;
      const x = sx(m.x);
      if (x > -40 && x < W + 40) goomba(x, g, m, t);
    }
  }

  function scene(g) {
    const photo = CFG.keepPhotoStage1 && collectedCount === 0 && stage1BgLoaded;
    const stage = Math.min(collectedCount, 2);
    if (!photo) {
      ctx.fillStyle = ["#5c94fc", "#fc9838", "#1a1030"][stage]; ctx.fillRect(0, 0, W, g);
      ctx.fillStyle = "#fffd";
      for (let i = 0; i < 6; i++) {
        const x = mod(i * 300 - worldX * 0.15, W + 300) - 150, y = 50 + (i % 3) * 45;
        ctx.beginPath(); ctx.arc(x, y, 20, 0, 7); ctx.arc(x + 24, y - 10, 26, 0, 7); ctx.arc(x + 52, y, 20, 0, 7); ctx.fill();
      }
      for (let i = 0; i < 5; i++) {
        const x = mod(i * 420 - worldX * 0.3, W + 420) - 200, r = 80 + (i % 2) * 40;
        ctx.fillStyle = ["#00a800", "#a8a800", "#006800"][stage];
        ctx.beginPath(); ctx.arc(x, g, r, Math.PI, 0); ctx.fill();
        ctx.fillStyle = "#000"; ctx.fillRect(x - 14, g - r * 0.6, 5, 14); ctx.fillRect(x + 9, g - r * 0.6, 5, 14);
      }
    }
    const cx = sx(CHEST_X + 320);
    if (cx > -120 && cx < W + 120) {
      ctx.fillStyle = "#9c6b3f"; ctx.fillRect(cx - 60, g - 110, 120, 110);
      for (let i = 0; i < 4; i++) ctx.fillRect(cx - 60 + i * 34, g - 130, 20, 20);
      ctx.fillStyle = "#000"; ctx.beginPath(); ctx.arc(cx, g - 40, 22, Math.PI, 0); ctx.fillRect(cx - 22, g - 40, 44, 40); ctx.fill();
      ctx.fillStyle = "#fbbf24"; ctx.fillRect(cx - 2, g - 175, 4, 45); ctx.fillStyle = "#e52521"; ctx.fillRect(cx + 2, g - 175, 24, 14);
    }
    for (let i = 0; i < 6; i++) {
      const x = mod(i * 330 - worldX, W + 330) - 100;
      ctx.fillStyle = "#00a800";
      ctx.beginPath(); ctx.arc(x, g, 18, Math.PI, 0); ctx.arc(x + 26, g, 24, Math.PI, 0); ctx.arc(x + 52, g, 18, Math.PI, 0); ctx.fill();
    }
    ctx.fillStyle = "#c84c0c"; ctx.fillRect(0, g, W, H - g);
    ctx.fillStyle = "#fc9838"; ctx.fillRect(0, g, W, 4);
    ctx.strokeStyle = "#000"; ctx.lineWidth = 2; ctx.beginPath();
    for (let r = 0; r * 32 < H - g + 32; r++) {
      const y = g + r * 32;
      ctx.moveTo(0, y); ctx.lineTo(W, y);
      for (let x = mod(-worldX, 64) - 64 + (r % 2) * 32; x < W + 64; x += 64) { ctx.moveTo(x, y); ctx.lineTo(x, y + 32); }
    }
    ctx.stroke();
  }

  function drawBubble(g) {
    if (!bubble) return;
    ctx.save();
    ctx.font = "bold 12.5px monospace";
    const maxW = Math.min(340, W - 24);
    const words = bubble.text.split(" ");
    const lines = [];
    let cur = "";
    for (const w of words) {
      const test = cur ? cur + " " + w : w;
      if (ctx.measureText(test).width + 20 > maxW && cur) {
        lines.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);

    const lineH = 17;
    const w = Math.min(maxW, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 22);
    const h = lines.length * lineH + 10;
    const x = bubble.who === "dog" ? heroX() + 125 : heroX();
    const baseY = bubble.who === "dog" ? g - 92 : g - 135;
    const bx = Math.max(w / 2 + 8, Math.min(W - w / 2 - 8, x));
    const by = Math.max(h + 24, baseY);

    ctx.globalAlpha = Math.min(1, bubble.t / 20);
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "#000"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.rect(bx - w / 2, by - h, w, h); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 6, by); ctx.lineTo(x, by + 9); ctx.lineTo(x + 6, by); ctx.fill();
    ctx.fillStyle = "#000"; ctx.textAlign = "center";
    lines.forEach((line, idx) => {
      ctx.fillText(line, bx, by - h + 15 + idx * lineH);
    });
    ctx.restore();
  }

  function finale() {
    if (!finished) { st.done = false; return; }
    if (!st.done) {
      st.done = true; beep(523, 1568, 0.6);
      setTimeout(() => {
        document.getElementById("finalMessage").textContent +=
          `\n\n⭐ WORLD CLEAR ⭐\n🪙 монет: ${st.coins}\n👾 гумб растоптано: ${st.goombas}/4\n❓ блоков: ${st.blocks}/6\n🏁 счёт: ${st.score}`;
      }, 900);
    }
    if (Math.random() < 0.5) particles.push({ x: rnd(0, W), y: -10, vx: rnd(-1, 1), vy: rnd(1.5, 4), size: rnd(4, 9), color: pick(["#e52521", "#fbbf24", "#43b047", "#049cd8", "#fff"]), life: 1, decay: 0.004, rot: rnd(0, 3) });
    if (Math.random() < 0.02) spawnExplosion(rnd(0.15, 0.85) * W, rnd(0.15, 0.5) * H, 70);
  }

  const _bg = drawBackground, _ch = drawChest, _hd = drawHeroAndDog;
  drawBackground = function (g) { _bg(g); scene(g); };
  drawChest = function (g, t) { _ch(g, t); update(); drawWorld(g, t); };
  drawHeroAndDog = function (g, t) {
    if (jy > 0) {
      ctx.save(); ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.beginPath();
      ctx.ellipse(heroX() + 62, g + 4, 80 - jy * 0.3, 6, 0, 0, 7); ctx.fill(); ctx.restore();
    }
    _hd(g - jy, t); drawBaitArrow(g - jy, t); drawBubble(g - jy); drawBaitPopup(); drawBaitPopupBanner(); finale();
  };
})();