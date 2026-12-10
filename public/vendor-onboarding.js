const workspace = document.querySelector('#staff-workspace');
const businessFields = [
  ['ownerName', 'Owner name', 100], ['businessName', 'Business name', 120],
  ['phone', 'Contact mobile', 10, 'tel'], ['address', 'Business address', 350],
  ['state', 'State', 100], ['district', 'District', 100], ['city', 'City', 100],
  ['serviceAreas', 'Service locations (one per line)', 1212, 'textarea'],
  ['experience', 'Years of experience', 100, 'number'],
  ['startingPrice', 'Starting price (₹)', 100000000, 'number'],
  ['description', 'Business description', 1600, 'textarea'],
  ['instagram', 'Instagram profile link', 500, 'url'],
  ['website', 'Website link', 500, 'url'], ['logo', 'Business logo link', 500, 'url'],
  ['portfolio', 'Portfolio links (one per line)', 4008, 'textarea']
];
const statusLabels = {
  draft: 'Draft', submitted: 'Submitted', under_review: 'Under review', needs_info: 'Additional information required',
  approved: 'Approved', rejected: 'Rejected', suspended: 'Suspended', archived: 'Archived'
};
const listingFields = businessFields.filter(([key]) => !['ownerName', 'phone', 'address', 'state', 'district'].includes(key));
const auditLabels = { listing_edited: 'Listing updated', listing_archived: 'Listing archived', listing_restored: 'Listing restored' };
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

async function loadVendorApplication(notice) {
  const { application, categories } = await staffRequest('application');
  const section = node('section', undefined, 'staff-panel');
  const status = application?.archived_at ? 'archived' : application?.status ?? 'draft';
  section.append(node('h2', 'Business application'), statusBadge(status));
  if (notice) section.append(node('p', notice, 'staff-success'));
  if (application?.review_note) section.append(reviewNote(application));
  if (!['draft', 'needs_info', 'rejected'].includes(status)) {
    section.append(detailsList(application));
    if (status === 'approved') section.append(node('p', 'Your listing is visible in the marketplace.'));
    writeWorkspace(section);
    return;
  }

  const form = node('form');
  const grid = node('div', undefined, 'application-grid');
  grid.append(...businessFields.map(field => businessControl(field, application?.profile[field[0]])));
  const services = categoryPicker(categories, application?.profile.categories);
  const controls = node('div', undefined, 'actions');
  const save = node('button', 'Save draft', 'alt');
  const submit = node('button', 'Submit for review');
  controls.append(save, submit);
  form.append(grid, services, controls);
  section.append(node('p', 'You can save a draft and finish it later.', 'muted'), form);
  writeWorkspace(section);

  let version = application?.version ?? 0;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    feedbackKey = undefined;
    save.disabled = submit.disabled = true;
    try {
      const saved = await staffRequest('application', 'PUT', { profile: profileValues(form), version });
      version = saved.version;
      if (event.submitter === submit) {
        await staffRequest('application/submit', 'POST', { version });
        await loadVendorApplication('Application submitted.');
      } else {
        await loadVendorApplication('Draft saved.');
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

function openStaffWorkspace(role) {
  if (role === 'vendor') return loadVendorApplication();
  return isDirectory ? loadVendorDirectory() : loadReviewQueue();
}
