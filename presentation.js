(() => {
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
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const byId = new Map(slides.map((slide, i) => [slide.id, i]));

  let current = 0;
  let destination = null;
  let travelTimer;
  let observer;

  function showControls(index) {
    current = index;
    const slide = slides[index];
    const chapter = Number(slide.dataset.chapter || 0);
    const anchor = slide.dataset.chapterLink || slide.id;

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
    const line = viewLine();
    const index = slides.findIndex((slide) => {
      const rect = slide.getBoundingClientRect();
      return rect.top <= line && rect.bottom > line;
    });
    if (index < 0 || (destination !== null && destination !== index)) return;

    if (index !== current) showControls(index);
    if (slides[index] === story) story.classList.add("is-told");
  }

  function stopTravel() {
    window.clearTimeout(travelTimer);
    destination = null;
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

  function present(index, { focusHeading = true } = {}) {
    if (index < 0 || index >= slides.length) return;
    stopTravel();
    destination = index;

    const slide = slides[index];
    const controlWillHide = player.contains(document.activeElement) && index === 0;
    const controlWillDisable = document.activeElement === next && index === slides.length - 1;
    showControls(index);
    if (focusHeading || controlWillHide || controlWillDisable) {
      slide.querySelector("h1, h2")?.focus({ preventScroll: true });
    }

    try {
      window.history.replaceState(null, "", `#${slide.id}`);
    } catch {
      // Chapter movement still works in browsers that restrict file URL history.
    }

    const behavior = reduceMotion.matches ? "instant" : "smooth";
    slide.scrollIntoView({ behavior, block: "start" });

    if (behavior === "instant") {
      stopTravel();
      readScrollPosition();
    } else {
      // Older browsers have no scrollend event; release the target after the scroll.
      travelTimer = window.setTimeout(() => {
        stopTravel();
        readScrollPosition();
      }, 900);
    }
    if (!observer && slide === story) story.classList.add("is-told");
  }

  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey ||
        event.altKey || event.shiftKey) return;
    const link = event.target.closest('a[href^="#"]');
    const index = link && byId.get(link.hash.slice(1));
    if (!Number.isInteger(index)) return;
    event.preventDefault();
    if (link.hasAttribute("data-restart")) story.classList.remove("is-told");
    present(index);
  });

  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey ||
        event.metaKey || event.shiftKey ||
        event.target.closest?.('input, textarea, select, summary, [contenteditable], [role="slider"]')) return;
    const direction = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    if (!direction) return;
    const index = current + direction;
    if (index >= 0 && index < slides.length) {
      event.preventDefault();
      present(index);
    }
  });

  previous.addEventListener("click", () => present(current - 1, { focusHeading: false }));
  next.addEventListener("click", () => present(current + 1, { focusHeading: false }));

  window.addEventListener("scrollend", () => {
    if (destination === null) return;
    if (Math.abs(slides[destination].getBoundingClientRect().top - header.offsetHeight) <= 3) {
      stopTravel();
      readScrollPosition();
    }
  });

  for (const type of ["wheel", "touchstart"]) {
    window.addEventListener(type, () => {
      if (destination === null) return;
      stopTravel();
      readScrollPosition();
    }, { passive: true });
  }
  window.addEventListener("resize", watchChapters);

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

  showControls(byId.get(window.location.hash.slice(1)) ?? 0);
  watchChapters();
  if (observer) document.documentElement.classList.add("has-presentation");
})();
