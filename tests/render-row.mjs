// Run with the preview URL as argv[2]. No live account or installed app required.
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';

const url = new URL(process.argv[2]);
assert.equal(url.hostname, '127.0.0.1');
const browser = await chromium.launch({executablePath:process.env.CODEX_USAGE_BROWSER});
try {
  const page = await browser.newPage();
  for (const weeklyOnly of [false, true]) {
    if (weeklyOnly) url.search = 'weekly-only';
    await page.goto(url.href);
    const row = page.locator('.cu-row');
    await row.waitFor();
    if (weeklyOnly) {
      assert.match(await row.innerText(), /Weekly.*85%.*Context.*33%.*~89/s);
      assert.equal(await row.locator(':scope > span').count(),3);
      assert.equal(await row.locator('.meter').last().evaluate(el => el.style.getPropertyValue('--left')), '33%');
    } else assert.match(await row.innerText(), /Weekly.*85%.*5-hour.*99%.*~89.*Context.*33%/s);
    const sizes = await row.evaluate(async row => {
      const seen = new Set();
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
      for (const font of [12,14,18,24]) {
        row.style.setProperty('--codex-chat-font-size',font+'px');
        for (let width=940; width>=160; width-=10) {
          row.style.width = width+'px';
          await frame();
          await frame();
          const [a,b] = [...row.querySelectorAll('.meter')].map(el => el.getBoundingClientRect().width);
          if (Math.abs(a-b)>1 || row.scrollWidth>width) {
            throw Error(JSON.stringify({font,width,a,b,fit:row.dataset.size,scroll:row.scrollWidth}));
          }
          seen.add(row.dataset.size);
        }
      }
      return [...seen].sort();
    });
    if (!weeklyOnly) assert.deepEqual(sizes,['0','1','2','3','4','5','6']);
    console.log(url.search, '316 widths and font combinations passed');
  }
} finally {
  await browser.close();
}
