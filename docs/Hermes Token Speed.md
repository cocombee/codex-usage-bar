# Hermes token speed

Verified against the local Hermes source on 7 October 2026. No Hermes files were changed.

`agent/agent_init.py` creates paired latency/output deques with `maxlen=10`. `agent/turn_usage.py` records `api_duration` and canonical output-token counts after API calls. `tui_gateway/server.py`, `_get_usage`, returns `avg_tps = sum(output history) / sum(latency history)`. This is a weighted aggregate, not the arithmetic mean of individual rates. The desktop's `tokensPerSecondLabel` rounds `usage.avg_tps` for display. Missing/invalid timings omit the field.

The gateway source explicitly notes that the Codex route reports no latency. Exact provider API-call timing therefore cannot be copied from the current notification contract. The original first-to-last-delta estimator excluded prefill and first-token waiting and could inflate speed substantially; it is superseded.

The corrected observer starts timing at turn start and uses token-usage updates as model-response boundaries. It subtracts the union of observed tool-execution intervals, includes time before the first visible token, and applies the same weighted last-ten formula. It retains a visible approximation marker because those desktop events are not provider API timestamps. A mid-turn attach has no observed start and stays unknown. No numeric calibration or fixed “22” rate is applied: the regression example has 109 output tokens in five measured seconds, which rounds to 22 rather than the old delta-only 109.

The displayed rate belongs to an active turn. Matching completion (including failed or interrupted turns) and an explicit idle status clear it immediately and notify the bar. Late usage notifications cannot restore a rate while idle. A new turn starts at `—` until a fresh valid sample arrives; retained samples still contribute to the same weighted last-ten calculation. An active status alone cannot invent a turn start or timing interval.

Both macOS and Windows adapters inject this shared observer and package the same `src/speed.mjs`; there is no separate Windows speed calculation. Lifecycle regression tests run in both platform CI jobs. Installed-app verification remains separate from synthetic event tests.

On macOS the composer also subscribes to the conversation host, turn ID, response status and token usage. When raw notifications are unavailable, the pill estimates throughput from up to ten fresh usage reports in the current turn. These intervals can include tool waits. The first snapshot establishes a baseline. Attaching mid-turn requires a new report followed by another measured report. Duplicate counts leave the clock alone, and a counter decrease clears the samples. The notification-based estimate takes priority when available. Both methods wait for a usage report.

## Early estimate on macOS

While waiting for a positive rate, the active chat can show a provisional estimate from its existing reply stream. The first chunk starts the clock. After at least 250 ms, the pill estimates one token per four UTF-8 bytes received since that first chunk. This rough conversion can vary considerably with language, code and delivery batching. A new message or a gap over 1.2 seconds starts a new interval. Very short or single-chunk replies may finish before a rate appears.

The observer passes only byte counts and routing identifiers to the estimator. It keeps no reply text. Hover over the speed pill to see when the early estimate is in use. A positive rate derived from reported tokens takes priority and unsubscribes the provisional estimator. The early estimate never enters the token-count history.
