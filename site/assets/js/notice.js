// Notice-and-action form (hub-rules.html, de/hub-rules.html): sends a notice of illegal content to the accounts
// service (POST /v1/dsa/notice, no sign-in, no cookies, no referrer). Without JavaScript the form falls back to a
// mailto: action. Texts come from the form's data-* attributes, so one script serves both languages.
(() => {
  'use strict';
  const form = document.getElementById('notice-form');
  if (!form || !window.fetch || !window.FormData) return;
  const status = form.querySelector('.notice-status');
  const button = form.querySelector('button[type="submit"]');
  const say = (text, kind) => { status.textContent = text; status.dataset.kind = kind || ''; };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const body = {
      reason: String(data.get('reason') || ''),
      explanation: String(data.get('explanation') || '').trim(),
      good_faith: data.get('good_faith') === 'yes',
    };
    // a link or, for content in the app (no public link), where it is – one of them is needed (DSA Art. 16(2)(b))
    for (const k of ['url', 'location', 'name', 'email']) {
      const v = String(data.get(k) || '').trim();
      if (v) body[k] = v;
    }
    if (!body.url && !body.location) {
      say(form.dataset.needPlace, 'error');
      return;
    }

    button.disabled = true;
    say(form.dataset.sending, 'busy');
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 12000);
      const res = await fetch(form.dataset.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      const answer = await res.json().catch(() => null);
      if (res.ok && answer && answer.id) {
        form.reset();
        // the service's confirmation of receipt (DSA Art. 16(4)) – the reference number in the page's language
        say(form.dataset.ok.replace('{id}', String(answer.id)), 'ok');
      } else if (res.status === 429) {
        say(form.dataset.busy, 'error');
      } else if (res.status === 400 && answer && answer.error && answer.error.message) {
        say(form.dataset.invalid.replace('{message}', String(answer.error.message)), 'error');
      } else {
        say(form.dataset.error, 'error');
      }
    } catch {
      say(form.dataset.error, 'error');
    } finally {
      button.disabled = false;
    }
  });
})();
