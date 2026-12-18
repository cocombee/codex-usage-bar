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
    // Exercise native overhang, a non-default inset, and the already-inset rail.
    await row.evaluate(async row => {
      const scope = row.parentElement.parentElement;
      const surface = scope.querySelector('[data-composer-surface-variant]');
      const rail = document.createElement('div');
      rail.dataset.composerRail = '';
      rail.dataset.composerRailPlacement = 'above';
      rail.style.cssText = 'height:20px;margin:0 18px 0 16px';
      async function check(target, inset) {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const rect = target.getBoundingClientRect(), bounds = row.getBoundingClientRect();
        if (Math.abs(bounds.left-rect.left-inset) > .2 || Math.abs(rect.right-bounds.right-inset) > .2)
          throw Error('Composer inset mismatch');
      }
      scope.style.setProperty('--home-composer-inline-inset','11px');
      surface.style.marginInline = '-24px';
      await check(surface,11);
      scope.append(rail);
      await check(rail,0);
      for (const theme of ['light','dark']) {
        document.documentElement.dataset.theme = theme;
        await check(rail,0);
        const expected = theme === 'light' ? 'rgb(255, 255, 255)' : 'rgb(56, 56, 56)';
        if (getComputedStyle(surface).backgroundColor !== expected ||
            [...row.querySelectorAll(':scope > span')].some(pill => getComputedStyle(pill).backgroundColor !== expected))
          throw Error('Composer fill mismatch in ' + theme);
      }
      surface.style.setProperty('--composer-layout-surface-fill','color-mix(in srgb, var(--input) 95%, transparent)');
      surface.style.setProperty('--composer-layout-surface-backdrop-filter','blur(12px)');
      await check(rail,0);
      const pill = getComputedStyle(row.querySelector('.quota'));
      if (pill.backgroundColor !== getComputedStyle(surface).backgroundColor || pill.backdropFilter !== 'blur(12px)')
        throw Error('Translucent composer mismatch');
      surface.style.removeProperty('--composer-layout-surface-fill');
      surface.style.removeProperty('--composer-layout-surface-backdrop-filter');
      rail.remove();
      surface.style.removeProperty('margin-inline');
      scope.style.removeProperty('--home-composer-inline-inset');
      await check(surface,13);
    });
    // The timer is conditional. Its native wrapper may change while mounted.
    for (const status of ['Working','Sleeping',null]) {
      await page.evaluate(value => window.setTimer(value), status);
      await row.evaluate(async (row,status) => {
        const scope = row.parentElement.parentElement;
        const rail = document.createElement('div');
        rail.dataset.composerRail = '';
        rail.dataset.composerRailPlacement = 'above';
        rail.style.cssText = 'height:40px;margin-inline:13px';
        row.parentElement.after(rail);
        const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
        for (const width of [800,690,590,460,350,282,260,216,212,211,180,160,800]) {
          scope.style.width = (width+26)+'px';
          scope.style.maxWidth = 'none';
          await frame(); await frame();
          const timer = row.querySelector('[role=timer]');
          if (!!timer !== !!status || (timer && !timer.title.includes(status)))
            throw Error('Unexpected persistent status');
          const bounds = row.getBoundingClientRect();
          if (Math.abs(rail.getBoundingClientRect().top-bounds.bottom-8)>.1 ||
              Math.abs(bounds.width-width)>.1 || row.scrollWidth>row.clientWidth)
            throw Error(JSON.stringify({width,status,bounds,scroll:row.scrollWidth}));
          const pills = row.hasAttribute('data-grouped') ? [row] :
            [...row.children].filter(el=>el.offsetWidth);
          for (const [i,pill] of pills.entries()) {
            const style = getComputedStyle(pill);
            if (style.padding !== '6px 12px' || (i && Math.abs(pill.getBoundingClientRect().left -
                pills[i-1].getBoundingClientRect().right - 8)>.1))
              throw Error('Pill spacing changed at '+width);
          }
          if (timer && width===216 && pills.length!==3) throw Error('Expected three pills');
          if (timer && width===160 && pills.length!==1) throw Error('Expected shared pill');
        }
        rail.remove();
        scope.style.width = scope.style.maxWidth = '';
      }, status);
    }
    const sizes = await row.evaluate(async (row, weeklyOnly) => {
      const seen = new Set();
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
      for (const font of [12,14,18,24]) {
        row.style.setProperty('--codex-chat-font-size',font+'px');
        for (let width=940; width>=160; width-=10) {
          const scope = row.parentElement.parentElement;
          scope.style.maxWidth = 'none';
          scope.style.width = (width + 26)+'px';
          await frame();
          await frame();
          const size = Number(row.dataset.size);
          if (!weeklyOnly && font === 14 && width === 360 && size !== 4)
            throw Error('The three-pill example must retain both tracks');
          const visible = selector => !!row.querySelector(selector)?.offsetWidth;
          const units = ['token/s','tok/s','tok/s','t/s'];
          const speed = row.querySelector('.speed');
          if (width < [642,543,459,410,0,0,0][size] ||
              visible('.quota .full') !== (size === 0) ||
              visible('.quota .short') !== (size > 0 && size < 6) ||
              visible('.long') !== (size < 2) || visible('.brief') !== (size === 2) ||
              visible('.speed') !== (size < 4) ||
              (size < 4 && !speed.innerText.endsWith(units[size])) ||
              visible('.context') !== (!weeklyOnly && size < 5) ||
              row.querySelectorAll('.quota .figure').length !== 2 ||
              [...row.querySelectorAll('.quota .figure')].some(el => !el.offsetWidth))
            throw Error(JSON.stringify({font,width,size,weeklyOnly,text:row.innerText}));
          const pills = [...row.querySelectorAll(':scope > span')].filter(el => el.offsetWidth);
          const surface = scope.querySelector('[data-composer-surface-variant]').getBoundingClientRect();
          const left = pills[0].getBoundingClientRect().left - surface.left;
          const right = surface.right - pills.at(-1).getBoundingClientRect().right;
          if (Math.abs(left-13) > 0.1 || Math.abs(right-13) > 0.1 || row.clientWidth !== width)
            throw Error(JSON.stringify({width,left,right}));
          const gaps = [];
          for (const pill of pills) {
            const css = getComputedStyle(pill);
            // Flex alignment can change the visible inset even with fixed CSS padding.
            const bounds = pill.getBoundingClientRect();
            const items = [...pill.children].filter(el => el.offsetWidth);
            for (let i=1; i<items.length; i++) {
              gaps.push(items[i].getBoundingClientRect().left - items[i-1].getBoundingClientRect().right);
            }
            const start = items[0].getBoundingClientRect().left - bounds.left;
            const end = bounds.right - items.at(-1).getBoundingClientRect().right;
            if (Math.abs(start - 13) > 0.1 || Math.abs(end - 13) > 0.1)
              throw Error(JSON.stringify({font,width,size,start,end}));
            const corners = ['TopLeft','TopRight','BottomLeft','BottomRight'];
            if (css.paddingTop !== '6px' || css.paddingBottom !== '6px' ||
                css.paddingLeft !== '12px' || css.paddingRight !== '12px' ||
                corners.some(corner => css['border'+corner+'Radius'] !== '24px') ||
                Math.abs(pill.getBoundingClientRect().height - parseFloat(css.lineHeight) - 14) > 0.1)
              throw Error(JSON.stringify({font,width,size,padding:css.padding,height:css.height}));
          }
          if (Math.max(...gaps) - Math.min(...gaps) > 0.1)
            throw Error(JSON.stringify({font,width,size,weeklyOnly,gaps}));
          for (const meter of row.querySelectorAll('.meter')) {
            const rect = meter.getBoundingClientRect();
            const fill = getComputedStyle(meter, '::before');
            if (size < 5) {
              if (Math.abs(rect.height-3) > 0.02 || fill.borderRadius !== '99px' ||
                  Math.abs(parseFloat(fill.height)-rect.height) > 0.02)
                throw Error('Track thickness or end rounding changed');
            } else if (rect.height !== 13 || rect.width !== 13 || fill.content !== 'none') {
              throw Error('Ring must be circular with no horizontal fill');
            }
          }
          const [a,b] = [...row.querySelectorAll('.meter')].map(el => el.getBoundingClientRect().width);
          if (Math.abs(a-b)>1 || row.scrollWidth>width) {
            throw Error(JSON.stringify({font,width,a,b,fit:row.dataset.size,scroll:row.scrollWidth}));
          }
          seen.add(row.dataset.size);
        }
      }
      return [...seen].sort();
    }, weeklyOnly);
    if (!weeklyOnly) assert.deepEqual(sizes,['0','1','2','3','4','5','6']);
    console.log(url.search, '316 widths and font combinations passed');
  }
  url.search = 'snapshots';
  await page.goto(url.href);
  const pill = page.locator('.cu-row .speed');
  await pill.waitFor();
  const snapshot = (active, total) => page.evaluate(async ([active,total]) => {
    window.updateSnapshot({active,turnId:'a',usage:{total:{outputTokens:total},last:{outputTokens:90}}});
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, [active,total]);
  await snapshot(true,100);
  assert.match(await pill.innerText(), /—/);
  await page.evaluate(() => {
    window.streamSize(10,1000);
    window.streamSize(40,1250);
  });
  await page.waitForFunction(() => document.querySelector('.speed').innerText.includes('~40'));
  assert.match(await pill.getAttribute('title'), /Early estimate/);
  await page.waitForTimeout(500);
  await snapshot(true,190);
  assert.match(await pill.innerText(), /~[1-9]\d*/);
  assert.doesNotMatch(await pill.getAttribute('title'), /Early estimate/);
  const measured = await pill.innerText();
  await page.evaluate(() => window.streamSize(100,1500));
  assert.equal(await pill.innerText(), measured);
  await snapshot(false,190);
  assert.match(await pill.innerText(), /—/);
  console.log('Provisional speed yields to usage reports and clears on idle');
} finally {
  await browser.close();
}
