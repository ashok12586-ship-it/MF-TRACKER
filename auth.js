// Email and password login with Firebase. This is a front-door check: investments stay on the device.
const CONFIG = {
  apiKey: 'AIzaSyDIOiLOLrAXV8-JIUO2jX0SGvFTSfMc_i0',
  authDomain: 'sainath-mf-tracker.firebaseapp.com',
  projectId: 'sainath-mf-tracker',
  appId: '1:315519627531:web:ecb174b063711cf316720e',
};
const SDK = 'https://www.gstatic.com/firebasejs/13.5.1';

const el = (tag, props = {}, ...children) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...children);
  return n;
};
const button = (textContent, className = '') => el('button', { type: 'button', textContent, className });

document.head.append(el('link', { rel: 'stylesheet', href: 'auth.css' }));

const email = el('input', { type: 'email', required: true, autocomplete: 'email' });
const password = el('input', { type: 'password', required: true, minLength: 6, autocomplete: 'current-password' });
const signIn = el('button', { type: 'submit', textContent: 'Sign in', className: 'primary' });
const signUp = button('Create new account');
const forgot = button('Forgot password?');
const status = el('p', { role: 'status', textContent: 'Loading…' });
const form = el('form', {},
  el('label', {}, 'Email', email), el('label', {}, 'Password (at least 6 characters)', password),
  signIn, signUp, forgot);

const verified = button('I have verified my email', 'primary');
const resend = button('Send the email again');
const back = button('Use another account');
const verifyBox = el('div', { hidden: true }, verified, resend, back);

const gate = el('div', { className: 'gate' }, el('div', { className: 'gate-card' },
  el('img', { src: 'icon-192.png', alt: 'Sainath Communication Centre logo' }),
  el('h2', { textContent: 'Sainath MF Tracker' }),
  form, verifyBox, status,
  el('p', { className: 'muted', textContent: 'Privacy: your email is used only to sign you in, and is stored by Google Firebase. Investments you enter stay on this device. To delete your account, WhatsApp Ashok on +91 98926 92642.' })));
document.body.append(gate);

const page = [...document.querySelectorAll('header, nav.bottom, main, footer')];
function lock(on) {
  gate.hidden = !on;
  for (const n of page) n.inert = on;
}
lock(true);
form.hidden = true;

const MESSAGES = {
  'auth/invalid-credential': 'Wrong email or password.',
  'auth/email-already-in-use': 'This email already has an account. Tap Sign in.',
  'auth/weak-password': 'Use at least 6 characters for the password.',
  'auth/invalid-email': 'Check the email address.',
  'auth/too-many-requests': 'Too many tries. Please wait a while.',
  'auth/network-request-failed': 'No connection. Check your internet.',
};

async function run(task) {
  status.textContent = 'Please wait…';
  try {
    status.textContent = (await task()) ?? '';
  } catch (err) {
    status.textContent = MESSAGES[err.code] ?? `Something went wrong (${err.code ?? err.message}).`;
  }
}

try {
  const [{ initializeApp }, fb] = await Promise.all([import(`${SDK}/firebase-app.js`), import(`${SDK}/firebase-auth.js`)]);
  const auth = fb.initializeAuth(initializeApp(CONFIG), { persistence: [fb.indexedDBLocalPersistence, fb.browserLocalPersistence] });

  const out = button('Sign out', 'sign-out');
  out.addEventListener('click', () => fb.signOut(auth));
  document.getElementById('home').append(out);

  const show = (user) => {
    const waiting = Boolean(user && !user.emailVerified);
    form.hidden = Boolean(user);
    verifyBox.hidden = !waiting;
    lock(!user || waiting);
    status.textContent = waiting ? `We sent a link to ${user.email}. Open it (check Spam too), then come back here.` : '';
  };
  fb.onAuthStateChanged(auth, show);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    run(async () => { await fb.signInWithEmailAndPassword(auth, email.value.trim(), password.value); password.value = ''; return status.textContent === 'Please wait…' ? '' : status.textContent; });
  });
  signUp.addEventListener('click', () => {
    if (!form.reportValidity()) return;
    run(async () => {
      const { user } = await fb.createUserWithEmailAndPassword(auth, email.value.trim(), password.value);
      password.value = '';
      await fb.sendEmailVerification(user);
      return `We sent a link to ${user.email}. Open it (check Spam too), then come back here.`;
    });
  });
  forgot.addEventListener('click', () => {
    if (!email.reportValidity()) return;
    run(async () => {
      await fb.sendPasswordResetEmail(auth, email.value.trim());
      return 'If this email has an account, a reset link has been sent. Check Spam too.';
    });
  });
  verified.addEventListener('click', () => run(async () => {
    await auth.currentUser.reload();
    if (!auth.currentUser.emailVerified) return 'Not verified yet. Open the link in the email first.';
    show(auth.currentUser);
    return '';
  }));
  resend.addEventListener('click', () => run(async () => { await fb.sendEmailVerification(auth.currentUser); return 'Email sent again.'; }));
  back.addEventListener('click', () => fb.signOut(auth));
} catch {
  status.textContent = 'Sign-in could not load. Check your internet and reopen the app.';
}
