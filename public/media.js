const acceptedPhotoTypes = 'image/jpeg,image/png,image/webp,image/avif';
const photoMessages = {
  INVALID_IMAGE: 'Choose a valid photo in JPEG, PNG, WebP or AVIF format.',
  MEDIA_LIMIT: 'Your image library is full. Remove unused photos and try again later.',
  INVALID_REQUEST: 'The photo is too large. Choose a smaller image.',
  SIGN_IN_REQUIRED: 'Sign in again to continue.'
};

async function preparePhoto(file, dimension) {
  if (!file || file.size > 15 * 1024 * 1024 || !acceptedPhotoTypes.split(',').includes(file.type)) {
    throw Error('INVALID_IMAGE');
  }
  let image;
  try {
    image = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, dimension / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d', { alpha: false });
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [.85, .65, .45]) {
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (blob?.type === 'image/jpeg' && blob.size <= 512 * 1024) return blob;
    }
  } catch {
    throw Error('INVALID_IMAGE');
  } finally {
    image?.close();
  }
  throw Error('INVALID_IMAGE');
}

async function photoRequest(endpoint, method, blob) {
  const response = await fetch(endpoint, {
    method, ...(blob && { headers: { 'Content-Type': 'image/jpeg' }, body: blob })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(data.error || 'SERVER_ERROR');
  return data;
}

function mountProfilePhoto(container, { endpoint, name, hasPhoto, onChange }) {
  if (!container) return;
  const widget = document.createElement('div');
  widget.className = 'profile-photo-widget';
  const avatar = document.createElement('div');
  avatar.className = 'profile-avatar';
  avatar.setAttribute('aria-hidden', 'true');
  const controls = document.createElement('div');
  controls.className = 'actions';
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = acceptedPhotoTypes;
  input.hidden = true;
  const upload = document.createElement('button');
  const remove = document.createElement('button');
  for (const [button, label] of [[upload, 'Upload profile photo'], [remove, 'Remove photo']]) {
    button.type = 'button';
    button.className = 'alt';
    button.dataset.label = label;
    button.textContent = tr(label);
  }
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  status.hidden = true;
  function showPhoto(version = '') {
    avatar.textContent = name.trim().slice(0, 1).toLocaleUpperCase();
    if (hasPhoto) {
      const image = document.createElement('img');
      image.src = endpoint + version;
      image.alt = '';
      image.addEventListener('error', () => image.remove());
      avatar.append(image);
    }
    remove.hidden = !hasPhoto;
  }
  async function changePhoto(method, file) {
    upload.disabled = remove.disabled = true;
    status.hidden = true;
    try {
      const photo = file ? await preparePhoto(file, 384) : undefined;
      ({ hasPhoto } = await photoRequest(endpoint, method, photo));
      onChange?.(hasPhoto);
      showPhoto('?v=' + Date.now());
      status.dataset.label = hasPhoto ? 'Profile photo saved.' : 'Profile photo removed.';
    } catch (error) {
      status.dataset.label = photoMessages[error.message] ?? 'The server could not complete your request. Please try again.';
    } finally {
      status.textContent = tr(status.dataset.label);
      status.hidden = false;
      upload.disabled = remove.disabled = false;
      input.value = '';
      if (method === 'DELETE' && !hasPhoto) upload.focus();
    }
  }
  upload.addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    if (input.files[0]) changePhoto('PUT', input.files[0]);
  });
  remove.addEventListener('click', () => changePhoto('DELETE'));
  showPhoto();
  controls.append(upload, remove, input);
  widget.append(avatar, controls, status);
  container.replaceChildren(widget);
}
