/*
 * SiLele IoT — Motion layer
 * GSAP + ScrollTrigger: reveal kata judul dan panel saat di-scroll.
 * Motion (JavaScript): kartu masuk bergantian, hover, transisi layout/seksi.
 * Lenis: smooth scrolling yang disinkronkan dengan GSAP ticker.
 * Semua efek opsional: UI tetap berfungsi jika CDN tidak tersedia.
 * Tidak menyentuh DATA_QOS, data sensor, atau API PostgreSQL.
 */

const root = document.documentElement;
const layout = document.getElementById('appLayout');
const titleEl = document.getElementById('pageTitle');
const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const hasGSAP = Boolean(window.gsap && window.ScrollTrigger);
let motionAnimate = null;
let motionHover = null;
let lenis = null;
let observer = null;
let navigationBusy = false;
let navigationQueued = null;
const easing = [0.22, 1, 0.36, 1];

function activeSection() {
  return document.querySelector('.section.active');
}

function appIsVisible() {
  return Boolean(layout && getComputedStyle(layout).display !== 'none');
}

// Reset title when app.js changes navigation text. Preserve existing icons.
function wrapWords(heading) {
  if (!heading || heading.dataset.wordsSplit === 'yes') return;
  const fullText = heading.textContent.trim().replace(/\s+/g, ' ');
  if (!fullText) return;
  heading.setAttribute('aria-label', fullText);
  [...heading.childNodes].filter(n => n.nodeType === Node.TEXT_NODE).forEach(node => {
    const content = node.nodeValue;
    const fragment = document.createDocumentFragment();
    const pieces = content.match(/\s+|\S+/g) || [];
    for (const part of pieces) {
      if (/^\s+$/.test(part)) {
        fragment.appendChild(document.createTextNode(part));
      } else {
        const mask = document.createElement('span');
        mask.className = 'word-mask';
        mask.setAttribute('aria-hidden', 'true');
        const word = document.createElement('span');
        word.className = 'word-piece';
        word.textContent = part;
        mask.appendChild(word);
        fragment.appendChild(mask);
      }
    }
    node.replaceWith(fragment);
  });
  heading.dataset.wordsSplit = 'yes';
}

function resetGSAP() {
  if (!hasGSAP) return;
  window.ScrollTrigger.getAll().forEach(trigger => trigger.kill());
  // Restore any elements whose entrance animation was interrupted by navigation.
  window.gsap.set(document.querySelectorAll('.section .panel, .section [data-reveal], .word-piece'), {
    clearProps: 'opacity,visibility,transform'
  });
}

function registerScrollReveals() {
  if (!appIsVisible() || prefersReduced || !hasGSAP) return;
  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;
  resetGSAP();

  const section = activeSection();
  const headings = [titleEl, ...(section ? section.querySelectorAll('[data-word-title], .panel-head h3') : [])].filter(Boolean);
  headings.forEach(heading => {
    if (heading === titleEl) delete heading.dataset.wordsSplit;
    wrapWords(heading);
    const words = heading.querySelectorAll('.word-piece');
    if (!words.length) return;
    gsap.fromTo(words,
      { yPercent: 115, opacity: 0.15 },
      { yPercent: 0, opacity: 1, duration: 0.83, ease: 'power3.out', stagger: 0.065,
        scrollTrigger: { trigger: heading, start: 'top 92%', once: true }
      }
    );
  });

  const panels = [...(section?.querySelectorAll('.panel, .section-intro') || [])];
  panels.forEach((element, index) => {
    gsap.fromTo(element,
      { y: 38, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.74, delay: (index % 2) * .055, ease: 'power2.out',
        scrollTrigger: { trigger: element, start: 'top 94%', once: true }
      }
    );
  });

  ScrollTrigger.refresh(true);
}

function stopCardObserver() {
  if (observer) observer.disconnect();
  observer = null;
}

function registerMotionCards() {
  stopCardObserver();
  if (!appIsVisible() || prefersReduced || !motionAnimate) return;
  const section = activeSection();
  if (!section) return;
  const cards = [...section.querySelectorAll('.card, .mini-stat, .hero-banner')];
  observer = new IntersectionObserver(entries => {
    const visible = entries.filter(entry => entry.isIntersecting);
    visible.sort((a, b) => cards.indexOf(a.target) - cards.indexOf(b.target));
    visible.forEach((entry, index) => {
      observer.unobserve(entry.target);
      const element = entry.target;
      // Motion controls only card movement. GSAP separately controls panel headings.
      motionAnimate(element, {
        opacity: [0, 1],
        y: [30, 0],
        scale: [0.976, 1]
      }, {
        duration: 0.69,
        delay: index * 0.095,
        ease: easing
      });
    });
  }, { threshold: .09, rootMargin: '0px 0px 25px 0px' });
  cards.forEach(card => observer.observe(card));
}

function afterVisibilityChange() {
  // Avoid initializing ScrollTrigger while layout is hidden.
  requestAnimationFrame(() => {
    registerScrollReveals();
    registerMotionCards();
    lenis?.resize?.();
    window.dispatchEvent(new Event('resize'));
    window.SiLelePcap?.onSectionChange?.();
    window.setTimeout(() => window.ScrollTrigger?.refresh?.(true), 180);
  });
}

function setNavActive(button, section) {
  document.querySelectorAll('.nav-btn').forEach(b => {
    const active = b === button;
    b.classList.toggle('active', active);
    if (active) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  document.querySelectorAll('.section').forEach(s => s.classList.toggle('active', s === section));
  if (titleEl) {
    titleEl.textContent = button.textContent.trim();
    delete titleEl.dataset.wordsSplit;
  }
  if (lenis) lenis.scrollTo(0, { immediate: true });
  else window.scrollTo({ top: 0, behavior: 'instant' });
}

async function navigate(button) {
  const next = document.getElementById(button?.dataset.target);
  if (!next) return;
  if (navigationBusy) {
    navigationQueued = button;
    return;
  }
  const current = activeSection();
  if (current === next) {
    if (lenis) lenis.scrollTo(0, { duration: .85 });
    else window.scrollTo({ top: 0, behavior: prefersReduced ? 'instant' : 'smooth' });
    return;
  }

  navigationBusy = true;
  stopCardObserver();
  resetGSAP();
  try {
    if (!prefersReduced && motionAnimate && current) {
      await motionAnimate(current, { opacity: [1, 0], y: [0, -14] }, { duration: .2, ease: 'easeIn' }).finished;
    }
    if (current) { current.style.removeProperty('opacity'); current.style.removeProperty('transform'); }
    setNavActive(button, next);
    // Immediately reset position to avoid showing old section at old scroll offset.
    next.style.opacity = '1';
    if (!prefersReduced && motionAnimate) {
      await motionAnimate(next, { opacity: [0, 1], y: [21, 0] }, { duration: .55, ease: easing }).finished;
    }
  } catch (error) {
    console.warn('[SiLele] Transisi Motion dilewati:', error?.message || error);
    setNavActive(button, next);
  } finally {
    next.style.removeProperty('opacity');
    next.style.removeProperty('transform');
    navigationBusy = false;
    afterVisibilityChange();
    if (navigationQueued && navigationQueued !== button) {
      const queued = navigationQueued;
      navigationQueued = null;
      navigate(queued);
    } else navigationQueued = null;
  }
}

function initLenis() {
  if (prefersReduced || !window.Lenis) return;
  // Lenis maintains native window scrolling, so no scrollerProxy is required.
  lenis = new window.Lenis({ autoRaf: false, duration: 1.12, smoothWheel: true, wheelMultiplier: 0.92 });
  if (hasGSAP) {
    lenis.on('scroll', window.ScrollTrigger.update);
    window.gsap.ticker.add(time => lenis.raf(time * 1000));
    window.gsap.ticker.lagSmoothing(0);
  } else {
    function raf(time) { lenis.raf(time); requestAnimationFrame(raf); }
    requestAnimationFrame(raf);
  }
  window.sileleLenis = lenis;
}

function initMotionHover() {
  if (prefersReduced || !motionAnimate || !motionHover) return;
  // Touch devices are ignored by Motion's hover gesture automatically.
  motionHover('.card, .mini-stat, .btn, .nav-btn', el => {
    if (el.disabled) return;
    motionAnimate(el, { scale: 1.024, y: -3 }, { type: 'spring', stiffness: 350, damping: 26 });
    return () => motionAnimate(el, { scale: 1, y: 0 }, { type: 'spring', stiffness: 320, damping: 25 });
  });
}

window.SiLeleAnimations = {
  navigate,
  onLogin() {
    afterVisibilityChange();
    if (!prefersReduced && motionAnimate) {
      motionAnimate(layout, { opacity: [0, 1] }, { duration: .48, ease: 'easeOut' });
    }
  },
  onLogout() {
    stopCardObserver();
    resetGSAP();
    if (!prefersReduced && motionAnimate) {
      const card = document.querySelector('[data-motion-login]');
      if (card) motionAnimate(card, { opacity: [0, 1], y: [18, 0] }, { duration: .43, ease: easing });
    }
  },
  refresh() { afterVisibilityChange(); },
  animateRows(rows) {
    if (!prefersReduced && motionAnimate && rows.length) {
      motionAnimate(rows, { opacity: [0, 1], y: [8, 0] }, { duration: .35, delay: (i) => i * .025, ease: 'easeOut' });
    }
  }
};

if (hasGSAP) window.gsap.registerPlugin(window.ScrollTrigger);
initLenis();

// Motion is loaded separately, and failure must not disable GSAP/Lenis/dashboard.
import('https://cdn.jsdelivr.net/npm/motion@14.11.1/+esm')
  .then(motion => {
    motionAnimate = motion.animate;
    motionHover = motion.hover;
    initMotionHover();
    if (appIsVisible()) registerMotionCards();
    else if (!prefersReduced && motionAnimate) {
      const card = document.querySelector('[data-motion-login]');
      if (card) motionAnimate(card, { opacity: [0, 1], y: [24, 0] }, { duration: .62, ease: easing });
    }
  })
  .catch(error => console.warn('[SiLele] Motion CDN tidak tersedia; animasi tambahan dilewati.', error));

if (appIsVisible()) afterVisibilityChange();
window.addEventListener('pageshow', () => { if (appIsVisible()) afterVisibilityChange(); });
window.addEventListener('resize', () => window.ScrollTrigger?.refresh?.(true), { passive: true });
