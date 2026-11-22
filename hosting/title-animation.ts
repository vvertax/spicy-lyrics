import {
  createLyricsAnimationSession,
  createWordAnimationPreview,
} from '../src/utils/Lyrics/Animator/Lyrics/LyricsAnimator.ts';

type Render = ((positionMs: number, deltaSeconds: number) => void) & { destroy?: () => void };

function createInk(text: string) {
  const glyph = document.createElement('span');
  glyph.className = 'renderer-word';
  glyph.textContent = text;
  glyph.dataset.ink = text;
  glyph.setAttribute('aria-hidden', 'true');
  return glyph;
}

// Same LetterGroup model used for the final word in website/renderer-entry.ts.
function createEmphasisWord(element: HTMLElement, text: string, start: number, end: number): Render {
  const wordElement = document.createElement('span');
  wordElement.className = 'letterGroup LastWordInLine';
  const units = [...text];
  const duration = (end - start) / units.length;
  const letters = units.map((character, index) => {
    const glyph = createInk(character);
    glyph.classList.add('letter', 'Emphasis');
    if (index === units.length - 1) glyph.classList.add('LastLetterInWord');
    wordElement.append(glyph);
    return { HTMLElement: glyph, StartTime: start + index * duration, EndTime: start + (index + 1) * duration, TotalTime: duration };
  });
  element.replaceChildren(wordElement);
  const word = { HTMLElement: wordElement, StartTime: start, EndTime: end, TotalTime: end - start, LetterGroup: true, Letters: letters };
  const line = { HTMLElement: element, StartTime: start, EndTime: end, TotalTime: end - start, Syllables: { Lead: [word] } };
  const session = createLyricsAnimationSession('Syllable', [line]);
  const render: Render = position => {
    if (position < start) {
      // Reach the renderer's initial pose smoothly before it takes over the word.
      const progress = Math.max(0, 1 - (start - position) / 180);
      const ease = progress * progress * (3 - 2 * progress);
      wordElement.style.setProperty('--edition-lead-in', String(ease));
    }
    session.animate(position);
  };
  render.destroy = () => session.destroy();
  return render;
}

const motion = matchMedia('(prefers-reduced-motion: reduce)');
const features = document.getElementById('features');
let featuresScrollStarted = false;
const featureScrollSchedules: (() => void)[] = [];

const featureTiming = {
  lyrics: { lead: 200, gap: 65, settle: 850, ru: [720], en: [640] },
  subtitles: { lead: 170, gap: 0, settle: 500, ru: [760], en: [660] },
  theme: { lead: 240, gap: 95, settle: 850, ru: [520], en: [520] },
  quotes: { lead: 180, gap: 45, settle: 500, ru: [990], en: [430, 540] },
  compare: { lead: 180, gap: 60, settle: 400, ru: [750, 430], en: [430, 680] },
  review: { lead: 170, gap: 45, settle: 400, ru: [670, 360], en: [400, 620] },
  motion: { lead: 210, gap: 48, settle: 450, ru: [720, 510], en: [410, 740] },
  controls: { lead: 170, gap: 55, settle: 450, ru: [550, 660], en: [330, 560] },
};

type FeaturePhrase = keyof typeof featureTiming;

function createHeadingWords(heading: HTMLElement) {
  const text = heading.textContent!.trim();
  heading.setAttribute('aria-label', text);
  const words = text.split(/\s+/).map(word => {
    const element = document.createElement('span');
    element.className = 'title-word';
    element.textContent = word;
    return element;
  });
  heading.replaceChildren();
  words.forEach((word, index) => {
    if (index) heading.append(' ');
    heading.append(word);
  });
  if (heading.hasAttribute('data-emphasis-last')) words.at(-1)?.setAttribute('data-emphasis', '');
  return words;
}

function animateHeading(heading: HTMLElement, sequence?: { isNext: () => boolean; advance: () => void }) {
  const timing = featureTiming[heading.dataset.featurePhrase as FeaturePhrase];
  const waitsForScroll = !!features?.contains(heading);
  const translated = heading.hasAttribute('data-text');
  const titleWords = [...heading.querySelectorAll<HTMLElement>('.title-word')].map(element => ({
    element,
    text: element.textContent!.trim(),
  }));
  let renders: Render[] = [];
  let duration = 0;
  let frame = 0;
  let last = 0;
  let position = 0;
  let finished = false;
  let visible = !('IntersectionObserver' in window);

  function disposeRenderers() {
    for (const render of renders) render.destroy?.();
    renders = [];
  }

  function prepareRenderers() {
    disposeRenderers();
    let cursor = timing?.lead ?? 450;
    const language = document.documentElement.lang === 'ru' ? 'ru' : 'en';
    const words = translated
      ? createHeadingWords(heading).map(element => ({ element, text: element.textContent! }))
      : titleWords;
    renders = words.map(({ element, text }, index) => {
      const emphasized = element.hasAttribute('data-emphasis');
      const start = cursor;
      const end = start + (emphasized ? 2200 : timing?.[language][index] ?? Math.max(550, text.length * 110));
      const gap = index < words.length - 1 ? timing?.gap ?? 0 : 0;
      cursor = end + (element.hasAttribute('data-line-end') ? 180 : gap);
      const inner = emphasized ? document.createElement('span') : createInk(text);
      if (emphasized) inner.className = 'emphasis-line';
      element.replaceChildren(inner);
      return emphasized ? createEmphasisWord(inner, text, start, end) : createWordAnimationPreview(inner, start, end);
    });
    duration = cursor + (timing?.settle ?? 1900);
    for (const render of renders) render(Math.min(position, duration), 1 / 60);
  }

  function finish() {
    finished = true;
    disposeRenderers();
    sequence?.advance();
  }

  function schedule() {
    const ready = !finished && !motion.matches && !document.hidden &&
      (!waitsForScroll || featuresScrollStarted) && (sequence?.isNext() ?? true);
    if (ready && sequence && !visible && position === 0 && heading.getBoundingClientRect().bottom < 0) {
      // Restored scroll positions can put an unplayed card above the viewport.
      for (const render of renders) render(duration, 1 / 60);
      finish();
      return;
    }
    const running = ready && (visible || (sequence && position > 0));
    if (running && !frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    } else if (!running && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  function tick(now: number) {
    frame = 0;
    const delta = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    position = Math.min(duration, position + delta * 1000);
    for (const render of renders) render(position, delta);
    if (position === duration) finish();
    schedule();
  }

  function updateMotion() {
    if (motion.matches) {
      if (!finished && position > 0) finish();
      else disposeRenderers();
      if (translated) heading.textContent = heading.textContent!.trim();
      else for (const { element, text } of titleWords) element.textContent = text;
    } else if (!finished) {
      prepareRenderers();
    }
    schedule();
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      schedule();
    }, { threshold: .1 });
    observer.observe(heading);
  }
  if (translated) {
    document.addEventListener('site-language-change', () => {
      if (finished || motion.matches) heading.removeAttribute('aria-label');
      else prepareRenderers();
    });
  }
  document.addEventListener('visibilitychange', schedule);
  motion.addEventListener('change', updateMotion);
  if (waitsForScroll) featureScrollSchedules.push(schedule);
  updateMotion();
  return schedule;
}

for (const heading of document.querySelectorAll<HTMLElement>('[data-animated-heading]:not([data-feature-phrase])')) {
  animateHeading(heading);
}

let nextFeature = 0;
const featureSchedules: (() => void)[] = [];
for (const heading of document.querySelectorAll<HTMLElement>('[data-feature-phrase]')) {
  const index = featureSchedules.length;
  featureSchedules.push(animateHeading(heading, {
    isNext: () => nextFeature === index,
    advance() {
      nextFeature += 1;
      featureSchedules[nextFeature]?.();
    },
  }));
}

if (features) {
  let previousScrollY = window.scrollY;
  function startFeaturesOnScroll() {
    const scrollY = window.scrollY;
    const movedDown = scrollY > previousScrollY;
    previousScrollY = scrollY;
    if (!movedDown) return;
    const bounds = features.getBoundingClientRect();
    if (bounds.top >= window.innerHeight * .8 || bounds.bottom <= 0) return;

    featuresScrollStarted = true;
    window.removeEventListener('scroll', startFeaturesOnScroll);
    for (const schedule of featureScrollSchedules) schedule();
  }
  window.addEventListener('scroll', startFeaturesOnScroll, { passive: true });
}
