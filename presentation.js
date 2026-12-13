(() => {
  const root = document.documentElement;
  const header = document.querySelector(".site-header");
  const slides = [...document.querySelectorAll("[data-scene]")];
  const links = [...document.querySelectorAll(".chapter-links a")];
  const player = document.querySelector(".player");
  const previous = document.querySelector("#previous-scene");
  const next = document.querySelector("#next-scene");
  const playerLabel = document.querySelector("#scene-label");
  const playerCount = document.querySelector("#chapter-count");
  const chapterTotal = links.length;
  const story = document.querySelector("#boat-trip");
  const population = document.querySelector(".population");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const byId = new Map(slides.map((slide, i) => [slide.id, i]));

  let current = 0;
  let traveling = false;
  let observer;

  function prepareClosing() {
    const title = document.querySelector("#thanks-title");
    title.setAttribute("aria-label", title.innerText.trim().replace(/\s+/g, " "));
    let beat = 0;
    for (const word of title.querySelectorAll(".closing-word")) {
      word.setAttribute("aria-hidden", "true");
      word.replaceChildren(...Array.from(word.textContent, (character) => {
        const letter = document.createElement("span");
        letter.textContent = character;
        letter.style.setProperty("--beat", beat++);
        return letter;
      }));
    }
  }

  function animate(duration, render) {
    const start = performance.now();
    return new Promise((resolve) => {
      function frame(now) {
        const t = reduceMotion.matches ? 1 : Math.max(0, Math.min(1, (now - start) / duration));
        render(t);
        if (t < 1) requestAnimationFrame(frame);
        else resolve();
      }
      requestAnimationFrame(frame);
    });
  }

  async function countResidents() {
    const label = population.firstElementChild;
    const total = Number(label.textContent.replaceAll(",", ""));
    const format = new Intl.NumberFormat("en-US");
    const digits = document.createElement("span");
    digits.setAttribute("aria-hidden", "true");
    digits.textContent = "0";
    population.append(digits);
    label.classList.add("visually-hidden");
    population.classList.add("is-counted");
    await animate(1200, (t) => {
      // Let the map come into view before starting the count.
      const progress = Math.max(0, (t - 0.3) / 0.7);
      digits.textContent = format.format(Math.round(total * (1 - (1 - progress) ** 3)));
    });
    label.classList.remove("visually-hidden");
    digits.remove();
  }

  function showControls(index) {
    slides[current].classList.remove("is-current");
    current = index;
    const slide = slides[index];
    const chapter = Number(slide.dataset.chapter || 0);
    const anchor = slide.dataset.chapterLink || slide.id;

    slide.classList.add("is-current");
    header.style.setProperty("--progress", index / (slides.length - 1));
    if (slide.contains(population) && !population.classList.contains("is-counted") && !reduceMotion.matches) {
      countResidents();
    }

    player.hidden = index === 0;
    previous.disabled = index === 0;
    next.disabled = index === slides.length - 1;
    playerLabel.textContent = slide.dataset.label || "";
    playerCount.hidden = chapter === 0;
    playerCount.textContent = `${chapter} / ${chapterTotal}`;
    playerCount.setAttribute("aria-label", `Chapter ${chapter} of ${chapterTotal}`);

    for (const link of links) {
      if (link.hash === `#${anchor}`) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
  }

  function viewLine() {
    const top = header.offsetHeight;
    return Math.min(window.innerHeight - 1, Math.round(top + (window.innerHeight - top) * 0.4));
  }

  function readScrollPosition() {
    if (traveling) return;
    const line = viewLine();
    const index = slides.findIndex((slide) => {
      const rect = slide.getBoundingClientRect();
      return rect.top <= line && rect.bottom > line;
    });
    if (index < 0) return;

    if (index !== current) showControls(index);
    if (slides[index] === story) story.classList.add("is-told");
  }

  function watchChapters() {
    observer?.disconnect();
    if ("IntersectionObserver" in window) {
      const line = viewLine();
      const rest = window.innerHeight - line - 1;
      observer = new IntersectionObserver(readScrollPosition, {
        rootMargin: `-${line}px 0px -${rest}px 0px`,
      });
      slides.forEach((slide) => observer.observe(slide));
    }
    readScrollPosition();
  }

  function syncHash() {
    const hash = `#${slides[current].id}`;
    if (location.hash === hash) return;
    try {
      window.history.replaceState(null, "", hash);
    } catch {
      // Chapter movement still works in browsers that restrict file URL history.
    }
  }

  async function present(index, { focusHeading = true } = {}) {
    if (traveling || index < 0 || index >= slides.length) return;
    const slide = slides[index];
    const align = () => slide.scrollIntoView({ behavior: "instant", block: "start" });
    const skipScenes = Math.abs(index - current) > 1;
    const controlWillHide = player.contains(document.activeElement) && index === 0;
    const controlWillDisable = document.activeElement === next && index === slides.length - 1;

    function select() {
      if (current !== index) showControls(index);
      if (focusHeading || controlWillHide || controlWillDisable) {
        slide.querySelector("h1, h2")?.focus({ preventScroll: true });
      }
      syncHash();
    }

    traveling = true;
    try {
      // Crossfade long jumps instead of flashing through every chapter in between.
      if (skipScenes && !reduceMotion.matches && document.startViewTransition) {
        await document.startViewTransition(() => {
          select();
          align();
        }).finished;
      } else {
        select();
        const start = window.scrollY;
        const distance = slide.getBoundingClientRect().top - header.offsetHeight;
        if (!reduceMotion.matches && Math.abs(distance) > 1) {
          const duration = parseFloat(getComputedStyle(root).getPropertyValue("--dur-slide")) || 700;
          root.classList.add("is-traveling");
          await animate(duration, (t) => {
            const easing = t * t * (3 - 2 * t);
            window.scrollTo(0, start + distance * easing);
          });
        }
      }
      // Recheck the target after layout changes during either kind of transition.
      if (Math.abs(slide.getBoundingClientRect().top - header.offsetHeight) > 1) align();
    } finally {
      root.classList.remove("is-traveling");
      traveling = false;
      readScrollPosition();
    }
  }

  // Oversized slides and the credits need native scrolling up to their edges.
  function distanceToEdge(direction) {
    const rect = slides[current].getBoundingClientRect();
    return direction > 0 ? rect.bottom - window.innerHeight : header.offsetHeight - rect.top;
  }

  let lastWheel = 0;
  let wheelDelta = 0;
  let wheelConsumed = false;

  window.addEventListener("wheel", (event) => {
    if (event.defaultPrevented || !event.cancelable || event.ctrlKey || event.metaKey ||
        event.altKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;

    // A trackpad keeps sending deltas after the fingers lift, even past arrival.
    const direction = Math.sign(event.deltaY);
    if (event.timeStamp - lastWheel > 160 || direction !== Math.sign(wheelDelta)) {
      wheelConsumed = false;
      wheelDelta = 0;
    }
    lastWheel = event.timeStamp;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1;
    const delta = event.deltaY * unit;
    wheelDelta += delta;

    if (traveling || wheelConsumed) {
      event.preventDefault();
      wheelConsumed = true;
      return;
    }
    if (!slides[current + direction]) return;

    const remaining = distanceToEdge(direction);
    if (remaining > 2) {
      if (Math.abs(delta) < remaining) return;
      event.preventDefault();
      wheelConsumed = true;
      window.scrollBy({ top: direction * remaining, behavior: reduceMotion.matches ? "instant" : "smooth" });
      return;
    }
    event.preventDefault();
    if (Math.abs(wheelDelta) < 16) return;
    wheelConsumed = true;
    present(current + direction, { focusHeading: false });
  }, { passive: false });

  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey ||
        event.altKey || event.shiftKey) return;
    const link = event.target.closest('a[href^="#"]');
    const index = link && byId.get(link.hash.slice(1));
    if (!Number.isInteger(index)) return;
    event.preventDefault();
    if (link.hasAttribute("data-restart")) {
      story.classList.remove("is-told");
      population.classList.remove("is-counted");
    }
    present(index);
  });

  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey ||
        event.metaKey || event.shiftKey ||
        event.target.closest?.('input, textarea, select, summary, [contenteditable], [role="slider"]')) return;
    const direction = ["ArrowLeft", "ArrowUp", "PageUp"].includes(event.key) ? -1
      : ["ArrowRight", "ArrowDown", "PageDown"].includes(event.key) ? 1 : 0;
    if (!direction) return;
    const horizontal = event.key === "ArrowLeft" || event.key === "ArrowRight";
    if (!horizontal && !traveling && (!slides[current + direction] || distanceToEdge(direction) > 2)) return;
    event.preventDefault();
    if (!event.repeat) present(current + direction);
  });

  previous.addEventListener("click", () => present(current - 1, { focusHeading: false }));
  next.addEventListener("click", () => present(current + 1, { focusHeading: false }));

  window.addEventListener("scrollend", () => {
    if (traveling) return;
    readScrollPosition();
    if (current || location.hash) syncHash();
  });
  window.addEventListener("load", watchChapters);
  window.addEventListener("resize", () => {
    const slide = slides[current];
    if (!traveling && slide.offsetHeight <= window.innerHeight - header.offsetHeight + 2) {
      slide.scrollIntoView({ behavior: "instant", block: "start" });
    }
    watchChapters();
  });

  const fullscreen = document.querySelector("#fullscreen");
  if (document.fullscreenEnabled && document.documentElement.requestFullscreen) {
    fullscreen.hidden = false;
    const hint = document.querySelector("#fullscreen-note");
    const updateFullscreen = () => {
      const active = document.fullscreenElement !== null;
      const label = active ? "Exit full screen" : "Enter full screen";
      fullscreen.setAttribute("aria-label", label);
      fullscreen.title = label;
      fullscreen.querySelector("use").setAttribute("href", active ? "#icon-contract" : "#icon-expand");
      hint.hidden = true;
    };
    fullscreen.addEventListener("click", async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch {
        hint.hidden = false;
      }
    });
    document.addEventListener("fullscreenchange", updateFullscreen);
  }

  prepareClosing();
  showControls(byId.get(window.location.hash.slice(1)) ?? 0);
  watchChapters();
  if (observer) root.classList.add("has-presentation");
})();
