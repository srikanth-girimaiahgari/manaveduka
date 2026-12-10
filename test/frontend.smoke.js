const assert = require('node:assert/strict');
const { randomInt } = require('node:crypto');
const path = require('node:path');
const { chromium } = require('playwright');

const base = process.env.TEST_BASE_URL ?? 'http://localhost:3000';

async function main() {
  const browser = await chromium.launch({
    ...(process.env.CHROME_PATH && { executablePath: process.env.CHROME_PATH })
  });
  try {
    for (const [width, height] of [[1920,1080], [1440,900], [1366,768], [1024,768], [768,1024], [430,932], [390,844], [360,800]]) {
      const mobile = width < 700;
      const page = await browser.newPage({ viewport: { width, height } });
      const errors = [];
      await page.emulateMedia({ colorScheme: 'dark' });
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(base);
      await page.locator('.hero-photo').evaluate(img => img.decode());
      await page.getByRole('heading', { name: 'Find local event pros' }).waitFor();
      assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
      if (width === 1920 || width === 390) {
        const appearance = page.getByLabel('Appearance', { exact: true });
        await appearance.click();
        await page.getByRole('button', { name: 'Light', exact: true }).click();
        await page.reload();
        await page.getByRole('heading', { name: 'Find local event pros' }).waitFor();
        assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
        await appearance.click();
        await page.getByRole('button', { name: 'Dark', exact: true }).click();
        await page.emulateMedia({ colorScheme: 'light' });
        assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
        await appearance.click();
        await page.getByRole('button', { name: 'System', exact: true }).click();
        assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
        await page.emulateMedia({ colorScheme: 'dark' });
        await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
      }
      assert.equal(await page.locator('.service').count(), 7);
      assert.deepEqual((await page.locator('.service').allTextContents()).map(text => text.trim()).slice(1, 3),
        ['Photographers', 'Reels Makers']);
      assert.equal(await page.locator('.brand').count(), 1);
      assert.equal(await page.title(), 'Mana Veduka');
      const englishLogo = await page.locator('.brand img').evaluate(async img => {
        await img.decode();
        return new URL(img.currentSrc).pathname;
      });
      assert.equal(englishLogo, '/assets/branding/logo-primary.svg');
      assert.equal(await page.getByRole('button', { name: 'Mana Veduka' }).count(), 1);
      if (width >= 1366) {
        assert.ok(await page.locator('.service-grid').evaluate(el => el.getBoundingClientRect().bottom <= innerHeight));
      }
      assert.equal(await page.locator('nav').evaluate(el => getComputedStyle(el).position), mobile ? 'fixed' : 'static');
      if (mobile) {
        assert.ok(await page.locator('nav').evaluate(el => Math.abs(el.getBoundingClientRect().bottom - innerHeight) <= 1));
      }
      await noOverflow(page);
      await page.getByRole('button', { name: 'Your location' }).click();
      await page.getByRole('heading', { name: 'Popular locations' }).waitFor();
      assert.equal(await page.getByRole('button', { name: 'Armoor', exact: true }).getAttribute('aria-pressed'), 'true');
      await noOverflow(page);
      await page.getByLabel('Other town or village').fill('Sample Town');
      await page.getByRole('button', { name: 'Continue', exact: true }).click();
      await page.getByRole('button', { name: 'Your location' }).getByText('Sample Town', { exact: false }).waitFor();
      await page.getByRole('button', { name: 'All services' }).click();
      assert.equal(await page.locator('.category').count(), 7);
      assert.deepEqual(await page.locator('.category-name').allTextContents().then(names => names.slice(1, 3)),
        ['Photographers', 'Reels Makers']);
      assert.equal(await page.locator('.category img').count(), 0);
      assert.ok(await page.locator('.category-grid').evaluate((grid, mobile) => {
        const visibleBottom = mobile ? document.querySelector('nav').getBoundingClientRect().top : innerHeight;
        return grid.getBoundingClientRect().bottom <= visibleBottom;
      }, mobile));
      await noOverflow(page);
      await page.getByRole('button', { name: 'Makeup Artists' }).click();
      await page.getByRole('button', { name: 'View profile' }).first().click();
      const instagram = page.getByRole('link', { name: 'View Instagram' });
      assert.equal(await instagram.textContent().then(text => text.trim()), '');
      assert.equal(await instagram.locator('svg').count(), 1);
      await page.getByRole('button', { name: 'Portfolio' }).click();
      await page.locator('.gallery img').first().evaluate(img => img.decode());
      await noOverflow(page);
      assert.deepEqual(errors, []);
      console.log(`PASS ${width}x${height}`);
      await page.close();
    }

    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(base + '/vendor/dashboard');
    await page.waitForURL('**/vendor/login');
    await page.getByRole('heading', { name: 'Vendor sign in' }).waitFor();
    await page.getByLabel('Email address').fill('unknown-browser@example.invalid');
    await page.getByLabel('Password', { exact: true }).fill('A fictional browser password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByRole('alert').getByText('The email or password is incorrect.').waitFor();
    await page.getByRole('link', { name: 'Create a vendor account' }).click();
    const vendorEmail = `vendor-${randomInt(100000000, 1000000000)}@example.invalid`;
    const vendorPassword = 'A fictional registration password';
    await page.getByLabel('Email address').fill(vendorEmail);
    await page.getByLabel('Password', { exact: true }).fill(vendorPassword);
    await page.getByLabel('Confirm password').fill(vendorPassword);
    await page.getByRole('button', { name: 'Create a vendor account' }).click();
    await page.waitForURL('**/vendor/login');
    await page.getByRole('status').getByText('Vendor account created. Sign in to continue.').waitFor();
    await page.getByLabel('Email address').fill(vendorEmail);
    await page.getByLabel('Password', { exact: true }).fill(vendorPassword);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL('**/vendor/dashboard');
    await page.getByText(vendorEmail, { exact: true }).waitFor();
    await page.goto(base + '/admin/dashboard');
    await page.waitForURL('**/admin/login');
    await page.getByRole('heading', { name: 'Admin sign in' }).waitFor();
    assert.equal(await page.getByRole('link', { name: 'Create a vendor account' }).count(), 0);
    await page.getByLabel('Preferred language').selectOption('Telugu');
    await page.getByRole('heading', { name: 'నిర్వాహక ప్రవేశం' }).waitFor();
    await noOverflow(page);
    await page.getByLabel('ఇష్టమైన భాష').selectOption('English');
    const phone = '600' + randomInt(1000000, 10000000);
    await page.goto(base);
    await page.getByRole('button', { name: 'Profile', exact: true }).click();
    await page.getByRole('button', { name: 'Create your account' }).click();
    await page.getByLabel('Full name').fill('Frontend Fixture');
    await page.getByLabel('Mobile number').fill(phone);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByLabel('OTP code').fill('1234');
    await page.getByRole('button', { name: 'Verify & continue' }).click();
    await page.getByText('The verification code is incorrect.').waitFor();
    await page.getByLabel('OTP code').fill('5387');
    await page.getByRole('button', { name: 'Verify & continue' }).click();
    await page.getByLabel('Full name').fill('Updated Browser Fixture');
    await page.getByRole('button', { name: 'Save profile' }).click();
    await page.getByText('Profile updated', { exact: true }).waitFor();
    await page.locator('#customer-photo input[type=file]').setInputFiles(path.join(__dirname, '../public/portfolio/fresh15.jpg'));
    await page.getByText('Profile photo saved.', { exact: true }).waitFor();
    await page.reload();
    await page.getByRole('button', { name: 'Profile', exact: true }).click();
    await page.locator('#customer-photo img').evaluate(img => img.decode());
    await page.getByRole('button', { name: 'Remove photo', exact: true }).click();
    await page.getByText('Profile photo removed.', { exact: true }).waitFor();
    const languageTrigger = page.locator('[data-language-menu="header"] summary');
    await languageTrigger.focus();
    await languageTrigger.press('Enter');
    await languageTrigger.press('Escape');
    assert.equal(await page.locator('[data-language-menu="header"]').evaluate(el => el.open), false);
    const profileMenu = page.locator('[data-language-menu="profile"]');
    const profileTrigger = profileMenu.locator('summary');
    await profileTrigger.press('ArrowDown');
    assert.equal(await profileMenu.locator('[data-language="English"]').evaluate(el => el === document.activeElement), true);
    await profileMenu.locator('[data-language="English"]').press('ArrowDown');
    await Promise.all([
      page.waitForResponse(response => response.url().endsWith('/api/me') && response.request().method() === 'PUT' && response.ok()),
      profileMenu.locator('[data-language="Telugu"]').press('Enter')
    ]);
    assert.equal(await profileTrigger.evaluate(el => el === document.activeElement), true);
    await languageTrigger.getByText('తెలుగు', { exact: true }).waitFor();
    await page.reload();
    await page.getByRole('heading', { name: 'మీ దగ్గర వేడుక నిపుణులు' }).waitFor();
    const teluguLogo = await page.locator('.brand img').evaluate(async img => {
      await img.decode();
      return new URL(img.currentSrc).pathname;
    });
    assert.equal(teluguLogo, '/assets/branding/logo-telugu.png');
    assert.equal(await page.title(), 'మన వేడుక');
    assert.equal(await page.locator('html').getAttribute('lang'), 'te');
    assert.equal(await page.getByRole('button', { name: 'Makeup Artists', exact: true }).count(), 0);
    await languageTrigger.click();
    await page.locator('header [data-language="English"]').click();

    await page.getByRole('button', { name: 'Reels Makers' }).click();
    await page.getByRole('button', { name: 'View profile' }).first().click();
    await page.getByRole('button', { name: /Save vendor/ }).click();
    await page.getByText('Saved to wishlist', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Wishlist', exact: true }).click();
    await page.getByRole('heading', { name: 'FrameRush Reels' }).waitFor();
    await page.getByRole('button', { name: 'View profile' }).click();
    await page.getByRole('button', { name: 'View packages' }).click();
    await page.getByRole('button', { name: 'Select package' }).first().click();
    await page.getByLabel('Event date').fill(randomInt(2100, 9900) + '-05-19');
    await page.getByRole('button', { name: 'Check date' }).click();
    await page.getByLabel('Event type').selectOption('Corporate Event');
    await page.getByLabel('Venue / full event address').fill('Synthetic browser venue');
    await page.getByRole('button', { name: 'Review booking' }).click();
    await page.getByText('Corporate Event', { exact: false }).waitFor();
    await page.getByRole('button', { name: 'Proceed to payment' }).click();
    await page.getByRole('button', { name: /UPI/ }).click();
    await page.getByRole('button', { name: /Simulate payment/ }).click();
    await page.getByRole('button', { name: 'View confirmation' }).click();
    await page.getByRole('heading', { name: 'Booking confirmed!' }).waitFor();
    await page.reload();
    await page.getByRole('button', { name: 'Bookings', exact: true }).click();
    await page.getByRole('heading', { name: 'FrameRush Reels' }).waitFor();
    await page.getByText('Corporate Event', { exact: true }).waitFor();
    console.log('PASS browser registration, OTP, profile, language, wishlist and booking');
  } finally {
    await browser.close();
  }
}

async function noOverflow(page) {
  const overflow = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth <= innerWidth) return '';
    const elements = [...document.querySelectorAll('#app *')].filter(element => {
      const { left, right } = element.getBoundingClientRect();
      return left < -1 || right > width + 1;
    }).slice(0, 6).map(element => element.tagName + '.' + String(element.className));
    return `${document.querySelector('#app').className} at ${innerWidth}px (scroll width ${document.documentElement.scrollWidth}): ${elements.join(', ')}`;
  });
  assert.ok(!overflow, 'Horizontal overflow: ' + overflow);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
