> Historical implementation, superseded by the [current test matrix](../testing.md). Commands and results below apply to the earlier source only.

# GNOME Shell 48 and 49 compatibility candidate

Related request: [issue #8](https://github.com/fa8i/topbar-all-monitors/issues/8).
This prototype was never submitted to GNOME Extensions.

## Reproduced baseline

Tests use the production extension at `44fcf97`, with only `shell-version`
changed in the disposable container copy. Shell version validation stays on.

- GNOME Shell 48.8 / Mutter 48.8: the secondary bar is constructed, but its
  Quick Settings initializer fails to import `ui/status/doNotDisturb.js`.
  The native module was introduced in GNOME 49. The extension manager can still
  show ACTIVE despite the failed asynchronous initializer.
- GNOME Shell 49.10 / Mutter 49.8: the indicators initialize, but their order
  differs from the primary panel because the power-profile icon moved in 50.
  This is an ordering discrepancy, not a reproduced load failure on 49.

Baseline evidence is saved locally under
`artifacts/gnome-48-49/baseline48/` and `baseline49/`.

## Adaptation

- Load and create the Do Not Disturb Quick Settings indicator only on 49 and
  newer. GNOME 48 retains its native calendar switch through the inherited
  date-menu implementation.
- Match the older power-profile indicator position on 48/49, retaining the
  existing ordering on 50/51.
- Declare 48, 49, 50 and 51 in candidate metadata. Continue omitting `version`
  and `version-name`; GNOME Extensions owns submission numbering.

The native panel subclass, network adapter and panel-owned cleanup strategy
remain shared. The source audit checked native panel construction, Quick Settings
classes and indicator lists, network initialization, `St.BoxLayout` orientation,
and the layout manager's chrome, monitor and work-area interfaces.

Upstream references:

- [GNOME 48 panel](https://github.com/GNOME/gnome-shell/blob/48.0/js/ui/panel.js)
- [GNOME 49 panel](https://github.com/GNOME/gnome-shell/blob/49.0/js/ui/panel.js)
- [GNOME 50 panel](https://github.com/GNOME/gnome-shell/blob/50.0/js/ui/panel.js)
- [GNOME 49 porting guide](https://gjs.guide/extensions/upgrading/gnome-shell-49.html)

## Real compositor validation, 2026-11-20

| GNOME Shell | Mutter | Environment | Assertions |
| --- | --- | --- | --- |
| 48.8 | 48.8 | Fedora 42 container | 30 |
| 49.10 | 49.8 | Fedora 43 container | 30 |
| 50.1 | 50.1 | Private host headless session | 30 |
| 51.1 | 51.1 | Existing Fedora 45 container | 32 |

The final runs test the candidate's actual metadata without overriding it.
They cover native indicator initialization and ordering, popup placement,
overview styling, two virtual monitors at 150%/100%, a real maximized Wayland
window, drag selection, fullscreen hiding/restoration, switching the primary
monitor, disabling/restoring an output, rapid rebuilds and three enable/disable
cycles. Delayed NetworkManager completion and notification/application/session
events exercise cleanup after teardown. The 51 run also checks inherited key
bindings. All 20 Node lifecycle regression tests pass separately.

The integration test had an existing false positive: its delayed NetworkManager
wrapper called the saved promisified method with the wrong receiver, and the
log gate did not detect `GNOME Shell-CRITICAL`. The wrapper now preserves
`NM.Client` as receiver, waits for a client to be ready before teardown, and
verifies actual delayed completion. The gate now also rejects Shell, GLib and
GObject criticals. All four target versions were rerun with the corrected test.

Run:

```bash
./scripts/test-gnome-compat.sh 48
./scripts/test-gnome-compat.sh 49
node --test tests/*.test.mjs
```

Requires Docker. Images install GNOME from official Fedora packages, check both
Shell and Mutter major versions, and record actual runtime versions. Future
builds can select later patch versions from those repositories. To reuse the
exact locally built images, set `TOPBAR_COMPAT_IMAGE=topbar-gnome-compat:48`
or `:49`. The runner records the image ID in its result directory.

The runtime container has networking disabled, private home and buses, software
rendering and a read-only source mount. It has no host display, GPU, home or bus
mount and does not use privileged mode. It does not install or enable the
candidate in the running desktop. The Eval fixture exists only in that private
test session and is excluded from extension packages.

Final local evidence lives under `artifacts/gnome-48-49/gnome48/` through
`gnome51/`, with `result.json`, `shell.log` and compositor screenshots. Reports
include the hashes of all tested extension files. Baseline logs and build logs
are retained separately. Missing hardware/services generate environment messages;
the final logs contain no JavaScript errors or Shell/GJS/GLib/GObject criticals.

These tests do not certify physical monitor hotplug, display drivers, hardware
controls, GDM screen locking, pointer/keyboard interaction or third-party themes
and extensions. Such checks still need a normal desktop session on those releases.

## Additional two-monitor visual run, 2026-11-20

Both 48.8 and 49.10 were run again in their real headless Wayland compositors
with two virtual monitors. Each passed 32 assertions, including two additional
screenshot checks for the fully opened secondary calendar and Quick Settings
popups. Their coordinates and detected monitor are included in `result.json`.
The mixed-scale test used 150%/100%, and the maximized-window screenshot shows
the window below the secondary panel.

Evidence is in `artifacts/gnome-48-49/visual-gnome48/` and `visual-gnome49/`:
`dateMenu.png`, `quickSettings.png`, `desktop.png`, `result.json`, `shell.log`
and `session.log`. Both reports match the current production-source hashes,
use unmodified candidate metadata, and pass the JavaScript/critical log gate.
Both sets of popup captures were visually inspected. The screenshots' unsafe-mode
notice comes from the disposable Eval test fixture; it does not affect the host.

## Extended Blur My Shell integration, 2026-11-20

The official **Blur My Shell 78** package was downloaded from GNOME Extensions,
without changing its JavaScript or metadata. Its schemas are compiled in each
private test home, as during a normal installation. The pinned package URL is
recorded in `artifacts/gnome-48-49/extended/blur-source.json`; SHA-256:
`065d53b27dff3bbdd867deeab0316c030da7702c8c313c2a734d0eb05cf4f4a7`.

Two lifecycle bugs were exposed by these additional tests and corrected:

1. Notification sources can emit `destroy` and run native disposal before the
   secondary panel closes. Their recorded subscriptions must be forgotten at
   destruction, so later cleanup never queries a disposed source. Panel scopes
   now keep a single destroy watcher per eligible emitter and release the watcher
   on normal panel cleanup.
2. Popup discovery in Blur My Shell subscribes to a native calendar layout while
   the secondary panel is being built. The panel scope incorrectly claimed this
   layout subscription and removed it before Blur My Shell's own cleanup, causing
   a duplicate disconnect. Widget-owned `Clutter.LayoutManager` subscriptions now
   retain native ownership, as actor subscriptions already did. No third-party
   imports, dependency or extension-specific hook was added to production code.

Both cases have regression tests. The final Node suite has **22 passing tests**.
The diagnostic trace and a failing pre-fix report are retained under `extended/`.
Temporary diagnostic hooks were removed before the final runs.

All final runs below pass, with source hashes matching the rebuilt candidate ZIP:

| Shell / Mutter | No Blur My Shell, 2 monitors | Blur 78 first, 2 monitors | Blur 78 second, 3 monitors |
| --- | --- | --- | --- |
| 48.8 / 48.8 | 56 checks, 10 cycles | 141 checks, 20 cycles | 165 checks, 20 cycles |
| 49.10 / 49.8 | 56 checks, 10 cycles | 141 checks, 20 cycles | 165 checks, 20 cycles |
| 50.1 / 50.1 | 35 checks, 3 cycles | 141 checks, 20 cycles | 165 checks, 20 cycles |
| 51.1 / 51.1 | 37 checks, 3 cycles | 143 checks, 20 cycles | 167 checks, 20 cycles |

This is **12 real compositor runs, 1,412 repeated assertions and 186 lifecycle
cycles**, including 160 with Blur My Shell enabled. Counts include repeated checks
after each rebuild; they are not counts of distinct scenarios. Every run validates
version checks and unmodified candidate metadata.

Additional coverage includes stacked displays, the secondary display to the left
of the primary, mixed scaling, two independent secondary bars with three outputs,
and removing/restoring outputs. Blur coverage is checked against actual panel
geometry, assigned monitor, clip dimensions and attached render effects after each
layout change and rebuild. The three-monitor runs also verify actual popup blur
surfaces and their cleanup, in addition to the panel blur records. The tests toggle
static/dynamic panel blur and disable/re-enable Blur My Shell with panels present.

A generated high-contrast wallpaper makes partial or missing blur visible in
captures. Static and dynamic panel captures, and both native popup captures, were
visually inspected. Final logs contain no JavaScript errors, Shell/GJS/GLib/GObject
criticals, invalid handler/source warnings or shader compilation failures.

Reproduce the integration runs:

```bash
python3 scripts/fetch-blur-test-dependency.py
TOPBAR_TEST_BLUR_DIR=/src/artifacts/test-deps/blur-my-shell-78 \
  TOPBAR_STRESS_CYCLES=20 ./scripts/test-gnome-compat.sh 48
TOPBAR_TEST_BLUR_DIR=/src/artifacts/test-deps/blur-my-shell-78 \
  TOPBAR_BLUR_ORDER=after TOPBAR_THREE_MONITORS=1 TOPBAR_STRESS_CYCLES=20 \
  ./scripts/test-gnome-compat.sh 49
```

The same opt-in variables work with `scripts/test-gnome51.sh`. For
`scripts/test-gnome50.py`, use the absolute host path to the extracted Blur package
instead of `/src/...`. All added assets and settings are private to the test home.

Evidence and the machine-readable matrix are under
`artifacts/gnome-48-49/extended/`, including `summary.json` and per-run JSON, logs
and PNGs. Earlier reports elsewhere in this directory describe the preceding
candidate and are retained as history.

The rebuilt ZIP SHA-256 is
`1c8c59dc452a8aa2295b08406ffcdb8a4c83dd7b494ff1de1496807e7a141471`.
It contains only the six production extension files, with no test fixture or
Blur My Shell dependency. It has not been uploaded or installed in the desktop.

Local Shexli **0.2.1** reports one finding, `EGO-M-004`, because its metadata rule
hardcodes `major > 50` as invalid. Its source was inspected to verify that limit.
No analyzer rules or candidate metadata were changed to suppress it. It reports
no other findings. Real GNOME 51.1 validation passes, and the earlier GNOME website
analysis of submission 8 also accepted the 51 declaration. Keep the raw local
analyzer report in `extended/shexli.txt`.

These results cover Blur My Shell 78 and the tested Wayland runtimes, not every
historical Blur release, graphics driver, physical hotplug sequence or hardware
control. The general hardware and normal-session limits above still apply.
