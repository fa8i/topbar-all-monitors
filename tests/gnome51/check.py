"""Assertions against a real, private GNOME Shell D-Bus session."""
import json
import hashlib
import os
from pathlib import Path
import subprocess
import shutil
import time
from zipfile import ZipFile

from gi.repository import Gio, GLib

UUID = "topbar-all-monitors@fa8i.github.io"
results_dir = Path(os.environ.get("TOPBAR_RESULTS_DIR", "/results"))
expected_version = os.environ.get("TOPBAR_SHELL_VERSION", "51.1")
shell_major = int(expected_version.split('.')[0])
bus = Gio.bus_get_sync(Gio.BusType.SESSION, None)
checks = []
test_blur = bool(os.environ.get("TOPBAR_TEST_BLUR_DIR"))
stress_cycles = int(os.environ.get("TOPBAR_STRESS_CYCLES", "3"))


def evaluate(expression):
    script = ("(() => {"
              f"const ext = Main.extensionManager.lookup({json.dumps(UUID)});"
              "const app = ext?.stateObj;"
              "const win = global.get_window_actors().map(a => a.meta_window).find(w => w.get_title() === 'Topbar integration window');"
              f"return ({expression});" + "})()")
    ok, result = bus.call_sync(
        "org.gnome.Shell", "/org/gnome/Shell", "org.gnome.Shell", "Eval",
        GLib.Variant("(s)", (script,)), GLib.VariantType.new("(bs)"),
        Gio.DBusCallFlags.NONE, 5000, None).unpack()
    if not ok:
        raise RuntimeError(result or "Eval is not ready")
    return json.loads(result)


def wait_for(expression, timeout=20):
    deadline = time.monotonic() + timeout
    last = None
    while time.monotonic() < deadline:
        try:
            last = evaluate(expression)
            if last:
                return last
        except (GLib.Error, RuntimeError, ValueError) as error:
            last = str(error)
        time.sleep(0.2)
    raise AssertionError(f"Timed out: {expression}\nLast result: {last}")


def check(name, condition):
    if not condition:
        print(f"FAIL {name}", flush=True)
        raise AssertionError(name)
    checks.append(name)
    print(f"PASS {name}", flush=True)


def capture(filename):
    ok, _ = bus.call_sync(
        "org.gnome.Shell.Screenshot", "/org/gnome/Shell/Screenshot",
        "org.gnome.Shell.Screenshot", "Screenshot",
        GLib.Variant("(bbs)", (False, False, str(results_dir / filename))),
        None, Gio.DBusCallFlags.NONE, 10000, None).unpack()
    check(f"compositor screenshot captured: {filename}", ok)


def snapshot():
    return evaluate("""({state: ext.state, error: ext.error,
        monitors: Main.layoutManager.monitors,
        primary: Main.layoutManager.primaryIndex,
        panels: app._panels.map(p => ({monitor: p.monitorIndex,
            name: p.actor.name, x: p.actor.x, y: p.actor.y,
            width: p.actor.width, height: p.actor.height,
            published: p._publishIdleId === 0 && p.actor.name === 'panelBox',
            detectedMonitor: Main.layoutManager.findMonitorForActor(p.panel)?.index,
            native: Object.keys(p.panel.statusArea),
            workArea: (() => { const r = Main.layoutManager.getWorkAreaForMonitor(p.monitorIndex);
                return {x: r.x, y: r.y, width: r.width, height: r.height}; })()
        }))})""")


def validate_panels(name):
    wait_for("ext?.state === 1 && app._panels.length === Main.layoutManager.monitors.length - 1 && "
             "app._panels.every(p => p.actor.name === 'panelBox' && p._publishIdleId === 0)")
    # Work-area updates are deferred independently of panel publication.
    wait_for("app._panels.every(p => Main.layoutManager.getWorkAreaForMonitor(p.monitorIndex).y > p.actor.y)")
    data = snapshot()
    check(name, all(
        p["monitor"] != data["primary"]
        and p["detectedMonitor"] == p["monitor"]
        and p["width"] == data["monitors"][p["monitor"]]["width"]
        and {"activities", "dateMenu", "quickSettings"}.issubset(p["native"])
        and p["workArea"]["y"] >= p["y"] + p["height"]
        for p in data["panels"]))
    if test_blur:
        validate_blur(name)
    return data


def validate_blur(name):
    wait_for("global.blur_my_shell?._panel_blur?.enabled && "
             "app._panels.every(p => global.blur_my_shell._panel_blur.actors_list.some(a => a.widgets.panel === p.panel))")
    rendered = """(() => {
        const records = global.blur_my_shell._panel_blur.actors_list;
        const panels = [Main.panel, ...app._panels.map(p => p.panel)];
        return records.length === panels.length && panels.every(panel => {
            const matches = records.filter(a => a.widgets.panel === panel);
            if (matches.length !== 1) return false;
            const a = matches[0];
            const monitor = Main.layoutManager.findMonitorForActor(panel);
            const [width, height] = panel.get_size();
            const bg = a.widgets.background;
            if (a.monitor.index !== monitor.index || !bg.get_stage()) return false;
            // Blur My Shell 80 can share a rendered texture between static surfaces.
            if (a.static_blur && bg.background) {
                if (!bg.background.capture.target || !bg.background.pipeline.effects.length)
                    return false;
            } else if (!(bg.own?.actor ?? bg).get_effects().length) {
                return false;
            }
            if (a.static_blur) {
                const clip = a.widgets.background.get_clip();
                return Math.abs(clip[2] - width) <= 1 && Math.abs(clip[3] - height) <= 1;
            }
            return Math.abs(a.widgets.background.width - width) <= 1 &&
                Math.abs(a.widgets.background.height - height) <= 1;
        });
    })()"""
    wait_for(rendered, timeout=6)
    check(f"Blur My Shell covers every current panel: {name}", True)


def change_layout(scale=1.0, primary=0, count=2, arrangement="horizontal"):
    state = bus.call_sync(
        "org.gnome.Mutter.DisplayConfig", "/org/gnome/Mutter/DisplayConfig",
        "org.gnome.Mutter.DisplayConfig", "GetCurrentState", None, None,
        Gio.DBusCallFlags.NONE, 5000, None).unpack()
    serial, monitors, _, _ = state
    logical = []
    x, y = 0, 0
    widths = [round(modes[0][1] / (scale if i == 0 else 1))
              for i, (_, modes, _) in enumerate(monitors[:count])]
    for index, (spec, modes, _) in enumerate(monitors[:count]):
        connector = spec[0]
        mode = next((m for m in modes if m[-1].get("is-current")), modes[0])
        monitor_scale = scale if index == 0 else 1.0
        pos_x = sum(widths[index + 1:]) if arrangement == "secondary-left" else x
        logical.append((pos_x, y, monitor_scale, 0, index == primary,
                        [(connector, mode[0], {})]))
        if arrangement == "stacked":
            y += round(mode[2] / monitor_scale)
        else:
            x += round(mode[1] / monitor_scale)
    bus.call_sync(
        "org.gnome.Mutter.DisplayConfig", "/org/gnome/Mutter/DisplayConfig",
        "org.gnome.Mutter.DisplayConfig", "ApplyMonitorsConfig",
        GLib.Variant("(uua(iiduba(ssa{sv}))a{sv})", (
            serial, 1, logical, {"layout-mode": GLib.Variant("u", 1)})),
        None, Gio.DBusCallFlags.NONE, 5000, None)
    wait_for(f"Main.layoutManager.monitors.length === {count} && Main.layoutManager.primaryIndex === {primary}")
    time.sleep(0.5)


runtime_version = subprocess.check_output(["gnome-shell", "--version"], text=True).strip()
assert runtime_version == f"GNOME Shell {expected_version}", runtime_version
mutter_command = (["rpm", "-q", "mutter"] if shutil.which("rpm") else
                  ["dpkg-query", "-W", "-f=${Version}", "libmutter-18-0"])
report = {"shell": runtime_version,
          "mutter": subprocess.check_output(mutter_command, text=True).strip(),
          "checks": checks}
report["stress_cycles"] = stress_cycles
if test_blur:
    blur_metadata = Path.home() / ".local/share/gnome-shell/extensions/blur-my-shell@aunetx/metadata.json"
    report["blur_my_shell"] = json.loads(blur_metadata.read_text())
    report["blur_order"] = os.environ.get("TOPBAR_BLUR_ORDER", "before")
extension_dir = Path.home() / ".local/share/gnome-shell/extensions" / UUID
report["extension_sha256"] = {
    p.name: hashlib.sha256(p.read_bytes()).hexdigest()
    for p in sorted(extension_dir.iterdir()) if p.is_file()
}
report["metadata_only_override"] = os.environ.get("TOPBAR_TEST_METADATA_ONLY") == "1"
window_process = None
try:
    if os.environ.get("TOPBAR_ZIP"):
        filename = os.environ["TOPBAR_ZIP"]
        package = Path(__file__).resolve().parents[2] / "dist" / filename
        report["package"] = filename
        report["sha256"] = hashlib.sha256(package.read_bytes()).hexdigest()
        with ZipFile(package) as archive:
            hashes = {name: hashlib.sha256(archive.read(name)).hexdigest()
                      for name in archive.namelist()}
            check("installed files match ZIP", hashes == report["extension_sha256"])
            versions = json.loads(archive.read("metadata.json"))["shell-version"]
            check("package declares the running Shell", str(shell_major) in versions)
    wait_for("!Main.layoutManager._startingUp && ext?.state === 1", timeout=45)
    check("version validation remains enabled", evaluate(
        "!global.settings.get_boolean('disable-extension-version-validation')"))
    if test_blur:
        check("requested Blur My Shell version is running", evaluate(
            "Main.extensionManager.lookup('blur-my-shell@aunetx').metadata.version") ==
            report["blur_my_shell"]["version"])
    report["initial"] = validate_panels("startup creates native panels with correct geometry and struts")
    report["initial_monitor_count"] = len(report["initial"]["monitors"])

    evaluate("(Main.overview.hide(), true)")
    wait_for("!Main.overview.visible")
    wait_for("!!Main.panel.statusArea.quickSettings._backgroundApps")
    check("buttons mirror live Shell controls", evaluate("""
        app._panels.every(p => Object.entries(p.panel.statusArea).every(([role, btn]) =>
            btn.child.source === Main.panel.statusArea[role] && btn.width > 0 && btn.height > 0))"""))
    evaluate("import('gi://Clutter').then(({default: C}) => { global.tbC = C; global.tbPointer = (global.stage.get_context?.().get_backend() ?? C.get_default_backend()).get_default_seat().create_virtual_device(C.InputDeviceType.POINTER_DEVICE); return true; })")
    wait_for("!!global.tbPointer")

    def move_pointer(x, y):
        evaluate(f"(global.tbPointer.notify_absolute_motion(global.get_current_time() * 1000, {x}, {y}), true)")
        time.sleep(0.12)

    def pointer_button(state):
        evaluate(f"(global.tbPointer.notify_button(global.get_current_time() * 1000, 1, global.tbC.ButtonState.{state}), true)")
        time.sleep(0.12)

    def click(role, index=0):
        target = f"app._panels[{index}].panel.statusArea.{role}"
        x, y = evaluate(f"""(() => {{
            const btn = {target};
            const [x,y] = btn.get_transformed_position();
            return [x + btn.width/2, y + btn.height/2];
        }})()""")
        # Cross the monitor edge away from Shell's hot corner.
        for _ in range(3):
            move_pointer(x, y + 100)
        move_pointer(x, y)
        wait_for(f"global.stage.get_actor_at_pos(global.tbC.PickMode.REACTIVE, ...global.get_pointer().slice(0,2)) === {target}")
        pointer_button("PRESSED")
        pointer_button("RELEASED")

    capture("startup.png")
    check("clones match the original icon and clock sizes", evaluate("""
        app._panels.every(p => Object.values(p.panel.statusArea).every(({child}) =>
            child.width === child.source.width && child.height === child.source.height))"""))
    report["menus"] = {}
    for role in ("dateMenu", "quickSettings"):
        click(role)
        wait_for(f"Main.panel.statusArea.{role}.menu.isOpen")
        # QuickSettingsMenu.actor is a zero-size overlay wrapper at (0, 0).
        # Its BoxPointer is the visible popup whose monitor must be checked.
        wait_for(f"Main.layoutManager.findMonitorForActor(Main.panel.statusArea.{role}.menu._boxPointer)?.index === app._panels[0].monitorIndex")
        check(f"{role} menu opens on the secondary monitor", True)
        wait_for(f"Main.panel.statusArea.{role}.menu._boxPointer.opacity === 255 && "
                 f"!Main.panel.statusArea.{role}.menu._boxPointer.get_transition('opacity')")
        report["menus"][role] = evaluate(f"""(() => {{
            const popup = Main.panel.statusArea.{role}.menu._boxPointer;
            return {{position: popup.get_transformed_position(),
                size: popup.get_transformed_size(),
                monitor: Main.layoutManager.findMonitorForActor(popup).index}};
        }})()""")
        if test_blur:
            wait_for(f"""(() => {{
                const popup = Main.panel.statusArea.{role}.menu._boxPointer;
                return [...global.blur_my_shell._popup.surfaces.values()].some(s =>
                    (s.target === popup || popup.contains(s.target)) &&
                    s.target.has_style_class_name('bms-popup-blurred') && s.actor?.visible);
            }})()""")
            check(f"Blur My Shell renders the secondary {role} popup", True)
        capture(f"{role}.png")
        evaluate(f"(Main.panel.statusArea.{role}.menu.close(), true)")

        wait_for(f"!Main.panel.statusArea.{role}.menu._boxPointer.visible")
        if report["initial_monitor_count"] == 3:
            click(role, 1)
            wait_for(f"Main.panel.statusArea.{role}.menu.isOpen && Main.layoutManager.findMonitorForActor(Main.panel.statusArea.{role}.menu._boxPointer)?.index === app._panels[1].monitorIndex")
            check(f"{role} opens on the third display", True)
            evaluate(f"(Main.panel.statusArea.{role}.menu.close(), true)")
            wait_for(f"!Main.panel.statusArea.{role}.menu._boxPointer.visible")
        evaluate(f"(Main.panel.statusArea.{role}.menu.open(), true)")
        wait_for(f"Main.layoutManager.findMonitorForActor(Main.panel.statusArea.{role}.menu._boxPointer)?.index === Main.layoutManager.primaryIndex")
        check(f"{role} returns to primary display", True)
        evaluate(f"(Main.panel.statusArea.{role}.menu.close(), true)")
        wait_for(f"!Main.panel.statusArea.{role}.menu._boxPointer.visible")
    was_visible = evaluate("Main.overview.visible")
    click("activities")
    wait_for("!Main.overview.visible" if was_visible else "Main.overview.visible")
    check("clicking Activities toggles overview", True)
    if was_visible:
        evaluate("(Main.overview.show(), true)")
        wait_for("Main.overview.visible")
    check("secondary panel follows overview styling", evaluate(
        "app._panels[0].panel.has_style_pseudo_class('overview')"))
    evaluate("(Main.overview.hide(), true)")
    wait_for("!Main.overview.visible")

    same_size = """app._panels.every(p => Object.values(p.panel.statusArea).every(
        ({child}) => child.width === child.source.width && child.height === child.source.height))"""
    evaluate("(Main.overview.showApps(), true)")
    wait_for("Main.overview.visible && !Main.overview.animationInProgress")
    evaluate("(Main.overview.hide(), true)")
    wait_for("!Main.overview.visible")
    wait_for(same_size)
    check("clones match the primary controls after leaving the app grid", True)

    evaluate("(app._panels[0].panel.set_style('height: 48px;'), true)")
    wait_for("app._panels[0].panel.height === 48")
    wait_for(same_size)
    check("a taller secondary panel does not stretch the controls", True)
    evaluate("(app._panels[0].panel.set_style(null), true)")
    evaluate("(Main.panel.statusArea.dateMenu.width = 220, true)")
    wait_for("Main.panel.statusArea.dateMenu.width === 220 && " + same_size)
    evaluate("(Main.panel.statusArea.dateMenu.width = -1, true)")
    wait_for("Main.panel.statusArea.dateMenu.width !== 220 && " + same_size)
    check("resizing the clock preserves the allocated height", True)

    change_layout(scale=1.5)
    report["mixedScale"] = validate_panels("150% / 100% layout preserves panel geometry and struts")

    window_code = """
import gi
gi.require_version('Gtk', '4.0')
from gi.repository import Gtk
app = Gtk.Application(application_id='org.example.TopbarIntegration')
def activate(app):
    window = Gtk.ApplicationWindow(application=app, title='Topbar integration window')
    window.set_default_size(640, 480)
    window.set_child(Gtk.Label(label='GNOME virtual monitor test'))
    window.present()
app.connect('activate', activate)
app.run([])
"""
    window_process = subprocess.Popen(
        ["python3", "-c", window_code],
        env={**os.environ, "WAYLAND_DISPLAY": "wayland-0"},
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    wait_for("!!win")
    wait_for("win.get_compositor_private()?.mapped")
    evaluate("(win.activate(global.get_current_time()), win.move_to_monitor(app._panels[0].monitorIndex), true)")
    wait_for("win.get_monitor() === app._panels[0].monitorIndex")
    if shell_major < 49:
        evaluate("import('gi://Meta').then(({default: Meta}) => { global.topbarMaximizeFlags = Meta.MaximizeFlags.BOTH; return true; })")
        wait_for("global.topbarMaximizeFlags !== undefined")
        evaluate("(win.maximize(global.topbarMaximizeFlags), true)")
    else:
        evaluate("(win.maximize(), true)")
    wait_for("win?.maximized_vertically && win.get_monitor() === app._panels[0].monitorIndex")
    wait_for("win.get_frame_rect().y >= app._panels[0].actor.y + app._panels[0].actor.height")
    check("a real maximized Wayland window stays below the secondary bar", True)
    x, y = evaluate("app._panels[0].actor.get_transformed_position()")
    for _ in range(3):
        move_pointer(x + 240, y + 120)
    move_pointer(x + 240, y + 12)
    wait_for("global.stage.get_actor_at_pos(global.tbC.PickMode.REACTIVE, ...global.get_pointer().slice(0,2)) === app._panels[0].panel")
    time.sleep(0.3)
    pointer_button("PRESSED")
    for offset in range(30, 190, 30):
        move_pointer(x + 260, y + offset)
    pointer_button("RELEASED")
    wait_for("!win.maximized_vertically", timeout=4)
    check("dragging the panel releases the maximized window", True)
    evaluate("(win.make_fullscreen(), true)")
    wait_for("win.is_fullscreen() && !app._panels[0].actor.visible")
    check("fullscreen hides the secondary bar", True)
    evaluate("(win.unmake_fullscreen(), true)")
    wait_for("!win.is_fullscreen() && app._panels[0].actor.visible")
    check("leaving fullscreen restores the secondary bar", True)

    capture("desktop.png")
    evaluate("(win.move_to_monitor(Main.layoutManager.primaryIndex), true)")
    wait_for("win.get_monitor() === Main.layoutManager.primaryIndex")
    evaluate("(win.make_fullscreen(), true)")
    wait_for("win.is_fullscreen() && !Main.layoutManager.panelBox.visible")
    check("secondary panel remains visible during primary fullscreen", evaluate(
        "app._panels[0].actor.visible && app._panels[0].panel.statusArea.dateMenu.mapped"))
    capture("primary-fullscreen.png")
    click("dateMenu")
    time.sleep(0.5)
    wait_for("Main.panel.statusArea.dateMenu.menu.isOpen && Main.layoutManager.findMonitorForActor(Main.panel.statusArea.dateMenu.menu._boxPointer)?.index === app._panels[0].monitorIndex")
    check("calendar works during primary fullscreen", True)
    evaluate("(Main.panel.statusArea.dateMenu.menu.close(), win.unmake_fullscreen(), true)")
    wait_for("Main.layoutManager.panelBox.visible")


    window_process.terminate()
    window_process.wait(timeout=5)
    window_process = None
    change_layout(scale=1.5, primary=1)
    report["switchedPrimary"] = validate_panels("changing primary monitor rebuilds the secondary panel")
    change_layout(count=1)
    wait_for("app._panels.length === 0")
    check("single-monitor layout removes secondary panels", True)
    change_layout()
    validate_panels("restoring two monitors recreates the secondary panel")

    report["additional_layouts"] = {}
    for arrangement in ("stacked", "secondary-left"):
        change_layout(scale=1.5, arrangement=arrangement)
        report["additional_layouts"][arrangement] = validate_panels(
            f"{arrangement} monitors preserve panels and work areas")
    if report["initial_monitor_count"] == 3:
        change_layout(count=3)
        report["additional_layouts"]["three-monitors"] = validate_panels(
            "three monitors create two independent secondary panels")
    change_layout()
    validate_panels("horizontal layout restored after topology tests")

    evaluate("import('resource:///org/gnome/shell/ui/messageTray.js').then(({Source}) => { global.topbarLifecycleSource = new Source({title: 'Top Bar lifecycle test'}); Main.messageTray.add(global.topbarLifecycleSource); return true; })")
    evaluate("(global.topbarLifecycleSource.notify('count'), true)")

    evaluate("(() => { for (let i = 0; i < 3; i++) app._rebuildPanels(); return true; })()")
    validate_panels("rapid panel rebuilds preserve panel geometry")

    for cycle in range(stress_cycles):
        role = ("dateMenu", "quickSettings")[cycle % 2]
        evaluate(f"(app._panels[0].panel.statusArea.{role}.emit('clicked', 1), true)")
        wait_for(f"Main.panel.statusArea.{role}.menu.isOpen")
        evaluate(f"Main.extensionManager.disableExtension({json.dumps(UUID)})")
        wait_for("ext.state === 2 && app._panels.length === 0")
        check(f"disable cycle {cycle + 1} removes panels and chrome", evaluate(
            "Main.layoutManager._trackedActors.every(a => !a.actor.has_style_class_name('topbar-all-monitors-panel-box'))"))
        check(f"disable cycle {cycle + 1} restores the primary menu", evaluate(
            f"!Main.panel.statusArea.{role}.menu.isOpen && Main.panel.statusArea.{role}.menu.sourceActor === Main.panel.statusArea.{role}"))
        if test_blur:
            wait_for("global.blur_my_shell._panel_blur.actors_list.length === 1")
            check(f"disable cycle {cycle + 1} removes secondary blur records", True)
        evaluate("(Main.messageTray.emit('queue-changed'), global.topbarLifecycleSource.notify('count'), Main.sessionMode.emit('updated'), true)")
        evaluate("import('gi://Shell').then(({default: Shell}) => { Shell.AppSystem.get_default().emit('installed-changed'); return true; })")
        evaluate(f"Main.extensionManager.enableExtension({json.dumps(UUID)})")
        validate_panels(f"enable cycle {cycle + 1} restores exactly one secondary panel")

    evaluate("(global.topbarLifecycleSource.destroy(), true)")

    check("extension manager reports ACTIVE without an error", evaluate("ext.state === 1 && !ext.error"))
    report["final"] = snapshot()
    if test_blur:
        capture("blur-static.png")
        evaluate("(global.blur_my_shell.getSettings('org.gnome.shell.extensions.blur-my-shell.panel').set_boolean('static-blur', false), true)")
        wait_for("global.blur_my_shell._panel_blur.actors_list.length === Main.layoutManager.monitors.length && global.blur_my_shell._panel_blur.actors_list.every(a => !a.static_blur)")
        validate_blur("dynamic panel blur")
        capture("blur-dynamic.png")
        evaluate("Main.extensionManager.disableExtension('blur-my-shell@aunetx')")
        wait_for("Main.extensionManager.lookup('blur-my-shell@aunetx').state === 2")
        check("disabling Blur My Shell keeps the native secondary panels", evaluate(
            "ext.state === 1 && app._panels.every(p => p.actor.get_children().length === 1)"))
        evaluate("Main.extensionManager.enableExtension('blur-my-shell@aunetx')")
        validate_blur("re-enabling Blur My Shell after native panels")
        evaluate("(global.blur_my_shell.getSettings('org.gnome.shell.extensions.blur-my-shell.panel').set_boolean('static-blur', true), true)")
        wait_for("global.blur_my_shell._panel_blur.actors_list.length === Main.layoutManager.monitors.length && global.blur_my_shell._panel_blur.actors_list.every(a => a.static_blur)")
        validate_blur("restoring static panel blur")
    # Asynchronous native callbacks can fail without marking the extension ERROR.
    # Do not certify a build solely from the extension manager's state.
    time.sleep(1)
    shell_log = (results_dir / "shell.log").read_text()
    check("Shell log has no JavaScript errors or disposed-object criticals",
          all(marker not in shell_log for marker in
              ("JS ERROR:", "-CRITICAL", "Spurious clutter_actor_allocate", "Shader compilation failed")))
    check("no allocation warnings for secondary panels or their clones",
          not any("Clutter-WARNING" in line and ("SecondaryPanel" in line or "ClutterClone" in line)
                  for line in shell_log.splitlines()))
    report["passed"] = True
except Exception as error:
    report["passed"] = False
    report["failure"] = str(error)
    raise
finally:
    if window_process is not None:
        window_process.terminate()
        window_process.wait(timeout=5)
    (results_dir / "result.json").write_text(json.dumps(report, indent=2) + "\n")
