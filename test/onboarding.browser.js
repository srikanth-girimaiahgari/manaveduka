const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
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

    await vendor.getByLabel('Business name').fill(business);
    await vendor.getByRole('button', { name: 'Save draft' }).click();
    await vendor.getByText('Draft saved.', { exact: true }).waitFor();
    await vendor.reload();
    await vendor.getByLabel('Business name').waitFor();
    assert.equal(await vendor.getByLabel('Business name').inputValue(), business);
    for (const [label, value] of [
      ['Owner name', 'Private Browser Owner'], ['Contact mobile', '6000000000'],
      ['Business address', 'Private Browser Address'], ['State', 'Telangana'],
      ['District', 'Nizamabad'], ['City', 'Armoor'], ['Service locations (one per line)', 'Armoor'],
      ['Years of experience', '2'], ['Starting price (₹)', '4500'], ['Business description', 'Event reels']
    ]) await vendor.getByLabel(label, { exact: true }).fill(value);
    await vendor.getByRole('checkbox', { name: 'Reels Makers' }).check();
    await vendor.getByRole('button', { name: 'Submit for review' }).click();
    await vendor.getByText('Application submitted.', { exact: true }).waitFor();

    await customer.goto(base);
    await customer.getByRole('button', { name: 'Reels Makers' }).click();
    await customer.getByRole('heading', { name: 'FrameRush Reels' }).waitFor();
    assert.equal(await customer.getByRole('heading', { name: business }).count(), 0);

    await admin.goto(base + '/admin/login');
    await signIn(admin, adminEmail, adminPassword, 'admin');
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
    await customer.getByText('Online booking will be available when this vendor adds packages.', { exact: true }).waitFor();
    assert.equal(await customer.getByText('Private Browser Owner', { exact: true }).count(), 0);
    assert.equal(await customer.getByText('Private Browser Address', { exact: true }).count(), 0);

    await admin.getByRole('link', { name: 'Vendor directory' }).click();
    await admin.waitForURL('**/admin/vendors');
    await admin.getByLabel('Search by business name').fill(business);
    await admin.getByRole('button', { name: 'Find listings' }).click();
    await admin.getByRole('button', { name: business }).click();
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
    for (const page of [vendor, admin]) assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log('PASS browser onboarding, review, directory edits, archive and restore');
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
