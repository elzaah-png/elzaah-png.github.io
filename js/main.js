// Mobile menu, image lightbox, footer year.
(function () {
  var toggle = document.querySelector('.navtoggle');
  var nav = document.getElementById('nav');
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.textContent = open ? 'Close' : 'Menu';
    });
    nav.addEventListener('click', function (e) {
      if (e.target.tagName === 'A' && nav.classList.contains('is-open')) toggle.click();
    });
  }

  // Lightbox: steps through the photos of the same project or set.
  var box = document.querySelector('.lightbox');
  if (box && typeof box.showModal === 'function') {
    var img = box.querySelector('img');
    var cap = box.querySelector('.lightbox__cap');
    var count = box.querySelector('.lightbox__count');
    var set = [], at = 0;
    var show = function (i) {
      at = (i + set.length) % set.length;
      var btn = set[at], thumb = btn.querySelector('img');
      img.src = btn.getAttribute('data-full');
      img.alt = thumb ? thumb.alt : '';
      cap.textContent = (btn.querySelector('span') || {}).textContent || '';
      if (count) count.textContent = (at + 1) + ' / ' + set.length;
    };
    document.querySelectorAll('.shot').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var group = btn.closest('[data-set]') || btn.closest('.gallery');
        set = group ? Array.prototype.slice.call(group.querySelectorAll('.shot')) : [btn];
        box.classList.toggle('is-single', set.length < 2);
        show(set.indexOf(btn));
        box.showModal();
      });
    });
    box.querySelectorAll('.lightbox__nav').forEach(function (b) {
      b.addEventListener('click', function () { show(at + Number(b.getAttribute('data-step'))); });
    });
    box.addEventListener('keydown', function (e) {
      if (set.length < 2) return;
      if (e.key === 'ArrowRight') { show(at + 1); e.preventDefault(); }
      else if (e.key === 'ArrowLeft') { show(at - 1); e.preventDefault(); }
    });
    var downX = null;
    img.addEventListener('pointerdown', function (e) { downX = e.clientX; });
    img.addEventListener('pointerup', function (e) {
      if (downX === null || set.length < 2) return;
      var dx = e.clientX - downX;
      downX = null;
      if (Math.abs(dx) > 50) show(at + (dx < 0 ? 1 : -1));
    });
    box.addEventListener('click', function (e) { if (e.target === box) box.close(); });
  } else {
    // No <dialog> support: open the image in the same tab instead.
    document.querySelectorAll('.shot').forEach(function (btn) {
      btn.addEventListener('click', function () { window.location.href = btn.getAttribute('data-full'); });
    });
  }

  // Capstone chapter bar: marks the chapter being read and the ones already passed.
  var bar = document.querySelector('.story__bar');
  if (bar) {
    var links = Array.prototype.slice.call(bar.querySelectorAll('a[href^="#"]'));
    var chapters = links.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
    var list = bar.querySelector('ol');
    var smooth = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var current = -2, queued = false;
    var spy = function () {
      queued = false;
      var line = window.innerHeight * 0.35, now = -1;
      chapters.forEach(function (c, i) { if (c && c.getBoundingClientRect().top <= line) now = i; });
      if (now === current) return;
      current = now;
      links.forEach(function (a, i) {
        if (i === now) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
        a.classList.toggle('is-done', i < now);
      });
      // On a narrow screen the bar scrolls sideways: keep the current chapter in view.
      if (now >= 0 && list && list.scrollWidth > list.clientWidth) {
        list.scrollTo({ left: links[now].parentNode.offsetLeft - 16, behavior: smooth ? 'smooth' : 'auto' });
      }
    };
    window.addEventListener('scroll', function () {
      if (!queued) { queued = true; requestAnimationFrame(spy); }
    }, { passive: true });
    window.addEventListener('resize', spy);
    spy();
  }

  var year = document.querySelector('[data-year]');
  if (year) year.textContent = new Date().getFullYear();
})();
