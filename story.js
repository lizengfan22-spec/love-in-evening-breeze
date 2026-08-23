document.documentElement.classList.add("js");

const root = document.documentElement;
const hero = document.querySelector(".hero");
const heroWorld = document.querySelector(".hero-world");
const paper = document.querySelector(".paper");
const encounter = document.querySelector(".encounter");
const finalScroll = document.querySelector(".final-scroll");
const afterword = document.querySelector(".afterword");
const messageDrafts = document.querySelector(".message-drafts");
const messageReplay = document.querySelector(".message-replay");
const truthAction = document.querySelector(".truth-action");
const truthTrigger = document.querySelector(".truth-trigger");
const truthPanel = document.querySelector(".truth-panel");
const messageStatus = document.querySelector("[data-message-status]");
const storyAudio = document.querySelector("#storyAudio");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));

/*
 * 音乐留口：默认 data-track 为空，因此不会请求、不会播放。
 * 以后只需把音乐放进 assets，并在 HTML 的 data-track 中写相对路径。
 */
const futureTrack = storyAudio?.dataset.track?.trim();
if (futureTrack) storyAudio.src = futureTrack;

if (!reducedMotion && "IntersectionObserver" in window) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-visible");
      observer.unobserve(entry.target);
    });
  }, {
    threshold: 0.12,
    rootMargin: "0px 0px -10% 0px"
  });

  document.querySelectorAll(".reveal").forEach((element) => revealObserver.observe(element));
} else {
  document.querySelectorAll(".reveal").forEach((element) => element.classList.add("is-visible"));
}

let messageTimers = [];
let messagePlayed = false;
let truthHoldTimer = 0;

function clearMessageTimers() {
  messageTimers.forEach(window.clearTimeout);
  messageTimers = [];
}

function cancelTruthHold() {
  window.clearTimeout(truthHoldTimer);
  truthHoldTimer = 0;
  truthTrigger?.classList.remove("is-holding");
}

function resetMessages() {
  clearMessageTimers();
  cancelTruthHold();
  if (!messageDrafts) return;
  messageDrafts.dataset.state = "idle";
  messageDrafts.querySelectorAll(".draft").forEach((draft) => {
    draft.classList.remove("deleted");
    draft.removeAttribute("aria-hidden");
  });
  truthTrigger?.classList.remove("is-holding");
  if (truthTrigger) {
    truthTrigger.disabled = true;
    truthTrigger.setAttribute("aria-expanded", "false");
  }
  truthAction?.setAttribute("aria-hidden", "true");
  truthPanel?.setAttribute("aria-hidden", "true");
  if (messageReplay) messageReplay.hidden = true;
  if (messageStatus) messageStatus.textContent = "";
}

function prepareTruth() {
  if (!messageDrafts || messageDrafts.dataset.state === "revealed") return;
  messageDrafts.dataset.state = "ready";
  truthTrigger?.removeAttribute("disabled");
  truthAction?.setAttribute("aria-hidden", "false");
  if (messageStatus) messageStatus.textContent = "三句话已经删掉。可以找回真正想说的话。";
}

function revealTruth() {
  if (!messageDrafts || messageDrafts.dataset.state !== "ready") return;
  cancelTruthHold();
  messageDrafts.dataset.state = "revealed";
  if (truthTrigger) {
    truthTrigger.disabled = true;
    truthTrigger.setAttribute("aria-expanded", "true");
  }
  truthAction?.setAttribute("aria-hidden", "true");
  truthPanel?.setAttribute("aria-hidden", "false");
  if (messageReplay) messageReplay.hidden = false;
  if (messageStatus) messageStatus.textContent = "其实，我只是很想你。这一次，没有删掉。";
}

function playMessages() {
  if (!messageDrafts) return;
  resetMessages();
  const drafts = [...messageDrafts.querySelectorAll(".draft")];

  drafts.forEach((draft, index) => {
    messageTimers.push(window.setTimeout(() => {
      draft.classList.add("deleted");
      messageTimers.push(window.setTimeout(() => {
        draft.setAttribute("aria-hidden", "true");
      }, 560));
    }, 780 + index * 760));
  });

  messageTimers.push(window.setTimeout(() => {
    prepareTruth();
  }, 780 + (drafts.length - 1) * 760 + 720));
}

if (messageDrafts && !reducedMotion && "IntersectionObserver" in window) {
  const messageObserver = new IntersectionObserver((entries) => {
    const entry = entries[0];
    if (!entry.isIntersecting || messagePlayed) return;
    messagePlayed = true;
    playMessages();
    messageObserver.unobserve(messageDrafts);
  }, { threshold: 0.38 });

  messageObserver.observe(messageDrafts);
} else if (messageDrafts) {
  resetMessages();
  messageDrafts.querySelectorAll(".draft").forEach((draft) => {
    draft.classList.add("deleted");
    draft.setAttribute("aria-hidden", "true");
  });
  prepareTruth();
}

messageReplay?.addEventListener("click", playMessages);

function startTruthHold() {
  if (!truthTrigger || truthTrigger.disabled || messageDrafts?.dataset.state !== "ready") return;
  cancelTruthHold();
  truthTrigger.classList.add("is-holding");
  truthHoldTimer = window.setTimeout(revealTruth, 650);
}

truthTrigger?.addEventListener("pointerdown", startTruthHold);
truthTrigger?.addEventListener("pointerup", cancelTruthHold);
truthTrigger?.addEventListener("pointercancel", cancelTruthHold);
truthTrigger?.addEventListener("lostpointercapture", cancelTruthHold);
truthTrigger?.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") startTruthHold();
});
truthTrigger?.addEventListener("keyup", (event) => {
  if (event.key === "Enter" || event.key === " ") cancelTruthHold();
});
truthTrigger?.addEventListener("blur", cancelTruthHold);
truthTrigger?.addEventListener("click", revealTruth);

const shardField = document.querySelector(".final-shards");
if (shardField && !reducedMotion) {
  const fragment = document.createDocumentFragment();
  const count = 18;

  for (let index = 0; index < count; index += 1) {
    const shard = document.createElement("i");
    const angle = (Math.PI * 2 * index) / count + (index % 5) * 0.09;
    const distance = 150 + (index % 11) * 24;
    shard.style.setProperty("--size", `${7 + (index % 7) * 2.2}px`);
    shard.style.setProperty("--dx", `${Math.cos(angle) * distance}px`);
    shard.style.setProperty("--dy", `${Math.sin(angle) * distance * 0.58 + (index % 4) * 15}px`);
    shard.style.setProperty("--rot", `${(index % 2 ? -1 : 1) * (150 + index * 19)}deg`);
    shard.style.setProperty("--delay", `${(index % 9) * 0.018}s`);
    fragment.appendChild(shard);
  }

  shardField.appendChild(fragment);
}

const siteHeader = document.querySelector(".site-header");
const pageProgress = document.querySelector(".page-progress");
const duskCard = encounter?.querySelector(".dusk-card");
const finalStage = finalScroll?.querySelector(".final-stage");

let ticking = false;
let finalBurst = false;
let needsMeasure = true;
let metrics = null;
const lastWritten = {
  page: "",
  hero: "",
  meet: "",
  final: "",
  onPaper: null
};

function documentRect(element) {
  if (!element) return null;
  const rect = element.getBoundingClientRect();
  const top = rect.top + window.scrollY;
  return { top, bottom: top + rect.height, height: rect.height };
}

function measureLayout() {
  const viewportHeight = window.innerHeight;
  metrics = {
    viewportHeight,
    pageRange: Math.max(1, root.scrollHeight - viewportHeight),
    hero: documentRect(hero),
    paper: documentRect(paper),
    encounter: documentRect(encounter),
    final: documentRect(finalScroll),
    afterword: documentRect(afterword)
  };
  needsMeasure = false;
}

function writeProgress(element, property, value, slot) {
  const next = value.toFixed(4);
  if (!element || lastWritten[slot] === next) return;
  lastWritten[slot] = next;
  element.style.setProperty(property, next);
}

function updateScrollEffects() {
  ticking = false;
  if (needsMeasure || !metrics) measureLayout();

  const scrollPosition = window.scrollY;
  const { viewportHeight } = metrics;
  writeProgress(pageProgress, "--page-p", clamp(scrollPosition / metrics.pageRange), "page");

  if (metrics.hero) {
    const progress = clamp((scrollPosition - metrics.hero.top) / Math.max(1, viewportHeight * .78));
    writeProgress(hero, "--hero-p", progress, "hero");
  }

  if (metrics.paper) {
    const onPaper = (scrollPosition >= metrics.paper.top - 72 && scrollPosition < metrics.paper.bottom - 72) ||
      (metrics.afterword && scrollPosition >= metrics.afterword.top - 72);
    if (lastWritten.onPaper !== onPaper) {
      lastWritten.onPaper = onPaper;
      siteHeader?.classList.toggle("on-paper", onPaper);
    }
  }

  if (metrics.encounter) {
    const progress = clamp((scrollPosition + viewportHeight * .32 - metrics.encounter.top) /
      Math.max(1, metrics.encounter.height - viewportHeight * .72));
    writeProgress(duskCard, "--meet", progress, "meet");
  }

  if (metrics.final) {
    const progress = clamp((scrollPosition - metrics.final.top) /
      Math.max(1, metrics.final.height - viewportHeight));
    writeProgress(finalStage, "--final-p", progress, "final");

    if (progress >= .56 && !finalBurst) {
      finalBurst = true;
      finalScroll.classList.add("has-burst");
    } else if (progress < .48 && finalBurst) {
      finalBurst = false;
      finalScroll.classList.remove("has-burst");
    }
  }
}

function requestScrollUpdate() {
  if (ticking) return;
  ticking = true;
  window.requestAnimationFrame(updateScrollEffects);
}

function invalidateLayout() {
  needsMeasure = true;
  requestScrollUpdate();
}

window.addEventListener("scroll", requestScrollUpdate, { passive: true });
window.addEventListener("resize", invalidateLayout, { passive: true });
window.addEventListener("load", invalidateLayout, { once: true });

let pointerFrame = 0;
let pointerRect = null;
let pointerX = 0;
let pointerY = 0;

heroWorld?.addEventListener("pointerenter", () => {
  pointerRect = heroWorld.getBoundingClientRect();
});

heroWorld?.addEventListener("pointermove", (event) => {
  pointerX = event.clientX;
  pointerY = event.clientY;
  if (pointerFrame) return;
  pointerFrame = window.requestAnimationFrame(() => {
    pointerFrame = 0;
    pointerRect ??= heroWorld.getBoundingClientRect();
    const x = Math.round(((pointerX - pointerRect.left) / pointerRect.width) * 200) / 2;
    const y = Math.round(((pointerY - pointerRect.top) / pointerRect.height) * 200) / 2;
    heroWorld.style.setProperty("--mx", `${x}%`);
    heroWorld.style.setProperty("--my", `${y}%`);
  });
});

window.addEventListener("resize", () => { pointerRect = null; }, { passive: true });

if (document.fonts?.ready) document.fonts.ready.then(invalidateLayout);
requestScrollUpdate();
