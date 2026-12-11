const test = require('node:test');
const assert = require('node:assert/strict');
const { instagramUsername, instagramImage, discoverInstagram, instagramPhoto } = require('../server/instagram');

test('accepts Instagram profile links and trusted image hosts', () => {
  assert.equal(instagramUsername('https://www.instagram.com/Studio.Example/?igsh=example'), 'studio.example');
  for (const input of ['https://instagram.com/p/123', 'https://instagram.com.example.com/studio',
    'https://instagram.com:8443/studio', 'https://instagram.com/abc%29']) {
    assert.equal(instagramUsername(input), null);
  }
  assert.equal(instagramImage('https://cdn.example.com/image.jpg'), null);
});

test('imports available fields and ranks recent photo candidates using Meta data', async () => {
  const first = 'https://scontent.cdninstagram.com/photo.jpg';
  const second = 'https://edge.fbcdn.net/preview.jpg';
  const env = { META_IG_ACCOUNT_ID: '123', META_IG_ACCESS_TOKEN: 'test-token', META_GRAPH_VERSION: 'v25.0' };
  await assert.rejects(discoverInstagram('studio', {}), /INSTAGRAM_NOT_CONFIGURED/);
  const result = await discoverInstagram('studio', env, async (url, options) => {
    assert.equal(url.origin, 'https://graph.facebook.com');
    assert.match(url.searchParams.get('fields'), /business_discovery\.username\(studio\)/);
    assert.equal(options.headers.Authorization, 'Bearer test-token');
    assert.equal(options.redirect, 'error');
    return Response.json({ business_discovery: { name: 'Studio', biography: 'Portraits',
      website: 'javascript:void(0)', profile_picture_url: first,
      media: { data: [
        { media_type: 'IMAGE', media_url: first, like_count: 1 },
        { media_type: 'VIDEO', thumbnail_url: second, like_count: 4, comments_count: 3 },
        { media_type: 'IMAGE', media_url: 'https://example.com/image.jpg', like_count: 99 }
      ] }
    } });
  });
  assert.deepEqual(result, { instagram: 'https://www.instagram.com/studio/', businessName: 'Studio',
    description: 'Portraits', website: '', logo: first, photos: [second, first] });
  const oversized = await instagramPhoto(first, async () =>
    new Response(new Uint8Array(512 * 1024 + 1), { headers: { 'Content-Type': 'image/jpeg' } }));
  assert.equal(oversized, null);
});
