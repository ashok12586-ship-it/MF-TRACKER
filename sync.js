// Keeps each signed-in customer's investments in Cloud Firestore, at users/{their id}.
// The app still works from localStorage; this copies changes both ways.
const SDK = 'https://www.gstatic.com/firebasejs/13.5.1';
const KEY = 'mf-tracker-holdings', SYNCED = 'mf-tracker-synced', OWNER = 'mf-tracker-owner';
const STASH = 'mf-tracker-stash-';

const [{ getApps }, { getAuth }, db] = await Promise.all(
  ['app', 'auth', 'firestore-lite'].map((m) => import(`${SDK}/firebase-${m}.js`)));

// auth.js starts Firebase; wait for it.
while (!getApps().length) await new Promise((done) => setTimeout(done, 200));
const auth = getAuth(getApps()[0]);
const store = db.getFirestore(getApps()[0]);
await auth.authStateReady();

const read = (key) => { try { const v = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const write = (key, list) => localStorage.setItem(key, JSON.stringify(list));
// Same investments give the same text, whatever the order of items or fields.
const canon = (list) => JSON.stringify([...list].sort((a, b) => String(a.id).localeCompare(String(b.id)))
  .map((h) => Object.keys(h).sort().map((k) => [k, h[k]])));

// Three-way merge by id: additions on either side are kept, removals on either side stay removed.
function merge(base, local, remote) {
  const map = (l) => new Map(l.map((h) => [h.id, h]));
  const [b, l, r] = [map(base), map(local), map(remote)];
  const out = [];
  for (const id of new Set([...r.keys(), ...l.keys()])) {
    const was = b.get(id), mine = l.get(id), theirs = r.get(id);
    if (was && (!mine || !theirs)) continue;
    const changedHere = mine && (!was || canon([mine]) !== canon([was]));
    out.push(changedHere ? mine : theirs ?? mine);
  }
  return out;
}

const note = document.createElement('p');
note.className = 'muted';
note.setAttribute('role', 'status');
document.getElementById('home').append(note);
const privacy = document.querySelector('.gate .muted');
if (privacy) privacy.textContent = 'Privacy: your email and the investments you enter are stored in Google Firebase so that you can see them when you sign in. Other customers cannot see them. Ashok, who manages this app, can access them. To delete your account and data, WhatsApp +91 98926 92642.';

function switchTo(uid) {
  const owner = localStorage.getItem(OWNER);
  if (owner === uid) return true;
  if (owner) { // another customer used this phone: set their copy aside
    localStorage.setItem(STASH + owner, JSON.stringify({ local: read(KEY), synced: read(SYNCED) }));
    write(KEY, []); write(SYNCED, []);
  } else if (read(KEY).length && !confirm(`Save the ${read(KEY).length} investment(s) already on this phone to your account ${auth.currentUser.email}?`)) {
    localStorage.setItem(STASH + 'guest', JSON.stringify({ local: read(KEY), synced: [] }));
    write(KEY, []);
  }
  const kept = JSON.parse(localStorage.getItem(STASH + uid) ?? 'null');
  if (kept) { write(KEY, kept.local); write(SYNCED, kept.synced); localStorage.removeItem(STASH + uid); }
  localStorage.setItem(OWNER, uid);
  return false;
}

let pulled = false, busy = false;
async function sync(user) {
  const before = canon(read(KEY));
  const switched = !switchTo(user.uid);
  const onScreen = switched ? before : canon(read(KEY));
  await user.getIdToken(!pulled); // picks up "email verified"
  const local = read(KEY), base = read(SYNCED);
  const ref = db.doc(store, 'users', user.uid);
  const merged = await db.runTransaction(store, async (t) => {
    const snap = await t.get(ref);
    const remote = snap.exists() ? snap.data().holdings ?? [] : [];
    const result = merge(base, local, remote);
    if (!snap.exists() || canon(result) !== canon(remote)) t.set(ref, { email: user.email, holdings: result, updatedAt: new Date().toISOString() });
    return result;
  });
  if (auth.currentUser?.uid !== user.uid) return;
  const next = merge(local, read(KEY), merged); // keep changes made while saving
  write(KEY, next);
  write(SYNCED, merged);
  pulled = true;
  note.textContent = 'Saved to your account.';
  if (canon(next) !== onScreen) location.reload();
}

async function tick() {
  if (busy) return;
  busy = true;
  try {
    const user = auth.currentUser;
    if (!user) {
      // Signed out: clear this phone, but only once everything is saved online.
      if (localStorage.getItem(OWNER) && canon(read(KEY)) === canon(read(SYNCED))) {
        for (const k of [KEY, SYNCED, OWNER]) localStorage.removeItem(k);
        location.reload();
      }
      pulled = false;
    } else if (user.emailVerified && (!pulled || localStorage.getItem(OWNER) !== user.uid || canon(read(KEY)) !== canon(read(SYNCED)))) {
      await sync(user);
    }
  } catch (err) {
    note.textContent = `Not saved online yet (${err.code ?? err.message}). It will try again.`;
    await new Promise((done) => setTimeout(done, 15000));
  }
  busy = false;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) pulled = false; });
setInterval(tick, 2000);
tick();
