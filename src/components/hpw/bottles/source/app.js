(function () {
  'use strict';

  const scene = document.getElementById('scene');
  if (!scene) return;

  const refs = {
    bottlesLayer: document.getElementById('bottles-layer'),
    throwButton: document.getElementById('throw-button'),
    receiveButton: document.getElementById('receive-button'),
    albumEntry: document.getElementById('album-entry'),
    albumEntryCount: document.getElementById('album-entry-count'),
    hint: document.getElementById('interaction-hint'),
    toast: document.getElementById('toast'),

    composeOverlay: document.getElementById('compose-overlay'),
    composeError: document.getElementById('compose-error'),
    textarea: document.getElementById('bottle-content'),
    charCount: document.getElementById('char-count'),
    sendButton: document.getElementById('send-bottle'),
    sendLabel: document.querySelector('#send-bottle .button__label'),
    writeField: document.querySelector('.write-field'),

    letterOverlay: document.getElementById('letter-overlay'),
    letterCard: document.getElementById('letter-card'),
    letterKicker: document.getElementById('letter-kicker'),
    letterNo: document.getElementById('letter-no'),
    letterContent: document.getElementById('letter-content'),
    letterClose: document.getElementById('letter-close'),
    eggNote: document.getElementById('egg-note'),
    eggName: document.getElementById('egg-name'),
    eggDesc: document.getElementById('egg-desc'),
    eggIconUse: document.querySelector('#egg-note .egg-note__seal use'),

    albumOverlay: document.getElementById('album-overlay'),
    albumDrawer: document.querySelector('.drawer'),
    albumGrid: document.getElementById('album-grid'),
    albumCount: document.getElementById('album-count'),
    albumProgressFill: document.getElementById('album-progress-fill'),
    albumClose: document.querySelector('.drawer__close'),
    template: document.getElementById('bottle-template')
  };

  const API = window.BottleAPI;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const motionFactor = reduceMotion ? 0.3 : 1;
  // 所有漂流瓶的移动速度统一加快 20%
  const DRIFT_SPEED_MULTIPLIER = 1.2;

  const state = {
    bottles: [],
    stageW: 0,
    stageH: 0,
    lastFrame: 0,
    busy: false,
    sending: false,
    activeOverlay: null,
    previousFocus: null,
    album: null,
    albumPromise: null,
    toastTimer: null,
    hintTimer: null,
    hintHideTimer: null,
    returnTimer: null,
    bottleSerial: 0
  };

  const INITIAL_BOTTLES = [
    { x: 0.215, y: 0.316, tilt: 20, speed: 0.0165, scale: 1.03, phase: 0.14 },
    { x: 0.435, y: 0.462, tilt: 22, speed: 0.011, scale: 1.0, phase: 0.47 },
    { x: 0.688, y: 0.345, tilt: -7, speed: 0.014, scale: 0.95, phase: 0.74 },
    { x: 0.866, y: 0.505, tilt: 10.5, speed: 0.0095, scale: 0.99, phase: 0.29 },
    { x: 0.652, y: 0.58, tilt: 87, speed: 0.0125, scale: 0.97, phase: 0.61, horizontal: true }
  ];

  const isHorizontalTilt = (tilt) => Math.abs(tilt) > 55;

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function random(min, max) {
    return min + Math.random() * (max - min);
  }

  function wait(ms) {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  function pad(number, length = 2) {
    return String(number).padStart(length, '0');
  }

  function sanitizeIcon(icon) {
    return /^[a-z-]+$/.test(icon || '') ? icon : 'spark';
  }

  function measureStage() {
    const rect = scene.getBoundingClientRect();
    state.stageW = rect.width;
    state.stageH = rect.height;
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function bezierPoint(p0, p1, p2, p3, t) {
    const u = 1 - t;
    return {
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y
    };
  }

  /* ------------------------------------------------------------------ */
  /* Boot                                                               */
  /* ------------------------------------------------------------------ */

  function init() {
    measureStage();
    refs.letterCard.setAttribute('tabindex', '-1');
    refs.albumDrawer.setAttribute('tabindex', '-1');

    if ('ResizeObserver' in window) {
      const resizeObserver = new ResizeObserver(measureStage);
      resizeObserver.observe(scene);
    } else {
      window.addEventListener('resize', measureStage);
    }

    spawnInitialBottles();
    bindUI();
    refreshAlbum();
    requestAnimationFrame(tick);
    scheduleHint();

    if (window.location.hash === '#/album') {
      window.setTimeout(() => openAlbum(), 420);
    }

    runPreviewMode();
  }

  function runPreviewMode() {
    const params = new URLSearchParams(window.location.search);
    const preview = params.get('preview');
    if (!preview) return;

    if (preview === 'egg') {
      window.__DRIFT_BOTTLE_FORCE_EGG__ = true;
    }

    window.setTimeout(() => {
      if (preview === 'compose') {
        openCompose();
      } else if (preview === 'album') {
        openAlbum();
      } else if (preview === 'letter' || preview === 'egg') {
        const bottle = state.bottles[0];
        if (bottle) scoopBottle(bottle);
      } else if (preview === 'throw') {
        throwBottleIntoRiver();
      }
    }, 500);
  }

  function spawnInitialBottles() {
    INITIAL_BOTTLES.forEach((config) => {
      const bottle = createBottle({
        ...config,
        reveal: false,
        state: 'drift'
      });

      bottle.el.style.transition = 'none';
      bottle.el.style.opacity = '1';
      bottle.el.classList.add('is-ready');
    });
  }

  /* ------------------------------------------------------------------ */
  /* Bottle model + motion                                              */
  /* ------------------------------------------------------------------ */

  function createBottle(config) {
    const el = refs.template.content.firstElementChild.cloneNode(true);
    const art = el.querySelector('.bottle__art');
    const hit = el.querySelector('.bottle__hit');

    const bottle = {
      id: `bottle-${++state.bottleSerial}`,
      x: config.x,
      y: config.y,
      tilt: config.tilt,
      scale: config.scale || 1,
      speed: config.speed || 0.012,
      phase: config.phase || Math.random(),
      state: config.state || 'drift',
      horizontal: Boolean(config.horizontal),
      el,
      art,
      enter: null
    };

    if (bottle.horizontal) {
      el.classList.add('is-horizontal');
    }

    hit.setAttribute('aria-label', '捞起这只漂流瓶');
    hit.addEventListener('click', (event) => {
      event.preventDefault();
      scoopBottle(bottle);
    });

    refs.bottlesLayer.appendChild(el);
    state.bottles.push(bottle);

    if (config.reveal === false) {
      el.style.transition = 'none';
      el.style.opacity = '0';
    } else {
      requestAnimationFrame(() => el.classList.add('is-ready'));
    }

    applyBottle(bottle, performance.now());
    return bottle;
  }

  function applyBottle(bottle, now) {
    const bobAmplitude = state.stageH * (reduceMotion ? 0.0012 : 0.0038);
    const bob = Math.sin(now * 0.00105 + bottle.phase * Math.PI * 2) * bobAmplitude;
    const rockAmplitude = reduceMotion ? 0.15 : bottle.horizontal ? 0.65 : 1.1;
    const rock = Math.sin(now * 0.00123 + bottle.phase * Math.PI * 2 + 0.7) * rockAmplitude;
    const x = bottle.x * state.stageW;
    const y = bottle.y * state.stageH + bob;

    bottle.el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) translateX(-50%)`;
    bottle.el.style.zIndex = String(4 + Math.round(bottle.y * 12));
    bottle.art.style.transform = `rotate(${(bottle.tilt + rock).toFixed(2)}deg) scale(${bottle.scale.toFixed(3)})`;
  }

  function tick(now) {
    if (!state.lastFrame) state.lastFrame = now;
    const delta = Math.min(0.05, Math.max(0, (now - state.lastFrame) / 1000));
    state.lastFrame = now;

    for (let index = 0; index < state.bottles.length; index += 1) {
      const bottle = state.bottles[index];

      if (bottle.state === 'drift') {
        bottle.x += bottle.speed * DRIFT_SPEED_MULTIPLIER * delta * motionFactor;

        if (bottle.x > 1.18) {
          recycleBottle(bottle);
        }
      } else if (bottle.state === 'entering') {
        updateEnteringBottle(bottle, now);
      }

      applyBottle(bottle, now);
    }

    requestAnimationFrame(tick);
  }

  function recycleBottle(bottle) {
    bottle.x = random(-0.15, -0.05);
    bottle.y = random(0.321, 0.515);
    bottle.tilt = Math.random() < 0.13 ? random(81, 96) : random(-9, 24);
    bottle.horizontal = isHorizontalTilt(bottle.tilt);
    bottle.scale = random(0.93, 1.045);
    bottle.speed = random(0.011, 0.019);
    bottle.phase = Math.random();
    bottle.el.classList.toggle('is-horizontal', bottle.horizontal);
  }

  function removeBottle(bottle) {
    const index = state.bottles.indexOf(bottle);
    if (index >= 0) state.bottles.splice(index, 1);
    bottle.el.remove();
  }

  function updateEnteringBottle(bottle, now) {
    const enter = bottle.enter;
    if (!enter) return;

    const progress = clamp((now - enter.startedAt) / enter.duration, 0, 1);
    const eased = easeOutCubic(progress);
    const point = bezierPoint(enter.p0, enter.p1, enter.p2, enter.p3, eased);

    bottle.x = point.x;
    bottle.y = point.y;
    bottle.tilt = enter.startTilt + (enter.endTilt - enter.startTilt) * eased + Math.sin(progress * Math.PI) * -2.6;
    bottle.scale = enter.startScale + (enter.endScale - enter.startScale) * eased;
    bottle.el.style.opacity = String(clamp(progress * 2.6, 0, 1));

    if (progress > 0.965 && !enter.splashed) {
      enter.splashed = true;
      makeRipple(enter.p3.x, enter.p3.y + 0.077, 0.09);
    }

    if (progress >= 1) {
      finishEnteringBottle(bottle);
    }
  }

  function finishEnteringBottle(bottle) {
    const enter = bottle.enter;
    bottle.enter = null;
    bottle.state = 'drift';
    bottle.scale = enter ? enter.endScale : 1;
    bottle.el.style.transition = '';
    bottle.el.style.opacity = '';
    bottle.el.classList.remove('is-horizontal');
    bottle.el.classList.add('is-ready');
    showToast('漂流瓶已启程');
  }

  /* ------------------------------------------------------------------ */
  /* Ambient effects                                                    */
  /* ------------------------------------------------------------------ */

  function makeRipple(nx, ny, widthRatio) {
    const ripple = document.createElement('span');
    ripple.className = 'water-ripple';
    ripple.style.left = `${nx * 100}%`;
    ripple.style.top = `${ny * 100}%`;
    ripple.style.setProperty('--ripple-w', `${Math.max(56, state.stageW * (widthRatio || 0.085))}px`);
    ripple.innerHTML = '<span></span><span></span>';
    scene.appendChild(ripple);
    window.setTimeout(() => ripple.remove(), 1450);
  }

  function rippleAtClientPoint(clientX, clientY) {
    const rect = scene.getBoundingClientRect();
    const nx = (clientX - rect.left) / rect.width;
    const ny = (clientY - rect.top) / rect.height;
    makeRipple(nx, ny, 0.082);
  }

  function playEggBurst(clientX, clientY) {
    const fx = document.createElement('div');
    fx.className = 'egg-fx';
    fx.setAttribute('aria-hidden', 'true');

    const halo = document.createElement('span');
    halo.className = 'egg-fx__halo';
    halo.style.left = `${clientX}px`;
    halo.style.top = `${clientY}px`;
    fx.appendChild(halo);

    const ringOne = document.createElement('span');
    ringOne.className = 'egg-fx__ring';
    ringOne.style.left = `${clientX}px`;
    ringOne.style.top = `${clientY}px`;
    fx.appendChild(ringOne);

    const ringTwo = document.createElement('span');
    ringTwo.className = 'egg-fx__ring';
    ringTwo.style.left = `${clientX}px`;
    ringTwo.style.top = `${clientY}px`;
    fx.appendChild(ringTwo);

    for (let index = 0; index < 26; index += 1) {
      const spark = document.createElement('i');
      spark.className = 'egg-fx__spark';
      const angle = Math.random() * Math.PI * 2;
      const distance = random(38, 190);
      spark.style.left = `${clientX}px`;
      spark.style.top = `${clientY}px`;
      spark.style.setProperty('--tx', `${Math.cos(angle) * distance}px`);
      spark.style.setProperty('--ty', `${Math.sin(angle) * distance + random(-16, 34)}px`);
      spark.style.setProperty('--size', `${random(1.5, 4).toFixed(1)}px`);
      spark.style.setProperty('--dur', `${random(0.65, 1.08).toFixed(2)}s`);
      spark.style.setProperty('--delay', `${random(0, 0.16).toFixed(2)}s`);
      fx.appendChild(spark);
    }

    for (let index = 0; index < 14; index += 1) {
      const shard = document.createElement('i');
      shard.className = 'egg-fx__shard';
      shard.style.left = `${clientX}px`;
      shard.style.top = `${clientY}px`;
      shard.style.setProperty('--angle', `${Math.random() * 360}deg`);
      shard.style.setProperty('--distance', `${random(44, 132)}px`);
      shard.style.setProperty('--length', `${random(6, 16).toFixed(1)}px`);
      shard.style.setProperty('--delay', `${random(0.02, 0.22).toFixed(2)}s`);
      shard.style.setProperty('--dur', `${random(0.72, 1.05).toFixed(2)}s`);
      fx.appendChild(shard);
    }

    document.body.appendChild(fx);
    window.setTimeout(() => fx.remove(), 1900);
  }

  /* ------------------------------------------------------------------ */
  /* Scooping                                                           */
  /* ------------------------------------------------------------------ */

  async function scoopBottle(bottle) {
    if (state.busy || state.activeOverlay || bottle.state !== 'drift') return;

    state.busy = true;
    bottle.state = 'lifting';
    bottle.el.classList.add('is-scooping');
    hideHint();

    const startRect = bottle.art.getBoundingClientRect();
    rippleAtClientPoint(startRect.left + startRect.width / 2, startRect.bottom - 5);

    const startTilt = bottle.tilt;
    const startScale = bottle.scale;

    bottle.art.animate(
      [
        { transform: `rotate(${startTilt}deg) scale(${startScale})`, offset: 0 },
        {
          transform: `rotate(${startTilt - 4}deg) translateY(-34px) scale(${startScale * 1.09})`,
          offset: 0.56
        },
        {
          transform: `rotate(${startTilt - 9}deg) translateY(-82px) scale(${startScale * 1.28})`,
          offset: 1
        }
      ],
      {
        duration: reduceMotion ? 240 : 650,
        easing: 'cubic-bezier(0.18, 0.75, 0.2, 1)',
        fill: 'forwards'
      }
    );

    const [result] = await Promise.allSettled([API.fetchBottle(), wait(reduceMotion ? 260 : 720)]);

    if (result.status === 'rejected') {
      resetScoop(bottle);
      state.busy = false;
      showToast('水面有些拥挤，请再试一次');
      return;
    }

    const data = result.value;

    if (data.hasEasterEgg) {
      bottle.el.classList.add('is-glowing');
      const rect = bottle.art.getBoundingClientRect();
      playEggBurst(rect.left + rect.width / 2, rect.top + rect.height * 0.38);

      bottle.art.animate(
        [
          {
            transform: `rotate(${startTilt - 9}deg) translateY(-82px) scale(${startScale * 1.28})`
          },
          {
            transform: `rotate(${startTilt - 15}deg) translateY(-142px) scale(${startScale * 1.68})`
          }
        ],
        {
          duration: reduceMotion ? 220 : 820,
          easing: 'cubic-bezier(0.16, 0.75, 0.2, 1)',
          fill: 'forwards'
        }
      );

      refreshAlbum();
      await wait(reduceMotion ? 240 : 920);
    }

    bottle.el.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: reduceMotion ? 100 : 300,
      easing: 'ease-out',
      fill: 'forwards'
    });

    await wait(reduceMotion ? 90 : 270);
    removeBottle(bottle);
    openLetter(data);
    state.busy = false;
  }

  function resetScoop(bottle) {
    bottle.state = 'drift';
    bottle.el.classList.remove('is-scooping', 'is-glowing');
    bottle.art.getAnimations().forEach((animation) => animation.cancel());
    applyBottle(bottle, performance.now());
  }

  /* ------------------------------------------------------------------ */
  /* Letter                                                             */
  /* ------------------------------------------------------------------ */

  function openLetter(data) {
    const egg = data.hasEasterEgg ? data.easterEggInfo : null;
    const content = data.content || '……';

    refs.letterContent.textContent = content;
    refs.letterNo.textContent = `NO. ${bottleNumber(data.bottleId)}`;
    refs.letterCard.classList.toggle('is-egg', Boolean(egg));
    refs.letterKicker.textContent = egg ? 'A LITTLE SERENDIPITY' : 'A LETTER FROM UPSTREAM';
    refs.eggNote.hidden = !egg;

    if (egg) {
      refs.eggName.textContent = egg.name || '一枚彩蛋';
      refs.eggDesc.textContent = egg.content || '这枚彩蛋的内容，还藏在河流深处。';
      refs.eggIconUse.setAttribute('href', `#icon-${sanitizeIcon(egg.icon)}`);
      refs.eggIconUse.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', `#icon-${sanitizeIcon(egg.icon)}`);
      refreshAlbum();
    }

    refs.letterCard.scrollTop = 0;
    openOverlay('letter', refs.letterOverlay, refs.letterCard);
  }

  function bottleNumber(id) {
    const numbers = String(id || '').match(/\d+/g);
    const value = numbers ? numbers[numbers.length - 1] : String(Date.now()).slice(-3);
    return pad(value, 3).slice(-3);
  }

  function closeLetter() {
    if (state.activeOverlay !== 'letter') return;
    closeOverlay('letter');
    scheduleReturnBottle();
  }

  function scheduleReturnBottle() {
    window.clearTimeout(state.returnTimer);
    state.returnTimer = window.setTimeout(() => {
      if (state.bottles.length >= 5) return;
      createBottle({
        x: random(-0.12, -0.04),
        y: random(0.33, 0.51),
        tilt: Math.random() < 0.14 ? random(82, 94) : random(-7, 22),
        speed: random(0.011, 0.018),
        scale: random(0.94, 1.03),
        phase: Math.random(),
        state: 'drift'
      });
    }, 620);
  }

  /* ------------------------------------------------------------------ */
  /* Compose + throw                                                    */
  /* ------------------------------------------------------------------ */

  function openCompose() {
    if (state.activeOverlay || state.busy) return;
    hideHint();
    clearComposeError();
    updateCharCount();

    if (!openOverlay('compose', refs.composeOverlay, refs.textarea)) return;
    window.setTimeout(() => refs.textarea.focus({ preventScroll: true }), 180);
  }

  function closeCompose() {
    if (state.activeOverlay !== 'compose' || state.sending) return;
    closeOverlay('compose');
  }

  function updateCharCount() {
    const count = refs.textarea.value.length;
    refs.charCount.textContent = `${count} / 180`;
  }

  function showComposeError(message) {
    refs.composeError.hidden = false;
    refs.composeError.textContent = message;
    refs.writeField.classList.add('is-invalid');
    refs.textarea.focus({ preventScroll: true });
  }

  function clearComposeError() {
    refs.composeError.hidden = true;
    refs.composeError.textContent = '';
    refs.writeField.classList.remove('is-invalid');
  }

  function setSending(isSending) {
    state.sending = isSending;
    refs.sendButton.disabled = isSending;
    refs.sendButton.classList.toggle('is-loading', isSending);
    refs.sendLabel.textContent = isSending ? '正在放入河流' : '放入河流';
  }

  async function handleSend() {
    if (state.sending) return;

    const content = refs.textarea.value.trim();
    if (!content) {
      showComposeError('写点什么再投进河里吧');
      return;
    }

    clearComposeError();
    setSending(true);

    try {
      await API.throwBottle(content);
      refs.textarea.value = '';
      updateCharCount();
      closeOverlay('compose');
      window.setTimeout(() => throwBottleIntoRiver(), 260);
    } catch (error) {
      showComposeError(error && error.message ? error.message : '投掷失败，请稍后再试');
    } finally {
      setSending(false);
    }
  }

  function throwBottleIntoRiver() {
    if (state.bottles.length >= 9) {
      const removable = state.bottles.find((bottle) => bottle.state === 'drift');
      if (removable) removeBottle(removable);
    }

    const targetY = random(0.455, 0.535);
    const bottle = createBottle({
      x: 0.075,
      y: 0.835,
      tilt: -16,
      speed: random(0.012, 0.018),
      scale: 0.58,
      phase: Math.random(),
      reveal: false,
      state: 'entering'
    });

    bottle.el.style.transition = 'none';
    bottle.el.style.opacity = '0';

    bottle.enter = {
      startedAt: performance.now(),
      duration: reduceMotion ? 640 : 1900,
      p0: { x: 0.075, y: 0.835 },
      p1: { x: 0.035, y: 0.72 },
      p2: { x: 0.155, y: 0.595 },
      p3: { x: 0.235, y: targetY },
      startTilt: -16,
      endTilt: random(9, 23),
      startScale: 0.58,
      endScale: random(0.96, 1.04),
      splashed: false
    };
  }

  /* ------------------------------------------------------------------ */
  /* Album                                                              */
  /* ------------------------------------------------------------------ */

  function updateAlbumBadge() {
    const total = state.album ? state.album.total : 30;
    const collected = state.album ? state.album.collected : 0;
    refs.albumEntryCount.textContent = `${collected} / ${total}`;
  }

  function fetchAlbumData() {
    if (state.albumPromise) return state.albumPromise;

    state.albumPromise = API.fetchEasterEggAlbum()
      .then((album) => {
        state.album = album;
        updateAlbumBadge();
        return album;
      })
      .finally(() => {
        state.albumPromise = null;
      });

    return state.albumPromise;
  }

  async function refreshAlbum() {
    try {
      await fetchAlbumData();
      if (state.activeOverlay === 'album') renderAlbum();
    } catch {
      // 图鉴加载失败时保持原样；打开抽屉时会再次请求并展示提示
    }
  }

  async function openAlbum() {
    if (state.activeOverlay || state.busy) return;
    hideHint();

    if (!openOverlay('album', refs.albumOverlay, refs.albumDrawer)) return;

    refs.albumGrid.replaceChildren(createAlbumMessage('正在顺着水流寻找……'));

    try {
      await fetchAlbumData();
      renderAlbum();
    } catch {
      refs.albumGrid.replaceChildren(createAlbumMessage('图鉴暂时被水雾遮住了，稍后再试。'));
    }
  }

  function closeAlbum() {
    if (state.activeOverlay !== 'album') return;
    closeOverlay('album');
  }

  function createAlbumMessage(message) {
    const element = document.createElement('p');
    element.className = 'album-loading';
    element.textContent = message;
    return element;
  }

  function renderAlbum() {
    if (!state.album) return;

    const { items, total, collected } = state.album;
    const fragment = document.createDocumentFragment();
    const safeTotal = total || items.length;

    refs.albumCount.textContent = `${collected} / ${safeTotal}`;
    refs.albumProgressFill.style.width = `${safeTotal ? (collected / safeTotal) * 100 : 0}%`;
    refs.albumGrid.setAttribute('role', 'list');

    items.forEach((item, index) => {
      const tile = document.createElement('div');
      const unlocked = Boolean(item.unlocked);
      const displayName = unlocked ? item.name || `彩蛋 ${pad(item.slot || index + 1)}` : '未解锁';
      const icon = unlocked ? sanitizeIcon(item.icon) : 'lock';

      tile.className = `album-tile ${unlocked ? 'is-unlocked' : 'is-locked'}`;
      tile.style.setProperty('--i', index);
      tile.setAttribute('role', 'listitem');
      tile.setAttribute(
        'aria-label',
        `${pad(item.slot || index + 1)} 号彩蛋，${unlocked ? `已获得：${displayName}` : '尚未获得'}`
      );
      tile.title = unlocked
        ? item.content
          ? `${displayName}：${item.content}`
          : `${displayName}（内容待补充）`
        : '尚未获得的彩蛋';

      const indexLabel = document.createElement('span');
      indexLabel.className = 'album-tile__index';
      indexLabel.textContent = pad(index + 1);

      const iconWrap = document.createElement('span');
      iconWrap.className = 'album-tile__icon';
      iconWrap.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#icon-${icon}"></use></svg>`;

      const name = document.createElement('span');
      name.className = 'album-tile__name';
      name.textContent = displayName;

      tile.append(indexLabel, iconWrap, name);
      fragment.appendChild(tile);
    });

    refs.albumGrid.replaceChildren(fragment);
  }

  /* ------------------------------------------------------------------ */
  /* Overlay lifecycle                                                  */
  /* ------------------------------------------------------------------ */

  function overlayElementFor(key) {
    if (key === 'compose') return refs.composeOverlay;
    if (key === 'letter') return refs.letterOverlay;
    if (key === 'album') return refs.albumOverlay;
    return null;
  }

  function openOverlay(key, overlay, focusTarget) {
    if (state.activeOverlay) return false;

    state.activeOverlay = key;
    state.previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    overlay.hidden = false;
    overlay.setAttribute('aria-hidden', 'false');
    document.body.classList.add('is-locked');
    void overlay.offsetWidth;
    overlay.classList.add('is-open');

    if (focusTarget) {
      window.setTimeout(() => focusTarget.focus({ preventScroll: true }), 150);
    }

    return true;
  }

  function closeOverlay(key) {
    if (state.activeOverlay !== key) return;

    const overlay = overlayElementFor(key);
    if (!overlay) return;

    const closeDelay = key === 'album' ? 660 : 520;
    const restoreTarget = state.previousFocus;
    const fallbackTarget = key === 'letter' ? refs.throwButton : refs.albumEntry;
    const focusTarget = restoreTarget && document.contains(restoreTarget) ? restoreTarget : fallbackTarget;

    state.activeOverlay = null;
    state.previousFocus = null;
    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');

    window.setTimeout(() => {
      overlay.hidden = true;
      if (!state.activeOverlay) document.body.classList.remove('is-locked');
    }, closeDelay);

    if (focusTarget) {
      window.setTimeout(() => {
        if (!state.activeOverlay) focusTarget.focus({ preventScroll: true });
      }, 130);
    }
  }

  function closeByKey(key) {
    if (key === 'compose') closeCompose();
    else if (key === 'letter') closeLetter();
    else if (key === 'album') closeAlbum();
  }

  function trapFocus(event) {
    if (!state.activeOverlay) return;

    const overlay = overlayElementFor(state.activeOverlay);
    if (!overlay) return;

    const focusable = Array.from(
      overlay.querySelectorAll(
        'button:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
      )
    ).filter((element) => element.offsetParent !== null || element === document.activeElement);

    if (!focusable.length) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (!focusable.includes(document.activeElement)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus({ preventScroll: true });
      return;
    }

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus({ preventScroll: true });
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus({ preventScroll: true });
    }
  }

  /* ------------------------------------------------------------------ */
  /* UI helpers                                                         */
  /* ------------------------------------------------------------------ */

  function showToast(message, duration = 2600) {
    window.clearTimeout(state.toastTimer);
    refs.toast.textContent = message;
    refs.toast.classList.add('is-visible');
    state.toastTimer = window.setTimeout(() => {
      refs.toast.classList.remove('is-visible');
    }, duration);
  }

  function scheduleHint() {
    window.clearTimeout(state.hintTimer);
    window.clearTimeout(state.hintHideTimer);

    state.hintTimer = window.setTimeout(() => {
      if (!state.activeOverlay) refs.hint.classList.add('is-visible');
    }, 1700);

    state.hintHideTimer = window.setTimeout(hideHint, 9800);
  }

  function hideHint() {
    window.clearTimeout(state.hintTimer);
    window.clearTimeout(state.hintHideTimer);
    refs.hint.classList.remove('is-visible');
  }

  function bindUI() {
    refs.throwButton.addEventListener('click', openCompose);
    refs.receiveButton.addEventListener('click', openAlbum);
    refs.albumEntry.addEventListener('click', openAlbum);
    refs.sendButton.addEventListener('click', handleSend);
    refs.letterClose.addEventListener('click', closeLetter);

    refs.textarea.addEventListener('input', () => {
      updateCharCount();
      if (!refs.composeError.hidden) clearComposeError();
    });

    refs.textarea.addEventListener('keydown', (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        event.preventDefault();
        handleSend();
      }
    });

    document.querySelectorAll('[data-close]').forEach((element) => {
      element.addEventListener('click', () => closeByKey(element.getAttribute('data-close')));
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && state.activeOverlay) {
        event.preventDefault();
        closeByKey(state.activeOverlay);
        return;
      }

      if (event.key === 'Tab') trapFocus(event);
    });

    scene.addEventListener('pointerdown', hideHint, { passive: true });
  }

  /* ------------------------------------------------------------------ */
  /* Public debug surface (also useful for visual QA)                   */
  /* ------------------------------------------------------------------ */

  window.DriftBottleApp = {
    openCompose,
    openAlbum,
    scoop(index = 0) {
      const bottle = state.bottles[index];
      if (bottle) scoopBottle(bottle);
    },
    bottleCount() {
      return state.bottles.length;
    }
  };

  init();
})();
