document.addEventListener('DOMContentLoaded', () => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  // Phone/small-tablet layout - same breakpoint as the CSS mobile pass.
  const mobileMQ = window.matchMedia('(max-width: 900px)');

  /* Mobile browsers fire `resize` every time the address bar slides in or
     out while scrolling - only the height changes. Anything that measures
     layout (scroll spacers, random scatter, sticky offsets) re-running on
     that is what made sections jump around mid-scroll, so layout code
     listens through this instead: it only fires on a real width change
     (rotation, desktop window resize). */
  function onWidthResize(fn) {
    let lastWidth = window.innerWidth;
    window.addEventListener('resize', () => {
      if (window.innerWidth === lastWidth) return;
      lastWidth = window.innerWidth;
      fn();
    });
  }

  /* Touch drag intent for the auto-scrolling strips (client logos, project
     reel). They used to pause and grab the pointer on ANY touch - so the
     first frames of every ordinary vertical scroll that started on top of
     a strip stopped it and scrubbed it a few px: the "glitch while
     scrolling". Now a touch stays undecided until the finger has moved
     8px, then becomes a drag only if it's moving sideways; vertical
     movement is left entirely to the browser (with touch-action: pan-y
     on the strip). Returns a pointermove filter: true = still undecided
     or a vertical scroll, ignore this move. */
  function trackTouchIntent(el, onHorizontalStart) {
    let start = null;
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      start = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    const clear = () => { start = null; };
    el.addEventListener('pointerup', clear);
    el.addEventListener('pointercancel', clear);
    return (e) => {
      if (!start || e.pointerId !== start.id) return false;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return true;
      const origin = start;
      start = null;
      if (Math.abs(dx) <= Math.abs(dy)) return true;
      onHorizontalStart({ pointerId: e.pointerId, clientX: origin.x });
      return false;
    };
  }

  /* ---------------------------------------------------------------------
     Header height, exposed as --header-h: the fixed site-header has no
     fixed pixel height (--header-py scales per breakpoint), so anything
     that needs to sit exactly below it - e.g. .about's sticky top offset,
     so it sticks underneath the header instead of sticking at true
     viewport-top and having the (higher z-index) header paint over it -
     reads this instead of guessing a value.
     --------------------------------------------------------------------- */
  const siteHeaderEl = document.querySelector('.site-header');
  if (siteHeaderEl) {
    const setHeaderHeightVar = () => {
      document.documentElement.style.setProperty('--header-h', `${siteHeaderEl.getBoundingClientRect().height}px`);
    };
    setHeaderHeightVar();
    window.addEventListener('resize', setHeaderHeightVar);
  }

  /* ---------------------------------------------------------------------
     Page transition: a full-screen panel that starts covering the
     viewport (its CSS default) and sweeps up and off on every load, then
     sweeps back down to cover the screen before an internal nav link is
     followed - one continuous upward motion split across the reload
     boundary, since this is a set of plain HTML pages rather than an
     SPA with a client-side router to animate through a single swap.
     --------------------------------------------------------------------- */
  const pageTransition = document.querySelector('#page-transition');
  // Shared by the internal-link click handler below and any other UI that
  // navigates to another page of the site (e.g. a Works list row without
  // its own <a>) so every route to another page covers the screen the
  // same way first, function-hoisted so it's callable from later blocks.
  function navigateWithTransition(href) {
    if (!href) return;
    if (!pageTransition || reduceMotion) {
      window.location.href = href;
      return;
    }
    const ease = getComputedStyle(document.documentElement).getPropertyValue('--ease-in-out').trim() || 'ease';
    pageTransition.style.transition = `transform ${PAGE_TRANSITION_MS}ms ${ease}`;
    pageTransition.style.transform = 'translateY(0%)';
    window.setTimeout(() => {
      window.location.href = href;
    }, PAGE_TRANSITION_MS);
  }
  const PAGE_TRANSITION_MS = 550;
  if (pageTransition) {
    const pageEase = getComputedStyle(document.documentElement).getPropertyValue('--ease-in-out').trim() || 'ease';

    const revealPageTransition = () => {
      if (reduceMotion) {
        pageTransition.style.transition = 'none';
        pageTransition.style.transform = 'translateY(100%)';
        return;
      }
      // Reveal: continue the sweep already under way from the previous
      // page, off the top of the screen.
      requestAnimationFrame(() => {
        pageTransition.style.transition = `transform ${PAGE_TRANSITION_MS}ms ${pageEase}`;
        pageTransition.style.transform = 'translateY(-100%)';
      });
      // Park below the fold once revealed, instantly and unseen, ready to
      // sweep back down from below on the next outgoing click.
      window.setTimeout(() => {
        pageTransition.style.transition = 'none';
        pageTransition.style.transform = 'translateY(100%)';
      }, PAGE_TRANSITION_MS + 20);
    };
    revealPageTransition();

    // A page left mid-navigation (transform just set to 0%, covering the
    // screen, right before window.location changed) can get restored
    // exactly in that frozen state if the browser serves it from bfcache
    // on a Back/Forward nav instead of reloading it - DOMContentLoaded
    // never re-fires for that, so without this the panel would just stay
    // parked covering the whole screen forever, looking like a crash.
    // pageshow fires in both cases; event.persisted is only true for the
    // bfcache-restore one, so a fresh load never gets a redundant replay.
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) revealPageTransition();
    });

    document.querySelectorAll('a[href$=".html"], a[href*=".html#"]').forEach((link) => {
      link.addEventListener('click', (e) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        if (link.target === '_blank') return;
        const href = link.getAttribute('href');
        if (!href) return;
        e.preventDefault();
        navigateWithTransition(href);
      });
    });
  }

  /* ---------------------------------------------------------------------
     Header: blur + border once the page has scrolled past the sentinel
     --------------------------------------------------------------------- */
  const header = document.querySelector('.site-header');
  const scrollSentinel = document.querySelector('#scroll-sentinel');
  if (header && scrollSentinel) {
    const headerObserver = new IntersectionObserver(
      ([entry]) => header.classList.toggle('scrolled', !entry.isIntersecting),
      { threshold: 0 }
    );
    headerObserver.observe(scrollSentinel);
  }

  /* ---------------------------------------------------------------------
     Header over the About reel: the showreel has light-grey frames where
     the white logo and menu button all but vanish. While the transparent
     (not yet .scrolled) header sits over the video, sample the strip of
     the frame directly behind it a few times a second and switch the
     header to dark ink when that strip is bright. The swap is instant on
     purpose - it lands on the video's own cuts rather than trailing them -
     and has hysteresis so mid-grey frames don't make it flicker.
     --------------------------------------------------------------------- */
  const aboutReel = document.querySelector('.about-reel');
  const aboutReelVideo = aboutReel?.querySelector('.about-reel-video');
  if (header && aboutReel && aboutReelVideo) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const SAMPLE_W = 48;
    let onLight = false;
    let timer = null;
    let reelVisible = false;

    const setOnLight = (v) => {
      if (v === onLight) return;
      onLight = v;
      header.classList.toggle('site-header--on-light', v);
    };

    const sample = () => {
      if (!reelVisible || header.classList.contains('scrolled')) return setOnLight(false);
      const vw = aboutReelVideo.videoWidth, vh = aboutReelVideo.videoHeight;
      if (!vw || !vh || aboutReelVideo.readyState < 2) return;
      const box = aboutReel.getBoundingClientRect();
      const headerH = header.getBoundingClientRect().height;
      // Header has to be fully over the reel for its frame to matter.
      if (box.top > 0 || box.bottom < headerH) return setOnLight(false);
      // object-fit: cover - map the header's strip of the box back onto
      // the source frame.
      const scale = Math.max(box.width / vw, box.height / vh);
      const offX = (box.width - vw * scale) / 2;
      const offY = (box.height - vh * scale) / 2;
      const sx = Math.max(0, -offX / scale);
      const sw = Math.min(vw, box.width / scale);
      const sy = Math.max(0, (-box.top - offY) / scale);
      const sh = Math.min(vh - sy, headerH / scale);
      if (sh <= 0) return;
      const SAMPLE_H = Math.max(2, Math.round(SAMPLE_W * (sh / sw)));
      canvas.width = SAMPLE_W;
      canvas.height = SAMPLE_H;
      try {
        ctx.drawImage(aboutReelVideo, sx, sy, sw, sh, 0, 0, SAMPLE_W, SAMPLE_H);
        const d = ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data;
        let sum = 0;
        for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
        const lum = sum / (d.length / 4) / 255;
        if (lum > 0.62) setOnLight(true);
        else if (lum < 0.5) setOnLight(false);
      } catch (_) { /* frame not readable yet */ }
    };

    const start = () => { if (timer === null) { sample(); timer = setInterval(sample, 120); } };
    const stop = () => { clearInterval(timer); timer = null; setOnLight(false); };
    new IntersectionObserver(([entry]) => {
      reelVisible = entry.isIntersecting;
      reelVisible ? start() : stop();
    }).observe(aboutReel);
    aboutReelVideo.addEventListener('seeked', sample);
  }

  /* ---------------------------------------------------------------------
     Mobile nav toggle
     --------------------------------------------------------------------- */
  const navToggle = document.querySelector('#nav-toggle');
  const mobileNav = document.querySelector('#mobile-nav');
  if (navToggle && mobileNav) {
    const panel = mobileNav.querySelector('.mobile-nav-panel');
    const closeBtn = mobileNav.querySelector('.mobile-nav-close');
    const focusables = () => Array.from(panel.querySelectorAll('a[href], button'));

    const setNav = (open, { restoreFocus = true } = {}) => {
      mobileNav.classList.toggle('active', open);
      mobileNav.setAttribute('aria-hidden', String(!open));
      navToggle.classList.toggle('active', open);
      navToggle.setAttribute('aria-expanded', String(open));
      document.body.style.overflow = open ? 'hidden' : '';
      if (open) {
        // after the panel is visible, or focus() is ignored
        requestAnimationFrame(() => closeBtn && closeBtn.focus({ preventScroll: true }));
      } else if (restoreFocus) {
        navToggle.focus({ preventScroll: true });
      }
    };

    navToggle.addEventListener('click', () => setNav(true));
    mobileNav.querySelectorAll('[data-nav-close]').forEach((el) => {
      el.addEventListener('click', () => setNav(false));
    });
    // Links close the panel first; same-page anchors (#contact) then
    // scroll normally, other pages go through the page transition.
    mobileNav.querySelectorAll('.mobile-nav-panel a').forEach((link) => {
      link.addEventListener('click', () => setNav(false, { restoreFocus: false }));
    });

    document.addEventListener('keydown', (e) => {
      if (!mobileNav.classList.contains('active')) return;
      if (e.key === 'Escape') {
        setNav(false);
        return;
      }
      // keep Tab inside the open panel
      if (e.key === 'Tab') {
        const items = focusables();
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });

    // Growing past the mobile breakpoint with the panel open: just close it.
    mobileMQ.addEventListener('change', (e) => {
      if (!e.matches && mobileNav.classList.contains('active')) setNav(false, { restoreFocus: false });
    });
  }

  /* ---------------------------------------------------------------------
     Hero intro: logo fills like a progress bar, then grows to full size
     --------------------------------------------------------------------- */
  const heroStage = document.querySelector('#hero-logo-stage');
  const heroSubtitle = document.querySelector('#hero-subtitle');
  let heroIntroDone = false;

  if (heroStage) {
    if (reduceMotion) {
      heroStage.classList.add('visible', 'filled', 'grow');
      if (heroSubtitle) heroSubtitle.classList.add('visible');
      heroIntroDone = true;
    } else {
      document.body.style.overflow = 'hidden';
      const timers = [
        setTimeout(() => heroStage.classList.add('visible'), 250),
        setTimeout(() => heroStage.classList.add('filled'), 700),
        setTimeout(() => heroStage.classList.add('grow'), 1750),
        setTimeout(() => {
          if (heroSubtitle) heroSubtitle.classList.add('visible');
          document.body.style.overflow = '';
          heroIntroDone = true;
        }, 2500),
      ];
      window.addEventListener('beforeunload', () => timers.forEach(clearTimeout));
    }
  } else {
    heroIntroDone = true;
  }

  /* ---------------------------------------------------------------------
     Generic reveal-on-scroll (one-time)
     --------------------------------------------------------------------- */
  const revealEls = document.querySelectorAll('.reveal, .reveal-wipe');
  if (revealEls.length) {
    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15, rootMargin: '0px 0px -60px 0px' }
    );
    revealEls.forEach((el) => revealObserver.observe(el));
  }

  /* ---------------------------------------------------------------------
     About: split into words for a staggered reveal on scroll
     --------------------------------------------------------------------- */
  const aboutText = document.querySelector('.about-text');
  if (aboutText) {
    if (!reduceMotion) {
      // Mobile keeps the paragraph as real running text (it fades in as one
      // block - see the CSS mobile pass): per-word inline-blocks can't
      // hyphenate, which left big holes between words once it's justified
      // on a narrow screen. They also trip up browser auto-translate.
      if (!mobileMQ.matches) {
      const nodes = Array.from(aboutText.childNodes);
      aboutText.textContent = '';
      let wordIndex = 0;
      const splitTextInto = (text, parent) => {
        text.split(/(\s+)/).forEach((part) => {
          if (part === '') return;
          if (/^\s+$/.test(part)) {
            parent.appendChild(document.createTextNode(part));
          } else {
            const span = document.createElement('span');
            span.className = 'word';
            span.style.setProperty('--i', wordIndex++);
            span.textContent = part;
            parent.appendChild(span);
          }
        });
      };
      nodes.forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          splitTextInto(node.textContent, aboutText);
        } else if (node.classList && node.classList.contains('about-lead')) {
          // The opening words keep their own wrapper (it becomes its own
          // line on mobile) but still build in word by word.
          const lead = node.cloneNode(false);
          splitTextInto(node.textContent, lead);
          aboutText.appendChild(lead);
        } else {
          const span = document.createElement('span');
          span.className = 'word';
          span.style.setProperty('--i', wordIndex++);
          span.appendChild(node.cloneNode(true));
          aboutText.appendChild(span);
        }
      });

      }

      /* Toggles rather than firing once and unobserving: scrolling the
         section out of view (in either direction) un-builds the words
         again, so scrolling back down replays the stagger from scratch -
         same repeat-on-every-crossing convention as .cycle-reveal. */
      // Mobile: build in once and stay built - the paragraph is long
      // enough on a phone that un-building it as it scrolls off would
      // blank text the reader is still in the middle of.
      const aboutObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (mobileMQ.matches) {
              if (entry.isIntersecting) aboutText.classList.add('visible');
              return;
            }
            aboutText.classList.toggle('visible', entry.isIntersecting);
          });
        },
        { threshold: mobileMQ.matches ? 0.05 : 0.2 }
      );
      aboutObserver.observe(aboutText);
    } else {
      aboutText.classList.add('visible');
    }
  }

  /* ---------------------------------------------------------------------
     Custom cursor (ported and refined from v1): follows with easing,
     morphs into an arrow over interactive elements, and uses
     mix-blend-mode: difference for the "negative" effect over color.
     --------------------------------------------------------------------- */
  const cursor = document.querySelector('.custom-cursor');
  if (cursor && finePointer && !reduceMotion) {
    cursor.style.display = 'block';
    let mouseX = 0;
    let mouseY = 0;
    let cursorX = 0;
    let cursorY = 0;
    const easingFactor = 0.16;

    document.addEventListener('mousemove', (e) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
    });

    (function updateCursor() {
      cursorX += (mouseX - cursorX) * easingFactor;
      cursorY += (mouseY - cursorY) * easingFactor;
      cursor.style.left = `${cursorX}px`;
      cursor.style.top = `${cursorY}px`;

      // Hit-testing (elementFromPoint) is real work for the main thread, so it
      // only runs once per animation frame here instead of once per raw
      // mousemove event (which can fire far more often than 60fps and was
      // causing visible jank near heavier sections like the works slider).
      // Only the topmost element under the pointer counts (elementsFromPoint
      // would also match interactive elements stacked behind the header).
      const topEl = document.elementFromPoint(mouseX, mouseY);
      const inDragZone = !!(topEl && topEl.closest('.cursor-drag-zone'));
      const inProjectZone = !inDragZone && !!(topEl && topEl.closest('.work-row-media, .project-next-media'));
      const hovering = !inDragZone && !inProjectZone && !!(topEl && topEl.closest('.interactive, .archive-box, .pg-card'));
      cursor.classList.toggle('drag', inDragZone);
      cursor.classList.toggle('project', inProjectZone);
      cursor.classList.toggle('hover', hovering);

      requestAnimationFrame(updateCursor);
    })();
  }

  /* ---------------------------------------------------------------------
     Client logos marquee: hovering slows it down (never pauses it), and
     click-drag pans it manually, resuming auto-scroll from wherever the
     user leaves it. Uses the Web Animations API to scrub/slow the same
     CSS keyframe animation instead of fighting it with inline transforms.
     --------------------------------------------------------------------- */
  const clientsSection = document.querySelector('#clients');
  const clientsTrack = document.querySelector('.client-logos .marquee-track');
  if (clientsSection && clientsTrack) {
    const getAnim = () => clientsTrack.getAnimations()[0];
    let isDragging = false;
    let dragStartX = 0;
    let virtualTime = 0;
    let durationMs = 32000;
    let pxPerMs = 0;

    clientsSection.addEventListener('mouseenter', () => {
      const anim = getAnim();
      if (anim && !isDragging) anim.playbackRate = 0.25;
    });
    clientsSection.addEventListener('mouseleave', () => {
      const anim = getAnim();
      if (anim && !isDragging) anim.playbackRate = 1;
    });

    const startDrag = (e) => {
      const anim = getAnim();
      if (!anim) return;
      const timing = anim.effect.getTiming();
      durationMs = typeof timing.duration === 'number' ? timing.duration : durationMs;
      pxPerMs = (clientsTrack.scrollWidth / 2) / durationMs;

      isDragging = true;
      clientsSection.classList.add('dragging');
      cursor?.classList.add('dragging');
      dragStartX = e.clientX;
      virtualTime = anim.currentTime || 0;
      anim.pause();
      clientsSection.setPointerCapture(e.pointerId);
    };
    const pendingTouch = trackTouchIntent(clientsSection, startDrag);

    clientsSection.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') startDrag(e);
    });

    clientsSection.addEventListener('pointermove', (e) => {
      if (pendingTouch(e)) return;
      if (!isDragging || !pxPerMs) return;
      const anim = getAnim();
      if (!anim) return;
      const deltaX = e.clientX - dragStartX;
      const newTime = virtualTime - deltaX / pxPerMs;
      anim.currentTime = ((newTime % durationMs) + durationMs) % durationMs;
    });

    const endDrag = () => {
      if (!isDragging) return;
      isDragging = false;
      clientsSection.classList.remove('dragging');
      cursor?.classList.remove('dragging');
      const anim = getAnim();
      if (anim) {
        anim.playbackRate = clientsSection.matches(':hover') ? 0.25 : 1;
        anim.play();
      }
    };
    clientsSection.addEventListener('pointerup', endDrag);
    clientsSection.addEventListener('pointercancel', endDrag);
  }

  /* ---------------------------------------------------------------------
     Hero mouse trail (ported from v1): a trail of images follows fast
     mouse movement inside the hero section only.
     --------------------------------------------------------------------- */
  const heroSection = document.querySelector('.hero');
  if (heroSection && finePointer && !reduceMotion) {
    const trailImages = Array.from({ length: 10 }, (_, i) => `img/home/hero-trail/HERO_SECTION_${i + 1}.webp`);
    let currentImageIndex = 0;
    let trail = [];
    let lastMouseX = 0;
    let lastMouseY = 0;
    let lastMoveTime = 0;
    let lastTrailTime = 0;
    let lastLowSpeedTime = 0;
    let lastImageBounds = null;
    let isInHeader = false;

    if (header) {
      header.addEventListener('mouseenter', () => {
        isInHeader = true;
        trail.forEach((item) => item.element.remove());
        trail = [];
        lastImageBounds = null;
      });
      header.addEventListener('mouseleave', () => {
        isInHeader = false;
      });
    }

    document.addEventListener('mousemove', (e) => {
      const mouseX = e.clientX;
      const mouseY = e.clientY;
      const currentTime = Date.now();

      const heroRect = heroSection.getBoundingClientRect();
      const isInHero =
        mouseX >= heroRect.left && mouseX <= heroRect.right && mouseY >= heroRect.top && mouseY <= heroRect.bottom;

      const deltaX = mouseX - lastMouseX;
      const deltaY = mouseY - lastMouseY;
      const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
      const timeDelta = Math.max((currentTime - lastMoveTime) / 1000, 0.01);
      const speed = distance / timeDelta;

      if (distance > 0) {
        lastMouseX = mouseX;
        lastMouseY = mouseY;
        lastMoveTime = currentTime;
      }

      if (speed < 2) {
        if (currentTime - lastLowSpeedTime >= 300) {
          trail.forEach((item) => item.element.remove());
          trail = [];
          lastImageBounds = null;
          lastLowSpeedTime = currentTime;
        }
        return;
      }
      lastLowSpeedTime = currentTime;

      let canCreateNewImage = true;
      if (lastImageBounds) {
        const { left, right, top, bottom } = lastImageBounds;
        canCreateNewImage = !(mouseX >= left && mouseX <= right && mouseY >= top && mouseY <= bottom);
      }

      if (heroIntroDone && !isInHeader && isInHero && canCreateNewImage && currentTime - lastTrailTime >= 100) {
        const trailImage = document.createElement('div');
        trailImage.className = 'trail-image';
        trailImage.style.backgroundImage = `url(${trailImages[currentImageIndex]})`;
        trailImage.style.left = `${mouseX - 110}px`;
        trailImage.style.top = `${mouseY - 78}px`;
        document.body.appendChild(trailImage);
        trailImage.classList.add('active');

        lastImageBounds = { left: mouseX - 110, right: mouseX + 110, top: mouseY - 78, bottom: mouseY + 78 };
        trail.push({ element: trailImage, time: currentTime });
        lastTrailTime = currentTime;
        currentImageIndex = (currentImageIndex + 1) % trailImages.length;
      }

      trail = trail.filter((item) => {
        if (currentTime - item.time >= 1000) {
          item.element.remove();
          return false;
        }
        return true;
      });
    });
  }

  /* ---------------------------------------------------------------------
     Services accordion: the image (if the row has one) is positioned so its
     top lines up with the title's top and its bottom lines up with the
     description's bottom, for whichever row is open. Same rule for every row.
     --------------------------------------------------------------------- */
  const serviceRows = document.querySelectorAll('.service-row');

  function positionServiceImage(row) {
    const image = row.querySelector('.service-panel-image');
    const nameEl = row.querySelector('.service-name');
    const descEl = row.querySelector('.service-desc');
    if (!image || !nameEl || !descEl) return;
    const rowRect = row.getBoundingClientRect();
    const nameRect = nameEl.getBoundingClientRect();
    const descRect = descEl.getBoundingClientRect();
    const top = nameRect.top - rowRect.top;
    const height = descRect.bottom - nameRect.top;
    image.style.top = `${top}px`;
    image.style.height = `${Math.max(height, 0)}px`;
  }

  function hideServiceImage(row) {
    const image = row.querySelector('.service-panel-image');
    if (image) image.classList.remove('visible');
  }

  serviceRows.forEach((row) => {
    const trigger = row.querySelector('.service-row-head');
    const panel = row.querySelector('.service-panel');

    if (panel) {
      panel.addEventListener('transitionend', (e) => {
        if (e.propertyName !== 'grid-template-rows') return;
        if (row.classList.contains('active')) {
          positionServiceImage(row);
          const image = row.querySelector('.service-panel-image');
          if (image) image.classList.add('visible');
        }
      });
    }

    trigger.addEventListener('click', () => {
      const wasActive = row.classList.contains('active');
      serviceRows.forEach((r) => {
        r.classList.remove('active');
        r.querySelector('.service-row-head').setAttribute('aria-expanded', 'false');
        hideServiceImage(r);
      });
      if (!wasActive) {
        row.classList.add('active');
        trigger.setAttribute('aria-expanded', 'true');
      }
    });
  });

  window.addEventListener('resize', () => {
    const activeRow = document.querySelector('.service-row.active');
    if (activeRow) positionServiceImage(activeRow);
  });

  /* ---------------------------------------------------------------------
     Selected Work — ported from the reference site's own mechanic, with
     one addition: the "Client/Services/Year" label row is its own
     permanently-sticky element, pinned right below the fixed nav and
     never hidden. Below it, .work-sticky holds every project row and is
     itself sticky, pinned right below the label row (not the nav) — so
     the label row stays put while project rows stack and cycle beneath
     it. Rows are plain flex-columns with natural auto height, so a
     collapsed row (image width 0) is just its own text line tall, and
     collapsed rows stack up compactly above the currently-expanding one
     for free, via normal document flow — no manual bookkeeping needed.

     Each row's image width is scrubbed 0%->100%->0% by scroll: growing
     with no transform (left edge flush with the screen edge), then
     shrinking with a compensating translateX so the right edge stays
     flush with the screen edge as it narrows. Height just follows width
     via a fixed aspect-ratio.

     Row i starts growing the instant row i-1 starts shrinking (row 0
     starts as soon as it scrolls into view), and reaches full width
     exactly at the moment it becomes the front row of the visible stack —
     the same moment described below. .work-scroller is a tall spacer
     (height set below) that gives the sticky wrapper enough scroll room
     to run the whole sequence.

     Stack cap: a row is hidden outright (display:none) the instant the
     NEXT row reaches full width — not before. Row-heads render
     unconditionally regardless of their image's width, so without this,
     an already-fully-shrunk row's text line would keep sitting above the
     next row indefinitely; hiding it exactly when the next row completes
     means a row's text line is always the front-most one for exactly as
     long as its own image is the current/complete one, then disappears
     in the same instant the next row takes over — that hand-off is what
     reads as "pushed up." Hiding it reclaims its space for free via
     normal document flow.
     --------------------------------------------------------------------- */
  const workScroller = document.querySelector('.work-scroller');
  const workSticky = document.querySelector('.work-sticky');
  const workListHead = document.querySelector('.work-list-head');
  const workRows = document.querySelectorAll('.work-row');
  if (workScroller && workSticky && workRows.length && !reduceMotion) {
    const header = document.querySelector('.site-header');
    const rows = Array.from(workRows).map((row) => ({
      row,
      img: row.querySelector('.work-row-media img'),
      video: row.querySelector('.work-row-video'),
    }));

    const HOLD_PX = 250; // how long an image stays at full size before shrinking
    const END_BUFFER = 400; // trailing scroll room so the last row's shrink finishes before release

    let stickyLockScrollY = 0; // scrollY at which .work-sticky locks in place
    let rowLockScrollY = []; // scrollY (relative to lock) at which row i reaches full width
    let appearStartScrollY = [];
    let shrinkSpan = 0; // == the grow span, so a row's shrink finishes exactly as the next reaches full width

    // Mobile: no scrubbed stack at all - rows are a plain static list
    // (CSS mobile pass). Clear every inline style this effect writes so
    // nothing from a previous desktop-width layout lingers.
    const resetForMobile = () => {
      workScroller.style.height = '';
      workSticky.style.top = '';
      if (workListHead) workListHead.style.top = '';
      rows.forEach(({ row, img, video }) => {
        row.style.display = '';
        img.style.width = '';
        img.style.transform = '';
        if (video) {
          video.pause();
          video.classList.remove('visible');
        }
      });
    };

    const measure = () => {
      if (mobileMQ.matches) {
        resetForMobile();
        return;
      }
      const navHeight = header ? header.offsetHeight : 0;
      if (workListHead) workListHead.style.top = `${navHeight}px`;
      const labelHeight = workListHead ? workListHead.offsetHeight : 0;
      workSticky.style.top = `${navHeight + labelHeight}px`;

      // The label row's own height cancels out here: .work-sticky's
      // natural position gains it (it sits right below the label row)
      // and its sticky target gains it too (pinned below the label row),
      // so the lock point is the same scrollY as if there were no label
      // row at all.
      const scrollerDocY = workScroller.getBoundingClientRect().top + window.scrollY;
      stickyLockScrollY = scrollerDocY - navHeight;

      // Everything below is in scroll coordinates local to the lock point
      // (0 = the instant .work-sticky locks) to match how `apply()` reads
      // them. Row 0 starts growing before that instant (as soon as it
      // scrolls into view) and reaches full width exactly at local=0 —
      // i.e. exactly when the row becomes sticky, not before. Every later
      // row starts exactly when the previous one starts shrinking, and
      // its own shrink takes exactly as long as its own grow did, so it
      // finishes disappearing in the same instant the next row completes.
      const GROW_SPAN = Math.max(window.innerHeight, 300);
      shrinkSpan = GROW_SPAN;
      appearStartScrollY = [-GROW_SPAN];
      rowLockScrollY = [0];
      for (let i = 1; i < rows.length; i++) {
        appearStartScrollY[i] = rowLockScrollY[i - 1] + HOLD_PX;
        rowLockScrollY[i] = appearStartScrollY[i] + GROW_SPAN;
      }

      const lastEnd = rowLockScrollY[rowLockScrollY.length - 1] + HOLD_PX + shrinkSpan;
      workScroller.style.height = `${lastEnd + END_BUFFER}px`;
    };
    measure();
    onWidthResize(measure);

    let ticking = false;
    const apply = () => {
      if (mobileMQ.matches) {
        ticking = false;
        return;
      }
      const scrollY = window.scrollY - stickyLockScrollY;

      const isDesktop = window.innerWidth > 900;
      rows.forEach(({ img, video }, i) => {
        let width;
        let translateX = 0;
        if (scrollY < rowLockScrollY[i]) {
          const span = Math.max(rowLockScrollY[i] - appearStartScrollY[i], 1);
          width = Math.min(1, Math.max(0, (scrollY - appearStartScrollY[i]) / span)) * 100;
        } else if (scrollY < rowLockScrollY[i] + HOLD_PX) {
          width = 100;
        } else {
          width = Math.max(0, 1 - (scrollY - rowLockScrollY[i] - HOLD_PX) / shrinkSpan) * 100;
          translateX = 100 - width;
        }
        const widthStr = `${width}%`;
        const transformStr = translateX ? `translate3d(${translateX.toFixed(2)}vw, 0, 0)` : 'none';
        img.style.width = widthStr;
        img.style.transform = transformStr;

        // Desktop-only: the instant a row first hits full width, swap in
        // the same clip used for this project's hover preview on the
        // Works page, lazily assigning its src on first use exactly like
        // .archive-box-video does - then keep mirroring the image's own
        // width/transform every frame so it keeps playing in sync all
        // the way through the shrink-away too, not just the single
        // instant it's at its biggest. It's switched off in the stack-cap
        // pass below, the same moment the row itself is hidden.
        if (!video) return;
        const reachedFull = scrollY >= rowLockScrollY[i];
        const hideAt = rowLockScrollY[i + 1];
        const isCapped = hideAt !== undefined && scrollY >= hideAt;
        const show = isDesktop && reachedFull && !isCapped;
        if (show) {
          video.style.width = widthStr;
          video.style.transform = transformStr;
        }
        if (show && !video.classList.contains('visible')) {
          const src = video.dataset.video;
          if (src && !video.querySelector('source')) {
            const source = document.createElement('source');
            source.src = src;
            source.type = 'video/mp4';
            video.appendChild(source);
            video.load();
          }
          video.currentTime = 0;
          video.play().catch(() => {});
        } else if (!show && video.classList.contains('visible')) {
          video.pause();
        }
        video.classList.toggle('visible', show);
      });

      // Stack cap: a row is hidden the instant the NEXT row reaches full
      // width — see comment above. The label row stays sticky and visible
      // permanently now, so it's excluded from this.
      rows.forEach(({ row }, i) => {
        const hideAt = rowLockScrollY[i + 1];
        row.style.display = hideAt !== undefined && scrollY >= hideAt ? 'none' : '';
      });

      ticking = false;
    };
    apply();
    mobileMQ.addEventListener('change', () => {
      measure();
      apply();
    });
    window.addEventListener(
      'scroll',
      () => {
        if (!ticking) {
          requestAnimationFrame(apply);
          ticking = true;
        }
      },
      { passive: true }
    );
  }

  /* ---------------------------------------------------------------------
     Skills: soft/hard-skill columns slide in from the side and reset when
     scrolled back out of view, so the entrance replays every time.
     --------------------------------------------------------------------- */
  const skillCols = document.querySelectorAll('.skill-col');
  if (skillCols.length) {
    // Mobile: reveal once and stay. Replaying on every crossing made the
    // columns blink in and out as the address bar nudged the viewport edge.
    const skillObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (mobileMQ.matches) {
            if (entry.isIntersecting) {
              entry.target.classList.add('visible');
              skillObserver.unobserve(entry.target);
            }
            return;
          }
          entry.target.classList.toggle('visible', entry.isIntersecting);
        });
      },
      { threshold: 0, rootMargin: '-8% 0px -8% 0px' }
    );
    skillCols.forEach((el) => skillObserver.observe(el));
  }

  /* ---------------------------------------------------------------------
     About page "Our Services" stack exit: the heading and each row are
     independently position:sticky, so CSS alone can't make them release
     together - each one's own "room to stay stuck" comes from its own
     container, and the last row always runs out of room first (it has no
     following sibling to borrow room from). Once the last row's own rect
     reaches its sticky target (the stack is visibly complete), every
     sticky element here (heading + all 4 rows) is switched to
     .about-services-exited (position:static) in one go, each with a
     one-time transform computed to exactly cancel the jump that switch
     would otherwise cause - so the handoff is seamless, and from then on
     they're just normal content scrolling away together at the same 1:1
     rate as the rest of the page, continuous with the scroll rather than
     a timed animation. Scrolling back up past the trigger point reverses
     it, restoring the sticky stacking for re-entry. */
  const servicesSection = document.querySelector('.about-services');
  const lastServiceRow = document.querySelector('.about-service-row:last-child');
  if (servicesSection && lastServiceRow) {
    const exitEls = [
      document.querySelector('.about-services-heading'),
      ...document.querySelectorAll('.about-service-row'),
    ].filter(Boolean);
    let triggerScrollY = null;
    let exited = false;
    let exitTicking = false;

    const doExit = () => {
      triggerScrollY = window.scrollY;
      exitEls.forEach((el) => {
        const before = el.getBoundingClientRect().top;
        el.classList.add('about-services-exited');
        const after = el.getBoundingClientRect().top;
        el.style.transform = `translateY(${(before - after).toFixed(1)}px)`;
      });
      exited = true;
    };
    const undoExit = () => {
      exitEls.forEach((el) => {
        el.classList.remove('about-services-exited');
        el.style.transform = '';
      });
      exited = false;
      triggerScrollY = null;
    };

    const applyExitCheck = () => {
      if (!exited) {
        const target = parseFloat(getComputedStyle(lastServiceRow).top) || 0;
        const top = lastServiceRow.getBoundingClientRect().top;
        if (top <= target + 1) doExit();
      } else if (triggerScrollY !== null && window.scrollY < triggerScrollY) {
        undoExit();
      }
      exitTicking = false;
    };
    applyExitCheck();
    window.addEventListener(
      'scroll',
      () => {
        if (!exitTicking) {
          requestAnimationFrame(applyExitCheck);
          exitTicking = true;
        }
      },
      { passive: true }
    );
    onWidthResize(() => {
      if (exited) undoExit();
      applyExitCheck();
    });
  }

  /* ---------------------------------------------------------------------
     Generic cycling reveal: same technique as the skill columns above,
     but under its own reusable class - unlike .reveal (fires once and
     unobserves), .cycle-reveal elements toggle .visible on every crossing
     of the viewport edge, in either scroll direction, so the entrance
     replays going down and again going back up. Used by the project
     reel's panels.
     --------------------------------------------------------------------- */
  const cycleEls = document.querySelectorAll('.cycle-reveal');
  if (cycleEls.length) {
    // Mobile: reveal once and stay - replaying the fade + 28px jump on
    // every crossing read as a glitch while scrolling, and the address
    // bar nudging the viewport edge could retrigger it mid-read.
    const cycleObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (mobileMQ.matches) {
            if (entry.isIntersecting) {
              entry.target.classList.add('visible');
              cycleObserver.unobserve(entry.target);
            }
            return;
          }
          entry.target.classList.toggle('visible', entry.isIntersecting);
        });
      },
      { threshold: 0, rootMargin: '-8% 0px -8% 0px' }
    );
    cycleEls.forEach((el) => cycleObserver.observe(el));
  }

  /* ---------------------------------------------------------------------
     Project-page media parallax: a scroll-linked zoom+pan drift on plain
     images only (.parallax-media) - videos, the reel, the more-projects
     carousel, and the duo-pair rows all get none of this. Same
     rAF-throttled scroll-ticking pattern as the work-row forming effect
     above, so it stays smooth regardless of how many elements a page
     has. */
  const parallaxMediaEls = document.querySelectorAll('.parallax-media');
  if (parallaxMediaEls.length && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const PARALLAX_RANGE = 60;
    let parallaxTicking = false;
    // Cached, and only refreshed on a width change: reading innerHeight
    // live made every image jump the moment the mobile address bar slid
    // in or out mid-scroll.
    let vh = window.innerHeight;
    onWidthResize(() => {
      vh = window.innerHeight;
      applyParallax();
    });
    const applyParallax = () => {
      parallaxMediaEls.forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.bottom < -200 || rect.top > vh + 200) return; // skip far-offscreen elements
        const parsedSpeed = parseFloat(el.dataset.parallaxSpeed);
        const speed = Number.isNaN(parsedSpeed) ? 1 : parsedSpeed; // (a plain `|| 1` fallback would wrongly treat speed="0" as unset, since 0 is falsy)
        const maxOffset = PARALLAX_RANGE * Math.abs(speed);
        const center = rect.top + rect.height / 2;
        const progress = Math.max(-1, Math.min(1, (center - vh / 2) / vh));
        const offset = progress * PARALLAX_RANGE * speed;
        // Scale is derived from this element's own max possible offset vs.
        // its own rendered height, so the overscan always covers the full
        // travel range - no matter how tall/short the element or how fast
        // its speed multiplier, the frame edge never shows through.
        const scale = 1 + (2 * maxOffset + 16) / Math.max(rect.height, 1);
        el.style.setProperty('--parallax-y', `${offset.toFixed(1)}px`);
        el.style.setProperty('--parallax-scale', scale.toFixed(3));
      });
      parallaxTicking = false;
    };
    applyParallax();
    window.addEventListener(
      'scroll',
      () => {
        if (!parallaxTicking) {
          requestAnimationFrame(applyParallax);
          parallaxTicking = true;
        }
      },
      { passive: true }
    );
  }

  /* ---------------------------------------------------------------------
     Phones: project-page strips (media reel, "More projects") are plain
     native horizontal scrollers (see the matching block in styles.css)
     instead of a finger-scrubbed CSS marquee, with no ends: the track
     holds three identical sets and starts on the middle one. Whenever
     the strip comes to rest outside that middle set, it's shifted by
     exactly one set width - an invisible jump, since the sets match - so
     there is always a full set of runway in both directions and a swipe
     never hits a wall. The shift only happens once a swipe (and its iOS
     momentum) has settled, never mid-gesture.
     Between touches the strip drifts on its own; after a swipe the drift
     eases back in over ~0.8s instead of restarting abruptly.
     --------------------------------------------------------------------- */
  const nativeDriftStrip = (viewport, track, pxPerSec) => {
    // The markup already has two sets (A + A'); add a third.
    const kids = Array.from(track.children);
    const setCount = kids.length / 2;
    kids.slice(0, setCount).forEach((el) => {
      const clone = el.cloneNode(true);
      clone.setAttribute('aria-hidden', 'true');
      clone.querySelectorAll('a').forEach((a) => a.setAttribute('tabindex', '-1'));
      track.appendChild(clone);
    });
    track.querySelectorAll('video').forEach((v) => { v.muted = true; v.play?.().catch(() => {}); });

    const setWidth = () => viewport.scrollWidth / 3;
    let pos = 0;
    let expected = -1;
    let touching = false;
    let lastUserScroll = -Infinity;
    let lastT = 0;
    let raf = null;
    let settleTimer = null;
    const IDLE_MS = 1200;
    const RAMP_MS = 800;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

    const setScroll = (x) => { expected = Math.round(x); viewport.scrollLeft = x; pos = x; };
    // Keep the resting position inside the middle set.
    const recenter = () => {
      const w = setWidth();
      if (!w) return;
      let x = viewport.scrollLeft;
      if (x < w) x += w;
      else if (x >= 2 * w) x -= w;
      else return;
      setScroll(x);
    };
    // Start on the middle set (after layout so widths are real).
    requestAnimationFrame(() => setScroll(setWidth()));
    onWidthResize(() => { const w = setWidth(); setScroll(w + (((pos % w) + w) % w)); });

    const settle = () => {
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => { if (!touching) recenter(); }, 140);
    };
    viewport.addEventListener('touchstart', () => { touching = true; clearTimeout(settleTimer); }, { passive: true });
    const release = () => { touching = false; lastUserScroll = performance.now(); settle(); };
    viewport.addEventListener('touchend', release, { passive: true });
    viewport.addEventListener('touchcancel', release, { passive: true });
    viewport.addEventListener('scroll', () => {
      const x = viewport.scrollLeft;
      if (Math.abs(x - expected) <= 1) return; // our own write
      expected = -1;
      pos = x;
      lastUserScroll = performance.now();
      if (!touching) settle();
    }, { passive: true });

    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      const dt = lastT ? Math.min(now - lastT, 64) : 0;
      lastT = now;
      if (!mobileMQ.matches || reduced.matches || touching) return;
      const idle = now - lastUserScroll - IDLE_MS;
      if (idle < 0) return;
      const w = setWidth();
      if (!w) return;
      const ramp = Math.min(1, idle / RAMP_MS);
      const eased = ramp * ramp * (3 - 2 * ramp);
      let x = pos + (pxPerSec * eased * dt) / 1000;
      if (x >= 2 * w) x -= w;
      setScroll(x);
    };
    // Only spend frames while the strip is actually on screen.
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && raf === null) { lastT = 0; raf = requestAnimationFrame(tick); }
      else if (!entry.isIntersecting && raf !== null) { cancelAnimationFrame(raf); raf = null; }
    }).observe(viewport);
  };

  /* ---------------------------------------------------------------------
     Project reel: infinite auto-scrolling media marquee - same click-drag
     technique as the client-logos marquee above (scrubs the animation's
     currentTime, letting go resumes auto-scroll from wherever it's left),
     but unlike that marquee, hover never touches its speed - it always
     drifts at the same slow, constant rate.
     --------------------------------------------------------------------- */
  const reelSection = document.querySelector('.project-reel');
  const reelTrack = document.querySelector('.reel-track');
  if (reelSection && reelTrack) {
    const reelViewport = reelSection.querySelector('.reel-viewport');
    if (mobileMQ.matches && reelViewport) {
      // Lazy images inside a sideways scroller load late on iOS - the
      // panel shows black until well after it's swiped into view - so
      // fetch them up front (the duplicates share the same URLs).
      reelTrack.querySelectorAll('img[loading="lazy"]').forEach((img) => { img.loading = 'eager'; });
      reelTrack.querySelectorAll('video[preload="none"]').forEach((v) => { v.preload = 'auto'; });
      nativeDriftStrip(reelViewport, reelTrack, 22);
    }
    const getReelAnim = () => reelTrack.getAnimations()[0];
    let reelDragging = false;
    let reelDragStartX = 0;
    let reelVirtualTime = 0;
    let reelDurationMs = 90000;
    let reelPxPerMs = 0;

    const startReelDrag = (e) => {
      if (mobileMQ.matches) return;
      const anim = getReelAnim();
      if (!anim) return;
      const timing = anim.effect.getTiming();
      reelDurationMs = typeof timing.duration === 'number' ? timing.duration : reelDurationMs;
      reelPxPerMs = (reelTrack.scrollWidth / 2) / reelDurationMs;

      reelDragging = true;
      cursor?.classList.add('dragging');
      reelDragStartX = e.clientX;
      reelVirtualTime = anim.currentTime || 0;
      anim.pause();
      reelSection.setPointerCapture(e.pointerId);
    };
    const pendingReelTouch = trackTouchIntent(reelSection, startReelDrag);

    reelSection.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') startReelDrag(e);
    });

    reelSection.addEventListener('pointermove', (e) => {
      if (pendingReelTouch(e)) return;
      if (!reelDragging || !reelPxPerMs) return;
      const anim = getReelAnim();
      if (!anim) return;
      const deltaX = e.clientX - reelDragStartX;
      const newTime = reelVirtualTime - deltaX / reelPxPerMs;
      anim.currentTime = ((newTime % reelDurationMs) + reelDurationMs) % reelDurationMs;
    });

    const endReelDrag = () => {
      if (!reelDragging) return;
      reelDragging = false;
      cursor?.classList.remove('dragging');
      const anim = getReelAnim();
      if (anim) {
        anim.playbackRate = 1;
        anim.play();
      }
    };
    reelSection.addEventListener('pointerup', endReelDrag);
    reelSection.addEventListener('pointercancel', endReelDrag);
  }

  /* ---------------------------------------------------------------------
     Project page: "More projects" carousel - directional nod to
     melvinwinkeler.com/projects/ambiance-wellness's own version (see
     reference_img/MORE_WORKS.png). Same continuous-marquee technique as
     the media reel above (content duplicated so translateX(-50%) loops
     seamlessly, auto-scrolling on its own) rather than a static row that
     only moves when clicked/dragged - and the same click-drag-scrubs-the-
     animation approach, including the drag-cursor hint, which the first
     pass left out entirely. Arrow buttons still work, nudging the
     animation's currentTime by exactly one card with an eased tween
     instead of jumping straight to it.
     --------------------------------------------------------------------- */
  const moreTrack = document.querySelector('#more-track');
  const moreViewport = document.querySelector('.more-viewport');
  if (moreTrack && moreViewport) {
    // Years match this project's own real-world timeline (see
    // works-row-year in works.html) rather than invented dates.
    const MORE_PROJECTS = [
      { name: 'Asics', year: '2025', image: 'img/home/work/WORKS_SECTION_1_SQUARE.webp', href: 'work-asics.html' },
      { name: 'Ítaca', year: '2026', image: 'img/home/work/WORKS_SECTION_2_SQUARE.webp', href: 'work-itaca.html' },
      { name: 'Fourier', year: '2025', image: 'img/home/work/WORKS_SECTION_3_SQUARE.webp', href: 'work-fourier.html' },
      { name: 'Doble', year: '2026', image: 'img/home/work/WORKS_SECTION_4_SQUARE.webp', href: 'work-doble.html' },
      { name: 'Brudy', year: '2024', image: 'img/home/work/WORKS_SECTION_5_SQUARE.webp', href: 'work-brudy.html' },
      { name: 'Humpier', year: '2024', image: 'img/home/work/WORKS_SECTION_6_SQUARE.webp', href: 'work-humpier.html' },
    ];

    const cardHTML = (item) => `
      <div class="more-card">
        <a class="more-card-media" href="${item.href}" draggable="false">
          <img src="${item.image}" alt="${item.name} project cover" loading="lazy" draggable="false" />
        </a>
        <div class="more-card-info">
          <span class="more-card-name">${item.name}</span>
          <span class="more-card-year">${item.year}</span>
        </div>
      </div>
    `;
    moreTrack.innerHTML = MORE_PROJECTS.map(cardHTML).join('') + MORE_PROJECTS.map(cardHTML).join('');
    // Belt-and-suspenders: an <a> is natively draggable in every browser
    // regardless of the draggable="false" attribute reliability, and that
    // native link-drag was swallowing the pointer gesture before our own
    // pointermove ever saw it move - which is why dragging from directly
    // on top of a card did nothing.
    moreViewport.addEventListener('dragstart', (e) => e.preventDefault());

    // Each card is a real link to its own project now (see href above).
    // A plain click should navigate there (with the site's usual page-
    // transition sweep, since these anchors are injected after the
    // generic a[href$=".html"] click-handler pass above already ran);
    // a drag that actually moved the strip should not also fire a
    // navigation - see the moreDidDrag threshold-gate below.
    moreTrack.querySelectorAll('.more-card-media').forEach((link) => {
      link.addEventListener('click', (e) => {
        if (moreDidDrag || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        navigateWithTransition(link.getAttribute('href'));
      });
    });

    const moreCards = Array.from(moreTrack.children);
    const moreStepPx = () => moreCards[1].getBoundingClientRect().left - moreCards[0].getBoundingClientRect().left;
    const getMoreAnim = () => moreTrack.getAnimations()[0];
    const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

    // Shared eased tween of the animation's own currentTime by a fixed
    // ms delta, pausing for the tween and resuming auto-scroll after -
    // used both by the arrow-button nudge and by the drag-release snap.
    const tweenMoreTime = (deltaMs, durationMs, tweenMs, onDone) => {
      const anim = getMoreAnim();
      if (!anim) return;
      const startTime = anim.currentTime || 0;
      anim.pause();
      const t0 = performance.now();
      const frame = (now) => {
        const p = Math.min(1, (now - t0) / tweenMs);
        const cur = startTime + deltaMs * easeOutCubic(p);
        anim.currentTime = ((cur % durationMs) + durationMs) % durationMs;
        if (p < 1) requestAnimationFrame(frame);
        else if (onDone) onDone();
        else anim.play();
      };
      requestAnimationFrame(frame);
    };

    let moreDragging = false;
    let moreDragStartX = 0;
    let moreDragStartY = 0;
    let moreVirtualTime = 0;
    let moreDurationMs = 70000;
    let morePxPerMs = 0;

    // A plain click on a card (press+release with no meaningful movement)
    // must still reach its own <a href>, so dragging the animation only
    // engages - pausing it, taking pointer capture - once the pointer has
    // actually moved past a small threshold, same pattern as the
    // Playground filmstrip's drag-to-swipe. moreDidDrag stays true across
    // the pointerup that ends a real drag (so the click event that follows
    // it, if any, is ignored by the card's own click handler above) and
    // only resets on the next pointerdown.
    const MORE_DRAG_THRESHOLD = 6;
    let morePointerId = null;
    let moreDidDrag = false;
    let morePendingAnim = null;

    // Velocity-based skew: the card row tilts slightly in the direction
    // of the drag, proportional to how fast the pointer is moving, and
    // straightens back out on release - the tilt/skew effect confirmed
    // present on melvinwinkeler.com's own slider. Kept on .more-viewport
    // (a separate element from .more-track) so it layers on top of the
    // marquee's own translateX animation instead of fighting it - one
    // element scrubs position via the Web Animations API, the other
    // handles the skew via plain inline style.
    const MAX_SKEW_DEG = 10;
    let moreLastX = 0;
    let moreLastT = 0;
    let moreSkewRAF = null;

    const setMoreSkew = (deg) => {
      moreViewport.style.transform = deg ? `skewX(${deg.toFixed(2)}deg)` : '';
    };

    if (mobileMQ.matches) {
      moreTrack.querySelectorAll('img[loading="lazy"]').forEach((img) => { img.loading = 'eager'; });
      nativeDriftStrip(moreViewport, moreTrack, 18);
    }

    moreViewport.addEventListener('pointerdown', (e) => {
      // Phones scroll this strip natively - no scrub, skew or snap.
      if (mobileMQ.matches) return;
      const anim = getMoreAnim();
      if (!anim) return;
      moreDidDrag = false;
      morePointerId = e.pointerId;
      morePendingAnim = anim;
      moreDragStartX = e.clientX;
      moreDragStartY = e.clientY;
      moreLastX = e.clientX;
      moreLastT = performance.now();
    });
    moreViewport.addEventListener('pointermove', (e) => {
      if (morePointerId === null || e.pointerId !== morePointerId) return;
      if (!moreDragging) {
        const moveX = Math.abs(e.clientX - moreDragStartX);
        const moveY = Math.abs(e.clientY - moreDragStartY);
        if (moveX < MORE_DRAG_THRESHOLD && moveY < MORE_DRAG_THRESHOLD) return;
        // Touch moving mostly vertically is a page scroll, not a drag -
        // let it go (this used to skew + pause the strip mid-scroll).
        if (e.pointerType !== 'mouse' && moveY >= moveX) {
          morePointerId = null;
          return;
        }
        if (moveX < MORE_DRAG_THRESHOLD) return;
        // Threshold cleared - engage dragging now, same moment a real drag
        // starts, not on every plain press.
        const anim = morePendingAnim;
        if (!anim) return;
        const timing = anim.effect.getTiming();
        moreDurationMs = typeof timing.duration === 'number' ? timing.duration : moreDurationMs;
        morePxPerMs = (moreTrack.scrollWidth / 2) / moreDurationMs;

        moreDragging = true;
        moreDidDrag = true;
        cursor?.classList.add('dragging');
        moreVirtualTime = anim.currentTime || 0;
        anim.pause();
        moreViewport.setPointerCapture(morePointerId);

        if (moreSkewRAF) cancelAnimationFrame(moreSkewRAF);
        moreViewport.style.transition = 'none';
      }
      if (!morePxPerMs) return;
      const anim = getMoreAnim();
      if (!anim) return;
      const deltaX = e.clientX - moreDragStartX;
      const newTime = moreVirtualTime - deltaX / morePxPerMs;
      anim.currentTime = ((newTime % moreDurationMs) + moreDurationMs) % moreDurationMs;

      const now = performance.now();
      const dt = now - moreLastT;
      if (dt > 0) {
        const velocity = (e.clientX - moreLastX) / dt; // px/ms
        setMoreSkew(Math.max(-MAX_SKEW_DEG, Math.min(MAX_SKEW_DEG, -velocity * 6)));
      }
      moreLastX = e.clientX;
      moreLastT = now;
    });
    // Letting go snaps to the nearest card instead of leaving the strip
    // wherever it was dropped - measured directly off the reference
    // (releasing mid-drag there snaps its transform to the nearest slide
    // boundary in a single step), not a free pan that just stops - and
    // the skew relaxes back to flat over the same release, rather than
    // vanishing instantly.
    const endMoreDrag = () => {
      morePointerId = null;
      if (!moreDragging || !morePxPerMs) return;
      moreDragging = false;
      cursor?.classList.remove('dragging');

      moreViewport.style.transition = 'transform 0.4s var(--ease-out)';
      setMoreSkew(0);

      const anim = getMoreAnim();
      if (!anim) return;
      const stepPx = moreStepPx();
      const currentPx = (anim.currentTime || 0) * morePxPerMs;
      const nearestPx = Math.round(currentPx / stepPx) * stepPx;
      const deltaMs = (nearestPx - currentPx) / morePxPerMs;
      tweenMoreTime(deltaMs, moreDurationMs, 280, () => { anim.playbackRate = 1; anim.play(); });
    };
    moreViewport.addEventListener('pointerup', endMoreDrag);
    moreViewport.addEventListener('pointercancel', endMoreDrag);

    // Arrow buttons: nudge by exactly one card's worth of distance.
    const nudgeMore = (direction) => {
      if (mobileMQ.matches) {
        moreViewport.scrollBy({ left: moreStepPx() * direction, behavior: 'smooth' });
        return;
      }
      const anim = getMoreAnim();
      if (!anim) return;
      const timing = anim.effect.getTiming();
      const durationMs = typeof timing.duration === 'number' ? timing.duration : moreDurationMs;
      const pxPerMs = (moreTrack.scrollWidth / 2) / durationMs;
      const deltaMs = (moreStepPx() / pxPerMs) * direction;
      tweenMoreTime(deltaMs, durationMs, 450);
    };
    document.querySelector('#more-next')?.addEventListener('click', () => nudgeMore(1));
    document.querySelector('#more-prev')?.addEventListener('click', () => nudgeMore(-1));
  }

  /* ---------------------------------------------------------------------
     Duo row (the staggered image pair before "03 - Solution"): on
     desktop, where the two images sit side by side, their combined
     height - the shared image height plus the vertical offset between
     them - is sized to exactly fill the space below the fixed header
     down to the bottom of the viewport. The header's real height is
     measured rather than assumed, since it varies by breakpoint (its
     padding changes at several widths - see --header-py). Below the
     tablet breakpoint the pair stacks instead of sitting side by side,
     so this is skipped there and the plain CSS clamp takes over.
     --------------------------------------------------------------------- */
  const duoRow = document.querySelector('.project-row--duo');
  const siteHeader = document.querySelector('.site-header');
  if (duoRow && siteHeader) {
    const duoLastMedia = duoRow.querySelector('.project-row-media:last-child');
    const sizeDuoRow = () => {
      if (window.innerWidth <= 1024) {
        duoRow.style.removeProperty('--duo-img-h');
        return;
      }
      const headerH = siteHeader.getBoundingClientRect().height;
      const staggerPx = parseFloat(getComputedStyle(duoLastMedia).marginTop) || 0;
      const available = window.innerHeight - headerH;
      duoRow.style.setProperty('--duo-img-h', `${Math.max(200, available - staggerPx)}px`);
    };
    sizeDuoRow();
    window.addEventListener('resize', sizeDuoRow);
  }

  /* ---------------------------------------------------------------------
     Works page: the filter/toggle row pins itself right below the fixed
     nav once scrolled to, same pattern as the Home page's Selected Work
     label row. Picking a filter or switching view also jumps the page up
     to exactly that pinned position (if not already there), so the user
     starts reviewing the newly-filtered/re-ordered results from the top
     instead of wherever they happened to be scrolled to.
     --------------------------------------------------------------------- */
  const worksHeroRow = document.querySelector('.works-hero-row');
  let scrollWorksHeroRowToStuck = () => {};
  if (worksHeroRow) {
    const header = document.querySelector('.site-header');
    let lockScrollY = 0;

    // The scrollY at which the row first becomes stuck has to be measured
    // while it's still in its natural, un-stuck position - once stuck,
    // getBoundingClientRect() reports the clamped position (not the true
    // document position), and reading it then would corrupt this. It's
    // also read-only measured while scrolled above the last-known lock
    // point, since filtering/toggling can shrink the content below the
    // row and pop it loose right before this would otherwise re-run.
    const measureWorksHeroRow = () => {
      const stuckTop = header ? header.offsetHeight : 0;
      worksHeroRow.style.top = `${stuckTop}px`;
      if (window.scrollY <= lockScrollY) {
        const naturalDocY = worksHeroRow.getBoundingClientRect().top + window.scrollY;
        lockScrollY = naturalDocY - stuckTop;
      }
    };
    measureWorksHeroRow();
    onWidthResize(measureWorksHeroRow);

    scrollWorksHeroRowToStuck = () => {
      if (window.scrollY > lockScrollY) {
        window.scrollTo({ top: lockScrollY, behavior: reduceMotion ? 'auto' : 'smooth' });
      }
    };
  }

  /* ---------------------------------------------------------------------
     Works page: slider/list view toggle (no-op on pages without it)
     --------------------------------------------------------------------- */
  const viewButtons = document.querySelectorAll('.view-btn');
  const viewPanels = document.querySelectorAll('[data-view-panel]');
  if (viewButtons.length && viewPanels.length) {
    viewButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.view;
        viewButtons.forEach((b) => b.classList.toggle('active', b === btn));
        viewPanels.forEach((panel) => {
          panel.hidden = panel.dataset.viewPanel !== target;
        });
        scrollWorksHeroRowToStuck();
      });
    });
  }

  /* ---------------------------------------------------------------------
     Works page, Boxes view: a static top-aligned grid (no scroll-triggered
     reveal) — each row resizes on hover via pure CSS (:has(), see
     .works-boxes-row rules), so the only JS left here is swapping in the
     hover video/gif. Boxes without a data-video yet just do nothing - no
     broken video element ever gets a src, so there's nothing to fail to load.
     --------------------------------------------------------------------- */
  const archiveBoxes = document.querySelectorAll('.archive-box');
  archiveBoxes.forEach((box) => {
    const video = box.querySelector('.archive-box-video');
    const src = video && video.dataset.video;
    // Touch devices fire mouseenter on tap, which would start a video
    // (and download it) right as the user is navigating away.
    if (!video || !src || !finePointer) return;
    box.addEventListener('mouseenter', () => {
      if (!video.querySelector('source')) {
        const source = document.createElement('source');
        source.src = src;
        source.type = src.endsWith('.webm') ? 'video/webm' : 'video/mp4';
        video.appendChild(source);
        video.load();
      }
      video.currentTime = 0;
      video.play().catch(() => {});
      video.classList.add('visible');
    });
    box.addEventListener('mouseleave', () => {
      video.classList.remove('visible');
      video.pause();
    });
  });

  /* ---------------------------------------------------------------------
     Works page: category filter chips show/hide matching cards and rows
     in both views at once, so the filter stays applied across the toggle.
     --------------------------------------------------------------------- */
  const filterChips = document.querySelectorAll('.filter-chip');
  const filterableItems = document.querySelectorAll('[data-tags]');
  const worksBoxesGrid = document.querySelector('.works-boxes-grid');
  if (filterChips.length && filterableItems.length) {
    // Mobile: a native <select> with one option per chip (same labels,
    // same order, plus a count), so the chip list in works.html stays the
    // single source of truth.
    const filterNative = document.querySelector('.works-filter-native');
    const filterCurrent = document.querySelector('.works-filter-current');

    const applyFilter = (filter) => {
      filterChips.forEach((c) => c.classList.toggle('active', c.dataset.filter === filter));
      if (filterNative && filterNative.value !== filter) filterNative.value = filter;
      const activeChip = Array.from(filterChips).find((c) => c.dataset.filter === filter);
      if (filterCurrent && activeChip) filterCurrent.textContent = activeChip.textContent;
      filterableItems.forEach((item) => {
        const tags = item.dataset.tags.split(',');
        item.classList.toggle('filtered-out', filter !== 'all' && !tags.includes(filter));
      });
      if (worksBoxesGrid) worksBoxesGrid.classList.toggle('is-filtering', filter !== 'all');
      scrollWorksHeroRowToStuck();
    };

    filterChips.forEach((chip) => {
      chip.addEventListener('click', () => applyFilter(chip.dataset.filter));
    });

    if (filterNative) {
      // Count only the boxes actually on show (not temporarily hidden ones).
      const liveBoxes = Array.from(document.querySelectorAll('.archive-box[data-tags]')).filter(
        (box) => !box.closest('.is-hidden-temp')
      );
      filterChips.forEach((chip) => {
        const filter = chip.dataset.filter;
        const count = filter === 'all'
          ? liveBoxes.length
          : liveBoxes.filter((box) => box.dataset.tags.split(',').includes(filter)).length;
        const option = document.createElement('option');
        option.value = filter;
        option.textContent = `${chip.textContent} (${count})`;
        filterNative.appendChild(option);
      });
      const activeChip = document.querySelector('.filter-chip.active');
      if (activeChip) filterNative.value = activeChip.dataset.filter;
      filterNative.addEventListener('change', () => applyFilter(filterNative.value));
    }
  }

  /* ---------------------------------------------------------------------
     Works page: list view, hovering a row floats a preview by the cursor -
     the project's hover video where one exists, its still image otherwise
     (desktop only, no-op on touch since mouseenter/mousemove don't fire
     meaningfully there). Moving straight from one row to another (without
     the preview ever fully leaving) re-triggers the "switching" blur dip
     instead of just hard-cutting to the new media.
     --------------------------------------------------------------------- */
  const worksRows = document.querySelectorAll('.works-row');
  const worksPreview = document.querySelector('.works-list-preview');
  if (worksRows.length && worksPreview && finePointer) {
    const previewImg = worksPreview.querySelector('.works-list-preview-img');
    const previewVideo = worksPreview.querySelector('.works-list-preview-video');
    let activeRow = null;

    const setPreviewContent = (row) => {
      previewImg.src = row.dataset.image || '';
      previewVideo.pause();
      previewVideo.innerHTML = '';
      previewVideo.classList.remove('visible');
      const src = row.dataset.video;
      if (!src) return;
      const source = document.createElement('source');
      source.src = src;
      source.type = src.endsWith('.webm') ? 'video/webm' : 'video/mp4';
      previewVideo.appendChild(source);
      previewVideo.load();
      previewVideo.currentTime = 0;
      previewVideo.play().catch(() => {});
      previewVideo.classList.add('visible');
    };

    worksRows.forEach((row) => {
      row.addEventListener('mouseenter', () => {
        worksPreview.classList.add('visible');
        if (activeRow && activeRow !== row) {
          worksPreview.classList.add('switching');
          setTimeout(() => {
            setPreviewContent(row);
            worksPreview.classList.remove('switching');
          }, 140);
        } else {
          setPreviewContent(row);
        }
        activeRow = row;
      });
      row.addEventListener('mousemove', (e) => {
        worksPreview.style.left = `${e.clientX}px`;
        worksPreview.style.top = `${e.clientY}px`;
      });
      row.addEventListener('mouseleave', () => {
        worksPreview.classList.remove('visible');
        activeRow = null;
      });
    });
  }
  // A row is a plain <li> (not an <a>, so its own text can still sit in
  // normal inline flow), so a click-through to a finished project page is
  // opt-in via data-href - most projects don't have one yet.
  worksRows.forEach((row) => {
    if (!row.dataset.href) return;
    row.classList.add('interactive');
    row.addEventListener('click', () => navigateWithTransition(row.dataset.href));
  });

  /* ---------------------------------------------------------------------
     Playground: filmstrip carousel. Every card shares one top edge; the
     focused one grows to full height while its neighbours stay clipped to
     half (pure CSS, via the .active class), and the track translates as a
     whole to keep the focused card centred - individual cards never move
     themselves. Card height/width live as CSS custom properties on
     .pg-carousel so this file only ever measures the rendered DOM instead
     of duplicating the sizing formula.
     --------------------------------------------------------------------- */
  const pgCarousel = document.querySelector('#pg-carousel');
  if (pgCarousel) {
    const PG_LOOKS = [
      { title: 'Court\nLight', image: 'img/home/work/WORKS_SECTION_1.webp', credit: 'By ATOZ Studio.', meta: ['Study', 'Sport', '2026'] },
      { title: 'Slow\nRealty', image: 'img/home/work/WORKS_SECTION_2.webp', credit: 'By ATOZ Studio.', meta: ['Study', 'Interior', '2025'] },
      { title: 'Ride\nApparel', image: 'img/home/work/WORKS_SECTION_3.webp', credit: 'By ATOZ Studio.', meta: ['Study', 'Apparel', '2026'] },
      { title: 'Pack\nTexture', image: 'img/home/work/WORKS_SECTION_4.webp', credit: 'By ATOZ Studio.', meta: ['Study', 'Packaging', '2025'] },
      { title: 'Ink\nWater', image: 'img/home/work/WORKS_SECTION_5.webp', credit: 'By ATOZ Studio.', meta: ['Study', 'Skincare', '2024'] },
      { title: 'Type\nSpecimen', image: 'img/home/services/SERVICES_SECTION_1.webp', credit: 'By ATOZ Studio.', meta: ['Study', 'Type', '2025'] },
      { title: 'Grid\nSystem', image: 'img/home/services/SERVICES_SECTION_2.webp', credit: 'By ATOZ Studio.', meta: ['Study', 'Systems', '2025'] },
      { title: 'Code\nLayer', image: 'img/home/services/SERVICES_SECTION_3.webp', credit: 'By ATOZ Studio.', meta: ['Study', 'Code', '2026'] },
      { title: 'Signal\nAgent', image: 'img/home/services/SERVICES_SECTION_4.webp', credit: 'By ATOZ Studio.', meta: ['Study', 'Agents', '2026'] },
      { title: 'Trail\nSketch', image: 'img/home/hero-trail/HERO_SECTION_1.webp', credit: 'By ATOZ Studio.', meta: ['Study', 'Sketch', '2024'] },
      { title: 'Fine\nPortrait', image: 'img/home/hero-trail/HERO_SECTION_2.webp', credit: 'By ATOZ Studio.', meta: ['Study', 'Portrait', '2024'] },
      { title: 'Soft\nFocus', image: 'img/home/hero-trail/HERO_SECTION_3.webp', credit: 'By ATOZ Studio.', meta: ['Study', 'Focus', '2025'] },
      { title: 'Grain\nStudy', image: 'img/home/hero-trail/HERO_SECTION_4.webp', credit: 'By ATOZ Studio.', meta: ['Study', 'Grain', '2025'] },
      { title: 'Silver\nLight', image: 'img/home/hero-trail/HERO_SECTION_5.webp', credit: 'By ATOZ Studio.', meta: ['Study', 'Light', '2023'] },
      { title: 'Paper\nTexture', image: 'img/home/hero-trail/HERO_SECTION_6.webp', credit: 'By ATOZ Studio.', meta: ['Study', 'Paper', '2023'] },
      { title: 'Quiet\nFrame', image: 'img/home/hero-trail/HERO_SECTION_7.webp', credit: 'By ATOZ Studio.', meta: ['Study', 'Frame', '2024'] },
      { title: 'Night\nContact', image: 'img/home/hero-trail/HERO_SECTION_8.webp', credit: 'By ATOZ Studio.', meta: ['Study', 'Contact', '2026'] },
      { title: 'Analog\nPass', image: 'img/home/hero-trail/HERO_SECTION_9.webp', credit: 'By ATOZ Studio.', meta: ['Study', 'Analog', '2025'] },
      { title: 'Last\nLight', image: 'img/home/hero-trail/HERO_SECTION_10.webp', credit: 'By ATOZ Studio.', meta: ['Study', 'Film', '2026'] },
      { title: 'Court\nSide', image: 'img/home/work/ferra-optimized.webp', credit: 'By ATOZ Studio.', meta: ['Study', 'Sport', '2025'] },
    ];

    const strip = pgCarousel.querySelector('#pg-strip');
    const track = pgCarousel.querySelector('#pg-track');
    const bgLayers = [pgCarousel.querySelector('#pg-bg-img-a'), pgCarousel.querySelector('#pg-bg-img-b')];
    let activeBg = 0;
    const titleEl = pgCarousel.querySelector('#pg-title');
    const creditEl = pgCarousel.querySelector('#pg-credit');
    const metaEl = pgCarousel.querySelector('#pg-meta');
    const taglineEl = pgCarousel.querySelector('.pg-tagline');
    const countCurrent = pgCarousel.querySelector('#pg-count-current');
    const countTotal = pgCarousel.querySelector('#pg-count-total');
    const railFill = pgCarousel.querySelector('#pg-rail-fill');
    const prevBtn = pgCarousel.querySelector('#pg-prev');
    const nextBtn = pgCarousel.querySelector('#pg-next');

    if (taglineEl) requestAnimationFrame(() => taglineEl.classList.add('visible'));

    // Wipes the incoming layer into view via clip-path (a left-to-right
    // curtain reveal over the outgoing layer beneath, rather than a flat
    // opacity crossfade) and gives it a slow Ken-Burns zoom-out, restarted
    // from scratch on every call since a layer gets reused every other
    // slide. clip-path is compositor-only (no layout/paint cost), so this
    // is as cheap as the crossfade it replaces.
    const WIPE_MS = 900;
    const ZOOM_MS = 7000;
    const easeInOut = getComputedStyle(document.documentElement).getPropertyValue('--ease-in-out') || 'ease';
    const setBackground = (src) => {
      const incoming = bgLayers[1 - activeBg];
      const outgoing = bgLayers[activeBg];
      incoming.src = src;
      incoming.classList.add('active');
      outgoing.classList.remove('active');
      if (reduceMotion) {
        incoming.style.transition = 'none';
        incoming.style.clipPath = 'inset(0 0 0 0)';
        incoming.style.transform = 'scale(1)';
      } else {
        incoming.style.transition = 'none';
        incoming.style.clipPath = 'inset(0 100% 0 0)';
        incoming.style.transform = 'scale(1.08)';
        void incoming.offsetHeight; // force reflow so the next line actually restarts the animation
        incoming.style.transition = `clip-path ${WIPE_MS}ms ${easeInOut}, transform ${ZOOM_MS}ms linear`;
        incoming.style.clipPath = 'inset(0 0 0 0)';
        incoming.style.transform = 'scale(1)';
      }
      activeBg = 1 - activeBg;
    };

    const last = PG_LOOKS.length - 1;
    let index = 0;
    let cards = [];

    // Build the strip once from data, instead of hand-writing 5 near-
    // identical blocks in the HTML.
    PG_LOOKS.forEach((item, i) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'pg-card';
      card.setAttribute('aria-label', item.title.replace('\n', ' '));
      card.innerHTML = `<img src="${item.image}" alt="" loading="lazy" /><span class="pg-card-dim"></span>`;
      card.addEventListener('click', () => goTo(i));
      track.appendChild(card);
    });
    cards = Array.from(track.querySelectorAll('.pg-card'));
    countTotal.textContent = String(PG_LOOKS.length).padStart(2, '0');

    const swapText = (el, html) => {
      el.classList.remove('visible');
      window.setTimeout(() => {
        el.innerHTML = html;
        el.classList.add('visible');
      }, reduceMotion ? 0 : 150);
    };

    const center = () => {
      const card = cards[index];
      if (!card) return;
      const stageW = strip.getBoundingClientRect().width;
      const cardCenter = card.offsetLeft + card.offsetWidth / 2;
      track.style.transform = `translateX(${(stageW / 2 - cardCenter).toFixed(1)}px)`;
    };

    const render = () => {
      const item = PG_LOOKS[index];
      cards.forEach((card, i) => card.classList.toggle('active', i === index));
      center();
      setBackground(item.image);

      swapText(titleEl, item.title.split('\n').map((l) => `<span>${l}</span>`).join('<br />'));
      swapText(creditEl, item.credit || '');
      metaEl.classList.remove('visible');
      window.setTimeout(
        () => {
          metaEl.innerHTML = (item.meta || []).map((m) => `<span>${m}</span>`).join('');
          requestAnimationFrame(() => metaEl.querySelectorAll('span').forEach((s) => s.classList.add('visible')));
        },
        reduceMotion ? 0 : 150
      );

      countCurrent.textContent = String(index + 1).padStart(2, '0');
      railFill.style.width = `${100 / PG_LOOKS.length}%`;
      railFill.style.left = `${(index / PG_LOOKS.length) * 100}%`;
      prevBtn.disabled = index === 0;
      nextBtn.disabled = index === last;
    };

    const goTo = (next) => {
      index = Math.min(last, Math.max(0, next));
      render();
    };

    prevBtn.addEventListener('click', () => goTo(index - 1));
    nextBtn.addEventListener('click', () => goTo(index + 1));

    render();
    window.addEventListener('resize', center);
    // Focused on load (no scroll jump) so Space/PageDown/arrows work right
    // away without the user having to click into the strip first - wheel
    // gating below works regardless of focus, but keydown doesn't.
    pgCarousel.focus({ preventScroll: true });

    // Whether the section is exactly filling the viewport right now - the
    // only state in which wheel/Space/PageDown/PageUp should be captured
    // at all. Checking geometry instead of "did this event land on the
    // carousel element" matters because the element itself is a full
    // viewport tall: while scrolling up out of the footer, its (still
    // partly off-screen) bottom portion sits under the cursor long before
    // the section is actually aligned, which was grabbing the gesture far
    // too early and stalling the scroll well short of the top edge.
    const isAligned = () => Math.abs(pgCarousel.getBoundingClientRect().top) < 2;

    // Scrolling up out of the footer would otherwise stop wherever that
    // particular scroll gesture happened to run out of momentum - a few
    // px short of the carousel's own top. The moment its top edge gets
    // close (within 120px, scrolling up so top is still negative but
    // closing in on 0), this snaps scrollY the rest of the way so the
    // section always re-engages fully aligned, with the strip still on
    // whichever image (last, unless the user came back before finishing
    // it) they left it on.
    //
    // Direction matters here, not just position: the very first version
    // of this checked position alone, so it fired just as eagerly on the
    // way DOWN out of the last image (top passing through the same -120..0
    // band on its way to negative) - yanking scrollY back to 0 mid-exit,
    // fighting every small scroll tick and permanently freezing the page a
    // pixel or two below 0 with a normal (non-trackpad-fling-sized) wheel
    // gesture. Only correcting while genuinely scrolling upward avoids
    // that entirely.
    let lastScrollY = window.scrollY;
    window.addEventListener(
      'scroll',
      () => {
        const currentY = window.scrollY;
        const scrollingUp = currentY < lastScrollY;
        lastScrollY = currentY;
        if (!scrollingUp) return;
        const top = pgCarousel.getBoundingClientRect().top;
        if (top > -120 && top < 0) {
          window.scrollTo(0, 0);
          lastScrollY = 0;
        }
      },
      { passive: true }
    );

    // Keyboard: arrows/Home/End move the focused carousel directly, same
    // as any standard carousel widget, regardless of scroll position.
    // Space/PageDown/PageUp are different - those have a native "scroll
    // the page" action, which is exactly what must stay disabled while
    // there's still strip left to see, so they're only redirected into a
    // step while the section is aligned; anywhere else (mid-scroll, or
    // reading the footer) they're left alone to do their normal thing.
    pgCarousel.addEventListener('keydown', (e) => {
      const targets = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: last };
      if (e.key in targets) {
        e.preventDefault();
        goTo(targets[e.key]);
        return;
      }
      if (!isAligned()) return;
      const forwardKeys = [' ', 'PageDown'];
      const backwardKeys = ['PageUp'];
      if (forwardKeys.includes(e.key) && index < last) {
        e.preventDefault();
        goTo(index + 1);
      } else if (backwardKeys.includes(e.key) && index > 0) {
        e.preventDefault();
        goTo(index - 1);
      }
    });

    // Wheel/trackpad: only captured once the section is fully aligned
    // (see isAligned above) - otherwise a normal scroll gesture is left
    // alone to bring it into alignment first. Once aligned, either axis
    // steps the strip, but only while there's somewhere left to go in
    // that direction; at either end the gesture is handed back to the
    // page instead of trapping the scroll.
    let wheelAcc = 0;
    let wheelUntil = 0;
    window.addEventListener(
      'wheel',
      (e) => {
        if (!isAligned()) {
          wheelAcc = 0;
          return;
        }
        const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        const stuck = (delta > 0 && index === last) || (delta < 0 && index === 0);
        if (stuck) {
          wheelAcc = 0;
          return;
        }
        e.preventDefault();
        if (e.timeStamp < wheelUntil) return;
        wheelAcc += delta;
        if (Math.abs(wheelAcc) < 60) return;
        goTo(index + Math.sign(wheelAcc));
        wheelAcc = 0;
        wheelUntil = e.timeStamp + 420;
      },
      { passive: false }
    );

    // Drag-to-swipe: a plain click (no meaningful movement) must still
    // reach the clicked card's own click handler, so dragging is only
    // engaged - and pointer capture only taken - once the pointer has
    // actually moved past a small threshold. Below that threshold this
    // does nothing and the native click fires normally on the card.
    const DRAG_THRESHOLD = 6;
    let pointerDownX = 0;
    let dragStartX = 0;
    let dragBaseX = 0;
    let dragging = false;
    let pointerId = null;

    const getTranslateX = () => {
      const m = new DOMMatrixReadOnly(getComputedStyle(track).transform);
      return m.m41;
    };

    track.addEventListener('pointerdown', (e) => {
      pointerDownX = e.clientX;
      dragStartX = e.clientX;
      dragBaseX = getTranslateX();
      dragging = false;
      pointerId = e.pointerId;
    });
    track.addEventListener('pointermove', (e) => {
      if (pointerId === null || e.pointerId !== pointerId) return;
      if (!dragging) {
        if (Math.abs(e.clientX - pointerDownX) < DRAG_THRESHOLD) return;
        dragging = true;
        track.classList.add('dragging');
        track.setPointerCapture(pointerId);
      }
      track.style.transform = `translateX(${dragBaseX + (e.clientX - dragStartX)}px)`;
    });
    const endDrag = (e) => {
      pointerId = null;
      if (!dragging) return;
      dragging = false;
      track.classList.remove('dragging');
      const stageW = strip.getBoundingClientRect().width;
      const currentX = dragBaseX + (e.clientX - dragStartX);
      // Nearest card = whichever offsetLeft+halfWidth lands closest to
      // where the stage centre currently sits under the dragged track.
      let nearest = index;
      let best = Infinity;
      cards.forEach((card, i) => {
        const cardCenter = card.offsetLeft + card.offsetWidth / 2;
        const dist = Math.abs(stageW / 2 - (cardCenter + currentX));
        if (dist < best) {
          best = dist;
          nearest = i;
        }
      });
      goTo(nearest);
    };
    track.addEventListener('pointerup', endDrag);
    track.addEventListener('pointercancel', endDrag);
  }

  /* ---------------------------------------------------------------------
     About: tool icons repel away from the cursor, same rect-cached +
     eased-lerp mechanic as the Playground gallery above. The idle float
     each icon already has is a separate CSS animation on its inner node,
     so this only ever touches the outer node's transform - the two never
     fight over the same property.
     --------------------------------------------------------------------- */
  const toolIcons = document.querySelectorAll('.tool-icon');
  const toolsField = document.querySelector('#tools-field');
  if (toolIcons.length && toolsField && finePointer && !reduceMotion) {
    const icons = Array.from(toolIcons).map((el) => ({
      el,
      top: 0,
      left: 0,
      width: 0,
      height: 0,
      offsetX: 0,
      offsetY: 0,
    }));

    const REPEL_RADIUS = 150;
    const MAX_OFFSET = 50;
    const EASE = 0.12;

    let mouseX = -9999;
    let mouseY = -9999;
    let inField = false;
    let refreshTicking = false;

    const refreshRects = () => {
      icons.forEach((icon) => {
        const rect = icon.el.getBoundingClientRect();
        icon.top = rect.top - icon.offsetY;
        icon.left = rect.left - icon.offsetX;
        icon.width = rect.width;
        icon.height = rect.height;
      });
      refreshTicking = false;
    };
    refreshRects();

    const queueRefresh = () => {
      if (!refreshTicking) {
        refreshTicking = true;
        requestAnimationFrame(refreshRects);
      }
    };
    window.addEventListener('resize', queueRefresh);
    window.addEventListener('scroll', queueRefresh, { passive: true });

    toolsField.addEventListener('mousemove', (e) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      inField = true;
    });
    toolsField.addEventListener('mouseleave', () => {
      inField = false;
    });

    const tick = () => {
      icons.forEach((icon) => {
        const cx = icon.left + icon.width / 2;
        const cy = icon.top + icon.height / 2;
        let targetX = 0;
        let targetY = 0;
        if (inField) {
          const dx = cx - mouseX;
          const dy = cy - mouseY;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < REPEL_RADIUS && dist > 0.01) {
            const strength = 1 - dist / REPEL_RADIUS;
            targetX = (dx / dist) * strength * MAX_OFFSET;
            targetY = (dy / dist) * strength * MAX_OFFSET;
          }
        }
        icon.offsetX += (targetX - icon.offsetX) * EASE;
        icon.offsetY += (targetY - icon.offsetY) * EASE;
        icon.el.style.transform = `translate(${icon.offsetX.toFixed(2)}px, ${icon.offsetY.toFixed(2)}px)`;
      });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* ---------------------------------------------------------------------
     Skills: draggable folders (pointer events, mouse + touch)
     --------------------------------------------------------------------- */
  function scatterItems(field) {
    const items = field.querySelectorAll('.draggable-item');
    const placed = [];
    const fieldRect = field.getBoundingClientRect();

    items.forEach((item) => {
      const itemW = item.offsetWidth;
      const itemH = item.offsetHeight;
      const maxX = Math.max(fieldRect.width - itemW - 16, 16);
      const maxY = Math.max(fieldRect.height - itemH - 16, 16);
      let x, y, attempts = 0, overlaps = true;

      while (overlaps && attempts < 40) {
        x = 16 + Math.random() * maxX;
        y = 16 + Math.random() * maxY;
        overlaps = placed.some((p) => !(x + itemW < p.x || x > p.x + p.w || y + itemH < p.y || y > p.y + p.h));
        attempts++;
      }
      placed.push({ x, y, w: itemW, h: itemH });
      item.style.left = `${x}px`;
      item.style.top = `${y}px`;
    });
  }

  document.querySelectorAll('.skill-field').forEach(scatterItems);

  let activeItem = null;
  let offsetX = 0;
  let offsetY = 0;

  document.querySelectorAll('.draggable-item').forEach((item) => {
    item.addEventListener('pointerdown', (e) => {
      const field = item.closest('.skill-field');
      const fieldRect = field.getBoundingClientRect();
      const itemRect = item.getBoundingClientRect();
      offsetX = e.clientX - itemRect.left;
      offsetY = e.clientY - itemRect.top;
      activeItem = item;
      item.classList.add('dragging');
      item.setPointerCapture(e.pointerId);
      item.dataset.fieldLeft = fieldRect.left;
      item.dataset.fieldTop = fieldRect.top;
      item.dataset.fieldW = fieldRect.width;
      item.dataset.fieldH = fieldRect.height;
    });

    item.addEventListener('pointermove', (e) => {
      if (activeItem !== item) return;
      const fieldLeft = parseFloat(item.dataset.fieldLeft);
      const fieldTop = parseFloat(item.dataset.fieldTop);
      const fieldW = parseFloat(item.dataset.fieldW);
      const fieldH = parseFloat(item.dataset.fieldH);
      let x = e.clientX - fieldLeft - offsetX;
      let y = e.clientY - fieldTop - offsetY;
      x = Math.max(0, Math.min(x, fieldW - item.offsetWidth));
      y = Math.max(0, Math.min(y, fieldH - item.offsetHeight));
      item.style.left = `${x}px`;
      item.style.top = `${y}px`;
    });

    const release = (e) => {
      if (activeItem !== item) return;
      item.classList.remove('dragging');
      item.releasePointerCapture(e.pointerId);
      activeItem = null;
    };
    item.addEventListener('pointerup', release);
    item.addEventListener('pointercancel', release);
  });

  // Width changes only: a height-only resize (mobile address bar) used to
  // re-throw every folder to a new random spot mid-scroll.
  onWidthResize(() => {
    document.querySelectorAll('.skill-field').forEach(scatterItems);
  });
});
