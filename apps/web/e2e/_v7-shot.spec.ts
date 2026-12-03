import { test } from '@playwright/test';

test('screenshot v7 sections', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');

  for (const id of ['why', 'foundation', 'method', 'cases']) {
    await page.locator(`#${id}`).screenshot({
      path: `C:/Users/LGS/AppData/Local/Temp/mcc-v7-${id}.png`,
    });
  }
});
