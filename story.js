(() => {
  "use strict";

  const shell = document.querySelector(".story-shell");
  const stack = document.querySelector(".scene-stack");
  const scenes = [...document.querySelectorAll(".scene")];
  const currentLabel = document.querySelector(".progress-current");
  const progressBar = document.querySelector(".progress div i");
  const progressAside = document.querySelector(".progress");
  const hint = document.querySelector(".continue-hint");
  const hintIndex = hint.querySelector(".continue-index");
  const hintLabel = hint.querySelector(".continue-label");
  const live = document.querySelector(".sr-only");
  const soundButton = document.querySelector(".sound-toggle");
  const playButton = document.querySelector(".play-toggle");
  const previousButton = document.querySelector(".previous-scene");
  const nextButton = document.querySelector(".next-scene");
  const statusLabel = document.querySelector(".scene-status");
  const enterWithSound = document.querySelector(".enter-with-sound");
  const enterSilent = document.querySelector(".enter-silent");
  const entryGate = document.querySelector(".entry-gate");
  const finalScene = scenes.at(-1);
  const finalBefore = finalScene.querySelector(".final-before");
  const finalAfter = finalScene.querySelector(".final-after");
  const editorialDesktop = window.matchMedia(
    "(min-width: 901px) and (min-height: 620px)",
  );
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const durations = [
    7600, 8200, 7600, 8200, 8200, 9500, 11000, 8000, 9200, 8200, 10500,
  ];
  const chords = [
    [196, 246.94, 293.66],
    [220, 261.63, 329.63],
    [174.61, 220, 261.63],
    [164.81, 207.65, 246.94],
    [196, 246.94, 311.13],
    [220, 277.18, 329.63],
    [174.61, 220, 277.18],
    [196, 246.94, 329.63],
    [220, 293.66, 369.99],
    [246.94, 311.13, 392],
    [261.63, 329.63, 392],
    [293.66, 369.99, 440],
  ];

  let current = 0;
  let started = false;
  let paused = false;
  let finished = false;
  let transitioning = false;
  let timer = 0;
  let transitionTimer = 0;
  let wheelTotal = 0;
  let wheelReset = 0;
  let touchStart = null;
  let suppressClickUntil = 0;
  let messageCycleTimer = 0;
  let audioContext = null;
  let masterGain = null;
  let soundOn = false;
  let ambienceStarted = false;
  let wheelCooldownUntil = 0;

  const isControl = (target) =>
    Boolean(
      target.closest("button, a, input, textarea, select, [data-no-nav]"),
    );

  function createSceneCues() {
    scenes.forEach((scene, index) => {
      const cue = document.createElement("div");
      const direction = document.createElement("span");
      const number = document.createElement("b");
      const label = document.createElement("em");
      const title = document.createElement("small");
      const line = document.createElement("i");

      cue.className = "scene-cue";
      cue.setAttribute("aria-hidden", "true");
      direction.className = "scene-cue-direction";
      number.textContent = String(index + 1).padStart(2, "0");
      label.textContent =
        scene.querySelector(".chapter-label")?.textContent?.trim() ?? "故事";
      title.textContent = scene.querySelector("h1")?.textContent?.trim() ?? "";
      cue.append(direction, number, label, title, line);
      scene.append(cue);
    });
  }

  createSceneCues();

  function setSceneAccessibility() {
    scenes.forEach((scene, index) => {
      const active = index === current;
      if (!active && scene.contains(document.activeElement))
        soundButton.focus({ preventScroll: true });
      scene.classList.toggle("is-active", active);
      scene.setAttribute("aria-hidden", String(!active));
      scene.inert = !active;
      if (active) scene.setAttribute("aria-current", "step");
      else scene.removeAttribute("aria-current");
    });
  }

  function updateStatus() {
    const atFinal = current === scenes.length - 1;
    const label = finished
      ? "故事仍在继续"
      : atFinal
        ? "等待你的回应"
        : paused
          ? "已暂停"
          : "自动播放中";

    statusLabel.textContent = label;
    playButton.disabled = !started || atFinal || finished;
    soundButton.disabled = !started;
    playButton.setAttribute("aria-pressed", String(paused));
    playButton.setAttribute(
      "aria-label",
      paused ? "继续自动播放" : "暂停自动播放",
    );
    playButton.querySelector("span").textContent = paused ? "继续" : "暂停";
    shell.classList.toggle("is-paused", paused);
    shell.classList.toggle("is-finished", finished);
  }

  function render({ announce = true } = {}) {
    stack.style.setProperty("--scene-index", String(current));
    setSceneAccessibility();

    currentLabel.textContent = String(current + 1).padStart(2, "0");
    progressBar.style.height = `${((current + 1) / scenes.length) * 100}%`;
    progressAside.setAttribute(
      "aria-label",
      `故事进度：第 ${current + 1} 幕，共 ${scenes.length} 幕`,
    );
    previousButton.disabled = !started || current === 0 || finished;
    nextButton.disabled = !started || current === scenes.length - 1 || finished;
    hint.classList.toggle("hidden", current === scenes.length - 1);
    if (current < scenes.length - 1) {
      const nextScene = scenes[current + 1];
      hintIndex.textContent = String(current + 2).padStart(2, "0");
      hintLabel.textContent =
        nextScene.querySelector(".chapter-label")?.textContent?.trim() ??
        "下一幕";
    }
    updateStatus();

    if (announce) {
      const chapter =
        scenes[current].querySelector(".chapter-label")?.textContent ?? "故事";
      const heading = scenes[current].querySelector("h1")?.textContent ?? "";
      live.textContent = `${chapter}：${heading}`;
    }

    if (
      current === 6 &&
      !paused &&
      !scenes[6].classList.contains("message-revealed")
    )
      startMessageCycle();
    else stopMessageCycle();
  }

  function clearStoryTimer() {
    window.clearTimeout(timer);
    timer = 0;
    shell.classList.remove("is-playing");
  }

  function schedule(extraTime = 0) {
    clearStoryTimer();
    if (
      !started ||
      paused ||
      finished ||
      current >= scenes.length - 1 ||
      document.hidden
    )
      return;

    const duration = durations[current] + extraTime;
    shell.style.setProperty("--scene-duration", `${duration}ms`);
    void document.querySelector(".story-controls p").offsetWidth;
    shell.classList.add("is-playing");
    timer = window.setTimeout(() => move(1, "autoplay"), duration);
  }

  function move(direction, source = "manual") {
    goTo(current + direction, source);
  }

  const wait = (duration) =>
    new Promise((resolve) => window.setTimeout(resolve, duration));

  function waitForStackTransition() {
    if (reducedMotion.matches) return wait(20);

    return new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(fallback);
        stack.removeEventListener("transitionend", onTransitionEnd);
        stack.removeEventListener("transitioncancel", onTransitionEnd);
        resolve();
      };
      const onTransitionEnd = (event) => {
        if (event.target === stack && event.propertyName === "transform")
          finish();
      };
      const fallback = window.setTimeout(finish, 1420);
      stack.addEventListener("transitionend", onTransitionEnd);
      stack.addEventListener("transitioncancel", onTransitionEnd);
    });
  }

  function clearTransitionRoles(outgoing, incoming) {
    outgoing.classList.remove("is-outgoing");
    incoming.classList.remove("is-incoming");
    shell.classList.remove("is-transitioning");
    shell.removeAttribute("data-direction");
    shell.removeAttribute("data-phase");
  }

  async function goTo(target, source = "manual") {
    if (!started || transitioning || finished) return;
    const next = Math.max(0, Math.min(scenes.length - 1, target));
    if (next === current) return;

    clearStoryTimer();
    stopMessageCycle();
    transitioning = true;
    shell.classList.add("is-transitioning");

    if (!editorialDesktop.matches) {
      current = next;
      render();
      playMotif(current, source === "autoplay" ? 0.78 : 1);
      schedule();

      const transitionDuration = reducedMotion.matches ? 30 : 930;
      window.clearTimeout(transitionTimer);
      transitionTimer = window.setTimeout(() => {
        transitioning = false;
        shell.classList.remove("is-transitioning");
      }, transitionDuration);
      return;
    }

    const from = current;
    const outgoing = scenes[from];
    const incoming = scenes[next];
    const direction = next > from ? "forward" : "backward";
    const isJump = Math.abs(next - from) > 1;

    shell.dataset.direction = direction;
    shell.dataset.phase = "prepare";
    incoming.classList.remove("has-transitioned-in");
    outgoing.classList.add("is-outgoing");
    incoming.classList.add("is-incoming");

    await wait(reducedMotion.matches ? 0 : source === "autoplay" ? 220 : 180);

    if (isJump) {
      shell.dataset.phase = "jump";
      void stack.offsetHeight;
      stack.style.setProperty("--scene-index", String(next));
      current = next;
      render();
      playMotif(current, source === "autoplay" ? 0.78 : 1);
      await wait(reducedMotion.matches ? 0 : 80);
    } else {
      shell.dataset.phase = "move";
      stack.style.setProperty("--scene-index", String(next));
      playMotif(next, source === "autoplay" ? 0.78 : 1);
      await waitForStackTransition();
      incoming.classList.add("has-transitioned-in");
      current = next;
      render();
    }

    shell.dataset.phase = "settle";
    await wait(reducedMotion.matches ? 0 : 120);
    clearTransitionRoles(outgoing, incoming);
    transitioning = false;
    wheelCooldownUntil = performance.now() + 260;
    schedule();
  }

  async function createAudio() {
    if (audioContext) {
      if (audioContext.state === "suspended") await audioContext.resume();
      return;
    }

    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    audioContext = new AudioCtor();
    masterGain = audioContext.createGain();
    masterGain.gain.value = 0.0001;
    masterGain.connect(audioContext.destination);
    startAmbience();
    await audioContext.resume();
  }

  function startAmbience() {
    if (!audioContext || !masterGain || ambienceStarted) return;
    ambienceStarted = true;

    const seconds = 3;
    const buffer = audioContext.createBuffer(
      1,
      audioContext.sampleRate * seconds,
      audioContext.sampleRate,
    );
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = last * 0.985 + white * 0.015;
      data[i] = last * 2.1;
    }

    const wind = audioContext.createBufferSource();
    const windFilter = audioContext.createBiquadFilter();
    const windGain = audioContext.createGain();
    wind.buffer = buffer;
    wind.loop = true;
    windFilter.type = "lowpass";
    windFilter.frequency.value = 760;
    windFilter.Q.value = 0.6;
    windGain.gain.value = 0.075;
    wind.connect(windFilter).connect(windGain).connect(masterGain);
    wind.start();

    [55, 82.41].forEach((frequency, index) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = index ? "sine" : "triangle";
      oscillator.frequency.value = frequency;
      oscillator.detune.value = index ? -7 : 5;
      gain.gain.value = index ? 0.018 : 0.012;
      oscillator.connect(gain).connect(masterGain);
      oscillator.start();
    });
  }

  function playMotif(step, strength = 1) {
    if (!soundOn || !audioContext || !masterGain) return;
    const now = audioContext.currentTime;
    const notes = chords[step % chords.length];

    notes.forEach((frequency, index) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const filter = audioContext.createBiquadFilter();
      oscillator.type = index === 0 ? "triangle" : "sine";
      oscillator.frequency.value = frequency;
      oscillator.detune.value = (index - 1) * 4;
      filter.type = "lowpass";
      filter.frequency.value = 1200;
      gain.gain.setValueAtTime(0.0001, now + index * 0.08);
      gain.gain.exponentialRampToValueAtTime(
        0.028 * strength,
        now + 0.42 + index * 0.08,
      );
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.8 + index * 0.12);
      oscillator.connect(filter).connect(gain).connect(masterGain);
      oscillator.start(now + index * 0.08);
      oscillator.stop(now + 4.1 + index * 0.12);
    });
  }

  async function setSound(nextState) {
    if (nextState) {
      await createAudio();
      if (!audioContext || !masterGain) return;
      soundOn = true;
      const now = audioContext.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(
        Math.max(masterGain.gain.value, 0.0001),
        now,
      );
      masterGain.gain.exponentialRampToValueAtTime(0.72, now + 1.2);
      playMotif(current, 0.7);
    } else {
      soundOn = false;
      if (audioContext && masterGain) {
        const now = audioContext.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(
          Math.max(masterGain.gain.value, 0.0001),
          now,
        );
        masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
      }
    }

    soundButton.setAttribute("aria-pressed", String(soundOn));
    soundButton.setAttribute("aria-label", soundOn ? "关闭声音" : "开启声音");
    soundButton.querySelector("i").classList.toggle("sound-on", soundOn);
    soundButton.querySelector("span").textContent = soundOn ? "已开" : "声音";
  }

  async function startStory(withSound) {
    if (started) return;
    started = true;
    enterWithSound.disabled = true;
    enterSilent.disabled = true;
    if (withSound) {
      try {
        await setSound(true);
      } catch {
        soundOn = false;
        soundButton.setAttribute("aria-pressed", "false");
        soundButton.setAttribute("aria-label", "开启声音");
        soundButton.querySelector("i").classList.remove("sound-on");
        soundButton.querySelector("span").textContent = "声音";
      }
    }
    entryGate.inert = true;
    entryGate.setAttribute("aria-hidden", "true");
    shell.classList.add("has-started");
    shell.classList.remove("is-gated");
    render();
    playMotif(0, 0.72);
    schedule();
  }

  function togglePause() {
    if (!started || transitioning || current === scenes.length - 1 || finished)
      return;
    paused = !paused;
    if (paused) {
      clearStoryTimer();
      stopMessageCycle();
    }
    updateStatus();
    if (!paused) {
      if (current === 6 && !scenes[6].classList.contains("message-revealed"))
        startMessageCycle();
      schedule();
    }
  }

  function stopMessageCycle() {
    window.clearInterval(messageCycleTimer);
    messageCycleTimer = 0;
  }

  function startMessageCycle() {
    stopMessageCycle();
    const span = scenes[6].querySelector(".phone-line span");
    const messages = ["到家了吗？", "今晚的风很好。", "还没睡吗？"];
    let index = 0;
    span.textContent = messages[index];
    messageCycleTimer = window.setInterval(() => {
      if (current !== 6) return;
      index = (index + 1) % messages.length;
      span.style.animation = "none";
      span.textContent = messages[index];
      void span.offsetWidth;
      span.style.animation = "";
    }, 4200);
  }

  function bindHold(button, duration, onComplete) {
    let frame = 0;
    let startAt = 0;
    let complete = false;

    const reset = () => {
      if (complete) return;
      window.cancelAnimationFrame(frame);
      frame = 0;
      button.classList.remove("is-holding");
      button.style.setProperty("--hold-progress", "0%");
    };

    const tick = (time) => {
      const progress = Math.min(1, (time - startAt) / duration);
      button.style.setProperty("--hold-progress", `${progress * 100}%`);
      if (progress >= 1) {
        complete = true;
        button.classList.remove("is-holding");
        onComplete();
        return;
      }
      frame = window.requestAnimationFrame(tick);
    };

    const begin = (event) => {
      if (complete || button.disabled) return;
      if (event.type === "keydown" && ![" ", "Enter"].includes(event.key))
        return;
      if (event.type === "keydown" && event.repeat) return;
      event.preventDefault();
      if (event.type === "keydown" && event.key === "Enter") {
        complete = true;
        button.style.setProperty("--hold-progress", "100%");
        onComplete();
        return;
      }
      startAt = performance.now();
      button.classList.add("is-holding");
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(tick);
    };

    button.addEventListener("pointerdown", begin);
    button.addEventListener("pointerup", reset);
    button.addEventListener("pointercancel", reset);
    button.addEventListener("pointerleave", reset);
    button.addEventListener("keydown", begin);
    button.addEventListener("keyup", reset);
    button.addEventListener("contextmenu", (event) => event.preventDefault());
    return () => {
      complete = false;
      reset();
    };
  }

  function revealFinal() {
    if (finished) return;
    finished = true;
    clearStoryTimer();
    finalScene.classList.add("is-revealed");
    finalBefore.setAttribute("aria-hidden", "true");
    finalBefore.inert = true;
    finalAfter.setAttribute("aria-hidden", "false");
    finalAfter.inert = false;
    updateStatus();
    live.textContent = "我爱你。不只今晚，是每一个想和你一起醒来的明天。";
    playMotif(11, 1.35);
    if (navigator.vibrate) navigator.vibrate([35, 45, 70]);
    window.setTimeout(
      () =>
        finalScene
          .querySelector(".replay-button")
          .focus({ preventScroll: true }),
      1350,
    );
  }

  const resetFinalHold = bindHold(
    finalScene.querySelector(".final-hold"),
    1600,
    revealFinal,
  );
  const resetMessageHold = bindHold(
    scenes[6].querySelector(".message-hold"),
    1150,
    () => {
      const messageScene = scenes[6];
      messageScene.classList.add("message-revealed");
      messageScene.querySelector(".message-hold").disabled = true;
      messageScene
        .querySelector(".scene-content .copy")
        .setAttribute("aria-hidden", "true");
      messageScene
        .querySelector(".phone-line")
        .setAttribute("aria-hidden", "true");
      messageScene.querySelector(".unsent").setAttribute("aria-hidden", "true");
      stopMessageCycle();
      live.textContent = "没发出的那句话是：其实，我只是很想你。";
      playMotif(6, 1.05);
      schedule(5200);
    },
  );

  function resetStoryState() {
    const messageScene = scenes[6];
    const memoryCaption = scenes[5].querySelector(".memory-caption");
    const futureCaption = scenes[10].querySelector(".future-caption");

    messageScene.classList.remove("message-revealed");
    messageScene.querySelector(".message-hold").disabled = false;
    messageScene
      .querySelector(".scene-content .copy")
      .removeAttribute("aria-hidden");
    messageScene.querySelector(".phone-line").removeAttribute("aria-hidden");
    messageScene.querySelector(".unsent").removeAttribute("aria-hidden");
    messageScene.querySelector(".phone-line span").textContent = "到家了吗？";
    resetMessageHold();

    document.querySelectorAll(".fragment-card").forEach((card) => {
      card.setAttribute("aria-pressed", "false");
    });
    memoryCaption.textContent = "轻触四个暗号，看看心动藏在哪里";
    memoryCaption.classList.remove("has-detail");

    document.querySelectorAll(".future-card").forEach((card) => {
      card.classList.remove("is-open");
      card.setAttribute("aria-pressed", "false");
    });
    futureCaption.textContent = "选一张明信片，偷看我们的某个以后";
    futureCaption.classList.remove("has-detail");

    finalScene.classList.remove("is-revealed");
    finalBefore.setAttribute("aria-hidden", "false");
    finalBefore.inert = false;
    finalAfter.setAttribute("aria-hidden", "true");
    finalAfter.inert = true;
    resetFinalHold();
    finished = false;
    shell.classList.remove("is-finished");
  }

  document.querySelectorAll(".fragment-card").forEach((card) => {
    card.addEventListener("click", () => {
      document
        .querySelectorAll(".fragment-card")
        .forEach((item) => item.setAttribute("aria-pressed", "false"));
      card.setAttribute("aria-pressed", "true");
      const caption = scenes[5].querySelector(".memory-caption");
      caption.textContent = card.dataset.detail;
      caption.classList.add("has-detail");
      playMotif(5, 0.48);
      schedule(4300);
    });
  });

  document.querySelectorAll(".future-card").forEach((card) => {
    card.addEventListener("click", () => {
      document.querySelectorAll(".future-card").forEach((item) => {
        const active = item === card;
        item.classList.toggle("is-open", active);
        item.setAttribute("aria-pressed", String(active));
      });
      const caption = scenes[10].querySelector(".future-caption");
      caption.textContent = card.dataset.detail;
      caption.classList.add("has-detail");
      playMotif(10, 0.52);
      schedule(4300);
    });
  });

  enterWithSound.addEventListener("click", () => startStory(true));
  enterSilent.addEventListener("click", () => startStory(false));
  soundButton.addEventListener("click", () => setSound(!soundOn));
  playButton.addEventListener("click", togglePause);
  previousButton.addEventListener("click", () => move(-1));
  nextButton.addEventListener("click", () => move(1));

  finalScene
    .querySelector(".replay-button")
    .addEventListener("click", async () => {
      paused = false;
      finished = false;
      shell.classList.remove("is-finished");
      await goTo(0, "replay");
      resetStoryState();
    });

  window.addEventListener(
    "wheel",
    (event) => {
      if (!started || finished || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      if (performance.now() < wheelCooldownUntil) return;
      wheelTotal += event.deltaY;
      window.clearTimeout(wheelReset);
      wheelReset = window.setTimeout(() => {
        wheelTotal = 0;
      }, 150);
      if (Math.abs(wheelTotal) >= 55) {
        const direction = wheelTotal > 0 ? 1 : -1;
        wheelTotal = 0;
        move(direction);
      }
    },
    { passive: false },
  );

  window.addEventListener("keydown", (event) => {
    if (!started) return;
    const editing = event.target.closest(
      "input, textarea, select, [contenteditable]",
    );
    if (
      editing ||
      (isControl(event.target) && [" ", "Enter"].includes(event.key))
    )
      return;
    if (
      event.repeat &&
      [
        "ArrowDown",
        "ArrowRight",
        "PageDown",
        " ",
        "ArrowUp",
        "ArrowLeft",
        "PageUp",
      ].includes(event.key)
    )
      return;
    if (["ArrowDown", "ArrowRight", "PageDown", " "].includes(event.key)) {
      event.preventDefault();
      move(1);
    } else if (["ArrowUp", "ArrowLeft", "PageUp"].includes(event.key)) {
      event.preventDefault();
      move(-1);
    } else if (event.key === "Home") {
      event.preventDefault();
      goTo(0);
    } else if (event.key === "End" && !finished) {
      event.preventDefault();
      goTo(scenes.length - 1);
    } else if (event.key.toLowerCase() === "p") {
      togglePause();
    }
  });

  shell.addEventListener("click", (event) => {
    if (
      !started ||
      finished ||
      isControl(event.target) ||
      Date.now() < suppressClickUntil
    )
      return;
    move(event.clientX < window.innerWidth * 0.18 ? -1 : 1);
  });

  shell.addEventListener(
    "touchstart",
    (event) => {
      if (!started || finished || isControl(event.target)) return;
      const touch = event.touches[0];
      if (!touch) return;
      touchStart = { x: touch.clientX, y: touch.clientY };
    },
    { passive: true },
  );

  shell.addEventListener(
    "touchend",
    (event) => {
      if (!touchStart || isControl(event.target)) {
        touchStart = null;
        return;
      }
      const touch = event.changedTouches[0];
      if (!touch) return;
      const deltaX = touch.clientX - touchStart.x;
      const deltaY = touch.clientY - touchStart.y;
      suppressClickUntil = Date.now() + 550;
      touchStart = null;
      if (Math.abs(deltaY) > 38) move(deltaY < 0 ? 1 : -1);
      else if (Math.abs(deltaX) > 52) move(deltaX < 0 ? 1 : -1);
      else move(1);
    },
    { passive: true },
  );

  shell.addEventListener(
    "touchcancel",
    () => {
      touchStart = null;
    },
    { passive: true },
  );

  window.addEventListener(
    "pointermove",
    (event) => {
      if (!started || transitioning || event.pointerType === "touch") return;
      const x = (event.clientX / window.innerWidth - 0.5) * -8;
      const y = (event.clientY / window.innerHeight - 0.5) * -6;
      shell.style.setProperty("--parallax-x", `${x}px`);
      shell.style.setProperty("--parallax-y", `${y}px`);
    },
    { passive: true },
  );

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      clearStoryTimer();
      stopMessageCycle();
    } else {
      if (current === 6 && !paused) startMessageCycle();
      schedule();
    }
  });

  let resizeTimer = 0;
  window.addEventListener(
    "resize",
    () => {
      shell.classList.add("is-resizing");
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(
        () => shell.classList.remove("is-resizing"),
        180,
      );
    },
    { passive: true },
  );

  render({ announce: false });
})();
