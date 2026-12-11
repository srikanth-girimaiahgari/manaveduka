const assert = require('node:assert/strict');
const { randomInt, randomUUID } = require('node:crypto');
const path = require('node:path');
const { chromium } = require('playwright');

const base = process.env.TEST_BASE_URL ?? 'http://localhost:3000';
const adminEmail = process.env.TEST_ONBOARDING_ADMIN_EMAIL;
const adminPassword = process.env.TEST_ONBOARDING_ADMIN_PASSWORD;

async function run() {
  assert.ok(adminEmail && adminPassword, 'Provision an isolated test administrator and set its fixture environment variables.');
  const browser = await chromium.launch({
    ...(process.env.CHROME_PATH && { executablePath: process.env.CHROME_PATH })
  });
  const key = randomUUID();
  const business = `Onboarding Browser ${key}`;
  const email = `vendor-${key}@example.invalid`;
  const password = randomUUID();
  const photo = path.join(__dirname, '../public/portfolio/fresh15.jpg');
  const vendor = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const admin = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const customer = await browser.newPage();
  const errors = [];
  for (const page of [vendor, admin, customer]) page.on('pageerror', error => errors.push(error.message));
  try {
    await vendor.goto(base);
    await vendor.getByRole('link', { name: 'Become a partner' }).click();
    await vendor.getByRole('link', { name: 'Create a vendor account' }).click();
    await vendor.getByLabel('Email address').fill(email);
    await vendor.getByLabel('Password', { exact: true }).fill(password);
    await vendor.getByLabel('Confirm password').fill(password);
    await vendor.getByRole('button', { name: 'Create a vendor account' }).click();
    await vendor.waitForURL('**/vendor/login');
    await signIn(vendor, email, password, 'vendor');
    await vendor.getByLabel('Appearance', { exact: true }).click();
    await vendor.getByRole('button', { name: 'Dark', exact: true }).click();
    await vendor.locator('#staff-photo input[type=file]').setInputFiles(photo);
    await vendor.getByText('Profile photo saved.', { exact: true }).waitFor();

    await vendor.getByLabel('Business name').fill(business);
    await vendor.route('**/api/vendor/instagram-import', route => route.fulfill({ json: {
      instagram: 'https://www.instagram.com/fixture.studio/', businessName: 'Suggested Studio',
      description: 'Imported biography', website: '', logo: null, photos: []
    } }));
    await vendor.getByLabel('Instagram profile link').fill('https://www.instagram.com/fixture.studio/');
    await vendor.getByRole('button', { name: 'Find Instagram details' }).click();
    await vendor.getByRole('button', { name: 'Use these details' }).click();
    assert.equal(await vendor.getByLabel('Business name').inputValue(), business);
    assert.equal(await vendor.getByLabel('Business description').inputValue(), 'Imported biography');
    await vendor.getByRole('button', { name: 'Save draft' }).click();
    await vendor.getByText('Draft saved.', { exact: true }).waitFor();
    await vendor.reload();
    assert.equal(await vendor.locator('html').getAttribute('data-theme'), 'dark');
    await vendor.locator('#staff-photo img').evaluate(img => img.decode());
    await vendor.getByLabel('Business name').waitFor();
    assert.equal(await vendor.getByLabel('Business name').inputValue(), business);
    for (const [label, value] of [
      ['Owner name', 'Private Browser Owner'], ['Contact mobile', '6000000000'],
      ['Business address', 'Private Browser Address'], ['State', 'Telangana'],
      ['District', 'Nizamabad'], ['City', 'Armoor'], ['Service locations (one per line)', 'Armoor'],
      ['Years of experience', '2'], ['Starting price (₹)', '4500'], ['Business description', 'Event reels']
    ]) await vendor.getByLabel(label, { exact: true }).fill(value);
    await vendor.getByRole('checkbox', { name: 'Reels Makers' }).check();
    await vendor.getByLabel('Upload business logo', { exact: true }).setInputFiles(photo);
    await vendor.getByText('Photos ready. Save the business profile to apply them.', { exact: true }).waitFor();
    await vendor.getByLabel('Upload portfolio photos', { exact: true }).setInputFiles(photo);
    await vendor.locator('.application-categories .vendor-upload-preview img').evaluate(img => img.decode());
    await vendor.getByRole('button', { name: 'Submit for review' }).click();
    await vendor.getByText('Application submitted.', { exact: true }).waitFor();

    await customer.goto(base);
    await customer.getByRole('button', { name: 'Reels Makers' }).click();
    await customer.getByRole('heading', { name: 'FrameRush Reels' }).waitFor();
    assert.equal(await customer.getByRole('heading', { name: business }).count(), 0);

    await admin.goto(base + '/admin/login');
    await signIn(admin, adminEmail, adminPassword, 'admin');
    await admin.getByLabel('Appearance', { exact: true }).click();
    await admin.getByRole('button', { name: 'Dark', exact: true }).click();
    await admin.locator('#staff-photo input[type=file]').setInputFiles(photo);
    await admin.getByText('Profile photo saved.', { exact: true }).waitFor();
    await admin.getByRole('button', { name: business }).click();
    await admin.getByText('Private Browser Owner', { exact: true }).waitFor();
    await admin.getByLabel('Review action').selectOption('approved');
    await admin.getByRole('button', { name: 'Save review decision' }).click();
    await admin.getByText('Review decision saved.', { exact: true }).waitFor();

    await vendor.reload();
    await vendor.getByText('Your listing is visible in the marketplace.', { exact: true }).waitFor();
    await customer.reload();
    await customer.getByRole('button', { name: 'Reels Makers' }).click();
    const listing = customer.locator('.vendor-card').filter({ has: customer.getByRole('heading', { name: business }) });
    await listing.getByRole('button', { name: 'View profile' }).click();
    await customer.getByRole('heading', { name: business, exact: true }).waitFor();
    await customer.locator('.listing-work img').first().evaluate(img => img.decode());
    await customer.getByText('Online booking will be available when this vendor adds packages.', { exact: true }).waitFor();
    assert.equal(await customer.getByText('Private Browser Owner', { exact: true }).count(), 0);
    assert.equal(await customer.getByText('Private Browser Address', { exact: true }).count(), 0);

    await vendor.getByLabel('Online package price (₹)').fill('6500');
    const photoLink = await vendor.getByLabel('Portfolio links (one per line)').inputValue();
    assert.match(photoLink, /^\/media\/vendor\//);
    await vendor.getByRole('button', { name: 'Save listing' }).click();
    await vendor.getByText('Listing updated', { exact: true }).waitFor();
    await vendor.getByRole('link', { name: 'Availability calendar' }).click();
    const dateInput = vendor.locator('.staff-calendar-grid button').first();
    const date = await dateInput.getAttribute('aria-label');
    await dateInput.click();
    await vendor.getByRole('status').getByText('Date blocked.', { exact: true }).waitFor();
    assert.equal(await vendor.getByRole('button', { name: date, exact: true }).getAttribute('aria-pressed'), 'true');
    await customer.reload();
    await customer.getByRole('button', { name: 'Reels Makers' }).click();
    await listing.getByRole('button', { name: 'View profile' }).click();
    assert.equal(await customer.locator('.listing-work img').getAttribute('src'), photoLink);
    await customer.getByRole('button', { name: 'View packages' }).click();
    await customer.getByRole('button', { name: 'Select package' }).click();
    await customer.getByLabel('Event date').fill(date);
    await customer.getByRole('button', { name: 'Check date' }).click();
    await customer.getByText('This vendor is unavailable on that date. Choose another date.', { exact: true }).waitFor();

    await admin.getByRole('link', { name: 'Vendor directory' }).click();
    await admin.waitForURL('**/admin/vendors');
    await admin.getByLabel('Search by business name').fill(business);
    await admin.getByRole('button', { name: 'Find listings' }).click();
    await admin.getByRole('button', { name: business }).click();
    await admin.locator('.staff-calendar-panel summary').click();
    await admin.locator('.staff-calendar-grid [data-state="blocked"]').waitFor();
    assert.equal(await admin.locator('.staff-calendar-grid button').count(), 0);
    await admin.getByLabel('Starting price (₹)').fill('5500');
    await admin.getByLabel('Reason for edit').fill('Updated starting price.');
    await admin.getByRole('button', { name: 'Save listing' }).click();
    await admin.locator('.staff-success').getByText('Listing updated', { exact: true }).waitFor();
    await admin.getByLabel('Reason for visibility change').fill('Business requested removal.');
    await admin.getByRole('button', { name: 'Archive listing' }).click();
    await admin.locator('.staff-success').getByText('Listing archived', { exact: true }).waitFor();
    await customer.reload();
    await customer.getByRole('button', { name: 'Reels Makers' }).click();
    await customer.getByRole('heading', { name: 'FrameRush Reels' }).waitFor();
    assert.equal(await customer.getByRole('heading', { name: business }).count(), 0);
    await admin.getByLabel('Reason for visibility change').fill('Business resumed service.');
    await admin.getByRole('button', { name: 'Restore listing' }).click();
    await admin.locator('.staff-success').getByText('Listing restored', { exact: true }).waitFor();
    await customer.reload();
    await customer.getByRole('button', { name: 'Reels Makers' }).click();
    const restored = customer.locator('.vendor-card').filter({ has: customer.getByRole('heading', { name: business }) });
    await restored.getByText(/5,500/).waitFor();

    await vendor.reload();
    await vendor.getByRole('button', { name: date, exact: true }).click();
    await vendor.getByRole('status').getByText('Date reopened.', { exact: true }).waitFor();
    const phone = '600' + randomInt(1000000, 10000000);
    const login = await customer.request.post(base + '/api/login', {
      data: { phone, name: 'Booking Browser Fixture', otp: '5387' }
    });
    assert.ok(login.ok());
    await customer.reload();
    await customer.getByRole('button', { name: 'Reels Makers' }).click();
    await restored.getByRole('button', { name: 'View profile' }).click();
    await customer.getByRole('button', { name: 'View packages' }).click();
    await customer.getByRole('button', { name: 'Select package' }).click();
    await customer.getByLabel('Event date').fill(date);
    await customer.getByRole('button', { name: 'Check date' }).click();
    await customer.getByLabel('Event type').selectOption('Birthday');
    await customer.getByLabel('Venue / full event address').fill('Browser fixture venue');
    await customer.getByRole('button', { name: 'Review booking' }).click();
    await customer.getByRole('button', { name: 'Confirm booking', exact: true }).click();
    await customer.getByRole('heading', { name: 'Booking confirmed!' }).waitFor();
    await vendor.reload();
    await vendor.getByText('Booking details', { exact: true }).click();
    await vendor.getByText('Browser fixture venue', { exact: true }).waitFor();
    await vendor.locator('.staff-metrics > div').filter({ hasText: 'Booked value this week' }).getByText(/6,500/).waitFor();
    await admin.getByRole('link', { name: 'Vendor applications' }).click();
    await admin.locator('.staff-services-grid').getByText('Reels Makers', { exact: true }).waitFor();
    await admin.locator('.staff-metrics > div').filter({ hasText: 'Total platform fees collected' }).getByText(/₹0/).waitFor();
    for (const page of [vendor, admin]) assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log('PASS browser onboarding, vendor editing, calendar, customer booking and admin moderation');
  } finally {
    await browser.close();
  }
}

async function signIn(page, email, password, role) {
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(`**/${role}/dashboard`);
}

run().catch(error => { console.error(error); process.exitCode = 1; });
