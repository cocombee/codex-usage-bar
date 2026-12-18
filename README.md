# Codex Usage Bar

A compact row of rounded pills above the Codex composer. On macOS the second pill follows the quota windows Codex reports for your account.

**With a 5-hour limit**

![Weekly, 5-hour, token speed and Context](assets/5-hour.png)

**Without a 5-hour limit**

![Weekly, Context and token speed](assets/weekly-only.png)

**Light theme**

![Pills matching the light input background](assets/inset-light.png)

## How the pills fit

The row sits 8 px above the “This computer” controls and aligns with their outer edges. During a persistent turn, the native Working or Sleeping timer takes the first pill. It leaves no empty space when the turn ends. At narrow widths it shows the time with the infinity icon, then the icon alone. Hover for the full status. When those controls are absent, the row uses the composer’s own side inset (13 px in the preview). The pills follow the input background and transparency as the theme changes.

![Compact row aligned with the input](assets/compact.png)


![Seven widths, from full labels to two rings and percentages](assets/sizes.png)

The macOS row follows the [Claude Usage Bar](https://github.com/cocombee/claude-usage-bar) order. Labels shorten first, countdowns shorten next, then countdowns disappear. Speed drops away while both tracks stay visible. Only the last two sizes use rings. The first drops trailing Context and the last hides the two remaining labels. Both percentages always stay visible, including Context when it occupies the second pill.

The two tracks share spare space equally, with matching gaps between readings. Pills stay 8 px apart. At the smallest widths the remaining readings can share a single pill. Every pill keeps 6 px of padding above and below and 12 px on both sides at all seven sizes. Horizontal tracks stay 3 px thick across font sizes. Compact rings measure 13 px across with a 2 px stroke. All previews use sample readings.

[macOS setup](#macos) · [Windows preview](#windows-preview) · [Documentation](#documentation) · [Contributing](CONTRIBUTING.md)

## What it shows

- **Weekly and 5-hour** show the percentage remaining and time to reset. Only a reported 300-minute window gets a 5-hour pill. A zero balance still counts.
- **Context** shows the percentage used in the current chat. Without a 5-hour window, it takes the second pill and its track fills as the conversation grows.
- **Speed** estimates output tokens per second during the current turn. On macOS, an early estimate can appear as the reply streams. Codex’s reported output counts take over once available. The pill clears when the chat goes idle.
- Missing readings show `—`. The two tracks share available space equally. Narrow layouts shorten labels, switch to rings, then hide speed and any trailing Context pill.

The macOS row leaves Files changed and Goal in their native positions. The older Windows preview keeps its original Weekly, Files changed, Speed and Context layout.

## Compatibility

**This is an experimental local modification, not an official OpenAI plugin.** Installers accept only the inspected versions below and reject unknown versions or changed source files.

| Platform | Pinned application | Status |
| --- | --- | --- |
| Apple Silicon macOS | Desktop `26.1212.32238` | Local candidate verified. Installed-app validation pending. |
| Windows x64 | Store package `26.1002.7124.0`, renderer `26.1002.52244` | Experimental local preview; native rendering observed, full acceptance pending. |
| Windows x64 | Store package `26.1007.2314.0`, renderer `26.1007.21434` | Retained local adapter and recovery build. |
| Windows x64 | Store package `26.1007.9446.0`, renderer `26.1007.71326` | Exact source hashes, renderer bindings and patch anchors inspected; native acceptance pending. |

**Signing tradeoff on macOS** — Replacing the vendor signature can break native desktop tools, including chat discovery and chat-to-chat messaging. This happened on [26.1007](docs/Codex%2026.1007%20Compatibility.md). The impact on 26.1212 is unverified.

A desktop update needs fresh compatibility review. Changing a version number or bypassing a hash check is not a supported upgrade path.

## Installation

Clone the source, then follow the instructions for your platform:

```sh
git clone https://github.com/cocombee/codex-usage-bar.git
cd codex-usage-bar
```

### macOS

Requires **Apple Silicon**, **Python 3.9+**, **Node.js 20+**, and the pinned desktop version at `/Applications/ChatGPT.app`. Keep this checkout on the same disk as `/Applications`, with space for the candidate and recovery copies.

Run in **macOS Terminal, outside Codex**:

```sh
# Check compatibility without building or installing.
python3 scripts/setup.py --check

# Build, verify, install and launch once.
python3 scripts/setup.py
```

Keep Terminal open. Codex stays open during the build; installation closes and reopens it. The installer validates the source, signs the local candidate, preserves a verified recovery copy and stops on unsupported input.

The modified app uses local ad-hoc signing by default. A checkout with a pinned local Apple Development profile reuses that signing identity. Account data and Keychain are preserved, but macOS may request authorization for the changed app. The installer does not use sudo or change system security settings.

After installation, check the rendered row and normally quit/reopen the installed app. Follow the [macOS installation guide](docs/Installation.md) to record acceptance or diagnose a failed install.

### Windows preview

Requires **x64 Windows**, **Python 3.10+**, the exact current-user Store package above and approximately **6 GB free space**.

Run in PowerShell from this checkout:

```powershell
python scripts/windows_setup.py --check
python scripts/windows_setup.py --build
$build = (Get-Content -Raw .local-windows/latest.json | ConvertFrom-Json).build
python scripts/windows_setup.py --install "$build"
python scripts/windows_setup.py --enable-persistence
```

Quit all ChatGPT/Codex desktop windows normally, then open **Codex Usage (local mod)** from the Start menu. Keep the Python executable used for installation available.

The mod installs a separate copy under `%LOCALAPPDATA%\OpenAI\CodexUsage`; the Store app stays intact. Its launcher uses the usual profile and refuses concurrent desktop instances. The changed launcher is **unsigned**. Integrity validation remains enabled, and no certificate trust or Windows security policy is changed.

Read the [Windows guide](docs/Windows%20Port.md) for recovery, acceptance and the host's chat-ownership requirement for setting Goals.

## Validation and limitations

Automated checks cover metric calculations, responsive layouts, native diff composition, archive integrity, signing policy and installer recovery. Fixture tests use fictional values in an isolated loopback page.

Native application checks are tracked separately:

- **macOS** — The 26.1212 candidate passed archive, integrity and signature verification. Both layouts passed isolated browser tests. Installation, live metrics, native tools and normal quit/reopen remain unverified.
- **Windows:** the row rendered in chats and on new-chat screens, and Weekly matched the core account quota. Live token speed, actual diff interaction, full display-scaling checks and two normal shared-profile launches remain pending.
- **Both platforms:** token speed is an estimate from desktop lifecycle events, not provider API timing. Passing tests or a healthy process does not establish every live-app behavior.

This repository contains original source, tests and documentation. App binaries, extracted vendor assets, account profiles and local operational logs are not distributed.

## Development

The shared JavaScript tests require Node.js 20+ and no application installation:

```sh
node --test tests/diff-slot.test.mjs tests/metrics.test.mjs tests/speed.test.mjs
```

The [CI workflow](.github/workflows/ci.yml) runs shared and platform-specific synthetic tests on macOS and Windows with Node.js 22 and Python 3.11. Native installed-app acceptance is tracked separately.

Installer tests use Python's standard library; platform-specific cases need their target OS. See the contribution guide for browser fixture dependencies.

See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, test commands and what to include in a pull request.

## Documentation

| Guide | Purpose |
| --- | --- |
| [macOS installation](docs/Installation.md) | Requirements, installation, recovery and acceptance |
| [Windows preview](docs/Windows%20Port.md) | Version pins, installation, launcher behavior and remaining validation |
| [Architecture](docs/Architecture%20Plan.md) | Module ownership, state sources and responsive behavior |
| [Desktop integration decision](docs/ADR%20002%20Desktop%20Mod.md) | Integration constraints and implementation choices |
| [Startup and signing](docs/Startup%20And%20Signing%20Prevention.md) | Required integrity, signing and launch checks |
| [Token-speed calculation](docs/Hermes%20Token%20Speed.md) | Timing method and its limitations |
| [Contributing](CONTRIBUTING.md) | Development workflow and reporting bugs |
| [Security](SECURITY.md) | Reporting vulnerabilities and handling sensitive diagnostics |

## License

The original code in this repository is available under the [MIT License](LICENSE). This license does not cover OpenAI's application, trademarks or other vendor materials. Those materials are not redistributed here.
