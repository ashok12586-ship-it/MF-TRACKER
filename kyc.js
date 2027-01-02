// "KYC / New" button: sends a new investor to an official eKYC page.
// This app never asks for or stores Aadhaar, PAN or OTP.
const KYC_URL = 'https://www.pragati.tatamutualfund.com/ekyc-investor/ekyc';

const el = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};

const link = (text) => {
  const a = el('a', text, 'kyc-link');
  a.href = KYC_URL;
  a.target = '_blank';
  a.rel = 'noopener';
  return a;
};

function show() {
  const dialog = el('dialog', '', 'manage');
  const close = el('button', 'Close');
  close.type = 'button';
  close.addEventListener('click', () => dialog.close());
  dialog.append(
    el('h2', 'KYC for new investors'),
    el('p', 'Keep ready: your PAN, Aadhaar, the mobile number linked to Aadhaar (for OTP) and a plain white paper for your signature.'),
    link('KYC with DigiLocker'),
    link('KYC with Aadhaar (OTP)'),
    el('p', 'Both open the Tata Mutual Fund online KYC page. Choose your method there. Your details go to Tata Mutual Fund, not to this app.', 'muted'),
    el('p', 'Never share your OTP or Aadhaar details with anyone on call or WhatsApp.', 'muted'),
    close);
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

const button = el('button', '🪪 KYC / New', 'kyc-button');
button.type = 'button';
button.addEventListener('click', show);
document.querySelector('#home .hero').after(button);
