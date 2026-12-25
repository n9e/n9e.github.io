// Bind once per rendered page. Only pass reviewed labels from describe(), never DOM text.
export function observeContent(describe, send, article) {
  const timers = new Map();
  const viewed = new WeakMap();
  const visible = new Set();
  const abort = new AbortController();
  const options = { signal: abort.signal, passive: true };
  const stop = (el) => {
    clearTimeout(timers.get(el));
    timers.delete(el);
  };
  const key = (fields) => JSON.stringify(fields);
  function arm(el) {
    if (document.hidden || timers.has(el)) return;
    const id = key(describe(el));
    if (!id || viewed.get(el) === id) return;
    timers.set(
      el,
      setTimeout(() => {
        timers.delete(el);
        const fields = describe(el);
        if (document.hidden || !el.isConnected || !visible.has(el) || !fields || key(fields) !== id) return;
        viewed.set(el, id);
        send('cta_view', fields);
      }, 1000),
    );
  }
  const observer =
    typeof IntersectionObserver === 'undefined'
      ? null
      : new IntersectionObserver(
          (entries) => {
            for (const e of entries) {
              if (e.intersectionRatio >= 0.5 && e.isIntersecting) {
                visible.add(e.target);
                arm(e.target);
              } else {
                visible.delete(e.target);
                stop(e.target);
              }
            }
          },
          { threshold: 0.5 },
        );
  const selector = 'a[href],button[data-growth-cta]';
  function scan(node) {
    if (!observer) return;
    if (node.matches?.(selector) && describe(node)) observer.observe(node);
    node.querySelectorAll(selector).forEach((el) => {
      if (describe(el)) observer.observe(el);
    });
  }
  scan(document);
  const changes = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === 'attributes') {
        stop(record.target);
        observer?.unobserve(record.target);
        visible.delete(record.target);
        scan(record.target);
      }
      for (const n of record.addedNodes) if (n.nodeType === 1) scan(n);
      if (record.removedNodes.length)
        for (const el of visible) {
          if (!el.isConnected) {
            visible.delete(el);
            stop(el);
            observer?.unobserve(el);
          }
        }
    }
  });
  if (observer)
    changes.observe(document.body, { subtree: true, childList: true, attributeFilter: ['href', 'data-growth-cta'] });
  const click = (event) => {
    if (event.type === 'auxclick' && event.button !== 1) return;
    const el = event.target.closest?.(selector);
    if (!el) return;
    const fields = describe(el);
    if (fields) send('cta_click', { ...fields, exposed: viewed.get(el) === key(fields) ? 'yes' : 'no' });
  };
  for (const type of ['click', 'auxclick']) document.addEventListener(type, click, { ...options, capture: true });

  // Count foreground reading only while the article intersects the viewport.
  // Stop crediting after 30 seconds without input. Send deltas on hide/exit.
  let last = performance.now(),
    lastInput = last,
    elapsed = 0,
    frame = 0;
  let reading = false;
  const reached = new Set();
  function update() {
    const now = performance.now();
    if (reading) elapsed += Math.max(0, Math.min(now, lastInput + 30000) - last);
    last = now;
    const rect = article?.getBoundingClientRect();
    reading = !!rect && !document.hidden && rect.height > 0 && rect.top < innerHeight && rect.bottom > 0;
    if (!reading) return;
    for (const depth of [50, 90]) {
      if (reached.has(depth) || (innerHeight - rect.top) * 100 < rect.height * depth) continue;
      reached.add(depth);
      send('article_progress', { depth, value: depth });
    }
  }
  function activity() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      update();
      lastInput = last;
    });
  }
  function flush() {
    update();
    reading = false;
    const seconds = Math.floor(elapsed / 1000);
    if (seconds) send('article_read_time', { value: seconds, seconds });
    elapsed -= seconds * 1000;
    visible.forEach(stop);
  }
  function resume() {
    if (document.hidden) return;
    lastInput = performance.now();
    update();
    visible.forEach(arm);
  }
  if (article) {
    update();
    for (const type of ['scroll', 'pointerdown', 'keydown', 'resize']) window.addEventListener(type, activity, options);
  }
  document.addEventListener('visibilitychange', () => (document.hidden ? flush() : resume()), options);
  window.addEventListener('pagehide', flush, options);
  window.addEventListener('pageshow', resume, options);
  return () => {
    flush();
    abort.abort();
    changes.disconnect();
    observer?.disconnect();
    cancelAnimationFrame(frame);
    visible.clear();
    timers.forEach((_, el) => stop(el));
  };
}
