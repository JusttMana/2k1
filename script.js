(() => {
  'use strict';

  // ===== DOM References =====
  const screens = {
    happy: document.getElementById('happy-screen'),
    envelope: document.getElementById('envelope-screen'),
    letter1: document.getElementById('letter-screen-1'),
    letter2: document.getElementById('letter-screen-2'),
    final: document.getElementById('final-screen'),
    close: document.getElementById('close-screen'),
  };

  const continueBtn1 = document.getElementById('continue-btn-1');
  const continueBtn2 = document.getElementById('continue-btn-2');
  const readAgainBtn = document.getElementById('read-again-btn');
  const closeLetterBtn = document.getElementById('close-letter-btn');
  const musicToggle = document.getElementById('music-toggle');
  const bgMusic = document.getElementById('bg-music');

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let transitioning = false;
  let typingTimer;
  let typingParagraphs = [];

  const wait = duration => new Promise(resolve => setTimeout(resolve, duration));
  const afterMotion = (...elements) => Promise.allSettled(elements.flatMap(element =>
    element.getAnimations().map(animation => animation.finished)
  ));

  // ===== Typing Animation =====
  function prepareTyping(screen) {
    const nav = screen.querySelector('.letter-nav');
    nav.classList.toggle('visible', reducedMotion.matches);
    if (reducedMotion.matches) return;

    const lines = screen.querySelectorAll('.greeting, .letter-body p, .letter-signoff > span');
    typingParagraphs = Array.from(lines, paragraph => {
      const text = paragraph.textContent;
      const readable = document.createElement('span');
      readable.className = 'sr-only';
      readable.textContent = text;

      const visual = document.createElement('span');
      visual.setAttribute('aria-hidden', 'true');
      const written = document.createElement('span');
      written.className = 'typing-written';
      const unwritten = document.createElement('span');
      unwritten.className = 'typing-unwritten';
      unwritten.textContent = text;
      visual.append(written, unwritten);
      paragraph.replaceChildren(readable, visual);

      return { paragraph, text, written, unwritten };
    });
  }

  function queueTyping(nav, delay) {
    if (reducedMotion.matches) {
      finishTyping(nav);
    } else {
      typingTimer = setTimeout(() => startTyping(nav), delay);
    }
  }

  function finishTyping(nav) {
    const skipHadFocus = nav.querySelector('.typing-skip') === document.activeElement;
    stopTyping();
    nav.classList.add('visible');
    if (skipHadFocus) nav.querySelector('.btn').focus({ preventScroll: true });
  }

  function startTyping(nav) {
    let paragraphIndex = 0;

    function typeParagraph() {
      if (paragraphIndex === typingParagraphs.length) {
        finishTyping(nav);
        return;
      }

      const { paragraph, text, written, unwritten } = typingParagraphs[paragraphIndex++];
      const isSignature = paragraph.classList.contains('letter-signature');
      const isSignoff = paragraph.classList.contains('letter-signoff-label');
      const characters = Array.from(text);
      let characterIndex = 0;
      let offset = 0;
      written.classList.add('is-typing');

      function typeCharacter() {
        if (characterIndex === characters.length) {
          written.classList.remove('is-typing');
          typeParagraph();
          return;
        }

        const character = characters[characterIndex++];
        offset += character.length;
        written.textContent = text.slice(0, offset);
        unwritten.textContent = text.slice(offset);

        let delay = isSignature ? 175 : 61;
        if (characterIndex === characters.length) delay = isSignoff ? 850 : 520;
        else if (/[.!?]/.test(character)) delay = 310;
        else if (/[,;:]/.test(character)) delay = 145;
        else if (character === ' ') delay = 32;

        typingTimer = setTimeout(typeCharacter, delay);
      }

      typeCharacter();
    }

    typeParagraph();
  }

  function stopTyping() {
    clearTimeout(typingTimer);
    typingParagraphs.forEach(({ paragraph, text }) => {
      paragraph.textContent = text;
    });
    typingParagraphs = [];
  }

  // ===== Screen Navigation =====
  function showScreen(screenKey) {
    if (transitioning) return;
    transitioning = true;

    stopTyping();

    const current = document.querySelector('.screen.active');
    const next = screens[screenKey];

    if (reducedMotion.matches) {
      current?.classList.remove('active');
      activateScreen(next);
      return;
    }

    if (current) {
      current.style.opacity = '0';
      current.style.transform = 'translateY(10px)';
      setTimeout(() => {
        current.classList.remove('active');
        current.style.opacity = '';
        current.style.transform = '';
        activateScreen(next);
      }, 400);
    } else {
      activateScreen(next);
    }
  }

  function activateScreen(screen) {
    const nav = screen.querySelector('.letter-nav');
    if (nav) prepareTyping(screen);

    screen.classList.add('active');
    if (reducedMotion.matches) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      if (nav) screen.focus({ preventScroll: true });
      transitioning = false;
      return;
    }

    screen.style.opacity = '0';
    screen.style.transform = 'translateY(12px)';

    // Force reflow
    screen.offsetHeight;

    screen.style.transition = 'opacity 0.6s ease, transform 0.6s ease';
    screen.style.opacity = '1';
    screen.style.transform = 'translateY(0)';

    window.scrollTo({ top: 0, behavior: 'smooth' });

    setTimeout(() => {
      screen.style.transition = '';
      screen.style.opacity = '';
      screen.style.transform = '';
      if (nav) {
        screen.focus({ preventScroll: true });
        queueTyping(nav, 200);
      }
      transitioning = false;
    }, 650);
  }

  async function turnPage(currentKey, nextKey) {
    if (transitioning) return;
    if (reducedMotion.matches) {
      showScreen(nextKey);
      return;
    }

    transitioning = true;
    stopTyping();

    const current = screens[currentKey];
    const next = screens[nextKey];
    const frontPaper = current.querySelector('.letter-paper');
    const backPaper = next.querySelector('.letter-paper');
    const corner = current.querySelector('.page-corner');
    const nav = next.querySelector('.letter-nav');

    prepareTyping(next);
    current.inert = true;
    next.inert = true;
    next.classList.add('active', 'is-underneath');
    const stackBottom = Math.min(frontPaper.getBoundingClientRect().bottom + 4, window.innerHeight - 8);
    const offset = stackBottom - backPaper.getBoundingClientRect().bottom;
    const stackedPosition = `translateY(${offset}px)`;
    backPaper.style.transform = stackedPosition;
    current.classList.add('is-page-turning');

    frontPaper.classList.add('is-corner-opening');
    await afterMotion(corner);

    frontPaper.classList.add('is-page-lifting');
    await afterMotion(frontPaper);

    current.classList.remove('active', 'is-page-turning');
    current.inert = false;
    frontPaper.classList.remove('is-corner-opening', 'is-page-lifting');
    next.classList.remove('is-underneath');
    backPaper.style.transform = '';
    window.scrollTo({ top: 0, behavior: 'instant' });

    if (offset && !reducedMotion.matches) {
      const settle = backPaper.animate([
        { transform: stackedPosition },
        { transform: 'translateY(0)' }
      ], { duration: 390, easing: 'cubic-bezier(0.22, 0.8, 0.3, 1)' });
      await Promise.allSettled([settle.finished]);
    }

    next.inert = false;
    next.focus({ preventScroll: true });
    queueTyping(nav, 200);
    transitioning = false;
  }

  async function closeLetter() {
    if (transitioning) return;
    transitioning = true;

    const final = screens.final;
    const close = screens.close;
    const animate = !reducedMotion.matches;
    final.inert = true;

    if (animate) {
      final.classList.add('is-closing');
      await afterMotion(final.querySelector('.letter-paper'));
    }

    final.classList.remove('active', 'is-closing');
    final.inert = false;
    close.classList.toggle('is-sealing', animate);
    close.classList.add('active');
    window.scrollTo({ top: 0, behavior: 'instant' });

    if (animate) await afterMotion(close.querySelector('.close-container'));

    close.classList.remove('is-sealing');
    close.focus({ preventScroll: true });
    transitioning = false;
  }

  // ===== Navigation Buttons =====
  continueBtn1.addEventListener('click', () => turnPage('letter1', 'letter2'));
  continueBtn2.addEventListener('click', () => turnPage('letter2', 'final'));
  readAgainBtn.addEventListener('click', () => showScreen('letter1'));
  closeLetterBtn.addEventListener('click', closeLetter);
  document.querySelectorAll('.typing-skip').forEach(button => {
    button.addEventListener('click', () => finishTyping(button.closest('.letter-nav')));
  });

  // ===== Music =====
  function playMusic() {
    bgMusic.play().catch(updateMusicIcon);
  }

  function toggleMusic() {
    if (bgMusic.paused) {
      playMusic();
    } else {
      bgMusic.pause();
    }
  }

  function updateMusicIcon() {
    const musicPlaying = !bgMusic.paused;
    musicToggle.textContent = musicPlaying ? '🎵' : '🔇';
    musicToggle.setAttribute('aria-label', musicPlaying ? 'Pause music' : 'Play music');
  }

  bgMusic.volume = 0.25;
  bgMusic.addEventListener('play', updateMusicIcon);
  bgMusic.addEventListener('pause', updateMusicIcon);
  bgMusic.addEventListener('error', () => { musicToggle.hidden = true; }, true);
  musicToggle.addEventListener('click', toggleMusic);

  // ===== Floating Hearts =====
  function createFloatingHearts() {
    const container = document.getElementById('floating-hearts');
    const hearts = ['♥', '♡', '❤', '💕'];
    const count = 12;

    for (let i = 0; i < count; i++) {
      const heart = document.createElement('span');
      heart.classList.add('heart');
      heart.textContent = hearts[Math.floor(Math.random() * hearts.length)];
      heart.style.left = Math.random() * 100 + '%';
      heart.style.fontSize = (0.6 + Math.random() * 0.8) + 'rem';
      heart.style.animationDuration = (15 + Math.random() * 20) + 's';
      heart.style.animationDelay = (Math.random() * 20) + 's';
      container.appendChild(heart);
    }
  }

  // ===== Sparkle Decorations =====
  function createSparkles() {
    const sparkles = ['✦', '✧', '·', '✨'];
    const count = 8;

    for (let i = 0; i < count; i++) {
      const sparkle = document.createElement('span');
      sparkle.classList.add('sparkle');
      sparkle.textContent = sparkles[Math.floor(Math.random() * sparkles.length)];
      sparkle.style.left = Math.random() * 100 + '%';
      sparkle.style.top = Math.random() * 100 + '%';
      document.body.appendChild(sparkle);
    }
  }


  // ===== Happy Moments: scratch to reveal each photo =====
  const happyScreen = document.getElementById('happy-screen');
  const momentsContinue = document.getElementById('moments-continue');
  const momentsProgress = document.getElementById('moments-progress');
  const memoryCards = Array.from(document.querySelectorAll('.memory-card'));
  let revealedMemories = 0;

  function addMemoryHearts(card) {
    const rect = card.getBoundingClientRect();
    const symbols = ['♥', '♡', '💕', '❤'];
    for (let i = 0; i < 9; i++) {
      const heart = document.createElement('span');
      heart.className = 'memory-heart';
      heart.textContent = symbols[i % symbols.length];
      heart.style.left = `${Math.random() * 100}%`;
      heart.style.top = `${Math.random() * 75 + 10}%`;
      heart.style.setProperty('--heart-x', `${(Math.random() - 0.5) * 110}px`);
      heart.style.setProperty('--heart-y', `${-25 - Math.random() * 85}px`);
      heart.style.animationDelay = `${Math.random() * 140}ms`;
      card.appendChild(heart);
      setTimeout(() => heart.remove(), 1250);
    }
  }

  function setupScratchCard(card) {
    const canvas = card.querySelector('.scratch-cover');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    let drawing = false;
    let completed = false;
    let scratchedSinceCheck = 0;

    function resize() {
      if (completed) return;
      const rect = card.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const gradient = ctx.createLinearGradient(0, 0, rect.width, rect.height);
      gradient.addColorStop(0, '#e8c6b6');
      gradient.addColorStop(0.5, '#f5dfd4');
      gradient.addColorStop(1, '#d9b2a7');
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, rect.width, rect.height);
      ctx.fillStyle = 'rgba(255,255,255,.22)';
      for (let y = 10; y < rect.height; y += 18) {
        ctx.fillRect(0, y, rect.width, 1);
      }
      ctx.globalCompositeOperation = 'destination-out';
    }

    function point(event) {
      const rect = canvas.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    }

    function scratch(event) {
      if (!drawing || completed) return;
      const p = point(event);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 23, 0, Math.PI * 2);
      ctx.fill();
      scratchedSinceCheck++;
      if (scratchedSinceCheck >= 8) {
        scratchedSinceCheck = 0;
        checkProgress();
      }
    }

    function checkProgress() {
      if (completed) return;
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let transparent = 0;
      const total = pixels.length / 4;
      for (let i = 3; i < pixels.length; i += 4) {
        if (pixels[i] < 80) transparent++;
      }
      if (transparent / total > 0.43) reveal();
    }

    function reveal() {
      if (completed) return;
      completed = true;
      card.classList.add('is-revealed');
      canvas.style.pointerEvents = 'none';
      addMemoryHearts(card);
      revealedMemories++;
      momentsProgress.textContent = `${revealedMemories} of 4 memories revealed`;
      if (revealedMemories === memoryCards.length) {
        momentsContinue.disabled = false;
        momentsContinue.classList.add('is-ready');
        momentsProgress.textContent = 'All happy moments revealed ♡';
      }
    }

    canvas.addEventListener('pointerdown', event => {
      if (completed) return;
      drawing = true;
      canvas.setPointerCapture?.(event.pointerId);
      scratch(event);
    });
    canvas.addEventListener('pointermove', scratch);
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => {
      canvas.addEventListener(type, () => {
        drawing = false;
        checkProgress();
      });
    });
    resize();
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(card);
  }

  memoryCards.forEach(setupScratchCard);
  momentsContinue.addEventListener('click', () => {
    if (revealedMemories === memoryCards.length) showScreen('envelope');
  });

  // ===== Envelope: tap twice to open =====
  const envelopeScreen = document.getElementById('envelope-screen');
  const envelopeEl = document.getElementById('envelope');
  const aimHint = document.getElementById('aim-hint');
  let envelopeTaps = 0;
  let envelopeTapTimer;

  function playEnvelopeAnimation(name) {
    envelopeEl.classList.remove('shake', 'thud');
    void envelopeEl.offsetWidth;
    envelopeEl.classList.add(name);
  }

  async function showerHearts(impactX, impactY) {
    const shower = document.createElement('div');
    shower.className = 'heart-shower';
    shower.setAttribute('aria-hidden', 'true');
    document.body.appendChild(shower);
    const { width, height } = shower.getBoundingClientRect();
    const spacing = Math.max(58, Math.sqrt(width * height / 104));
    const columns = Math.max(1, Math.ceil(width / spacing));
    const rows = Math.max(1, Math.ceil(height / spacing));
    const cellWidth = width / columns;
    const cellHeight = height / rows;
    const diagonal = Math.hypot(width, height) || 1;
    const colors = ['#A93455', '#C4525A', '#D8738C', '#E8A0B4', '#F5C7D2', '#F8DDCF'];
    const hearts = [];
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const heart = document.createElement('span');
        const targetX = (column + 0.32 + Math.random() * 0.36) * cellWidth;
        const targetY = (row + 0.32 + Math.random() * 0.36) * cellHeight;
        const size = Math.max(cellWidth, cellHeight) * (1.45 + Math.random() * 0.55);
        const distance = Math.hypot(targetX - impactX, targetY - impactY);
        heart.className = 'shower-heart';
        heart.style.left = `${targetX}px`;
        heart.style.top = `${targetY}px`;
        heart.style.animationDelay = `${distance / diagonal * 145 + Math.random() * 35}ms`;
        heart.style.setProperty('--heart-size', `${size}px`);
        heart.style.setProperty('--heart-color', colors[Math.floor(Math.random() * colors.length)]);
        heart.style.setProperty('--impact-x', `${impactX - targetX}px`);
        heart.style.setProperty('--impact-y', `${impactY - targetY}px`);
        heart.style.setProperty('--fall-distance', `${height - targetY + size}px`);
        heart.style.setProperty('--drift', `${(Math.random() - 0.5) * size}px`);
        heart.style.setProperty('--tilt', `${(Math.random() - 0.5) * 66}deg`);
        hearts.push(heart);
      }
    }
    shower.append(...hearts);
    await afterMotion(...hearts);
    shower.remove();
  }

  async function openEnvelope() {
    envelopeScreen.classList.add('is-opening');
    if (reducedMotion.matches) {
      showScreen('letter1');
      return;
    }
    const rect = envelopeEl.getBoundingClientRect();
    playEnvelopeAnimation('thud');
    await showerHearts(rect.left + rect.width / 2, rect.top + rect.height / 2);
    await wait(160);
    envelopeEl.classList.add('is-open');
    await wait(800);

    const paper = envelopeEl.querySelector('.env-letter');
    const paperHeight = paper.offsetHeight;
    const paperTop = envelopeEl.getBoundingClientRect().top + paper.offsetTop;
    const availableRise = Math.max(0, paperTop - 8);
    paper.style.setProperty('--slide-distance', `${-Math.min(paperHeight * 1.12, availableRise)}px`);
    envelopeEl.classList.add('letter-out');
    await afterMotion(paper);

    const stage = envelopeScreen.getBoundingClientRect();
    const visibleCenter = (Math.max(stage.top, 0) + Math.min(stage.bottom, window.innerHeight)) / 2;
    const paperCenter = envelopeEl.getBoundingClientRect().top + paper.offsetTop + paper.offsetHeight / 2;
    paper.style.setProperty('--unfold-offset', `${visibleCenter - paperCenter}px`);
    envelopeEl.classList.add('is-unfolding');
    envelopeScreen.classList.add('is-unfolding');
    await afterMotion(paper);
    paper.classList.add('is-unfolded');
    await afterMotion(...paper.querySelectorAll('.env-fold'));
    await wait(170);
    revealOpenedLetter();
  }

  envelopeEl.addEventListener('click', () => {
    if (envelopeScreen.classList.contains('is-opening') || transitioning) return;
    envelopeTaps++;
    if (envelopeTaps === 1) {
      aimHint.textContent = 'One more tap to open your letter ♡';
      playEnvelopeAnimation('shake');
      envelopeTapTimer = setTimeout(() => {
        envelopeTaps = 0;
        aimHint.textContent = 'Tap the envelope twice to open it ♡';
      }, 1100);
    } else {
      clearTimeout(envelopeTapTimer);
      envelopeTaps = 0;
      aimHint.textContent = 'Opening your letter…';
      playMusic();
      openEnvelope();
    }
  });

  async function revealOpenedLetter() {
    transitioning = true;
    const first = screens.letter1;
    const nav = first.querySelector('.letter-nav');
    prepareTyping(first);
    envelopeScreen.style.top = `${envelopeScreen.getBoundingClientRect().top}px`;
    envelopeScreen.inert = true;
    envelopeScreen.classList.add('is-handing-off');
    first.inert = true;
    first.classList.add('active');
    window.scrollTo({ top: 0, behavior: 'instant' });
    await afterMotion(envelopeScreen);
    envelopeScreen.classList.remove('active', 'is-handing-off');
    envelopeScreen.style.top = '';
    musicToggle.classList.add('visible');
    first.inert = false;
    first.focus({ preventScroll: true });
    queueTyping(nav, 200);
    transitioning = false;
  }

  // ===== Init =====
  createFloatingHearts();
  createSparkles();
})();
