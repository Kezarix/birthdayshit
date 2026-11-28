// extras_mario.js — Марио-надстройка. Подключается ПОСЛЕ основного <script>:
// <script src="extras_mario.js"></script>
(() => {
  const CFG = {
    keepPhotoStage1: true,
    maxJumpHeight: 155,
    baitTriggerX: 2150,
    baitBackDistance: 145,
    baitImgSrc: "bait_prank.jpg",
    baitDurationFrames: 210
  };
  const st = {
    coins: 0, goombas: 0, blocks: 0, bumps: 0, score: 0,
    backFrames: 0,
    alertShown: false, alertTimer: 0,
    baitArmX: null, baitArrowActive: false, baitTriggered: false, baitTimer: 0,
    lastX: 0, lastCount: 0, said: 0, done: false, ach: {},
    jumpBuffer: 0
  };
  let coins = [], blocks = [], mobs = [], pops = [], bubble = null, toastT = 0, jy = 0, jv = 0;

  const baitImg = new Image();
  let baitImgLoaded = false;
  baitImg.onload = () => { baitImgLoaded = true; };
  baitImg.onerror = () => { baitImgLoaded = false; };
  baitImg.src = CFG.baitImgSrc;

  // Масштаб камеры: подстраивается под вертикальный и горизонтальный телефон
  function camScale() {
    const portrait = window.innerHeight > window.innerWidth;
    const isPhoneLandscape = !portrait && window.innerHeight <= 540;
    if (portrait && window.innerWidth < 820) return Math.max(0.62, Math.min(0.85, window.innerWidth / 500));
    if (isPhoneLandscape) return Math.max(0.58, Math.min(0.74, window.innerHeight / 520));
    if (window.innerWidth < 820) return 0.78;
    return 1;
  }

  const vW = () => W / camScale();
  const vH = () => H / camScale();
  const heroX = () => Math.min(165, vW() * 0.2);
  const gY = () => Math.round(vH() * 0.78);
  const sx = (x) => x - worldX + heroX();
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const mod = (a, n) => ((a % n) + n) % n;

  function beep(f1, f2, d = 0.12, type = "square") {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!sharedAudioCtx) sharedAudioCtx = new AC(); // общий контекст с основным скриптом
      const ac = sharedAudioCtx;
      if (ac.state === "suspended") ac.resume().catch(() => {});
      const o = ac.createOscillator(), g = ac.createGain(), n = ac.currentTime;
      o.type = type; o.frequency.setValueAtTime(f1, n); o.frequency.exponentialRampToValueAtTime(f2, n + d);
      g.gain.setValueAtTime(0.04, n); g.gain.exponentialRampToValueAtTime(0.001, n + d);
      o.connect(g).connect(ac.destination); o.start(); o.stop(n + d);
    } catch (e) {}
  }

  const css = document.createElement("style");
  css.textContent = `
    .xhud{position:fixed;top:calc(54px + env(safe-area-inset-top,0px));left:calc(12px + env(safe-area-inset-left,0px));z-index:10;background:rgba(0,0,0,.78);border:1.5px solid rgba(255,255,255,.82);
      padding:4px 9px;border-radius:8px;font:800 12px monospace;color:#fff;pointer-events:none;letter-spacing:.03em}
    .xtoast{position:fixed;top:calc(54px + env(safe-area-inset-top,0px));left:50%;transform:translate(-50%,-16px);opacity:0;transition:.25s;z-index:40;
      background:#dc2626;color:#fff;padding:7px 14px;border:2px solid #fff;border-radius:8px;font:800 12.5px monospace;
      pointer-events:none;max-width:94vw;white-space:normal;text-align:center}
    .xtoast.on{opacity:1;transform:translate(-50%,0)}

    /* Джойстик слева — увеличенный, с расширенной зоной нажатия */
    .xjoy-wrap{position:relative;width:116px;height:116px;border-radius:50%;background:rgba(18,24,48,.88);
      border:2px solid rgba(255,255,255,.34);display:flex;align-items:center;justify-content:center;pointer-events:auto;
      touch-action:none;box-shadow:0 8px 20px rgba(0,0,0,.42)}
    .xjoy-wrap::before{content:"";position:absolute;inset:-20px;border-radius:50%}
    .xjoy-knob{width:54px;height:54px;border-radius:50%;background:linear-gradient(145deg,#fbbf24,#f59e0b);
      border:2.5px solid #fff;transform:translate(0px,0px);pointer-events:none;will-change:transform;
      box-shadow:0 3px 10px rgba(0,0,0,.35)}
    .xjoy-labels{position:absolute;inset:0;display:flex;align-items:center;justify-content:space-between;padding:0 12px;
      font:800 14px monospace;color:rgba(255,255,255,.6);pointer-events:none}

    /* Правая группа: Прыжок + Рывок */
    .xright{display:flex;align-items:flex-end;gap:12px;pointer-events:none}
    .ctrl-btn.xjump{width:78px;height:78px;padding:0;border-radius:50%;font-size:13px;flex-direction:column;line-height:1.1;
      background:rgba(34,197,94,.3);border-color:rgba(134,239,172,.85);color:#bbf7d0}
    .ctrl-btn.xjump:active,.ctrl-btn.xjump.active{background:rgba(34,197,94,.65);border-color:#bbf7d0}
    .ctrl-btn.dash{height:60px;min-width:96px}

    #finalOverlay{background:rgba(6,9,20,.45)!important}

    @media (orientation: landscape) and (max-height: 540px) {
      .hud{top:8px;left:10px;right:10px}
      .hud-box{padding:5px 10px;font-size:12px;border-radius:10px}
      .xhud{top:44px;left:10px;padding:3px 9px;font-size:11.5px}
      .touch-controls{bottom:10px;left:14px;right:14px}
      .ctrl-btn{height:50px;padding:0 16px;font-size:13.5px;border-radius:14px}
      .ctrl-btn.dash{height:52px;min-width:90px}
      .ctrl-btn.xjump{width:66px;height:66px;padding:0}
      .xjoy-wrap{width:98px;height:98px}
      .xjoy-knob{width:46px;height:46px}
      .card-modal,.final-card{max-height:94dvh;padding:12px 14px}
      .video-player{min-height:130px;max-height:165px}
      .final-video-player{max-height:155px}
    }`;
  document.head.append(css);

  const hud = Object.assign(document.createElement("div"), { className: "xhud" });
  const toastEl = Object.assign(document.createElement("div"), { className: "xtoast" });
  document.body.append(hud, toastEl);

  // ---------- Управление ----------
  const touchControls = document.getElementById("touchControls");
  if (runBtn) runBtn.style.display = "none";

  const joyWrap = document.createElement("div");
  joyWrap.className = "xjoy-wrap";
  joyWrap.innerHTML = `<div class="xjoy-labels"><span>◀</span><span>▶</span></div><div class="xjoy-knob" id="joyKnob"></div>`;
  touchControls.prepend(joyWrap);
  const joyKnob = document.getElementById("joyKnob");

  const rightGroup = document.createElement("div");
  rightGroup.className = "xright";
  const jumpBtn = document.createElement("button");
  jumpBtn.type = "button";
  jumpBtn.className = "ctrl-btn xjump";
  jumpBtn.innerHTML = "⤒<span>Прыжок</span>";
  rightGroup.append(jumpBtn, dashBtn);
  touchControls.append(rightGroup);

  let joyPointerId = null;
  window._joyActive = false;

  function updateJoystick(clientX) {
    const rect = joyWrap.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const maxR = Math.max(10, (rect.width - joyKnob.offsetWidth) / 2);
    const dx = Math.max(-maxR, Math.min(maxR, clientX - centerX));
    joyKnob.style.transform = `translate(${dx}px, 0px)`;
    if (Math.abs(dx) < maxR * 0.22) setMoveDirection(0);
    else setMoveDirection(dx > 0 ? 1 : -1);
  }

  function resetJoystick() {
    joyPointerId = null;
    window._joyActive = false;
    joyKnob.style.transform = "translate(0px, 0px)";
    setMoveDirection(0);
  }

  joyWrap.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    joyPointerId = e.pointerId;
    window._joyActive = true;
    try { joyWrap.setPointerCapture(e.pointerId); } catch (_) {}
    updateJoystick(e.clientX);
  });
  joyWrap.addEventListener("pointermove", (e) => {
    if (e.pointerId !== joyPointerId) return;
    e.stopPropagation();
    updateJoystick(e.clientX);
  });
  joyWrap.addEventListener("pointerup", (e) => {
    if (e.pointerId === joyPointerId) { e.stopPropagation(); resetJoystick(); }
  });
  joyWrap.addEventListener("pointercancel", (e) => {
    if (e.pointerId === joyPointerId) resetJoystick();
  });
  joyWrap.addEventListener("lostpointercapture", (e) => {
    if (e.pointerId === joyPointerId) resetJoystick();
  });

  // Прыжок: кнопка, клавиши, тап по экрану
  jumpBtn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    jumpBtn.classList.add("active");
    requestJump();
  });
  const jumpRelease = () => jumpBtn.classList.remove("active");
  jumpBtn.addEventListener("pointerup", jumpRelease);
  jumpBtn.addEventListener("pointercancel", jumpRelease);
  jumpBtn.addEventListener("pointerleave", jumpRelease);

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space" || ["KeyW", "KeyJ", "KeyZ", "ArrowUp"].includes(e.code)) {
      if (e.code === "Space") e.preventDefault();
      requestJump();
    }
  });

  document.addEventListener("pointerdown", (e) => {
    if (paused || finished) return;
    if (e.target.closest(".ctrl-btn, .xjoy-wrap, .overlay, .card-modal, .final-card, button")) return;
    requestJump();
  });

  function requestJump() {
    st.jumpBuffer = 8;
    tryJump();
  }

  function tryJump() {
    if (paused || finished || jy > 0 || st.jumpBuffer <= 0) return;
    st.jumpBuffer = 0;
    jy = 0.01;
    jv = 12.6;
    beep(300, 700, 0.14);
  }

  function toast(t) { toastEl.textContent = t; toastEl.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove("on"), 2200); }
  function award(k, t) { if (!st.ach[k]) { st.ach[k] = 1; toast("🏆 " + t); beep(523, 1046, 0.25); } }
  function say(text, ms = 200, who = "hero") { bubble = { text, t: ms, who }; }
  let lastHud = "";
  function refresh() {
    const s = `🪙×${String(st.coins).padStart(2, "0")}  👾×${st.goombas}  ⭐${String(st.score).padStart(6, "0")}`;
    if (s !== lastHud) { lastHud = s; hud.textContent = s; }
  }

  function init() {
    coins = [];
    [500, 900, 1550, 2000, 2500, 3200, 3600, 4300, 4700].forEach((gx) => {
      for (let i = 0; i < 5; i++) coins.push({ x: gx + i * 45, h: 55 + 65 * Math.sin((Math.PI * i) / 4), got: false, ph: i });
    });
    blocks = [800, 1650, 2400, 3300, 3800, 4600].map((x) => ({ x, type: "c", used: false, bump: 0 }));
    mobs = [1120, 1950, 3450, 4850].map((x, i) => ({ x, cd: 0, sq: 0, gone: false, ph: i }));
    pops = []; bubble = null; jy = 0; jv = 0;
    Object.assign(st, {
      coins: 0, goombas: 0, blocks: 0, bumps: 0, score: 0,
      backFrames: 0,
      alertShown: false, alertTimer: 0,
      baitArmX: null, baitArrowActive: false, baitTriggered: false, baitTimer: 0,
      lastX: 0, lastCount: 0, said: 0, done: false, ach: {},
      jumpBuffer: 0
    });
    refresh();
  }
  init();

  const CHATTER = [" ура я далбаебка! 🎉", "Прыгай НА них, а не В них", "не обосрись сундук близко"];
  const STAGE_SAY = ["", "беги быстрее уже пж 🌇", " конец близок 🏰", "Сундук уже виден обоже! 💰"];

  function squash(m) {
    m.sq = 22; st.goombas++; st.score += 100;
    spawnExplosion(sx(m.x), gY() - 20, 8); beep(200, 80, 0.1);
    award(" La Dolboïobka ");
    if (st.goombas >= 3) award("g7", "поедатель мухомор");
    refresh();
  }

  function update() {
    if (worldX < st.lastX - 1000) init();
    st.lastX = Math.max(st.lastX, worldX);
    if (paused) return;
    if (st.jumpBuffer > 0) st.jumpBuffer--;
    if (bubble && --bubble.t <= 0) bubble = null;
    if (st.alertTimer > 0) st.alertTimer--;
    if (st.baitTimer > 0) st.baitTimer--;

    if (jy > 0 || jv > 0) {
      jy += jv;
      jv -= 0.64;
      if (jy >= CFG.maxJumpHeight) {
        jy = CFG.maxJumpHeight;
        if (jv > 0) jv = 0;
      }
      if (jy <= 0) {
        jy = 0;
        jv = 0;
        tryJump();
      }
    } else if (st.jumpBuffer > 0) {
      tryJump();
    }

    if (!finished && collectedCount === 1 && !st.alertShown && worldX >= CFG.baitTriggerX) {
      st.alertShown = true;
      st.alertTimer = 140;
      st.baitArmX = worldX;
      toast("незабранный важный обьект позади!!!");
    }

    if (!finished && st.baitArmX !== null && !st.baitTriggered && (st.baitArmX - worldX) >= CFG.baitBackDistance) {
      st.baitArrowActive = true;
    }

    if (!finished && st.baitArrowActive && !st.baitTriggered && moveDir < 0) {
      st.baitArrowActive = false;
      st.baitTriggered = true;
      st.baitTimer = CFG.baitDurationFrames;
      beep(660, 240, 0.2, "sawtooth");
    }

    if (moveDir < 0 && !finished) {
      st.backFrames++;
      if (st.backFrames === 130 && !st.baitTriggered) {
        say("ало ты маршрут перепутала", 200, "hero");
      }
    } else {
      st.backFrames = 0;
    }

    if (collectedCount !== st.lastCount) {
      st.lastCount = collectedCount;
      if (STAGE_SAY[collectedCount]) say(STAGE_SAY[collectedCount], 180, "hero");
    }
    if (isMoving || dashTimer > 0) st.said++;
    if (st.said > 650 && !bubble && !finished) { st.said = 0; say(pick(CHATTER), 170, "hero"); }

    const hl = worldX - 14, hr = worldX + 75;

    for (const c of coins) {
      if (!c.got && Math.abs(c.x - worldX) < 34 && c.h > jy - 8 && c.h < jy + 120) {
        c.got = true; st.coins++; st.score += 50; refresh(); beep(988, 1319, 0.14);
        if (st.coins === 15) award("k15", "Охотник за бедством 🪙");
        if (st.coins === 40) award("k40", "Золотая лихорадка ( цыганка ) 💰");
      }
    }
    for (const b of blocks) {
      if (b.bump > 0) b.bump--;
      if (!b.used && jv > 0 && jy + 105 >= 135 && Math.abs(b.x - worldX) < 42) {
        b.used = true; b.bump = 6; jv = -2; jy = 32; st.blocks++;
        pops.push({ x: b.x, t: 28, e: "coin" });
        st.coins++; st.score += 200; beep(988, 1319, 0.14);
        refresh();
      }
    }
    for (const m of mobs) {
      if (m.gone) continue;
      if (m.sq > 0) { if (--m.sq === 0) m.gone = true; continue; }
      if (m.cd > 0) m.cd--;
      if (sx(m.x) < vW() + 60 && sx(m.x) > -200) m.x -= 0.7;

      const over = m.x + 15 > hl && m.x - 15 < hr;
      if (!over) continue;

      if (jy > 28 && jv > 0) continue;

      if (dashTimer > 0) squash(m);
      else if (jv < 0 && jy > 14 && jy <= 90) { squash(m); jv = 8.5; }
      else if (jy <= 28 && m.cd === 0) {
        m.cd = 45;
        st.bumps++;
        m.x = Math.max(m.x, hr + 440);
        jv = Math.max(jv, 6);
        beep(150, 60, 0.16, "sawtooth");

        if (st.bumps === 1) {
          say("я конечно хоть и животное , но даже я вижу что ты дура должна нажимать на кнопку прыжка обож", 240, "dog");
        } else if (st.bumps === 2) {
          say("аа я вообще дура мирса же не просто так добавил кнопку прыжка может мне уже начать её использовать", 240, "hero");
        } else {
          say(pick(["прыгай уже! кнопка прыжка справа", "Прыгай НА них, а не В них", "вайбляя, кнопка прыжка же есть!"]), 190, "hero");
        }
      }
    }
    for (let i = pops.length - 1; i >= 0; i--) if (--pops[i].t <= 0) pops.splice(i, 1);
  }

  function drawBaitPopupBanner() {
    if (st.alertTimer <= 0) return;
    const text = "незабранный важный обьект позади!";
    ctx.save();
    ctx.globalAlpha = Math.min(1, st.alertTimer / 20);
    ctx.font = "800 13px monospace";
    const bw = Math.min(vW() - 24, ctx.measureText(text).width + 24);
    const bh = 28;
    const bx = (vW() - bw) / 2;
    const by = 82;

    ctx.fillStyle = "rgba(185, 28, 28, 0.94)";
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.fillText(text, vW() / 2, by + 18);
    ctx.restore();
  }

  function drawBaitArrow(g, t) {
    if (!st.baitArrowActive || st.baitTriggered) return;
    const pulse = Math.sin(t * 0.012) * 5;
    const ax = heroX() + 22 + pulse;
    const ay = Math.max(96, g - 135);

    ctx.save();
    ctx.fillStyle = "#fbbf24";
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 2;
    ctx.font = "800 20px monospace";
    ctx.textAlign = "center";
    ctx.strokeText("←", ax, ay);
    ctx.fillText("←", ax, ay);

    ctx.font = "800 11px monospace";
    const hint = "ВЕДИ НАЗАД";
    const hw = ctx.measureText(hint).width + 12;
    ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
    ctx.beginPath();
    ctx.roundRect(ax - hw / 2, ay - 32, hw, 17, 6);
    ctx.fill();
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#fde68a";
    ctx.fillText(hint, ax, ay - 20);
    ctx.restore();
  }

  function drawBaitPopup() {
    if (st.baitTimer <= 0) return;
    const pw = 152, ph = 96;
    const px = Math.min(vW() - pw - 14, heroX() + 16);
    const py = Math.max(86, gY() - 210);

    ctx.save();
    ctx.globalAlpha = Math.min(1, st.baitTimer / 20);
    ctx.fillStyle = "#0f172a";
    ctx.strokeStyle = "#f43f5e";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 10);
    ctx.fill();
    ctx.stroke();

    const srcImg = baitImgLoaded ? baitImg : (imgLoaded ? girlImg : null);
    if (srcImg) {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.beginPath();
      ctx.roundRect(px + 3, py + 3, pw - 6, ph - 6, 7);
      ctx.clip();
      ctx.drawImage(srcImg, px + 3, py + 3, pw - 6, ph - 6);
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
      if (x > -20 && x < vW() + 20) coinSprite(x, g - c.h, t, c.ph);
    }
    for (const b of blocks) {
      const x = sx(b.x);
      if (x < -30 || x > vW() + 30) continue;
      const y = g - 156 - (b.bump > 0 ? 5 : 0);
      ctx.save();
      ctx.fillStyle = b.used ? "#8b5a2b" : "#fc9838"; ctx.fillRect(x - 17, y, 34, 34);
      ctx.strokeStyle = "#000"; ctx.lineWidth = 2.5; ctx.strokeRect(x - 17, y, 34, 34);
      if (!b.used) { ctx.fillStyle = "#7c3a00"; ctx.font = "bold 22px monospace"; ctx.textAlign = "center"; ctx.fillText("?", x, y + 25); }
      ctx.restore();
    }
    for (const p of pops) {
      const x = sx(p.x), y = g - 165 - (28 - p.t) * 2.2;
      ctx.save(); ctx.globalAlpha = p.t / 28; ctx.textAlign = "center"; ctx.font = "22px serif";
      if (p.e === "coin") coinSprite(x, y, t, 0); else ctx.fillText(p.e, x, y);
      ctx.restore();
    }
    for (const m of mobs) {
      if (m.gone) continue;
      const x = sx(m.x);
      if (x > -40 && x < vW() + 40) goomba(x, g, m, t);
    }
  }

  const photoMode = () => CFG.keepPhotoStage1 && collectedCount === 0 && stage1BgLoaded;

  function scene(g) {
    const photo = photoMode();
    const stage = Math.min(collectedCount, 2);
    if (!photo) {
      ctx.fillStyle = ["#5c94fc", "#fc9838", "#1a1030"][stage]; ctx.fillRect(0, 0, vW(), g);
      ctx.fillStyle = "#fffd";
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const x = mod(i * 300 - worldX * 0.15, vW() + 300) - 150, y = 42 + (i % 3) * 35;
        ctx.moveTo(x + 18, y); ctx.arc(x, y, 18, 0, 7);
        ctx.moveTo(x + 46, y - 8); ctx.arc(x + 22, y - 8, 24, 0, 7);
        ctx.moveTo(x + 66, y); ctx.arc(x + 48, y, 18, 0, 7);
      }
      ctx.fill();
      for (let i = 0; i < 5; i++) {
        const x = mod(i * 420 - worldX * 0.3, vW() + 420) - 200, r = 65 + (i % 2) * 30;
        ctx.fillStyle = ["#00a800", "#a8a800", "#006800"][stage];
        ctx.beginPath(); ctx.arc(x, g, r, Math.PI, 0); ctx.fill();
        ctx.fillStyle = "#000"; ctx.fillRect(x - 12, g - r * 0.55, 4, 12); ctx.fillRect(x + 8, g - r * 0.55, 4, 12);
      }
    }
    const cx = sx(CHEST_X + 320);
    if (cx > -120 && cx < vW() + 120) {
      ctx.fillStyle = "#9c6b3f"; ctx.fillRect(cx - 56, g - 96, 112, 96);
      for (let i = 0; i < 4; i++) ctx.fillRect(cx - 56 + i * 32, g - 114, 18, 18);
      ctx.fillStyle = "#000"; ctx.beginPath(); ctx.arc(cx, g - 36, 20, Math.PI, 0); ctx.fillRect(cx - 20, g - 36, 40, 36); ctx.fill();
      ctx.fillStyle = "#fbbf24"; ctx.fillRect(cx - 2, g - 155, 4, 40); ctx.fillStyle = "#e52521"; ctx.fillRect(cx + 2, g - 155, 22, 12);
    }
    ctx.fillStyle = "#00a800";
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const x = mod(i * 330 - worldX, vW() + 330) - 100;
      ctx.moveTo(x + 16, g); ctx.arc(x, g, 16, 0, Math.PI, true);
      ctx.moveTo(x + 46, g); ctx.arc(x + 24, g, 22, 0, Math.PI, true);
      ctx.moveTo(x + 64, g); ctx.arc(x + 48, g, 16, 0, Math.PI, true);
    }
    ctx.fill();
    ctx.fillStyle = "#c84c0c"; ctx.fillRect(0, g, vW(), vH() - g);
    ctx.fillStyle = "#fc9838"; ctx.fillRect(0, g, vW(), 4);
    ctx.strokeStyle = "#000"; ctx.lineWidth = 2; ctx.beginPath();
    for (let r = 0; r * 28 < vH() - g + 28; r++) {
      const y = g + r * 28;
      ctx.moveTo(0, y); ctx.lineTo(vW(), y);
      for (let x = mod(-worldX, 64) - 64 + (r % 2) * 32; x < vW() + 64; x += 64) { ctx.moveTo(x, y); ctx.lineTo(x, y + 28); }
    }
    ctx.stroke();
  }

  function drawBubble(g) {
    if (!bubble) return;
    ctx.save();
    ctx.font = "bold 13px monospace";
    const maxW = Math.min(320, vW() - 24);
    const words = bubble.text.split(" ");
    const lines = [];
    let cur = "";
    for (const w of words) {
      const test = cur ? cur + " " + w : w;
      if (ctx.measureText(test).width + 18 > maxW && cur) {
        lines.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);

    const lineH = 16;
    const w = Math.min(maxW, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 20);
    const h = lines.length * lineH + 9;
    const x = bubble.who === "dog" ? heroX() + 115 : heroX();
    const baseY = bubble.who === "dog" ? g - 84 : g - 122;
    const bx = Math.max(w / 2 + 8, Math.min(vW() - w / 2 - 8, x));
    const by = Math.max(h + 18, baseY);

    ctx.globalAlpha = Math.min(1, bubble.t / 20);
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "#000"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.rect(bx - w / 2, by - h, w, h); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 5, by); ctx.lineTo(x, by + 8); ctx.lineTo(x + 5, by); ctx.fill();
    ctx.fillStyle = "#000"; ctx.textAlign = "center";
    lines.forEach((line, idx) => {
      ctx.fillText(line, bx, by - h + 14 + idx * lineH);
    });
    ctx.restore();
  }

  function finale() {
    if (!finished) { st.done = false; return; }
    if (!st.done) {
      st.done = true; beep(523, 1568, 0.5);
      setTimeout(() => {
        document.getElementById("finalMessage").textContent +=
          `\n\n⭐ WORLD CLEAR ⭐\n🪙 монет: ${st.coins}\n👾 гумб растоптано: ${st.goombas}/4\n❓ блоков: ${st.blocks}/6\n🏁 счёт: ${st.score}`;
      }, 800);
    }
    if (particles.length < 300 && Math.random() < 0.35) particles.push({ x: rnd(0, W), y: -10, vx: rnd(-1, 1), vy: rnd(1.5, 3.5), size: rnd(4, 8), color: pick(["#e52521", "#fbbf24", "#43b047", "#049cd8", "#fff"]), life: 1, decay: 0.005, rot: rnd(0, 3) });
  }

  const _bg = drawBackground, _ch = drawChest, _hd = drawHeroAndDog;

  // Оригинальный фон рисуем только если включён фото-режим 1 уровня —
  // иначе марио-сцена всё равно перекрывает его (экономим кучу работы за кадр).
  drawBackground = function (g) {
    const s = camScale();
    ctx.save();
    ctx.scale(s, s);
    if (photoMode()) _bg(g);
    scene(g);
    ctx.restore();
  };
  drawChest = function (g, t) {
    const s = camScale();
    ctx.save();
    ctx.scale(s, s);
    _ch(g, t);
    update();
    drawWorld(g, t);
    ctx.restore();
  };
  drawHeroAndDog = function (g, t) {
    const s = camScale();
    ctx.save();
    ctx.scale(s, s);
    if (jy > 0) {
      ctx.save(); ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.beginPath();
      ctx.ellipse(heroX() + 58, g + 3, 72 - jy * 0.25, 5, 0, 0, 7); ctx.fill(); ctx.restore();
    }
    _hd(g - jy, t); drawBaitArrow(g - jy, t); drawBubble(g - jy); drawBaitPopup(); drawBaitPopupBanner();
    ctx.restore();
    finale();
  };
})();