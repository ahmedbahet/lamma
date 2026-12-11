/* global document, location, navigator, window */
(() => {
  const el = (id) => document.getElementById(id);
  const status = el('status'),
    form = el('join'),
    warm = el('warm'),
    link = el('room');
  const token = location.pathname.split('/').filter(Boolean).pop();
  let csrf, roomId;
  const bootstrap = async () =>
    (await (await fetch('/api/v1/auth/bootstrap', { cache: 'no-store' })).json()).data.csrf;
  const initial = bootstrap()
    .then((value) => {
      csrf = value;
      return fetch('/api/v1/rooms/activity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': value },
        body: JSON.stringify({ op: 'open', code: token }),
      });
    })
    .catch(() => {});
  async function send(body) {
    status.textContent = status.dataset.loading;
    const buttons = document.querySelectorAll('button');
    buttons.forEach((b) => (b.disabled = true));
    try {
      if (!csrf) await initial;
      if (!csrf) csrf = await bootstrap();
      const res = await fetch('/api/v1/rooms/guest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        csrf = null;
        status.textContent = [403, 404].includes(res.status)
          ? status.dataset.denied
          : status.dataset.error;
        return;
      }
      const { data } = await res.json();
      roomId = data.roomId;
      form.hidden = true;
      warm.hidden = body.op === 'warmup';
      link.href = '/game-room/' + encodeURIComponent(roomId);
      link.hidden = false;
      status.textContent = warm.hidden
        ? status.dataset.done + ' · ' + status.dataset.right + ' ' + data.correct
        : '';
    } catch {
      status.textContent = navigator.onLine ? status.dataset.error : status.dataset.offline;
    } finally {
      buttons.forEach((b) => (b.disabled = false));
    }
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    void send({ op: 'join', code: token, nickname: el('nickname').value.trim() });
  };
  el('options').onclick = (e) => {
    if (e.target.dataset.choice)
      void send({ op: 'warmup', roomId, option: e.target.dataset.choice });
  };
  window.addEventListener('offline', () => (status.textContent = status.dataset.offline));
  window.addEventListener('online', () => (status.textContent = ''));
})();
