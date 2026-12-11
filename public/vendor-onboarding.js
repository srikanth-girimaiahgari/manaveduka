const workspace = document.querySelector('#staff-workspace');
const businessFields = [
  ['ownerName', 'Owner name', 100], ['businessName', 'Business name', 120],
  ['phone', 'Contact mobile', 10, 'tel'], ['address', 'Business address', 350],
  ['state', 'State', 100], ['district', 'District', 100], ['city', 'City', 100],
  ['serviceAreas', 'Service locations (one per line)', 1212, 'textarea'],
  ['experience', 'Years of experience', 100, 'number'],
  ['startingPrice', 'Starting price (₹)', 100000000, 'number'],
  ['onlinePrice', 'Online package price (₹)', 100000000, 'number'],
  ['description', 'Business description', 1600, 'textarea'],
  ['instagram', 'Instagram profile link', 500, 'url'],
  ['website', 'Website link', 500, 'url'], ['logo', 'Business logo link', 500],
  ['portfolio', 'Portfolio links (one per line)', 4008, 'textarea']
];
const statusLabels = {
  draft: 'Draft', submitted: 'Submitted', under_review: 'Under review', needs_info: 'Additional information required',
  approved: 'Approved', rejected: 'Rejected', suspended: 'Suspended', archived: 'Archived'
};
const listingFields = businessFields.filter(([key]) => !['ownerName', 'phone', 'address', 'state', 'district'].includes(key));
const auditLabels = {
  listing_edited: 'Listing updated', vendor_listing_edited: 'Updated by vendor',
  listing_archived: 'Listing archived', listing_restored: 'Listing restored'
};
const reviewActions = {
  submitted: { under_review: 'Start review', needs_info: 'Request more information', approved: 'Approve', rejected: 'Reject' },
  under_review: { needs_info: 'Request more information', approved: 'Approve', rejected: 'Reject' },
  approved: { suspended: 'Suspend' },
  suspended: { approved: 'Reactivate' }
};

function node(tag, label, classes) {
  const el = document.createElement(tag);
  if (label) el.dataset.label = label;
  if (classes) el.className = classes;
  return el;
}

function writeWorkspace(...elements) {
  workspace.replaceChildren(...elements);
  workspace.hidden = false;
  renderStaffLabels();
}

function labeled(label, control) {
  const wrapper = node('label');
  wrapper.append(node('span', label), control);
  return wrapper;
}

function statusBadge(status) {
  const badge = node('p', statusLabels[status], 'application-status');
  badge.dataset.status = status;
  return badge;
}

function translatedOptions(values, labels, selected) {
  return Object.entries(labels).filter(([key]) => values.includes(key)).map(([key, label]) => {
    const item = node('option', label);
    item.value = key;
    item.selected = key === selected;
    return item;
  });
}

function businessControl([key, label, limit, type], value) {
  const control = node(type === 'textarea' ? 'textarea' : 'input');
  control.name = key;
  if (type === 'number') {
    control.type = type;
    control.min = 0;
    control.max = limit;
    control.step = 1;
  } else {
    if (type !== 'textarea') control.type = type || 'text';
    control.maxLength = limit;
  }
  control.value = Array.isArray(value) ? value.join('\n') : value ?? '';
  return labeled(label, control);
}

function profileValues(form, fields = businessFields) {
  const data = new FormData(form);
  const profile = Object.fromEntries(fields.map(([key, , , type]) => {
    const value = data.get(key);
    if (key === 'portfolio' || key === 'serviceAreas') return [key, value.split('\n').map(item => item.trim()).filter(Boolean)];
    if (type === 'number') return [key, value === '' ? null : Number(value)];
    return [key, value];
  }));
  profile.categories = data.getAll('categories');
  return profile;
}

function categoryPicker(categories, selected = []) {
  const group = node('fieldset', undefined, 'application-categories');
  group.append(node('legend', 'Service categories'));
  for (const category of categories) {
    const input = node('input');
    input.type = 'checkbox';
    input.name = 'categories';
    input.value = category;
    input.checked = selected.includes(category);
    const wrapper = node('label');
    wrapper.append(input, node('span', category));
    group.append(wrapper);
  }
  return group;
}

function detailsList(application) {
  const list = node('dl', undefined, 'application-details');
  for (const [key, label] of [...businessFields, ['categories', 'Service categories']]) {
    const value = application.profile[key];
    if (value === null || value === undefined || value === '' || (Array.isArray(value) && !value.length)) continue;
    const term = node('dt', label);
    const definition = node('dd');
    if (key === 'categories') {
      const tags = value.map(category => node('span', category, 'category-tag'));
      definition.append(...tags);
    } else if (['website', 'instagram', 'logo', 'portfolio'].includes(key)) {
      (Array.isArray(value) ? value : [value]).forEach(url => {
        const link = node('a');
        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = url;
        if (url.startsWith('/media/vendor/')) {
          const image = node('img', undefined, 'staff-review-photo');
          image.src = url;
          image.alt = '';
          image.loading = 'lazy';
          link.prepend(image);
        }
        definition.append(link, node('br'));
      });
    } else {
      definition.textContent = Array.isArray(value) ? value.join(', ') : value;
    }
    list.append(term, definition);
  }
  return list;
}

function reviewNote(application) {
  const review = node('div', undefined, 'application-note');
  review.append(node('h3', 'Reviewer note'));
  const message = node('p');
  message.textContent = application.review_note;
  review.append(message);
  return review;
}

function photoPicker(target, label, multiple = false) {
  const input = node('input');
  input.type = 'file';
  input.accept = acceptedPhotoTypes;
  input.multiple = multiple;
  const field = node('div', undefined, 'vendor-upload');
  const preview = node('div', undefined, 'vendor-upload-preview');
  const message = node('p');
  message.setAttribute('role', 'status');
  message.hidden = true;
  const links = () => target.value.split('\n').map(url => url.trim()).filter(Boolean);
  const renderPreview = () => {
    preview.replaceChildren(...links().filter(url => /^\/media\/vendor\/[0-9a-f-]{36}$/.test(url)).map(url => {
      const image = node('img');
      image.src = url;
      image.alt = '';
      image.loading = 'lazy';
      return image;
    }));
  };
  renderPreview();
  target.addEventListener('input', renderPreview);
  input.addEventListener('change', async () => {
    const files = [...input.files];
    if (!files.length) return;
    const form = target.form;
    if (form.dataset.mediaPending) {
      input.value = '';
      return;
    }
    input.disabled = true;
    form.dataset.mediaPending = 'true';
    message.hidden = false;
    message.dataset.label = 'Uploading photos…';
    renderStaffLabels();
    try {
      if (multiple && links().length + files.length > 8) throw Error('PORTFOLIO_LIMIT');
      for (const file of files) {
        const blob = await preparePhoto(file, multiple ? 1280 : 640);
        const { url } = await photoRequest('/api/vendor/media', 'POST', blob);
        target.value = multiple ? [...links(), url].join('\n') : url;
        renderPreview();
      }
      message.dataset.label = 'Photos ready. Save the business profile to apply them.';
    } catch (error) {
      message.dataset.label = error.message === 'PORTFOLIO_LIMIT' ? 'Choose up to eight portfolio photos.' :
        photoMessages[error.message] ?? 'The server could not complete your request. Please try again.';
    } finally {
      input.value = '';
      input.disabled = false;
      delete form.dataset.mediaPending;
      renderStaffLabels();
    }
  });
  field.append(labeled(label, input), preview, message);
  return field;
}

function instagramAutofill(form) {
  const fieldset = node('fieldset', undefined, 'application-categories');
  const lookup = node('button', 'Find Instagram details', 'alt');
  lookup.type = 'button';
  const status = node('p');
  status.setAttribute('role', 'status');
  const preview = node('div', undefined, 'instagram-suggestions');
  const labels = {
    INVALID_INSTAGRAM_PROFILE: 'Enter an Instagram profile link.',
    INSTAGRAM_NOT_CONFIGURED: 'Instagram import needs to be connected by the site administrator.',
    INSTAGRAM_PROFILE_UNAVAILABLE: 'Instagram could not find an eligible public business or creator profile.',
    INSTAGRAM_UNAVAILABLE: 'Instagram import is temporarily unavailable.',
    INSTAGRAM_BUSY: 'Instagram is busy. Try again later.'
  };
  function report(label) {
    status.dataset.label = label;
    renderStaffLabels();
  }
  form.elements.instagram.addEventListener('input', () => preview.replaceChildren());
  lookup.addEventListener('click', async () => {
    if (form.dataset.mediaPending) return;
    lookup.disabled = true;
    preview.replaceChildren();
    const instagram = form.elements.instagram.value;
    report('Looking up Instagram…');
    try {
      const result = await staffRequest('instagram-import', 'POST', { instagram });
      if (form.elements.instagram.value !== instagram) { report('Find details again for the new link.'); return; }
      for (const value of [result.businessName, result.description, result.website].filter(Boolean)) {
        const line = node('p');
        line.textContent = value;
        preview.append(line);
      }
      const photos = node('div', undefined, 'instagram-photo-options');
      const options = [];
      for (const [url, label, key] of [
        [result.logo, 'Use Instagram profile photo', 'logo'],
        ...result.photos.map(url => [url, 'Add portfolio photo', 'portfolio'])
      ]) {
        if (!url) continue;
        const input = node('input');
        input.type = 'checkbox';
        const image = node('img');
        image.src = url;
        image.alt = '';
        image.referrerPolicy = 'no-referrer';
        const choice = labeled(label, input);
        choice.prepend(image);
        photos.append(choice);
        options.push({ input, url, key });
      }
      const apply = node('button', 'Use these details', 'alt');
      apply.type = 'button';
      apply.addEventListener('click', async () => {
        if (form.dataset.mediaPending) return;
        const selected = options.filter(({ input }) => input.checked);
        const portfolio = form.elements.portfolio;
        const links = portfolio.value.split('\n').map(value => value.trim()).filter(Boolean);
        if (links.length + selected.filter(item => item.key === 'portfolio').length > 8) {
          report('Choose up to eight portfolio photos.');
          return;
        }
        form.dataset.mediaPending = 'true';
        apply.disabled = lookup.disabled = true;
        try {
          for (const key of ['businessName', 'description', 'website']) {
            if (!form.elements[key].value.trim() && result[key]) form.elements[key].value = result[key];
          }
          form.elements.instagram.value = result.instagram;
          const imported = new Map();
          let missed = false;
          for (const { key, url } of selected) {
            try {
              if (!imported.has(url)) imported.set(url, (await staffRequest('instagram-photo', 'POST', { url })).url);
              const local = imported.get(url);
              if (key === 'logo') form.elements.logo.value = local;
              else links.push(local);
              form.elements[key].dispatchEvent(new Event('input'));
            } catch { missed = true; }
          }
          portfolio.value = [...new Set(links)].join('\n');
          portfolio.dispatchEvent(new Event('input'));
          preview.replaceChildren();
          report(missed ? 'Some photos could not be imported. You can upload them manually.' : 'Instagram details added. Review and save your listing.');
        } finally {
          delete form.dataset.mediaPending;
          lookup.disabled = false;
        }
      });
      preview.append(photos, apply);
      report('Review the details and choose any photos to import.');
    } catch (error) { report(labels[error.message] ?? labels.INSTAGRAM_UNAVAILABLE); }
    finally { lookup.disabled = false; }
  });
  fieldset.append(node('legend', 'Autofill from Instagram'),
    node('p', 'Enter your business or creator profile link in the Instagram field. Import fills blank details and copies only the photos you choose.', 'muted'), lookup, status, preview);
  return fieldset;
}

async function loadVendorApplication(notice) {
  const { application, categories } = await staffRequest('application');
  const section = node('section', undefined, 'staff-panel');
  const status = application?.archived_at ? 'archived' : application?.status ?? 'draft';
  const live = status === 'approved';
  document.querySelector('#vendor-navigation a[href="/vendor/calendar"]').hidden =
    !['approved', 'suspended', 'archived'].includes(status);
  section.append(node('h2', live ? 'Edit business profile' : 'Business application'), statusBadge(status));
  if (notice) section.append(node('p', notice, 'staff-success'));
  if (application?.review_note) section.append(reviewNote(application));
  if (!live && !['draft', 'needs_info', 'rejected'].includes(status)) {
    section.append(detailsList(application));
    writeWorkspace(section);
    return;
  }

  const form = node('form');
  const grid = node('div', undefined, 'application-grid');
  grid.append(...businessFields.filter(([key]) => key !== 'portfolio')
    .map(field => businessControl(field, application?.profile[field[0]])));
  const portfolio = node('fieldset', undefined, 'application-categories');
  portfolio.append(node('legend', 'Recent work'),
    node('p', 'Add up to eight HTTPS image links. Put your newest work first.', 'muted'),
    businessControl(businessFields.find(([key]) => key === 'portfolio'), application?.profile.portfolio));
  if (application?.profile.portfolio.length) {
    const links = node('ul');
    for (const [index, url] of application.profile.portfolio.entries()) {
      const item = node('li');
      const link = node('a', 'View portfolio item');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.setAttribute('aria-label', new URL(url, location.origin).hostname + ' ' + (index + 1));
      item.append(link);
      links.append(item);
    }
    portfolio.append(links);
  }
  const services = categoryPicker(categories, application?.profile.categories);
  const controls = node('div', undefined, 'actions');
  const save = node('button', live ? 'Save listing' : 'Save draft', live ? undefined : 'alt');
  const submit = node('button', 'Submit for review');
  controls.append(save);
  if (!live) controls.append(submit);
  grid.append(photoPicker(grid.querySelector('[name="logo"]'), 'Upload business logo'));
  portfolio.append(photoPicker(portfolio.querySelector('[name="portfolio"]'), 'Upload portfolio photos', true));
  form.append(grid);
  form.append(instagramAutofill(form), node('p', 'Set a fixed package price to accept bookings with payment arranged directly. Leave it blank to disable new bookings.', 'muted'),
    services, portfolio, controls);
  section.append(node('p', live ? 'Your listing is visible in the marketplace.' : 'You can save a draft and finish it later.', 'muted'), form);
  writeWorkspace(section);

  let version = application?.version ?? 0;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (form.dataset.mediaPending) return;
    feedbackKey = undefined;
    save.disabled = submit.disabled = true;
    try {
      const saved = await staffRequest(live ? 'listing' : 'application', 'PUT', { profile: profileValues(form), version });
      version = saved.version;
      if (event.submitter === submit) {
        await staffRequest('application/submit', 'POST', { version });
        await loadVendorApplication('Application submitted.');
      } else {
        await loadVendorApplication(live ? 'Listing updated' : 'Draft saved.');
      }
    } catch (error) {
      showStaffError(error.message);
    } finally {
      save.disabled = submit.disabled = false;
    }
  });
}

async function loadReviewQueue(status = 'submitted', after = 0, notice) {
  const data = await staffRequest('applications?' + new URLSearchParams({ status, after }));
  const section = node('section', undefined, 'staff-panel');
  section.append(node('h2', 'Vendor applications'));
  if (notice) section.append(node('p', notice, 'staff-success'));
  const filter = node('select');
  filter.append(...translatedOptions(Object.keys(statusLabels).filter(key => !['draft', 'archived'].includes(key)), statusLabels, status));
  filter.addEventListener('change', () => loadReviewQueue(filter.value).catch(error => showStaffError(error.message)));
  section.append(labeled('Application status', filter));
  const list = node('ul', undefined, 'application-list');
  for (const application of data.applications) {
    const item = node('li');
    const action = node('button', undefined, 'alt');
    action.type = 'button';
    action.textContent = application.business_name;
    action.addEventListener('click', () => openReview(application.account_id, status, after).catch(error => showStaffError(error.message)));
    item.append(action);
    list.append(item);
  }
  section.append(data.applications.length ? list : node('p', 'No applications in this status.', 'muted'));
  if (data.next) {
    const next = node('button', 'Next page', 'alt');
    next.addEventListener('click', () => loadReviewQueue(status, data.next).catch(error => showStaffError(error.message)));
    section.append(next);
  }
  if (after) {
    const first = node('button', 'First page', 'alt');
    first.addEventListener('click', () => loadReviewQueue(status).catch(error => showStaffError(error.message)));
    section.append(first);
  }
  writeWorkspace(section);
}

async function openReview(id, queue, after) {
  const { application, history } = await staffRequest(`applications/${id}`);
  const section = node('section', undefined, 'staff-panel');
  const back = node('button', 'Back to applications', 'alt');
  back.addEventListener('click', () => loadReviewQueue(queue, after).catch(error => showStaffError(error.message)));
  const title = node('h2');
  title.textContent = application.profile.businessName;
  const email = node('p');
  email.textContent = application.email;
  section.append(back, title, statusBadge(application.archived_at ? 'archived' : application.status), email, detailsList(application));
  const available = !application.archived_at && reviewActions[application.status];
  if (available) {
    const form = node('form');
    const action = node('select');
    action.append(...translatedOptions(Object.keys(available), available, Object.keys(available)[0]));
    const note = node('textarea');
    note.maxLength = 700;
    const setRequired = () => { note.required = ['needs_info', 'rejected', 'suspended'].includes(action.value); };
    action.addEventListener('change', setRequired);
    setRequired();
    const apply = node('button', 'Save review decision');
    form.append(labeled('Review action', action), labeled('Reason or note', note), apply);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      feedbackKey = undefined;
      apply.disabled = true;
      try {
        const updated = await staffRequest(`applications/${id}/review`, 'POST', {
          decision: action.value, note: note.value, version: application.version
        });
        await loadReviewQueue(updated.status, 0, 'Review decision saved.');
        await loadStaffOverview('admin');
      } catch (error) {
        showStaffError(error.message);
      } finally {
        apply.disabled = false;
      }
    });
    section.append(form);
  }
  appendHistory(section, history);
  writeWorkspace(section);
}

function appendHistory(section, history) {
  if (!history.length) return;
  const list = node('ol', undefined, 'application-history');
  for (const item of history) {
    const entry = node('li');
    entry.append(node('strong', auditLabels[item.action] ?? statusLabels[item.to_status]));
    const timestamp = node('time');
    timestamp.dateTime = item.created_at;
    entry.append(timestamp);
    if (item.note) {
      const note = node('p');
      note.textContent = item.note;
      entry.append(note);
    }
    list.append(entry);
  }
  section.append(node('h3', 'Application history'), list);
}

async function loadVendorDirectory({ status = 'active', search = '', after = 0 } = {}) {
  const data = await staffRequest('vendors?' + new URLSearchParams({ status, search, after }));
  const section = node('section', undefined, 'staff-panel');
  section.append(node('h2', 'Manage listings'));
  const form = node('form', undefined, 'application-grid');
  const name = node('input');
  name.type = 'search';
  name.maxLength = 120;
  name.value = search;
  const filter = node('select');
  const labels = { active: 'Current listings', approved: 'Approved', suspended: 'Suspended', archived: 'Archived' };
  filter.append(...translatedOptions(Object.keys(labels), labels, status));
  const apply = node('button', 'Find listings');
  const controls = node('div');
  controls.append(apply);
  form.append(labeled('Search by business name', name), labeled('Listing status', filter), controls);
  form.addEventListener('submit', event => {
    event.preventDefault();
    loadVendorDirectory({ status: filter.value, search: name.value }).catch(error => showStaffError(error.message));
  });
  section.append(form);

  const list = node('ul', undefined, 'application-list');
  for (const vendor of data.vendors) {
    const item = node('li');
    const button = node('button', undefined, 'alt');
    button.type = 'button';
    button.textContent = vendor.business_name;
    button.addEventListener('click', () =>
      openVendorListing(vendor.account_id, { status, search, after }).catch(error => showStaffError(error.message)));
    item.append(button, statusBadge(vendor.archived_at ? 'archived' : vendor.status));
    const city = node('span');
    city.textContent = vendor.city;
    item.append(city);
    list.append(item);
  }
  section.append(data.vendors.length ? list : node('p', 'No listings match these filters.', 'muted'));
  for (const [cursor, label] of [[data.next, 'Next page'], [after ? 0 : null, 'First page']]) {
    if (cursor === null) continue;
    const button = node('button', label, 'alt');
    button.addEventListener('click', () => loadVendorDirectory({ status, search, after: cursor }).catch(error => showStaffError(error.message)));
    section.append(button);
  }
  writeWorkspace(section);
}

async function openVendorListing(id, filters, notice) {
  const { listing, categories, history } = await staffRequest(`vendors/${id}`);
  const section = node('section', undefined, 'staff-panel');
  const back = node('button', 'Back to vendor directory', 'alt');
  back.addEventListener('click', () => loadVendorDirectory(filters).catch(error => showStaffError(error.message)));
  const name = node('h2');
  name.textContent = listing.profile.businessName;
  section.append(back, name, statusBadge(listing.archived_at ? 'archived' : listing.status));
  if (notice) section.append(node('p', notice, 'staff-success'));
  const calendar = node('details', undefined, 'staff-calendar-panel');
  const calendarBody = node('div');
  calendar.append(node('summary', 'Availability calendar'), calendarBody);
  calendar.addEventListener('toggle', () => {
    if (calendar.open && !calendarBody.hasChildNodes()) {
      renderCalendar(calendarBody, `vendors/${id}/calendar`).catch(error => showStaffError(error.message));
    }
  });
  section.append(calendar);
  if (listing.archived_at) {
    section.append(detailsList(listing));
  } else {
    const form = node('form');
    const grid = node('div', undefined, 'application-grid');
    grid.append(...listingFields.map(field => businessControl(field, listing.profile[field[0]])));
    const reason = node('textarea');
    reason.maxLength = 700;
    reason.required = true;
    form.append(grid, categoryPicker(categories, listing.profile.categories), labeled('Reason for edit', reason),
      node('button', 'Save listing'));
    form.addEventListener('submit', event => {
      event.preventDefault();
      updateListing(event.submitter, async () => {
        await staffRequest(`vendors/${id}`, 'PUT', {
          version: listing.version, profile: profileValues(form, listingFields), note: reason.value
        });
        await openVendorListing(id, filters, 'Listing updated');
      });
    });
    section.append(form);
  }

  const form = node('form', undefined, 'listing-visibility');
  const archived = Boolean(listing.archived_at);
  const action = archived ? 'restore' : 'archive';
  const message = archived ? 'Listing restored' : 'Listing archived';
  const label = archived ? 'Restore listing' : 'Archive listing';
  const note = node('textarea');
  note.required = true;
  note.maxLength = 700;
  form.append(node('h3', label), node('p', archived ?
    'Restoring returns the listing to its previous status.' : 'Archiving removes the listing from the marketplace. You can restore it later.'),
  labeled('Reason for visibility change', note), node('button', label, 'alt'));
  form.addEventListener('submit', event => {
    event.preventDefault();
    updateListing(event.submitter, async () => {
      await staffRequest(`vendors/${id}/visibility`, 'POST', { action, version: listing.version, note: note.value });
      await openVendorListing(id, filters, message);
        await loadStaffOverview('admin');
    });
  });
  section.append(form);
  appendHistory(section, history);
  writeWorkspace(section);
}

async function updateListing(button, task) {
  button.disabled = true;
  feedbackKey = undefined;
  try {
    await task();
  } catch (error) {
    showStaffError(error.message);
  } finally {
    button.disabled = false;
  }
}

async function renderCalendar(container, endpoint, month, canEdit = false, notice) {
  const data = await staffRequest(endpoint + (month ? '?' + new URLSearchParams({ month }) : ''));
  const picker = node('input');
  picker.type = 'month';
  picker.required = true;
  picker.pattern = '[0-9]{4}-[0-9]{2}';
  picker.value = data.month;
  const form = node('form', undefined, 'staff-calendar-controls');
  form.append(labeled('Calendar month', picker), node('button', 'Show month', 'alt'));
  form.addEventListener('submit', event => {
    event.preventDefault();
    updateListing(event.submitter, () => renderCalendar(container, endpoint, picker.value, canEdit));
  });

  const grid = node('ul', undefined, 'staff-calendar-grid');
  for (let index = 0; index < 7; index++) {
    const weekday = node('li', undefined, 'staff-calendar-weekday');
    weekday.dataset.weekday = index;
    grid.append(weekday);
  }
  const dates = new Map(data.days.map(day => [day.date, day]));
  const [year, number] = data.month.split('-').map(Number);
  const firstDay = new Date(Date.UTC(year, number - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(year, number, 0)).getUTCDate();
  for (let offset = 0; offset < firstDay; offset++) {
    const empty = node('li');
    empty.setAttribute('aria-hidden', 'true');
    grid.append(empty);
  }
  for (let number = 1; number <= days; number++) {
    const date = data.month + '-' + String(number).padStart(2, '0');
    const day = dates.get(date);
    const status = day?.state ?? 'open';
    const cell = node('li');
    cell.dataset.state = status;
    const editable = canEdit && date >= data.today && status !== 'booked';
    const control = node(editable ? 'button' : 'span');
    control.textContent = number;
    if (editable) {
      control.type = 'button';
      control.className = 'alt';
      control.setAttribute('aria-pressed', String(status === 'blocked'));
      control.setAttribute('aria-label', date);
      control.addEventListener('click', () => updateListing(control, async () => {
        await staffRequest(endpoint, 'PUT', { date, blocked: status === 'open' });
        await renderCalendar(container, endpoint, data.month, canEdit,
          status === 'open' ? 'Date blocked.' : 'Date reopened.');
      }));
    }
    cell.append(control, node('small', { blocked: 'Blocked', booked: 'Booked', open: 'Open' }[status]));
    grid.append(cell);
  }
  const bookings = node('ul', undefined, 'application-list');
  for (const day of data.days.filter(item => item.state === 'booked')) {
    const item = node('li');
    item.textContent = `${day.date} · ${day.event_time.slice(0, 5)} · MV-${day.booking_id}`;
    if (day.event_type) item.append(' · ', node('span', day.event_type));
    if (day.customer_name) {
      const details = node('details');
      details.append(node('summary', 'Booking details'));
      for (const value of [day.customer_name, day.contact_phone, day.address]) {
        const field = node('p');
        field.textContent = value;
        details.append(field);
      }
      item.append(details);
    }
    bookings.append(item);
  }
  container.replaceChildren(form);
  if (notice) {
    const status = node('p', notice, 'staff-success');
    status.setAttribute('role', 'status');
    container.append(status);
  }
  if (canEdit) container.append(node('p', 'Select a date to block or reopen it. Confirmed bookings stay reserved.', 'muted'));
  container.append(grid, node('h3', 'Confirmed bookings'),
    bookings.childElementCount ? bookings : node('p', 'No bookings this month.', 'muted'));
  renderStaffLabels();
}

async function loadVendorCalendar() {
  const { application } = await staffRequest('application');
  const section = node('section', undefined, 'staff-panel');
  if (application && ['approved', 'suspended'].includes(application.status)) {
    await renderCalendar(section, 'calendar', undefined, application.status === 'approved' && !application.archived_at);
  } else {
    section.append(node('p', 'Availability opens after your listing is approved.'));
  }
  writeWorkspace(section);
}

function openStaffWorkspace(role) {
  if (role === 'vendor') return isCalendar ? loadVendorCalendar() : loadVendorApplication();
  return isDirectory ? loadVendorDirectory() : loadReviewQueue();
}

async function loadStaffOverview(role) {
  const counts = await staffRequest('overview');
  const overview = document.querySelector('#staff-overview');
  const cards = node('div', undefined, 'staff-metrics');
  const values = role === 'vendor'
    ? [['monthBookings', 'Bookings this month'], ['monthValue', 'Booked value this month', true],
      ['weekBookings', 'Bookings this week'], ['weekValue', 'Booked value this week', true]]
    : [['live', 'Live listings'], ['review', 'Awaiting review'], ['suspended', 'Suspended'], ['archived', 'Archived'],
      ['monthFees', 'Platform fees collected this month', true], ['totalFees', 'Total platform fees collected', true]];
  for (const [key, label, money] of values) {
    const card = node('div');
    const metric = node('strong');
    metric.dataset.metric = counts[key];
    if (money) metric.dataset.money = 'true';
    card.append(node('span', label), metric);
    cards.append(card);
  }
  overview.replaceChildren(cards);
  overview.append(node('p', role === 'vendor'
    ? 'Booked value covers confirmed reservations. Customers pay vendors directly.'
    : 'Platform earnings reflect recorded fees from completed payments.', 'muted staff-metric-note'));
  if (role === 'admin') {
    const services = node('details', undefined, 'staff-panel service-metrics');
    services.open = !isDirectory;
    const grid = node('div', undefined, 'staff-services-grid');
    for (const item of counts.services) {
      const entry = node('div');
      const numbers = node('div', undefined, 'staff-service-figures');
      for (const [key, label] of [['total', 'Total vendors'], ['count', 'Live vendors']]) {
        const figure = node('span');
        const value = node('strong');
        value.dataset.metric = item[key];
        figure.append(node('small', label), value);
        numbers.append(figure);
      }
      entry.append(node('h3', item.category), numbers);
      grid.append(entry);
    }
    services.append(node('summary', 'Vendors by service'), grid);
    overview.append(services);
  }
  overview.hidden = false;
  renderStaffLabels();
}
