// Home screen shortcuts
const tab = (name) => document.querySelector(`[data-tab="${name}"]`);

function showCount() {
  let n = 0;
  try { n = JSON.parse(localStorage.getItem('mf-tracker-holdings') ?? '[]').length; } catch { /* storage blocked */ }
  document.getElementById('home-count').textContent = n
    ? `${n} investment${n === 1 ? '' : 's'} saved on this device`
    : 'Add your investments to track them here';
}

function open(name) {
  tab(name).click();
  window.scrollTo(0, 0);
}

document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => open(b.dataset.go)));
document.querySelectorAll('[data-query]').forEach((b) => b.addEventListener('click', () => {
  open('funds');
  document.getElementById('query').value = b.dataset.query;
  document.getElementById('search-form').requestSubmit();
}));
tab('home').addEventListener('click', showCount);
showCount();

// Scrolling NAV strip
import('./ticker.js').catch(() => {});
import('./manage.js').catch(() => {});
import('./summary.js').catch(() => {});
import('./add2.js').catch(() => {});
import('./auth.js').catch(() => {});
import('./sync.js').catch(() => {});
import('./menu.js').catch(() => {});
import('./install.js').catch(() => {});
import('./kyc.js').catch(() => {});
