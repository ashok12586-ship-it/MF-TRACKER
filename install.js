// "Install app" button: uses the browser's own install box when offered, else shows the steps.
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

let offer = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e; });

const el = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};

function showSteps() {
  const dialog = el('dialog', '', 'manage');
  const list = (title, steps) => {
    const ol = el('ol');
    ol.append(...steps.map((s) => el('li', s)));
    return [el('h3', title), ol];
  };
  const close = el('button', 'Close');
  close.type = 'button';
  close.addEventListener('click', () => dialog.close());
  dialog.append(el('h2', 'Put this app on your phone'),
    ...list('Android (Chrome)', ['Tap ⋮ at the top right of Chrome (not the menu inside this app).', 'Tap "Add to Home screen" or "Install app".', 'Tap "Install" or "Add".']),
    ...list('iPhone (Safari)', ['Tap the Share button.', 'Tap "Add to Home Screen".', 'Tap "Add".']),
    el('p', 'If you opened this from WhatsApp or Instagram, first open it in Chrome or Safari.', 'muted'),
    close);
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

if (!installed) {
  const button = el('button', '📲 Install app on your phone');
  button.type = 'button';
  button.addEventListener('click', async () => {
    if (!offer) { showSteps(); return; }
    offer.prompt();
    await offer.userChoice;
    offer = null; // the browser allows each offer once
  });
  addEventListener('appinstalled', () => button.remove());
  document.querySelector('#home .hero').after(button);
}
