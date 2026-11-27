(function () {
  // No widows: the last two words of every text block are joined by a non-breaking space,
  // so a paragraph never ends with a single word on its own line.
  // Skipped when the two words together are too long (e-mail addresses, URLs) to fit on a phone.
  var SELECTOR = 'p, li, dd, td, th, summary, .landing-project__desc, .footer__title, .up-rooms__text';
  document.querySelectorAll(SELECTOR).forEach(function (el) {
    if (el.closest('.site-header, .footer__links, .footer__legal')) return;
    var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    var last = null;
    for (var n = walker.nextNode(); n; n = walker.nextNode()) if (/\S/.test(n.nodeValue)) last = n;
    if (!last) return;
    var m = last.nodeValue.match(/^([\s\S]*\S)[ \t\n]+(\S+)(\s*)$/);
    if (!m) return;
    var prevWord = m[1].match(/\S+$/)[0];
    if (prevWord.length + m[2].length > 22) return;
    last.nodeValue = m[1] + ' ' + m[2] + m[3];
  });
})();

(function () {
  var header = document.querySelector('.site-header');
  var trigger = document.querySelector('.nav-trigger');
  var panel = document.getElementById('nav-panel');

  function closeNav() {
    header.classList.remove('is-open');
    trigger.setAttribute('aria-expanded', 'false');
  }

  function openNav() {
    header.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');
  }

  trigger.addEventListener('click', function () {
    var isOpen = header.classList.contains('is-open');
    isOpen ? closeNav() : openNav();
  });

  document.addEventListener('click', function (e) {
    if (!header.contains(e.target)) closeNav();
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeNav();
  });

  panel.querySelectorAll('a').forEach(function (link) {
    link.addEventListener('click', closeNav);
  });
})();

(function () {
  document.querySelectorAll('[data-carousel]').forEach(function (carousel) {
    var images = carousel.querySelectorAll('.media-frame__images img');
    var prevBtn = carousel.querySelector('[data-carousel-prev]');
    var nextBtn = carousel.querySelector('[data-carousel-next]');
    var indexEl = carousel.querySelector('[data-carousel-index]');
    var captionEl = carousel.querySelector('[data-carousel-caption]');
    if (!images.length) return;
    var current = 0;
    var autoplayTimer = null;

    function show(index) {
      restartAutoplay();
      current = (index + images.length) % images.length;
      images.forEach(function (img, i) {
        img.classList.toggle('is-active', i === current);
      });
      if (indexEl) {
        indexEl.textContent = String(current + 1).padStart(2, '0');
      }
      if (captionEl) {
        var caption = images[current].getAttribute('data-caption');
        if (caption) captionEl.textContent = caption;
      }
    }

    // advance on its own after 5s; any manual change restarts the countdown
    function restartAutoplay() {
      if (images.length < 2) return;
      clearTimeout(autoplayTimer);
      autoplayTimer = setTimeout(function () { show(current + 1); }, 5000);
    }
    restartAutoplay();

    if (prevBtn) prevBtn.addEventListener('click', function () { show(current - 1); });
    if (nextBtn) nextBtn.addEventListener('click', function () { show(current + 1); });

    var frame = carousel.querySelector('.media-frame__images');
    if (frame && images.length > 1) {
      var isLeftHalf = function (event) {
        var rect = frame.getBoundingClientRect();
        return event.clientX - rect.left < rect.width / 2;
      };
      frame.addEventListener('click', function (event) {
        show(current + (isLeftHalf(event) ? -1 : 1));
      });
      frame.addEventListener('mousemove', function (event) {
        frame.setAttribute('data-hover-side', isLeftHalf(event) ? 'prev' : 'next');
      });
      frame.addEventListener('mouseleave', function () {
        frame.removeAttribute('data-hover-side');
      });
    }

    carousel.showSlide = show;
  });
})();

(function () {
  var rooms = document.querySelectorAll('.final-result__room-link');
  var resultCarousel = document.querySelector('.final-result [data-carousel]');
  rooms.forEach(function (room) {
    room.addEventListener('click', function () {
      rooms.forEach(function (r) { r.classList.remove('is-active'); });
      room.classList.add('is-active');

      var jumpTo = room.getAttribute('data-jump-to-image');
      if (jumpTo !== null && resultCarousel && resultCarousel.showSlide) {
        resultCarousel.showSlide(parseInt(jumpTo, 10));
      }
    });
  });
})();

(function () {
  // landing page: "Change Design" switches between the focus design (the default) and the classic one,
  // and remembers the choice
  var buttons = document.querySelectorAll('[data-change-design]');
  if (!buttons.length) return;
  var root = document.documentElement;
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FADE_MS = 350; // matches the opacity transition on .theme-landing main in css
  var busy = false;

  function setDesign(focus) {
    root.classList.toggle('design-focus', focus);
    try { localStorage.setItem('landingDesign', focus ? 'focus' : 'classic'); } catch (e) {}
    window.scrollTo(0, 0);
  }

  buttons.forEach(function (button) {
    button.addEventListener('click', function () {
      if (busy) return;
      var toFocus = !root.classList.contains('design-focus');
      if (reduceMotion) { setDesign(toFocus); return; }
      busy = true;
      function finish() { busy = false; }
      if (document.startViewTransition) {
        // the text travels to its new place
        document.startViewTransition(function () { setDesign(toFocus); }).finished.then(finish, finish);
      } else {
        // no view transitions: the page fades instead
        root.classList.add('design-switching');
        setTimeout(function () {
          setDesign(toFocus);
          setTimeout(function () { root.classList.remove('design-switching'); finish(); }, 30);
        }, FADE_MS);
      }
    });
  });
})();

(function () {
  // landing page, third design ("Focus"). Desktop: one large image for all projects stays in place
  // (sticky) while the projects scroll past; it shows the active thumbnail of the project in view.
  // Hovering or clicking a thumbnail, or scrolling it past the middle of the screen, makes it active;
  // the index marks the row in view. Phones: swiping a project's strip updates its counter.
  var main = document.querySelector('.landing-focus');
  if (!main) return;
  var phone = window.matchMedia('(max-width: 55.99em)');
  var hasObserver = 'IntersectionObserver' in window;
  var stage = main.querySelector('.focus-stage');
  var stageImage = main.querySelector('[data-focus-stage-image]');
  var stageCaption = main.querySelector('[data-focus-stage-caption]');
  var projects = {}; // id -> { update }
  var current = null; // id of the project the shared image shows

  main.querySelectorAll('.focus-list [data-focus-project]').forEach(function (project) {
    var thumbs = Array.prototype.slice.call(project.querySelectorAll('[data-focus-thumb]'));
    var caption = project.querySelector('.focus-project__caption');
    var indexEl = project.querySelector('[data-focus-index]');
    var strip = project.querySelector('.focus-project__thumbs');
    var active = 0;
    if (!thumbs.length) return;

    // the shared image and caption: swapped in place, no animation
    function update() {
      var src = thumbs[active].querySelector('img').getAttribute('src');
      if (stageImage.getAttribute('src') !== src) stageImage.setAttribute('src', src);
      stageCaption.innerHTML = caption.innerHTML;
    }
    projects[project.id] = { update: update };

    function show(i) {
      if (i === active) return;
      active = i;
      thumbs.forEach(function (t, k) { t.classList.toggle('is-active', k === i); });
      if (indexEl) indexEl.textContent = String(i + 1).padStart(2, '0');
      if (current === project.id) update();
    }

    thumbs.forEach(function (thumb, i) {
      thumb.addEventListener('mouseenter', function () { show(i); });
      thumb.addEventListener('click', function () { show(i); });
    });

    // phones: the image nearest the strip's left edge (where swiping snaps to)
    var ticking = false;
    strip.addEventListener('scroll', function () {
      if (!phone.matches || ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        ticking = false;
        // scrolled all the way: the last image can't reach the left edge, but it is the one in view
        if (strip.scrollLeft >= strip.scrollWidth - strip.clientWidth - 2) { show(thumbs.length - 1); return; }
        var best = 0, bestDist = Infinity;
        thumbs.forEach(function (t, k) {
          var dist = Math.abs(t.offsetLeft - strip.offsetLeft - strip.scrollLeft - parseFloat(getComputedStyle(strip).paddingLeft));
          if (dist < bestDist) { bestDist = dist; best = k; }
        });
        show(best);
      });
    }, { passive: true });

    if (!hasObserver) return;
    // desktop: the thumbnail crossing the middle of the screen
    var vertical = new IntersectionObserver(function (entries) {
      if (phone.matches) return;
      entries.forEach(function (e) { if (e.isIntersecting) show(thumbs.indexOf(e.target)); });
    }, { rootMargin: '-50% 0px -50% 0px' });
    thumbs.forEach(function (t) { vertical.observe(t); });
  });

  // the shared image spans exactly the project rows, so it leaves together with the last project
  if (stage) stage.style.gridRow = '1 / span ' + Object.keys(projects).length;

  // the row in the middle of the screen: marked in the index, and shown in the shared image
  var links = main.querySelectorAll('[data-focus-link]');
  var byId = {};
  links.forEach(function (link) { byId[link.getAttribute('href').slice(1)] = link; });
  if (links.length) links[0].classList.add('is-active');
  current = Object.keys(projects)[0] || null;
  if (!hasObserver) return;
  var rows = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      links.forEach(function (link) { link.classList.remove('is-active'); });
      if (byId[e.target.id]) byId[e.target.id].classList.add('is-active');
      if (projects[e.target.id] && current !== e.target.id) {
        current = e.target.id;
        projects[current].update();
      }
    });
  }, { rootMargin: '-45% 0px -55% 0px' });
  main.querySelectorAll('[data-focus-project]').forEach(function (p) { rows.observe(p); });
})();

(function () {
  // Moving between project pages (and About me), and between them and the landing page:
  // the colours glide from the old page's to the new one's, and the big title and subtitle
  // scramble from the old text into the new.
  var PROJECTS = ['entangled-in-democracy.html', 'mumuth.html', 'c2c2.html', 'saxxella.html', 'under-pressure.html', 'kepka.html', 'about.html'];
  var KEY = 'projectSwitch';
  var VARS = ['--gradient-rgb', '--gradient-mid-rgb', '--gradient-soft-rgb', '--color-accent', '--color-accent-2'];
  var COLOR_MS = 1600, TEXT_MS = 1200, FLICKER_MS = 55; // FLICKER_MS: how long each random character stays

  function pageName(url) { return url.pathname.split('/').pop() || 'index.html'; }
  var here = pageName(window.location);
  var isLanding = here === 'index.html';
  if (PROJECTS.indexOf(here) === -1 && !isLanding) return;
  var body = document.body;
  // landing page: "Designing Spaces People Remember" in whichever of its two designs is showing
  var titleLines = isLanding
    ? document.querySelectorAll(document.documentElement.classList.contains('design-focus') ? '.focus-claim__word' : '.landing-claim__word')
    : document.querySelectorAll('.hero__title-line, .about-intro__word'); // About me: "Designing Spaces People Remember"
  var subLines = document.querySelectorAll('.hero__subtitle-line');
  function texts(list) { return Array.prototype.map.call(list, function (el) { return el.textContent; }); }

  // colours as [r, g, b]: the gradient variables hold "r,g,b", the accents a hex or rgb() colour
  function toRgb(value) {
    value = value.trim();
    if (/^\d/.test(value)) return value.split(',').map(Number);
    var probe = document.createElement('span');
    probe.style.color = value;
    body.appendChild(probe);
    var m = getComputedStyle(probe).color.match(/\d+(\.\d+)?/g);
    probe.remove();
    return m ? m.slice(0, 3).map(Number) : [0, 0, 0];
  }
  function currentColors() {
    var cs = getComputedStyle(body);
    return VARS.map(function (v) { return toRgb(cs.getPropertyValue(v)); });
  }

  // before leaving: remember this page's colours and hero text
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || a.target === '_blank') return;
    var url = new URL(a.href, window.location.href);
    var to = pageName(url);
    if (to === here || (PROJECTS.indexOf(to) === -1 && to !== 'index.html')) return;
    try {
      sessionStorage.setItem(KEY, JSON.stringify({ to: to, colors: currentColors(), title: texts(titleLines), sub: texts(subLines) }));
    } catch (err) {}
  }, true);

  var saved = null;
  try { saved = JSON.parse(sessionStorage.getItem(KEY)); sessionStorage.removeItem(KEY); } catch (err) {}
  if (!saved || saved.to !== here) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  window.pageTransitionRunning = true;

  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  // colours: start with the old project's values (set before the first paint) and glide over
  var from = saved.colors, to = currentColors();
  function setColors(t) {
    VARS.forEach(function (v, k) {
      var c = from[k].map(function (a, n) { return Math.round(a + (to[k][n] - a) * t); });
      body.style.setProperty(v, k < 3 ? c.join(',') : 'rgb(' + c.join(',') + ')');
    });
  }
  setColors(0);

  // text: each character flickers through random characters, then settles on the new one, left to right
  var UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789&#*+-/', LOWER = 'abcdefghijklmnopqrstuvwxyz0123456789&#*+-/';
  function scrambleSetup(list, old, glyphs) {
    return Array.prototype.map.call(list, function (el, i) {
      var target = el.textContent, before = old[i] || '';
      el.parentNode.setAttribute('aria-label', texts(list).join(' '));
      // lowercase text (e.g. the landing page's claim) flickers through lowercase letters
      if (/[a-z]/.test(target) && !/[A-Z]{2}/.test(getComputedStyle(el).textTransform === 'uppercase' ? 'XX' : target)) glyphs = LOWER;
      // html: original markup, restored afterwards so line breaks inside the title (e.g. Under / Pressure) survive
      return { el: el, html: el.innerHTML, target: target, before: before, len: Math.max(target.length, before.length), glyphs: glyphs };
    });
  }
  var jobs = scrambleSetup(titleLines, saved.title || [], UPPER).concat(scrambleSetup(subLines, saved.sub || [], LOWER));

  // all other text on the first screen scrambles in from random characters too
  // (text nodes, so links, line breaks and markup stay intact)
  var claimed = jobs.map(function (job) { return job.el; });
  var walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT, {
    acceptNode: function (node) {
      var el = node.parentElement;
      if (!el || !/\S/.test(node.nodeValue)) return NodeFilter.FILTER_REJECT;
      if (el.closest('script, style, svg, [aria-hidden="true"], .site-header')) return NodeFilter.FILTER_REJECT; // the header stays still
      for (var c = 0; c < claimed.length; c++) if (claimed[c].contains(el)) return NodeFilter.FILTER_REJECT;
      var r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight || r.width === 0) return NodeFilter.FILTER_REJECT; // only what is on screen
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  for (var node = walker.nextNode(); node; node = walker.nextNode()) {
    var parent = node.parentElement, text = node.nodeValue;
    if (!parent.hasAttribute('aria-label') && parent.childNodes.length === 1) parent.setAttribute('aria-label', parent.textContent.trim());
    var upper = getComputedStyle(parent).textTransform === 'uppercase' || !/[a-z]/.test(text);
    jobs.push({ node: node, target: text, before: '', len: text.length, glyphs: upper ? UPPER : LOWER });
  }
  function renderText(t) {
    jobs.forEach(function (job) {
      var out = '';
      for (var k = 0; k < job.len; k++) {
        var start = (k / job.len) * 0.35, settle = 0.35 + (k / job.len) * 0.6;
        var finalChar = job.target.charAt(k);
        if (t >= settle) out += finalChar;
        else if (t < start) out += job.node ? (finalChar.trim() ? '\u00a0' : finalChar) : job.before.charAt(k); // other text: blank until it starts flickering
        else out += finalChar === ' ' ? ' ' : job.glyphs.charAt(Math.floor(Math.random() * job.glyphs.length));
      }
      if (job.node) job.node.nodeValue = out; else job.el.textContent = out;
    });
  }
  renderText(0);

  var t0 = performance.now(), lastTick = -1;
  function frame() {
    var elapsed = performance.now() - t0;
    var tc = Math.min(1, elapsed / COLOR_MS), tt = Math.min(1, elapsed / TEXT_MS);
    setColors(ease(tc));
    var tick = Math.floor(elapsed / FLICKER_MS);
    if (tick !== lastTick || tt >= 1) { renderText(tt); lastTick = tick; }
    if (tc < 1 || tt < 1) { requestAnimationFrame(frame); return; }
    VARS.forEach(function (v) { body.style.removeProperty(v); });
    jobs.forEach(function (job) { if (job.node) job.node.nodeValue = job.target; else job.el.innerHTML = job.html; });
    window.pageTransitionRunning = false; // text is final now
    document.dispatchEvent(new Event('pagetransitionend'));
  }
  requestAnimationFrame(frame);
})();
