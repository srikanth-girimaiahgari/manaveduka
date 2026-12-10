const [role, screen] = window.location.pathname.split('/').filter(Boolean);
const isDashboard = screen === 'dashboard';
const title = role === 'vendor'
  ? (isDashboard ? 'Vendor dashboard' : 'Vendor sign in')
  : (isDashboard ? 'Admin dashboard' : 'Admin sign in');
let lang = localStorage.getItem('mv_language') === 'Telugu' ? 'Telugu' : 'English';
let feedbackKey;

const languageControl = document.querySelector('#staff-language');
const loginForm = document.querySelector('#staff-login');
const logoutButton = document.querySelector('#staff-logout');
const feedbackElement = document.querySelector('#staff-feedback');
const errors = {
  INVALID_CREDENTIALS: 'The email or password is incorrect.',
  TOO_MANY_ATTEMPTS: 'Too many sign-in attempts. Try again later.',
  SIGN_IN_REQUIRED: 'Sign in again to continue.',
  ROLE_REQUIRED: 'This account cannot access this portal.'
};

function renderStaffLabels() {
  document.documentElement.lang = lang === 'Telugu' ? 'te' : 'en';
  document.title = `${tr(title)} | ${tr('Mana Veduka')}`;
  document.querySelector('#staff-title').textContent = tr(title);
  const logo = document.querySelector('#staff-logo');
  logo.alt = tr('Mana Veduka');
  logo.src = lang === 'Telugu' ? '/assets/branding/logo-telugu.png' : '/assets/branding/logo-primary.svg';
  document.querySelectorAll('[data-label]').forEach(element => {
    element.textContent = tr(element.dataset.label);
  });
  feedbackElement.hidden = !feedbackKey;
  if (feedbackKey) feedbackElement.textContent = tr(feedbackKey);
}

function showStaffError(code) {
  feedbackKey = errors[code] ?? 'The server could not complete your request. Please try again.';
  renderStaffLabels();
}

async function staffRequest(endpoint, method = 'GET', body) {
  const response = await fetch(`/api/${role}/${endpoint}`, {
    method,
    ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  });
  const payload = await response.json();
  if (!response.ok) throw Error(payload.error);
  return payload;
}

languageControl.value = lang;
languageControl.addEventListener('change', () => {
  lang = languageControl.value;
  localStorage.setItem('mv_language', lang);
  renderStaffLabels();
});
renderStaffLabels();

if (isDashboard) {
  staffRequest('me').then(account => {
    document.querySelector('#staff-email').textContent = account.email;
    document.querySelector('#staff-account').hidden = false;
  }).catch(error => {
    if (['SIGN_IN_REQUIRED', 'ROLE_REQUIRED'].includes(error.message)) window.location.replace(`/${role}/login`);
    else showStaffError(error.message);
  });
} else {
  loginForm.hidden = false;
}

loginForm.addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  try {
    await staffRequest('login', 'POST', Object.fromEntries(new FormData(loginForm)));
    window.location.replace(`/${role}/dashboard`);
  } catch (error) {
    showStaffError(error.message);
    button.disabled = false;
  }
});

logoutButton.addEventListener('click', async () => {
  try {
    await staffRequest('logout', 'POST');
    window.location.replace(`/${role}/login`);
  } catch (error) {
    showStaffError(error.message);
  }
});
