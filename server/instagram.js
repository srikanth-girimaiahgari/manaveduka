function instagramUsername(value) {
  if (typeof value !== 'string' || value.length > 500) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || url.username || url.password || url.port ||
        !['instagram.com', 'www.instagram.com'].includes(url.hostname)) return null;
    const username = /^\/([a-z0-9_.]{1,30})\/?$/i.exec(url.pathname)?.[1]?.toLowerCase();
    return username && !['p', 'reel', 'reels', 'stories', 'explore', 'accounts', 'direct'].includes(username) ? username : null;
  } catch { return null; }
}

function instagramImage(value) {
  if (typeof value !== 'string' || value.length > 2000) return null;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password && !url.port &&
        (url.hostname.endsWith('.cdninstagram.com') || url.hostname.endsWith('.fbcdn.net'))) return url.href;
  } catch { }
  return null;
}

async function discoverInstagram(username, env = process.env, request = fetch) {
  const { META_IG_ACCOUNT_ID: id, META_IG_ACCESS_TOKEN: token, META_GRAPH_VERSION: version } = env;
  if (!token || !/^\d+$/.test(id ?? '') || !/^v\d+\.\d+$/.test(version ?? '')) {
    throw Error('INSTAGRAM_NOT_CONFIGURED');
  }
  const endpoint = new URL(`https://graph.facebook.com/${version}/${id}`);
  endpoint.searchParams.set('fields', `business_discovery.username(${username}){name,biography,website,profile_picture_url,media.limit(20){media_type,media_url,thumbnail_url,like_count,comments_count}}`);
  const response = await request(endpoint, {
    headers: { Authorization: `Bearer ${token}` }, redirect: 'error', signal: AbortSignal.timeout(8000)
  });
  const data = await response.json();
  if (response.status === 429 || [4, 17, 32, 613].includes(data.error?.code)) throw Error('INSTAGRAM_BUSY');
  if (response.status >= 500 || [10, 190, 200].includes(data.error?.code)) throw Error('INSTAGRAM_UNAVAILABLE');
  const profile = data.business_discovery;
  if (!response.ok || !profile) throw Error('INSTAGRAM_PROFILE_UNAVAILABLE');
  const popularity = post => (Number(post.like_count) || 0) + (Number(post.comments_count) || 0);
  const photos = (profile.media?.data ?? []).slice()
    .sort((a, b) => popularity(b) - popularity(a))
    .map(post => instagramImage(post.media_type === 'VIDEO' ? post.thumbnail_url : post.media_url))
    .filter(Boolean);
  let website = '';
  if (typeof profile.website === 'string' && profile.website.length <= 500) {
    try {
      const url = new URL(profile.website);
      if (url.protocol === 'https:' && !url.username && !url.password) website = url.href;
    } catch { }
  }
  return {
    instagram: `https://www.instagram.com/${username}/`,
    businessName: typeof profile.name === 'string' ? profile.name.trim().slice(0, 120) : '',
    description: typeof profile.biography === 'string' ? profile.biography.trim().slice(0, 1600) : '',
    website, logo: instagramImage(profile.profile_picture_url), photos: [...new Set(photos)].slice(0, 8)
  };
}

async function instagramPhoto(url, request = fetch) {
  const response = await request(url, { redirect: 'error', signal: AbortSignal.timeout(8000) });
  if (!response.ok || !response.body || response.headers.get('content-type')?.split(';')[0] !== 'image/jpeg') return null;
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks, total);
      total += value.length;
      if (total > 512 * 1024) return null;
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
}

module.exports = { instagramUsername, instagramImage, discoverInstagram, instagramPhoto };
