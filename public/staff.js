const [role, screen] = window.location.pathname.split('/').filter(Boolean);
const isDirectory = role === 'admin' && screen === 'vendors';
const isCalendar = role === 'vendor' && screen === 'calendar';
const isDashboard = screen === 'dashboard' || screen === 'onboarding' || isDirectory || isCalendar;
const isRegistration = role === 'vendor' && screen === 'register';
const title = role === 'vendor'
  ? (isCalendar ? 'Availability calendar' : isDashboard ? 'Vendor dashboard' : isRegistration ? 'Create a vendor account' : 'Vendor sign in')
  : (isDirectory ? 'Vendor directory' : isDashboard ? 'Admin dashboard' : 'Admin sign in');
let lang = localStorage.getItem('mv_language') === 'Telugu' ? 'Telugu' : 'English';
let feedbackKey;

const languageControl = document.querySelector('#staff-language');
const loginForm = document.querySelector('#staff-login');
const logoutButton = document.querySelector('#staff-logout');
const feedbackElement = document.querySelector('#staff-feedback');
const errors = {
  INVALID_CALENDAR: 'Choose a valid month or a date today or later.',
  DATE_UNAVAILABLE: 'This date already has a booking.',
  INVALID_APPLICATION: 'Check the business details and any HTTPS links.',
  APPLICATION_INCOMPLETE: 'Complete the required business details before submitting.',
  APPLICATION_CHANGED: 'This application changed. Refresh the page before trying again.',
  APPLICATION_NOT_FOUND: 'This application is no longer available.',
  INVALID_REVIEW: 'Choose a review action and provide a reason when required.',
  INVALID_LISTING_CHANGE: 'Check the listing details and provide a reason for the change.',
  INVALID_CREDENTIALS: 'The email or password is incorrect.',
  TOO_MANY_ATTEMPTS: 'Too many sign-in attempts. Try again later.',
  INVALID_REGISTRATION: 'Enter a valid email and a password with at least 15 characters.',
  PASSWORD_MISMATCH: 'The passwords do not match.',
  VENDOR_ACCOUNT_EXISTS: 'A vendor account already uses this email. Try signing in.',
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
  const weekdayFormat = new Intl.DateTimeFormat(lang === 'Telugu' ? 'te-IN' : 'en-IN', {
    weekday: 'short', timeZone: 'UTC'
  });
  document.querySelectorAll('[data-weekday]').forEach(element => {
    element.textContent = weekdayFormat.format(new Date(Date.UTC(2025, 0, 5 + Number(element.dataset.weekday))));
  });
  const timeFormat = new Intl.DateTimeFormat(lang === 'Telugu' ? 'te-IN' : 'en-IN', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata'
  });
  document.querySelectorAll('.application-history time').forEach(element => {
    element.textContent = timeFormat.format(new Date(element.dateTime));
  });
  document.querySelectorAll('[data-metric]').forEach(element => {
    element.textContent = new Intl.NumberFormat(lang === 'Telugu' ? 'te-IN' : 'en-IN', element.dataset.money
      ? { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }
      : {}).format(Number(element.dataset.metric));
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
  mountThemeMenu(document.querySelector('[data-appearance]'));
});
renderStaffLabels();
mountThemeMenu(document.querySelector('[data-appearance]'));

if (isDashboard) {
  document.querySelectorAll('#admin-navigation a, #vendor-navigation a').forEach(link => {
    if (link.pathname === window.location.pathname) link.setAttribute('aria-current', 'page');
  });
  document.querySelector('.staff-main').classList.add('staff-main-wide');
  staffRequest('me').then(async account => {
    document.querySelector('#staff-email').textContent = account.email;
    document.querySelector('#staff-account').hidden = false;
    mountProfilePhoto(document.querySelector('#staff-photo'), {
      endpoint: `/api/${role}/me/photo`, name: account.email, hasPhoto: account.hasPhoto
    });
    if (role === 'admin') document.querySelector('#admin-navigation').hidden = false;
    else document.querySelector('#vendor-navigation').hidden = false;
    await Promise.all([openStaffWorkspace(role), loadStaffOverview(role)]);
  }).catch(error => {
    if (['SIGN_IN_REQUIRED', 'ROLE_REQUIRED'].includes(error.message)) window.location.replace(`/${role}/login`);
    else showStaffError(error.message);
  });
} else {
  loginForm.hidden = false;
  if (isRegistration) {
    const password = loginForm.elements.password;
    password.minLength = 15;
    password.autocomplete = 'new-password';
    password.setAttribute('aria-describedby', 'staff-password-hint');
    loginForm.elements.confirmPassword.disabled = false;
    loginForm.elements.confirmPassword.required = true;
    document.querySelector('#staff-confirm').hidden = false;
    document.querySelector('#staff-password-hint').hidden = false;
    document.querySelector('#staff-login-link').hidden = false;
    document.querySelector('#staff-submit').dataset.label = 'Create a vendor account';
    renderStaffLabels();
  } else if (role === 'vendor') {
    if (sessionStorage.getItem('mv_vendor_registered')) {
      sessionStorage.removeItem('mv_vendor_registered');
      document.querySelector('#staff-success').hidden = false;
    }
    fetch('/api/config').then(response => response.json()).then(config => {
      if (config.demo === true) document.querySelector('#staff-register-link').hidden = false;
    }).catch(() => {});
  } else {
    document.querySelector('#staff-admin-hint').hidden = false;
  }
}

loginForm.addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  try {
    await staffRequest(isRegistration ? 'register' : 'login', 'POST', Object.fromEntries(new FormData(loginForm)));
    if (isRegistration) {
      sessionStorage.setItem('mv_vendor_registered', 'true');
      window.location.replace('/vendor/login');
    } else {
      window.location.replace(`/${role}/dashboard`);
    }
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
