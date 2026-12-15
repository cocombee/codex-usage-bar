import React from 'react';
import {createRoot} from 'react-dom/client';
import {createBar} from '../src/row.mjs';
import {observeMetric} from '../src/speed.mjs';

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
createRoot(document.querySelector('main')).render(
  <Row hostId="local" conversationId="demo" entries={entries}
       usage={{last:{totalTokens:33},modelContextWindow:100}} />
);
