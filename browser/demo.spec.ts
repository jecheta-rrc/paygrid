import { test, expect } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
test('sample, search, payment and reset', async ({ page }) => {
  const html = await readFile('demo/index.html');
  const server = createServer((_q, r) => {
    r.setHeader('Content-Type', 'text/html');
    r.end(html);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw Error('No address');
    await page.goto('http://127.0.0.1:' + address.port);
    await page.getByRole('button', { name: 'Load sample transactions' }).click();
    await expect(page.locator('#payments tr')).toHaveCount(5);
    await expect(page.locator('#ledger tr')).toHaveCount(8);
    await page.locator('#search').fill('declined');
    await expect(page.locator('#payments tr')).toHaveCount(1);
    await page.locator('#search').fill('');
    await page.getByRole('button', { name: 'Submit simulation' }).click();
    await expect(page.locator('#payments tr')).toHaveCount(6);
    await page.getByRole('button', { name: 'Reset simulation' }).click();
    await expect(page.locator('#payments tr')).toHaveCount(0);
  } finally {
    server.close();
  }
});
