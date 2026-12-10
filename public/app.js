const serviceIcons=["<path d=\"M14 6l4-4 4 4-9 9-4-4zM9 11c-5-1-7 3-7 9 5 0 10-2 10-7\"/>", "<rect x=\"2\" y=\"6\" width=\"20\" height=\"15\" rx=\"3\"/><path d=\"M7 6l2-3h6l2 3\"/><circle cx=\"12\" cy=\"13\" r=\"4\"/>", "<path d=\"M3 21V8l9-5 9 5v13M3 8h18M7 21V10m10 11V10M3 12c4 3 6 3 9-1 3 4 5 4 9 1\"/><path d=\"M1 21h22\"/>", "<path d=\"M2 9l10-6 10 6H2zm2 2v8m5-8v8m6-8v8m5-8v8M2 21h20\"/>", "<path d=\"M3 3v7c0 3 6 3 6 0V3M6 3v18M19 3c-4 2-5 6-5 10h5m0-10v18\"/>", "<path d=\"M8 13V5a1.5 1.5 0 013 0v5-7a1.5 1.5 0 013 0v7-5a1.5 1.5 0 013 0v6-3a1.5 1.5 0 013 0v7c0 5-3 7-7 7-3 0-5-2-7-5l-3-4c-1-2 1-3 3-1l2 2\"/><circle cx=\"13\" cy=\"15\" r=\"2\"/>"];function serviceIcon(i){return `<span class="service-symbol tone-${i}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${serviceIcons[i]}</svg></span>`;}
const app = document.querySelector('#app');
const categories = ['Makeup Artists', 'Photographers', 'Reels Makers', 'Decoration', 'Venues', 'Catering', 'Mehendi Artists'];
serviceIcons.splice(2, 0, '<rect x="5" y="2" width="14" height="20" rx="3"/><path d="m10 8 5 4-5 4Z"/>');
const towns = ['Armoor', 'Nizamabad', 'Balkonda', 'Bheemgal', 'Nandipet', 'Balkonda villages'];
const eventTypes = ['Wedding', 'Engagement', 'Reception', 'Birthday', 'Anniversary', 'Housewarming', 'Baby Shower', 'Corporate Event', 'Festival', 'Other'];
const work = [[15,16,17,18,19], [20,21,22], [30], [23,24], [25,26], [27,28], [29]];
const colors = ['#7e2348','#436c62','#574377','#9a582f','#253c59','#685132','#3c5e77','#8b493e','#4c6b49','#59435f','#345f60','#9a4c2f','#786027','#73506d','#396854','#38468d','#782649'];
const navItems = [['home', 'Home'], ['bookings', 'Bookings'], ['wishlist', 'Wishlist'], ['profile', 'Profile']];
const navIcons = [
  '<path d="M3 10l9-7 9 7v11h-6v-7H9v7H3z"/>',
  '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  '<path d="M20.8 4.6a5.5 5.5 0 00-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 00-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 000-7.8z"/>',
  '<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0116 0v2"/>'
];
const locationPin = '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>';
const errors = {
  SIGN_IN_REQUIRED: 'Sign in to save your profile, wishlist, or booking.',
  AUTH_UNAVAILABLE: 'Authentication is unavailable in this environment.',
  INVALID_PHONE: 'Enter a valid 10-digit Indian mobile number.',
  INVALID_OTP: 'The verification code is incorrect.',
  ACCOUNT_NOT_FOUND: 'No account was found for this mobile number.',
  INVALID_PROFILE: 'Check your name, email, location and language.',
  INVALID_VENDOR: 'This vendor could not be found.',
  INVALID_DATE: 'Enter a valid date and time.',
  INVALID_BOOKING: 'Check the date, time, contact details and event address.',
  DATE_UNAVAILABLE: 'This vendor is unavailable on that date. Choose another date.',
  PRICE_CHANGED: 'The package price changed. Refresh the page to see the latest price.',
  INVALID_REQUEST: 'The request could not be read. Please try again.',
  SERVER_ERROR: 'The server could not complete your request. Please try again.',
  NETWORK: 'Could not reach the server. Check your connection and try again.'
};

let lang = localStorage.getItem('mv_language') === 'Telugu' ? 'Telugu' : 'English';
let page = 'home';
let trail = [];
let catalog = [];
let category = 0;
let budget = Infinity;
let vendor;
let pkg;
let profile;
let demo = false;
let preview = document.querySelector('meta[name="manaveduka-preview"]') !== null;
const previewNotice = 'Public preview. Sign-in and bookings are available in the local app.';
let demoOtp;
let registration = true;
let credentials = {};
let returnTo = 'profile';
let locationName = 'Armoor';
let saved = [];
let bookings = [];
let booking;
let event = {};
let payment;

const esc = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);
const t = key => esc(tr(key));
const money = amount => new Intl.NumberFormat(lang === 'Telugu' ? 'te-IN' : 'en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 0
}).format(amount);
const button = (label, target, secondary = false) =>
  `<button type="button" class="${secondary ? 'alt' : ''}" onclick="go('${target}')">${t(label)}</button>`;
const photo = (key, className = '') =>
  `<img class="${className}" src="${A[key]}" alt="${t('Sample event imagery')}" loading="lazy">`;
const heading = label => `<h1>${t(label)}</h1>`;
const icon = path => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;

function feedback(code, success = false) {
  const element = document.querySelector('#feedback');
  element.textContent = tr(errors[code] ?? code);
  element.hidden = false;
  element.classList.toggle('success', success);
  element.focus({ preventScroll: true });
  element.scrollIntoView({ block: 'nearest' });
}

const api = (endpoint, method, body) => requestJson('/api' + endpoint, method, body);

async function requestJson(url, method = 'GET', body) {
  let response;
  try {
    response = await fetch(url, {
      method, cache: 'no-store',
      ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    });
  } catch {
    throw Error('NETWORK');
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(result.error || 'SERVER_ERROR');
  return result;
}

async function perform(control, task) {
  if (control.disabled) return;
  control.disabled = true;
  try {
    await task();
  } catch (error) {
    feedback(error.message);
  } finally {
    control.disabled = false;
  }
}

function go(target) {
  if (target === page) return;
  trail.push(page);
  page = target;
  render();
  if (profile && ['wishlist', 'bookings'].includes(target)) refresh(target);
}

function back() {
  page = trail.pop() ?? 'home';
  render();
}

function startAuth(target, register) {
  returnTo = target;
  registration = register;
  credentials = {};
  go('login');
}

async function refresh(target) {
  try {
    const data = await api('/' + target);
    if (target === 'wishlist') saved = data;
    else bookings = data;
    if (page === target) render();
  } catch (error) {
    if (page === target) feedback(error.message);
  }
}

function setLanguage(value) {
  lang = value;
  localStorage.setItem('mv_language', value);
}

async function changeLanguage(value) {
  setLanguage(value);
  render();
  if (!profile) return;
  // Queue writes so a quick sequence of language changes persists the last choice.
  await queueProfile({ language: value }).catch(error => feedback(error.message));
}

function languageMenu(placement = 'header') {
  const globe = '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18-3-3-3-15 0-18Z"/>';
  const check = '<path d="m5 12 4 4L19 6"/>';
  return `<details class="language" data-language-menu="${placement}">
    <summary><span class="sr-only">${t('Preferred language')}: </span>
      ${icon(globe)}<span>${t(lang)}</span>${icon('<path d="m6 9 6 6 6-6"/>')}</summary>
    <div class="language-options">${['English', 'Telugu'].map(value =>
      `<button type="button" data-language="${value}" aria-pressed="${value === lang}" onclick="selectMenuLanguage(this)">
        <span>${t(value)}</span>${value === lang ? icon(check) : ''}</button>`).join('')}</div>
    </details>`;
}

function selectMenuLanguage(button) {
  const placement = button.closest('.language').dataset.languageMenu;
  const value = button.dataset.language;
  if (value !== lang) changeLanguage(value);
  const menu = app.querySelector(`[data-language-menu="${placement}"]`);
  menu.open = false;
  menu.querySelector('summary').focus();
}

document.addEventListener('click', ({ target }) => {
  app.querySelectorAll('.language[open]').forEach(menu => {
    if (!menu.contains(target)) menu.open = false;
  });
});

app.addEventListener('keydown', event => {
  const menu = event.target.closest('[data-language-menu]');
  if (!menu) return;
  if (event.key === 'Escape' && menu.open) {
    event.preventDefault();
    menu.open = false;
    menu.querySelector('summary').focus();
  }
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    menu.open = true;
    const choices = [...menu.querySelectorAll('button')];
    const index = choices.indexOf(event.target);
    const step = event.key === 'ArrowDown' ? 1 : -1;
    choices[index < 0 ? (step > 0 ? 0 : choices.length - 1) :
      (index + step + choices.length) % choices.length].focus();
  }
});

let profileWrites = Promise.resolve();
function queueProfile(update) {
  const job = profileWrites.then(async () => {
    const result = await api('/me', 'PUT', {
      name: profile.name, email: profile.email ?? '', location: locationName,
      language: lang, ...update
    });
    profile = result.customer;
  });
  profileWrites = job.catch(() => {});
  return job;
}

function selectCategory(index) {
  category = index;
  budget = Infinity;
  go('vendors');
}

function selectVendor(index) {
  vendor = catalog[index];
  category = categories.indexOf(vendor.category);
  go('vendor');
}

function vendorLogo(item) {
  if (item.logo) return `<img class="vendor-logo vendor-image" src="${esc(item.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer">`;
  const index = catalog.indexOf(item);
  const initials = item.name.split(' ').filter(word => !['by', 'with'].includes(word))
    .slice(0, 3).map(word => word[0]).join('');
  return `<span class="vendor-logo" style="background:${colors[index % colors.length]}" aria-hidden="true">
    ${icon(serviceIcons[categories.indexOf(item.category)])}<strong>${esc(initials)}</strong></span>`;
}

function portfolio() {
  const group = work[category];
  const index = catalog.filter(item => item.category === vendor.category).indexOf(vendor) % group.length;
  return group.slice(index).concat(group.slice(0, index)).map(n => 'fresh' + n);
}

function showPhoto(key) {
  const dialog = document.createElement('dialog');
  dialog.className = 'lightbox';
  dialog.innerHTML = `<form method="dialog">${photo(key)}<button>${t('Close photo')}</button></form>`;
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}

function selectPackage(index) {
  pkg = vendor.packages[index];
  event = {
    date: '', time: '08:00', customerName: profile?.name ?? '',
    contactPhone: profile?.phone ?? '', address: '', eventType: ''
  };
  go('availability');
}

function details(form) {
  return Object.fromEntries(new FormData(form));
}

function submitCredentials(form) {
  credentials = details(form);
  go('otp');
}

async function verify(form, control) {
  return perform(control, async () => {
    const result = await api('/login', 'POST', { ...credentials, otp: details(form).otp });
    const selected = lang;
    profile = result.customer;
    locationName = profile.location || locationName;
    if (selected !== profile.language) await queueProfile({ language: selected });
    trail = ['home'];
    page = returnTo;
    render();
    if (['wishlist', 'bookings'].includes(page)) refresh(page);
  });
}

async function saveLocation(value, control) {
  return perform(control, async () => {
    const next = value.trim();
    if (!next) throw Error('INVALID_PROFILE');
    if (profile) await queueProfile({ location: next });
    locationName = next;
    go('home');
  });
}

async function saveProfile(form, control) {
  return perform(control, async () => {
    await queueProfile(details(form));
    render();
    feedback('Profile updated', true);
  });
}

async function signOut(control) {
  return perform(control, async () => {
    await profileWrites;
    await api('/logout', 'POST');
    profile = undefined;
    saved = [];
    bookings = [];
    booking = undefined;
    vendor = undefined;
    pkg = undefined;
    event = {};
    credentials = {};
    locationName = 'Armoor';
    trail = [];
    render();
  });
}

async function saveVendor(control) {
  if (!profile) return startAuth('vendor', false);
  return perform(control, async () => {
    await api('/wishlist', 'POST', { vendor: vendor.listingId ? 'listing:' + vendor.listingId : vendor.name });
    feedback('Saved to wishlist', true);
  });
}

async function checkAvailability(form, control) {
  const values = details(form);
  Object.assign(event, values);
  return perform(control, async () => {
    const key = vendor.listingId ? 'listing:' + vendor.listingId : vendor.name;
    const result = await api('/availability?' + new URLSearchParams({ vendor: key, date: event.date }));
    if (!result.available) throw Error('DATE_UNAVAILABLE');
    go('details');
  });
}

async function completeBooking(control) {
  const next = vendor.listingId ? 'summary' : 'pay';
  if (!profile) return startAuth(next, false);
  return perform(control, async () => {
    const key = vendor.listingId ? 'listing:' + vendor.listingId : vendor.name;
    booking = await api('/bookings', 'POST', { ...event, vendor: key, package: pkg.name, price: pkg.price });
    go(vendor.listingId ? 'confirmed' : 'success');
  });
}

function field(label, name, value, attrs = '') {
  return `<label>${t(label)}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
}

function options(values, selected) {
  return values.map(value =>
    `<option value="${esc(value)}" ${value === selected ? 'selected' : ''}>${t(value)}</option>`).join('');
}

function summary() {
  const fee = vendor.listingId ? 0 : Math.round(pkg.price * .01);
  return `<div class="card"><h2>${esc(vendor.name)}</h2><p>${t(pkg.name)}</p>
    <p>${t('Customer:')} ${esc(event.customerName)}<br>${t('Contact:')} +91 ${esc(event.contactPhone)}</p>
    <p>${esc(event.date)} · ${esc(event.time)}<br>${esc(event.address)}<br>${t(event.eventType)}</p>
    <hr><p>${t('Package')} · ${money(pkg.price)}</p>${vendor.listingId ? '' : `<p>${t('Convenience fee')} · ${money(fee)}</p>`}
    <h3>${t('Total')} · ${money(pkg.price + fee)}</h3></div>`;
}

function authActions(target) {
  if (preview) return `<p class="muted">${t(previewNotice)}</p>`;
  return `<p>${t(errors.SIGN_IN_REQUIRED)}</p>
    <button onclick="startAuth('${target}',false)">${t('Sign in')}</button>
    <button class="alt" onclick="startAuth('${target}',true)">${t('Create your account')}</button>`;
}

function home() {
  const items = categories.map((name, i) => `<button class="service alt" onclick="selectCategory(${i})" data-search="${t(name).toLowerCase()}">
    ${serviceIcon(i)}<span>${t(name)}</span></button>`).join('');
  return `<section class="home-hero"><div class="hero-copy">
    <button class="location-link" onclick="go('location')" aria-label="${t('Your location')}">${icon(locationPin)} ${t(locationName)}, ${t('Telangana')} ▾</button>
    ${heading('Find local event pros')}
    <p>${t('Explore makeup, photography, venues, reels and more near you.')}</p>
    <a href="#services" class="primary-link">${t('Explore services')} ↓</a>
    </div><div class="hero-media"><img class="hero-photo" src="/celebration-hero.jpg" width="1672" height="941" fetchpriority="high"
      alt="${t('A group celebrates while a creator films with a phone')}"></div></section>
    <section id="services"><div class="section-heading"><h2>${t('Explore services')}</h2><div class="section-tools">
    <input type="search" aria-label="${t('Search services')}" placeholder="${t('Search services')}"
      oninput="document.querySelectorAll('[data-search]').forEach(item => item.hidden = !item.dataset.search.includes(this.value.trim().toLowerCase()))">
    ${button('All services', 'categories', true)}</div></div><div class="service-grid">${items}</div></section>
    ${preview ? '' : `<p class="partner-entry"><a href="/vendor">${t('Become a partner')}</a></p>`}`;
}

function approvedProfile() {
  const links = [
    [vendor.instagram, 'View Instagram'], [vendor.website, 'Website link'],
    [vendor.logo, 'Business logo link']
  ].filter(([url]) => url).map(([url, label]) =>
    `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${t(label)}</a>`).join('');
  const work = vendor.portfolio.map(url => `<a class="listing-work" href="${esc(url)}" target="_blank" rel="noopener noreferrer">
    <img src="${esc(url)}" alt="${t('View portfolio item')}" loading="lazy" referrerpolicy="no-referrer">
    <span>${t('View portfolio item')}</span></a>`).join('');
  return `<section class="card"><div class="row">${vendorLogo(vendor)}<div><h1>${esc(vendor.name)}</h1>
    <p>${t('Approved vendor')} · ${esc(vendor.city)}</p></div></div>
    <p>${esc(vendor.description)}</p>
    <p>${t('Service locations')} · ${esc(vendor.serviceAreas.join(', '))}</p>
    <p>${t('Years of experience')} · ${vendor.experience}</p>
    <p class="price">${money(vendor.startingPrice)} ${t('onwards')}</p>
    ${vendor.packages.length ? button('View packages', 'packages') :
      `<p class="muted">${t('Online booking will be available when this vendor adds packages.')}</p>`}
    <div class="actions">${links}<button class="alt" onclick="saveVendor(this)">${t('Save to wishlist')}</button></div>
    ${work ? `<h2>${t('Recent work')}</h2><div class="gallery">${work}</div>` : ''}</section>`;
}

function vendorProfile() {
  if (vendor.listingId) return approvedProfile();
  const instagram = '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1"/>';
  return `<div class="vendor-intro">${photo(portfolio()[0], 'vendor-cover')}
    <div><div class="row">${vendorLogo(vendor)}<div><h1>${esc(vendor.name)}</h1>
    <p class="muted">${t('Local professional · Sample profile')}</p></div></div>
    <p>★ 4.8 (312 ${t('sample reviews')}) · ${t('Demo verified vendor')}</p>
    <p>${t(vendor.packages[1].description)}</p>
    <div class="actions">${button('View packages', 'packages')}
    ${preview ? '' : `<button class="alt" onclick="saveVendor(this)">♡ ${t('Save vendor')}</button>`}</div></div></div>
    <section class="card"><h2>${t('About the team')}</h2>
    <p>${4 + catalog.indexOf(vendor) % 5} ${t('years of experience · Sample business')}</p>
    <p>${t('Languages: Telugu, Hindi, English')}<br>${t('Service areas: Armoor, Nizamabad and nearby villages')}</p>
    <p>${t('Travel charges and cancellation terms confirmed before booking.')}</p>
    <a href="https://www.instagram.com/" target="_blank" rel="noopener" class="instagram"
      aria-label="${t('View Instagram')}" title="${t('View Instagram')}">${icon(instagram)}</a>
    <p class="muted">${t('Actual vendor account will be linked after onboarding.')}</p></section>
    <section><h2>${t('Recent work')}</h2>${gallery(portfolio().slice(0, 3))}
    <div class="actions">${button('Portfolio', 'portfolio', true)}${button('Reviews', 'reviews', true)}</div></section>`;
}

function gallery(keys) {
  return `<div class="gallery">${keys.map(key => `<button class="photo-button" onclick="showPhoto('${key}')">${photo(key)}</button>`).join('')}</div>`;
}

function screen() {
  switch (page) {
    case 'home':
      return home();
    case 'location':
      return heading('Select your location') + `<div class="location-layout">
        <section class="location-panel" aria-labelledby="popular-locations">
          <h2 id="popular-locations">${t('Popular locations')}</h2>
          <div class="location-grid">${towns.map((name, i) =>
            `<button class="alt location-choice" aria-pressed="${name === locationName}" onclick="saveLocation(towns[${i}],this)">
              ${icon(locationPin)}<span>${t(name)}</span>
            </button>`).join('')}</div>
        </section>
        <form class="location-panel location-custom" onsubmit="event.preventDefault();saveLocation(details(this).location,event.submitter)">
          ${field('Other town or village', 'location', towns.includes(locationName) ? '' : locationName,
            `required maxlength="120" placeholder="${t('Enter your town or village')}"`)}
          <button>${t('Continue')}</button>
        </form>
      </div>`;
    case 'categories':
      return heading('All services') + `<div class="category-grid">${categories.map((name, i) =>
        `<button class="alt category${name === 'Reels Makers' ? ' category-reels' : ''}" onclick="selectCategory(${i})">
          ${serviceIcon(i)}<span class="category-name">${t(name)}</span>
          ${icon('<path d="m10 6 6 6-6 6"/>')}
        </button>`).join('')}</div>`;
    case 'vendors': {
      const matches = catalog.filter(item => item.category === categories[category] &&
        (item.startingPrice ?? item.packages[0].price) <= budget);
      return heading(categories[category]) + `<p>${t(locationName)} · ${t('Vendors')}</p>
        <label class="budget">${t('Maximum budget')}<select onchange="budget=Number(this.value);render()">
        <option value="Infinity">${t('Any budget')}</option>${[8000,10000,25000,50000].map(value =>
        `<option value="${value}" ${value === budget ? 'selected' : ''}>${money(value)}</option>`).join('')}</select></label>
        <div class="card-grid">${matches.map(item => `<article class="card vendor-card"><div class="row">${vendorLogo(item)}
        <div><h2>${esc(item.name)}</h2><p class="tag">${item.listingId ? t('Approved vendor') + ' · ' + esc(item.city) : '★ 4.8 · ' + t('Demo verified')}</p></div></div>
        <p class="price">${money(item.startingPrice ?? item.packages[0].price)} ${t('onwards')}</p>
        <button onclick="selectVendor(${catalog.indexOf(item)})">${t('View profile')}</button></article>`).join('')}</div>
        ${matches.length ? '' : `<p>${t('No vendors match this budget.')}</p>`}`;
    }
    case 'vendor':
      return vendorProfile();
    case 'portfolio':
      return heading('Portfolio') + gallery(portfolio()) + button('View packages', 'packages');
    case 'reviews':
      return heading('Reviews') + `<p>★ 4.8 / 5</p><div class="card">${t('Priya R.')} · ★★★★★
        <p>${t('Amazing work and punctual service.')}</p></div><div class="card">${t('Sravani K.')} · ★★★★★
        <p>${t('The team delivered exactly what we discussed.')}</p></div>` + button('View packages', 'packages');
    case 'packages':
      return heading('Choose your package') + (preview ? `<p class="muted">${t(previewNotice)}</p>` : '') +
        `<div class="card-grid">${vendor.packages.map((item, index) =>
        `<article class="card"><h2>${t(item.name)}</h2><p class="price">${money(item.price)}</p><p>${vendor.listingId ? esc(item.description) : t(item.description)}</p>
        ${preview ? '' : `<button onclick="selectPackage(${index})">${t('Select package')}</button>`}</article>`).join('')}</div>`;
    case 'availability':
      return heading('Check availability') + `<p>${t(pkg.name)} · ${money(pkg.price)}</p>
        <form onsubmit="event.preventDefault();checkAvailability(this,event.submitter)">
        ${field('Event date', 'date', event.date, 'type="date" required')}
        ${field('Event time', 'time', event.time, 'type="time" required')}
        <button>${t('Check date')}</button></form>`;
    case 'details':
      return heading('Event details') + `<p class="tag">✓ ${t('Available on this date')}</p>
        <form onsubmit="event.preventDefault();saveEvent(this)">
        ${field('Customer name', 'customerName', event.customerName, 'required minlength="2" maxlength="100"')}
        ${field('Contact mobile', 'contactPhone', event.contactPhone, 'type="tel" required pattern="[6-9][0-9]{9}" maxlength="10"')}
        <label>${t('Event type')}<select name="eventType" required>
          <option value="" disabled ${event.eventType ? '' : 'selected'}>${t('Select an event type')}</option>
          ${options(eventTypes,event.eventType)}</select></label>
        ${field('Venue / full event address', 'address', event.address, 'required maxlength="500"')}
        <button>${t('Review booking')}</button></form>`;
    case 'summary':
      if (vendor.listingId) return heading('Booking summary') + summary() +
        `<p>${t('Arrange payment directly with the vendor.')}</p>` +
        (profile ? `<button onclick="completeBooking(this)">${t('Confirm booking')}</button>` : authActions('summary'));
      return heading('Booking summary') + summary() + button('Proceed to payment', 'payment');
    case 'payment':
      return heading('Choose payment method') + ['UPI', 'Debit / Credit card', 'Net banking', 'Pay advance'].map((method, i) =>
        `<button class="alt" onclick="choosePayment(${i})">${t(method)} →</button>`).join('') +
        `<p class="muted">${t('Simulation only. No payment information required.')}</p>`;
    case 'pay':
      return heading('Booking summary') + `<p>${t('Pay with')} ${t(payment)}</p>` + summary() +
        (profile ? `<button onclick="completeBooking(this)">${t('Simulate payment')} ${money(pkg.price + Math.round(pkg.price * .01))}</button>` : authActions('pay'));
    case 'success':
      return heading('Payment successful!') + `<p>${t('Demo transaction completed. No money was charged.')}</p>` + button('View confirmation','confirmed');
    case 'confirmed':
      return heading('Booking confirmed!') + `<p>${t('Booking ID:')} MV-${booking.id}</p>` +
        summary() + button('My bookings','bookings') + button('Back to home','home',true);
    case 'bookings':
      return heading('My bookings') + (profile ? `<div class="card-grid">${bookings.map(item =>
        `<article class="card"><h2>${esc(item.vendor)}</h2><p>${t(item.package)} · ${esc(item.event_date)}</p>
        ${item.event_type ? `<p>${t(item.event_type)}</p>` : ''}
        <p>MV-${item.id} · ${money(item.total)}</p></article>`).join('')}</div>` +
        (bookings.length ? '' : `<p>${t('No bookings yet.')}</p>`) : authActions('bookings'));
    case 'wishlist': {
      const items = catalog.filter((item, index) => item.listingId
        ? saved.includes('listing:' + item.listingId) && catalog.findIndex(v => v.listingId === item.listingId) === index
        : saved.includes(item.category + '|' + item.name));
      return heading('Wishlist') + (profile ? `<div class="card-grid">${items.map(item =>
        `<article class="card"><div class="row">${vendorLogo(item)}<h2>${esc(item.name)}</h2></div>
        <button onclick="selectVendor(${catalog.indexOf(item)})">${t('View profile')}</button></article>`).join('')}</div>` +
        (items.length ? '' : `<p>${t('No saved vendors yet.')}</p>`) : authActions('wishlist'));
    }
    case 'profile':
      return heading('My profile') + `<div class="profile-language"><span>${t('Preferred language')}</span>
        ${languageMenu('profile')}</div>` + (profile ? `<div id="customer-photo"></div><form onsubmit="event.preventDefault();saveProfile(this,event.submitter)">
        ${field('Full name','name',profile.name,'required minlength="2" maxlength="100" autocomplete="name"')}
        ${field('Mobile number','phone',profile.phone,'type="tel" readonly')}
        ${field('Email (optional)','email',profile.email,'type="email" maxlength="254" autocomplete="email"')}
        <p>${t('Your location')} · ${t(locationName)}</p><button>${t('Save profile')}</button></form>` +
        button('Change location','location',true) + button('My bookings','bookings',true) +
        `<button class="alt" onclick="signOut(this)">${t('Sign out')}</button>` : authActions('profile'));
    case 'login':
      return heading(registration ? 'Create your account' : 'Sign in') + (demo ?
        `<form onsubmit="event.preventDefault();submitCredentials(this)">
        ${registration ? field('Full name','name',credentials.name,'required minlength="2" maxlength="100" autocomplete="name"') : ''}
        ${field('Mobile number','phone',credentials.phone,'type="tel" inputmode="numeric" required pattern="[6-9][0-9]{9}" maxlength="10" autocomplete="tel-national"')}
        ${registration ? field('Email (optional)','email',credentials.email,'type="email" maxlength="254" autocomplete="email"') : ''}
        <p>${t('Demo only. Use sample details; no SMS is sent.')}</p><button>${t('Continue')}</button></form>
        <button class="alt" onclick="registration=!registration;render()">${t(registration ? 'Sign in' : 'Create your account')}</button>` :
        `<p>${t(errors.AUTH_UNAVAILABLE)}</p>`);
    case 'otp':
      return heading('Verify OTP') + `<p>${t('Mobile:')} +91 ${esc(credentials.phone)}</p>
        <p>${esc(tr('Use demo code {code}. No SMS is sent.').replace('{code}', demoOtp))}</p>
        <form onsubmit="event.preventDefault();verify(this,event.submitter)">
        ${field('OTP code','otp','','inputmode="numeric" required pattern="[0-9]{4}" maxlength="4" autocomplete="one-time-code"')}
        <button>${t('Verify & continue')}</button></form>`;
  }
}

function choosePayment(index) {
  payment = ['UPI','Debit / Credit card','Net banking','Pay advance'][index];
  go('pay');
}

function saveEvent(form) {
  Object.assign(event, details(form));
  go('summary');
}

function render() {
  document.documentElement.lang = lang === 'Telugu' ? 'te' : 'en';
  document.title = tr('Mana Veduka');
  app.className = 'page-' + page;
  const nav = navItems.map(([target,label], i) =>
    `<button onclick="go('${target}')" ${page === target ? 'aria-current="page"' : ''}>
    ${icon(navIcons[i])}<span>${t(label)}</span></button>`).join('');
  app.innerHTML = `<header><div class="header-inner"><button class="brand" onclick="go('home')">
    <picture>${lang === 'English' ? '<source type="image/svg+xml" srcset="/assets/branding/logo-primary.svg">' : ''}
      <img src="/assets/branding/${lang === 'Telugu' ? 'logo-telugu.png' : 'logo-transparent.png'}" alt="${t('Mana Veduka')}">
    </picture></button>
    <nav aria-label="${t('Main navigation')}">${nav}</nav>
    <div class="header-preferences">${languageMenu()}<div data-appearance></div></div></div></header>
    <main>${navItems.some(([target]) => target === page) ? '' :
      `<button class="back alt" onclick="back()">← ${t('Back')}</button>`}
    <div id="feedback" role="status" tabindex="-1" hidden></div>${screen()}</main>`;
  mountThemeMenu(app.querySelector('[data-appearance]'));
  if (page === 'profile' && profile) mountProfilePhoto(app.querySelector('#customer-photo'), {
    endpoint: '/api/me/photo', name: profile.name, hasPhoto: profile.hasPhoto,
    onChange: value => { if (profile) profile.hasPhoto = value; }
  });
  window.scrollTo(0, 0);
}

app.addEventListener('invalid', ({ target }) => {
  target.setCustomValidity(tr('Enter a valid value for this field.'));
}, true);
app.addEventListener('input', ({ target }) => target.setCustomValidity?.(''));

async function initialize() {
  render();
  try {
    if (preview) {
      catalog = await requestJson('/preview-catalog.json');
      render();
      return;
    }
    const [config, vendors] = await Promise.all([api('/config'), api('/vendors')]);
    const account = config.preview ? undefined : await api('/me').catch(error => {
        if (error.message !== 'SIGN_IN_REQUIRED') throw error;
    });
    catalog = vendors;
    demo = config.demo;
    preview = config.preview === true;
    demoOtp = config.demoOtp;
    if (demo) enableLiveReload();
    profile = account;
    if (account) {
      setLanguage(account.language);
      locationName = account.location || locationName;
    }
    render();
    if (profile && ['wishlist', 'bookings'].includes(page)) refresh(page);
  } catch (error) {
    feedback(error.message);
  }
}
initialize();
