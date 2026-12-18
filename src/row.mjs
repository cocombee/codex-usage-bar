import {weeklyWindow, hasFiveHourWindow, fiveHourWindow, contextPercent, percentText, remainingPercent, quotaTone, resetText} from './metrics.mjs';
import {createSnapshotSpeed, readSpeed, subscribeEarlySpeed, subscribeSpeed} from './speed.mjs';

const styles = `
.cu-placement {
  width:100%; min-width:0; padding-bottom:8px; --cu-inset:var(--home-composer-inline-inset,13px);
}
.cu-row {
  margin-left:calc(var(--cu-left,0px) + var(--cu-inset));
  margin-right:calc(var(--cu-right,0px) + var(--cu-inset));
  display:flex; align-items:center; gap:8px; white-space:nowrap;
  box-sizing:border-box; min-width:0; width:auto; padding:0; overflow-x:auto;
  font-size:var(--codex-chat-font-size,14px); line-height:1.2;
  font-variant-numeric:tabular-nums; color:var(--color-text,inherit);
}
.cu-row>span, .cu-row>[role="timer"] {
  display:flex; align-items:center; justify-content:space-between; gap:8px; flex:none;
  background-color:var(--cu-fill,var(--color-background-composer-surface,var(--color-surface-elevated-secondary,Canvas)));
  backdrop-filter:var(--cu-backdrop,none);
  border:1px solid color-mix(in oklab,var(--color-border,#444) 80%,transparent);
  border-radius:var(--radius-3xl,24px); padding:6px 12px; box-sizing:border-box;
}
/* Flatten only the native timer's centering, motion and pill wrappers.
   Its icon, localized text and live countdown still belong to Codex. */
.cu-row>[role="timer"] {font-size:12px;line-height:inherit}
.cu-row>[role="timer"] div {display:contents}
.cu-row[data-timer="time"]>[role="timer"] {font-size:0;gap:0}
.cu-row[data-timer="time"]>[role="timer"] [aria-hidden="true"] {margin-inline-end:8px}
.cu-row[data-timer="time"]>[role="timer"] .tabular-nums {font-size:12px}
.cu-row[data-timer="icon"]>[role="timer"] {font-size:0;gap:0}
.cu-row[data-timer="icon"]>[role="timer"] .tabular-nums {display:none}
.cu-row[data-grouped] {
  background:var(--cu-fill,var(--color-surface-elevated-secondary,Canvas));
  backdrop-filter:var(--cu-backdrop,none);border-radius:24px;
  border:1px solid color-mix(in oklab,var(--color-border,#444) 80%,transparent);
  padding:6px 12px;font-size:11px;
}
.cu-row[data-grouped]>:is(span,[role="timer"]) {
  background:none;backdrop-filter:none;border:0;padding:0;justify-content:center;
}
.cu-row .quota {flex:1 0 auto}
.cu-row .muted {color:var(--color-text-secondary,currentColor)}
.cu-row .warning {--tone:var(--color-chart-yellow,#c79719)}
.cu-row .low {--tone:var(--color-chart-red,#e55757)}
.cu-row .figure {color:var(--tone,currentColor);font-weight:inherit}
.cu-row .meter {flex:1 0 2.2em; height:3px; border-radius:99px; overflow:hidden;
  background:color-mix(in srgb,currentColor 10%,transparent)}
.cu-row .meter::before {content:"";display:block;width:var(--left);height:100%;
  border-radius:inherit;background:var(--tone,currentColor)}
.cu-row :is(.short,.brief,.tiny) {display:none}
.cu-row:not([data-size="0"]) .full {display:none}
.cu-row:not([data-size="0"]) .short {display:inline}
.cu-row:not([data-size="0"],[data-size="1"]) .long {display:none}
.cu-row[data-size="2"] .brief {display:inline}
.cu-row:is([data-size="5"],[data-size="6"]) .meter {
  flex:none; width:13px; height:13px; background:conic-gradient(var(--tone,currentColor) var(--left),
  color-mix(in srgb,currentColor 10%,transparent) 0); mask:radial-gradient(circle,transparent 4.25px,black 4.75px)}
.cu-row:is([data-size="5"],[data-size="6"]) .meter::before {content:none}
.cu-row[data-size="6"] {font-size:min(var(--codex-chat-font-size,14px),12px);line-height:16.8px}

.cu-row[data-size="3"] .tiny {display:inline}
.cu-row[data-size="3"] .unit, .cu-row:is([data-size="4"],[data-size="5"],[data-size="6"]) .speed,
.cu-row:is([data-size="5"],[data-size="6"]) .context,.cu-row[data-size="6"] .short {display:none}
`;

export function quotaReading(window, now) {
  const expired = window?.resetsAt != null && window.resetsAt * 1000 <= now;
  const used = expired ? null : window?.usedPercent;
  const left = remainingPercent(used);
  const brief = resetText(window?.resetsAt, now, true);
  let long = resetText(window?.resetsAt, now);
  if (long.endsWith('h') && !long.includes('d')) {
    long += ' ' + Math.ceil((window.resetsAt - now / 1000) / 60) % 60 + 'm';
  }
  return {left, brief, long, tone:quotaTone(used)};
}

// Claude's desktop size bands, in logical pixels. Fall back earlier when
// Codex's pill padding, font or countdown text needs more space.
const minWidths = [642, 543, 459, 410, 0, 0, 0];
function fit(row) {
  row.removeAttribute('data-grouped');
  const width = row.clientWidth;
  const timer = row.querySelector(':scope > [role="timer"]');
  if (timer) {
    timer.title = timer.textContent;
    timer.setAttribute('aria-label', timer.textContent);
  }
  row.dataset.timer = width < 282 ? 'icon' : width < 390 ? 'time' : 'full';
  const available = width - (timer ? timer.offsetWidth + 8 : 0);
  for (let size = 0; size < minWidths.length; size++) {
    if (minWidths[size] && available < minWidths[size]) continue;
    // Without trailing Context, S and XS have the same two readings.
    // Prefer S's tracks until they no longer fit, then switch both to rings.
    row.dataset.size = size;
    if (row.scrollWidth > width) continue;
    // scrollWidth rounds to whole pixels. Check the painted edge too so
    // a fractional overflow cannot eat into either composer inset.
    const last = [...row.children].reverse().find(el => el.offsetWidth);
    if (!last) return;
    const bounds = row.getBoundingClientRect(), edge = last.getBoundingClientRect();
    if (edge.right <= bounds.right + .05 && edge.left >= bounds.left - .05 &&
        !(timer && width < 212 && size === 6)) return;
  }
  // Preserve padding even when three separate pill outlines cannot fit.
  row.setAttribute('data-grouped', '');
}

// The painted composer can extend past its drop area. Follow its edges,
// or use the already-inset above-composer rail when it is present.
function alignToComposer(row) {
  const placement = row.parentElement;
  const scope = placement.parentElement;
  let target;
  const visible = el => el.getClientRects().length && el.getBoundingClientRect().height > 0 &&
    !el.closest('[aria-hidden="true"],[inert]') && getComputedStyle(el).visibility !== 'hidden';
  const find = selector => [...scope.querySelectorAll(selector)].find(visible);
  const observer = new ResizeObserver(align);
  function align() {
    const rail = find('[data-composer-rail][data-composer-rail-placement="above"]');
    const surface = find('[data-composer-surface-variant]');
    const next = rail || surface;
    // The input paints its fill on a nested layer. Read the resolved custom
    // properties from its root, even when a separate rail supplies the width.
    const style = surface && getComputedStyle(surface);
    const fill = style?.getPropertyValue('--composer-layout-surface-fill').trim()
      || style?.getPropertyValue('--composer-layout-surface-background').trim();
    if (fill) placement.style.setProperty('--cu-fill', fill);
    else placement.style.removeProperty('--cu-fill');
    placement.style.setProperty('--cu-backdrop',
      style?.getPropertyValue('--composer-layout-surface-backdrop-filter').trim() || 'none');
    if (target !== next) {
      if (target) observer.unobserve(target);
      if (next) observer.observe(next);
      target = next;
    }
    const bounds = placement.getBoundingClientRect();
    const rect = target?.getBoundingClientRect() ?? bounds;
    const zoom = placement.currentCSSZoom || bounds.width / placement.offsetWidth || 1;
    placement.style.setProperty('--cu-left', (rect.left - bounds.left) / zoom + 'px');
    placement.style.setProperty('--cu-right', (bounds.right - rect.right) / zoom + 'px');
    if (rail) placement.style.setProperty('--cu-inset','0px');
    else placement.style.removeProperty('--cu-inset');
  }
  const changes = new MutationObserver(records => {
    if (records.some(record => !placement.contains(record.target))) align();
  });
  changes.observe(scope, {subtree:true, childList:true, attributes:true,
    attributeFilter:['style','class','aria-hidden','inert','data-composer-rail-placement',
      'data-theme','data-composer-surface-variant','data-thread-composer-backdrop']});
  for (let parent = scope.parentElement; parent; parent = parent.parentElement) {
    changes.observe(parent, {attributes:true,
      attributeFilter:['style','class','data-theme','data-thread-composer-backdrop']});
  }
  const media = ['(prefers-color-scheme: dark)', '(prefers-reduced-transparency: reduce)']
    .map(query => window.matchMedia(query));
  for (const query of media) query.addEventListener('change', align);
  observer.observe(placement);
  align();
  return () => {
    changes.disconnect();
    observer.disconnect();
    for (const query of media) query.removeEventListener('change', align);
  };
}

export function createBar(React) {
  const h = React.createElement;
  const label = (kind, text) => h('span', {className:'muted ' + kind}, text);
  function quota(name, short, reading, isContext = false) {
    const {left:percent, tone, long, brief} = reading;
    const title = isContext ? 'Context window used: ' + percentText(percent)
      : name + (percent == null ? ' unavailable' : ' ' + percentText(percent) + ' left · ' + long);
    return h('span', {className:'quota ' + tone, title, 'aria-label':title, role:'group'},
      label('full', name), label('short', short),
      h('span', {className:'meter', style:{'--left':(percent ?? 0) + '%'}, 'aria-hidden':true}),
      h('span', {className:'figure'}, percentText(percent)), isContext ? null : label('long', long), isContext ? null : label('brief', brief));
  }
  return function UsageRow({hostId, conversationId, usage, entries, active, turnId, timer}) {
    const ref = React.useRef(null);
    const [, tick] = React.useState(0);
    const subscribe = React.useCallback(fn => subscribeSpeed(hostId, conversationId, fn), [hostId, conversationId]);
    const observed = React.useSyncExternalStore(subscribe, () => readSpeed(hostId, conversationId, turnId));
    const measure = React.useMemo(() => createSnapshotSpeed(), [hostId, conversationId]);
    const [estimate, setEstimate] = React.useState(null);
    const total = usage?.total?.outputTokens, last = usage?.last?.outputTokens;
    React.useLayoutEffect(() => {
      setEstimate(measure(active, turnId, total, last));
    }, [measure, active, turnId, total, last]);
    const measured = observed > 0 ? observed : estimate > 0 ? estimate : null;
    const [early, setEarly] = React.useState(null);
    React.useLayoutEffect(() => {
      setEarly(null);
      if (active && turnId && measured == null)
        return subscribeEarlySpeed(hostId, conversationId, turnId, setEarly);
    }, [hostId, conversationId, turnId, active, measured]);
    const speed = active === false ? null : measured ?? early;
    const speedTitle = measured == null && speed != null
      ? 'Early estimate from streamed reply size. Waiting for Codex token counts.'
      : 'Estimated output tokens per second during this turn';
    const now = Date.now();
    const week = quotaReading(weeklyWindow(entries), now);
    const hasHours = hasFiveHourWindow(entries);
    const hours = quotaReading(fiveHourWindow(entries), now);
    const context = contextPercent(usage);
    React.useLayoutEffect(() => {
      const row = ref.current;
      const unalign = alignToComposer(row);
      const resize = () => fit(row);
      const observer = new ResizeObserver(resize);
      observer.observe(row);
      // Native timer text updates independently of the usage subscriptions.
      const changes = new MutationObserver(resize);
      changes.observe(row, {childList:true, characterData:true, subtree:true});
      document.fonts.addEventListener('loadingdone', resize);
      const interval = setInterval(() => tick(n => n + 1), 30000);
      return () => {
        changes.disconnect();
        unalign();
        observer.disconnect();
        document.fonts.removeEventListener('loadingdone', resize);
        clearInterval(interval);
      };
    }, []);
    React.useLayoutEffect(() => fit(ref.current),
      [week.left, week.long, hasHours, hours.left, hours.long, context, speed, timer]);
    return h('div', {className:'cu-placement'},
      h('div', {ref, className:'cu-row', role:'group', 'aria-label':'Codex usage'},
      h('style', null, styles), timer,
      quota('Weekly', 'Wk', week),
      hasHours ? quota('5-hour', '5h', hours)
        : quota('Context', 'Ctx', {left:context, tone:quotaTone(context)}, true),
      h('span', {className:'speed', title:speedTitle},
        label('bolt','⚡'), h('span', null, speed == null ? '—' : '~' + speed),
        label('full','token/s'), label('short unit','tok/s'), label('tiny','t/s')),
      hasHours && h('span', {className:'context ' + quotaTone(context), title:'Context window used'},
        label('full','Context'), label('short','Ctx'), h('span', {className:'figure'},percentText(context)))));
  };
}
