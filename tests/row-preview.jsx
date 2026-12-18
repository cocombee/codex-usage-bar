import React from 'react';
import {createRoot} from 'react-dom/client';
import {createBar} from '../src/row.mjs';
import {observeMetric, observeStreamSize} from '../src/speed.mjs';

const Row = createBar(React);
const now = Date.now()/1000;
const entries = [{snapshot:{
  primary:{windowDurationMins:300, usedPercent:1, resetsAt:now+16080},
  secondary:{windowDurationMins:10080, usedPercent:15, resetsAt:now+507600}
}}];
observeMetric('local','turn/started',{threadId:'demo',turn:{id:'a'}},0);
observeMetric('local','thread/tokenUsage/updated',{
  threadId:'demo', tokenUsage:{total:{outputTokens:890},last:{outputTokens:890}}
},10000);

if (new URLSearchParams(location.search).has('weekly-only')) delete entries[0].snapshot.primary;
function PreviewRow() {
  const [status, setStatus] = React.useState(null);
  window.setTimer = setStatus;
  const timer = status && <div role="timer" style={{userSelect:'none'}}>
    <div><div><div><span aria-hidden="true" style={{width:16,height:16}}>∞</span>
      {status + ' '}<span className="tabular-nums">12m 34s</span>
    </div></div></div>
  </div>;
  const [snapshot, setSnapshot] = React.useState({active:false, turnId:'previous'});
  if (new URLSearchParams(location.search).has('snapshots')) {
    window.updateSnapshot = setSnapshot;
    window.streamSize = (bytes, time) => observeStreamSize('local','snapshot','a','message',bytes,time);
    return <Row hostId="local" conversationId="snapshot" entries={entries} {...snapshot}/>;
  }
  return <Row hostId="local" conversationId="demo" timer={timer} entries={entries}
              usage={{last:{totalTokens:33},modelContextWindow:100}} />;
}
createRoot(document.querySelector('main')).render(
  <>
  <style>{`
    body {background:#1e1e1e; --input:#383838; --color-surface-elevated-secondary:#313131}
    [data-theme="light"] body {background:#f6f6f6; color:#171717; --input:#fff;
      --color-border:#d6d6d6; --color-text-secondary:#555; --color-surface-elevated-secondary:#eee}
    [data-composer-surface-variant] {
      --composer-layout-surface-fill:var(--input);
      background-color:var(--composer-layout-surface-fill);
      backdrop-filter:var(--composer-layout-surface-backdrop-filter,none);
    }
  `}</style>
  <PreviewRow />
  <div data-composer-surface-variant="default" style={{
    border:'1px solid var(--color-border,#414141)', borderRadius:24,
    padding:'15px 18px', height:74, color:'#999'
  }}>Ask Codex anything</div>
  </>
);
