/* souldew website – what every page shares: the header's mega menu and the reveal. Progressive enhancement only:
   without JavaScript the menus open on hover and keyboard focus (common.css) and every text is visible. */
(() => {
  'use strict';
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const root = document.documentElement;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- reveal: fade up out of a soft blur, once, when it comes into view ----------
  const els = $$('[data-reveal]');
  if (els.length) {
    window.sdReveal = true; // the head's fallback timer leaves the page alone
    if (reduced || !('IntersectionObserver' in window)) {
      for (const el of els) el.classList.add('in');
    } else {
      // blur only on reasonably sized blocks – a blurred full-width picture is expensive to paint
      const area = window.innerWidth * window.innerHeight;
      for (const el of els) { const r = el.getBoundingClientRect(); if (r.width * r.height > area * 0.22 || r.height > window.innerHeight * 0.55) el.classList.add('rv-lg'); }
      const done = (el) => { el.classList.remove('rv-run'); el.style.removeProperty('--rv-d'); };
      const io = new IntersectionObserver((entries) => {
        // what comes into view together rises together, a short beat apart in page order
        const hits = entries.filter((e) => e.isIntersecting).map((e) => e.target)
          .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
        hits.forEach((el, i) => {
          io.unobserve(el);
          el.style.setProperty('--rv-d', `${Math.min(i, 5) * 70}ms`);
          el.classList.add('rv-run');
          requestAnimationFrame(() => el.classList.add('in'));
          setTimeout(() => done(el), 1000 + Math.min(i, 5) * 70);
        });
      }, { rootMargin: '0px 0px -6% 0px' });
      for (const el of els) io.observe(el);
    }
  }

  // ---------- header: mega menu (desktop), full-screen menu (phones) ----------
  const head = document.querySelector('[data-sdh]');
  if (!head) return;
  head.classList.add('sdh-js');
  const wide = window.matchMedia('(min-width: 901px)');
  const hover = window.matchMedia('(hover: hover) and (pointer: fine)');
  const burger = head.querySelector('[data-sdh-burger]');
  const items = $$('[data-sdh-item]', head);
  const tabOf = (item) => item.querySelector('[data-sdh-tab]');
  for (const item of items) tabOf(item).setAttribute('aria-expanded', 'false');
  let openItem = null;
  let openedAt = 0;
  let byHover = false; // opened by hovering: closes when the pointer leaves; opened by a click: stays until Esc or a click elsewhere
  let hoverTimer = 0;

  const setSheet = (on) => {
    head.classList.toggle('sheet', on);
    burger.setAttribute('aria-expanded', String(on));
    root.classList.toggle('sdh-lock', on);
  };
  const close = (focusTab = false) => {
    if (!openItem) return;
    const item = openItem;
    openItem = null;
    item.classList.remove('open');
    tabOf(item).setAttribute('aria-expanded', 'false');
    if (focusTab) tabOf(item).focus();
  };
  const open = (item, hovered = false) => {
    if (openItem === item) { if (!hovered) byHover = false; return; }
    byHover = hovered;
    close();
    // the download card on phones replaces the full-screen menu
    if (item.classList.contains('sdh-item-dl') && head.classList.contains('sheet')) setSheet(false);
    openItem = item;
    openedAt = performance.now();
    item.classList.add('open');
    tabOf(item).setAttribute('aria-expanded', 'true');
  };
  const closeAll = (focus) => {
    const wasSheet = head.classList.contains('sheet');
    close(focus && !wasSheet);
    if (wasSheet) { setSheet(false); if (focus) burger.focus(); }
  };

  for (const item of items) {
    const tab = tabOf(item);
    tab.addEventListener('click', (e) => {
      e.preventDefault(); // the Download button is a link to the downloads without JavaScript
      clearTimeout(hoverTimer);
      if (openItem === item) {
        // a click right after the hover opened it keeps it open instead of snapping it shut
        if (performance.now() - openedAt > 350 || !hover.matches) close(); else byHover = false;
      } else open(item);
    });
    tab.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); open(item); const first = item.querySelector('[data-sdh-panel] a'); if (first) first.focus(); }
    });
    // hover intent – desktop pointers only
    item.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || !wide.matches) return;
      clearTimeout(hoverTimer);
      const sticky = !!openItem && !byHover; // after a click the menu follows the pointer between tabs but stays open
      hoverTimer = setTimeout(() => open(item, !sticky), openItem ? 0 : 90);
    });
    item.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'mouse' || !wide.matches) return;
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => { if (openItem === item && byHover) close(); }, 220);
    });
    // keyboard: leaving the menu with Tab closes it
    item.addEventListener('focusout', (e) => {
      if (openItem === item && wide.matches && e.relatedTarget && !item.contains(e.relatedTarget)) close();
    });
  }

  burger.addEventListener('click', () => {
    const on = !head.classList.contains('sheet');
    close();
    setSheet(on);
  });
  // a pick closes everything (also for #anchors on the same page)
  head.addEventListener('click', (e) => { if (e.target.closest('[data-sdh-panel] a, .sdh-new, .sdh-sheet-foot a')) closeAll(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && (openItem || head.classList.contains('sheet'))) closeAll(true); });
  document.addEventListener('pointerdown', (e) => { if (!head.contains(e.target)) closeAll(false); });
  wide.addEventListener('change', () => closeAll(false));
})();
