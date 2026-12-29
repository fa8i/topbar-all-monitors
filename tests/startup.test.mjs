import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

// Exercise the real extension lifecycle without requiring a running Shell.
const source = readFileSync(new URL(
    '../topbar-all-monitors@fa8i.github.io/extension.js', import.meta.url
), 'utf8').replace(/^import .*;\n/gm, '').replace('export default class', 'class');
class Signals {
    handlers = [];

    connectObject(...args) {
        const owner = args.pop();
        for (let i = 0; i < args.length; i += 2)
            this.handlers.push({name: args[i], callback: args[i + 1], owner});
    }

    disconnectObject(owner) {
        this.handlers = this.handlers.filter(handler => handler.owner !== owner);
    }

    emit(name, ...args) {
        for (const handler of [...this.handlers]) {
            if (handler.name === name)
                handler.callback(this, ...args);
        }
    }
}

class Actor extends Signals {
    children = [];

    constructor(properties = {}) {
        super();
        Object.assign(this, properties);
    }

    add_child(actor) { this.children.push(actor); }
    has_allocation() { return this.allocated ?? false; }
    get_allocation_box() { this.children[0].vfunc_allocate(); }
    hide() { this.visible = false; }
    destroy() { this.destroyed = true; this.emit('destroy'); }
}

function createShell(startingUp) {
    const idleCallbacks = new Map();
    const timeouts = new Map();
    let nextIdleId = 1;
    function flushIdle() {
        for (const [id, callback] of idleCallbacks) {
            idleCallbacks.delete(id);
            callback();
        }
    }
    const layoutManager = Object.assign(new Signals(), {
        _startingUp: startingUp,
        primaryIndex: 0,
        monitors: [
            {index: 0, x: 0, y: 100, width: 1600, height: 900},
            {index: 1, x: 1600, y: 0, width: 2400, height: 1350},
        ],
        panelBox: new Actor(),
        chrome: new Set(),
        chromeParams: new Map(),
        struts: new Set(),
        addChrome(actor, params = {}) {
            // A styling extension can discover an actor as soon as it is added.
            assert.equal(actor.children.length, 1, 'publish a fully assembled panel');
            const [panel] = actor.children;
            const monitor = this.monitors[panel._monitorIndex];
            assert.equal(actor.x, monitor.x);
            assert.equal(actor.y, monitor.y);
            assert.equal(actor.width, monitor.width);
            assert.notEqual(actor.name, 'panelBox', 'unallocated panels are not discoverable');
            this.chrome.add(actor);
            actor.connectObject('destroy', () => this.removeChrome(actor), this);
            this.chromeParams.set(actor, params);
        },
        removeChrome(actor) {
            this.chrome.delete(actor);
            this.struts.delete(actor);
        },
        untrackChrome() {},
        trackChrome(actor, params) {
            assert.equal(actor.name, 'panelBox');
            assert.equal(actor.children[0].has_allocation(), true);
            assert.equal(params.affectsStruts, true);
            assert.equal(params.trackFullscreen, true);
            this.struts.add(actor);
        },
        findMonitorForActor(actor) {
            return this.monitors[actor.has_allocation() ? actor._monitorIndex : this.primaryIndex];
        },
        allocatePanels() {
            for (const box of this.chrome) {
                box.allocated = true;
                const [panel] = box.children;
                panel.allocated = true;
                panel.vfunc_allocate();
            }
            flushIdle();
        },
    });
    const stage = Object.assign(new Signals(), {queue_redraw() {}});
    const menus = [new Signals(), new Signals()];
    for (const menu of menus) {
        menu.isOpen = false;
        menu.setOpen = open => {
            menu.isOpen = open;
            menu.emit('open-state-changed', open);
        };
    }
    const overview = new Signals();
    const screenShield = Object.assign(new Signals(), {active: false});
    function flushTimeouts() {
        for (const [id, callback] of [...timeouts]) {
            timeouts.delete(id);
            callback();
        }
    }
    const context = vm.createContext({
        global: {stage},
        Main: {layoutManager, overview, screenShield,
            panel: {statusArea: {dateMenu: {menu: menus[0]}, quickSettings: {menu: menus[1]}}}},
        Extension: class {},
        St: {BoxLayout: Actor},
        SecondaryPanel: class extends Actor {
            constructor(index) {
                super({_monitorIndex: index});
                this.statusArea = Object.fromEntries(['activities', 'dateMenu', 'quickSettings']
                    .map(role => [role, new Actor({pressed: false})]));
            }
            vfunc_allocate() { this.emit('allocated'); }
        },
        GLib: {
            idle_add(_priority, callback) {
                const id = nextIdleId++;
                idleCallbacks.set(id, callback);
                return id;
            },
            timeout_add(_priority, delay, callback) {
                assert.equal(delay, 250);
                const id = nextIdleId++;
                timeouts.set(id, callback);
                return id;
            },
            PRIORITY_DEFAULT: 0,
            Source: {remove(id) { idleCallbacks.delete(id); timeouts.delete(id); }},
            SOURCE_REMOVE: false,
            PRIORITY_DEFAULT_IDLE: 200,
        },
    });
    const extension = vm.runInContext(
        `${source}\nnew TopBarAllMonitorsExtension();`, context
    );
    return {extension, layoutManager, flushIdle, idleCallbacks, stage,
        overview, screenShield, timeouts, flushTimeouts, menus};
}

test('startup and early monitor changes wait for stable stage coordinates', () => {
    const {extension, layoutManager} = createShell(true);
    extension.enable();
    layoutManager.emit('monitors-changed');
    assert.equal(layoutManager.chrome.size, 0);

    layoutManager._startingUp = false;
    layoutManager.emit('startup-complete');
    assert.equal(layoutManager.chrome.size, 1);
    assert.equal([...layoutManager.chrome][0].width, 2400);
    layoutManager.allocatePanels();
    assert.equal([...layoutManager.chrome][0].name, 'panelBox');
    extension.disable();
});

test('disable before startup completes cancels deferred panel creation', () => {
    const {extension, layoutManager} = createShell(true);
    extension.enable();
    extension.disable();
    layoutManager._startingUp = false;
    layoutManager.emit('startup-complete');
    layoutManager.emit('monitors-changed');
    assert.equal(layoutManager.chrome.size, 0);
    assert.equal(layoutManager.handlers.length, 0);
});

test('enable after startup, change primary monitor, disable and re-enable', () => {
    const {extension, layoutManager, stage} = createShell(false);
    extension.enable();
    const original = [...layoutManager.chrome][0];
    assert.equal(original.width, 2400);

    layoutManager.primaryIndex = 1;
    layoutManager.emit('monitors-changed');
    assert.equal(original.visible, false);
    stage.emit('after-paint');
    assert.equal(original.destroyed, true);
    assert.equal(layoutManager.chrome.size, 1);
    assert.equal([...layoutManager.chrome][0].width, 1600);

    extension.disable();
    assert.equal(layoutManager.chrome.size, 0);
    extension.enable();
    assert.equal(layoutManager.chrome.size, 1);
    extension.disable();
});

test('disconnecting the secondary monitor removes its panel', () => {
    const {extension, layoutManager, stage} = createShell(false);
    extension.enable();
    layoutManager.monitors.pop();
    layoutManager.emit('monitors-changed');
    stage.emit('after-paint');
    assert.equal(layoutManager.chrome.size, 0);
    extension.disable();
});

test('styling discovery waits for allocation even when enabled after startup', () => {
    const {extension, layoutManager, flushIdle} = createShell(false);
    extension.enable();
    const box = [...layoutManager.chrome][0];
    const [panel] = box.children;
    panel.vfunc_allocate();
    flushIdle();
    assert.notEqual(box.name, 'panelBox');
    assert.equal(layoutManager.findMonitorForActor(panel).index, 0);

    layoutManager.allocatePanels();
    assert.equal(box.name, 'panelBox');
    assert.equal(layoutManager.findMonitorForActor(panel).index, 1);
    assert.equal(panel.handlers.length, 0, 'allocation listener is removed after publication');
    extension.disable();
});

test('disable cancels publication queued by an allocation notification', () => {
    const {extension, layoutManager, idleCallbacks, flushIdle} = createShell(false);
    extension.enable();
    const box = [...layoutManager.chrome][0];
    box.children[0].vfunc_allocate();
    assert.equal(idleCallbacks.size, 1);
    extension.disable();
    assert.equal(idleCallbacks.size, 0);
    flushIdle();
    assert.notEqual(box.name, 'panelBox');
    assert.equal(layoutManager.chrome.size, 0);
});

test('struts are reserved only once the panel is discoverable', () => {
    const {extension, layoutManager, stage} = createShell(false);
    extension.enable();
    const box = [...layoutManager.chrome][0];
    // Blur My Shell looks for panelBox on workareas-changed, so reserving
    // space before the rename would hide the panel from it.
    assert.equal(layoutManager.chromeParams.get(box).affectsStruts, undefined);
    layoutManager.allocatePanels();
    assert.equal(layoutManager.struts.has(box), true);
    extension.disable();
});

test('publication retries after a relayout that keeps the same allocation', () => {
    const {extension, layoutManager, flushIdle} = createShell(false);
    extension.enable();
    const box = [...layoutManager.chrome][0];
    const [panel] = box.children;
    box.allocated = panel.allocated = true;
    panel.vfunc_allocate();
    // Another relayout is queued before the idle runs.
    box.allocated = panel.allocated = false;
    flushIdle();
    assert.notEqual(box.name, 'panelBox');

    // The relayout ends with the same geometry: no notify::allocation.
    box.allocated = panel.allocated = true;
    panel.vfunc_allocate();
    flushIdle();
    assert.equal(box.name, 'panelBox');
    assert.equal(layoutManager.struts.has(box), true);
    extension.disable();
});

test('publication waits for the panel to be detected on its own monitor', () => {
    const {extension, layoutManager, flushIdle} = createShell(false);
    extension.enable();
    const box = [...layoutManager.chrome][0];
    const [panel] = box.children;
    const findMonitorForActor = layoutManager.findMonitorForActor;
    layoutManager.findMonitorForActor = () => layoutManager.monitors[0];
    box.allocated = panel.allocated = true;
    panel.vfunc_allocate();
    flushIdle();
    assert.notEqual(box.name, 'panelBox');
    assert.equal(layoutManager.struts.has(box), false);

    layoutManager.findMonitorForActor = findMonitorForActor;
    panel.vfunc_allocate();
    flushIdle();
    assert.equal(box.name, 'panelBox');
    assert.equal(layoutManager.struts.has(box), true);
    extension.disable();
});

test('monitor changes coalesce and disabling cancels a queued rebuild', () => {
    const {extension, layoutManager, stage} = createShell(false);
    extension.enable();
    layoutManager.emit('monitors-changed');
    layoutManager.emit('monitors-changed');
    assert.equal(stage.handlers.length, 1);
    extension.disable();
    assert.equal(stage.handlers.length, 0);
    stage.emit('after-paint');
    assert.equal(layoutManager.chrome.size, 0);
});

test('flushing a pending layout during teardown cannot queue another idle', () => {
    const {extension, idleCallbacks} = createShell(false);
    extension.enable();
    extension.disable();
    assert.equal(idleCallbacks.size, 0);
});


test('refresh replaces stale panels after overview transitions and unlock', () => {
    const {extension, layoutManager, overview, screenShield, flushTimeouts} = createShell(false);
    extension.enable();
    flushTimeouts();
    for (const signal of ['shown', 'hidden', 'active-changed']) {
        const previous = [...layoutManager.chrome][0];
        (signal === 'active-changed' ? screenShield : overview).emit(signal);
        assert.equal(previous.destroyed, undefined, 'wait for primary panel geometry');
        flushTimeouts();
        assert.equal(previous.destroyed, true);
        assert.equal(layoutManager.chrome.size, 1);
        assert.notEqual([...layoutManager.chrome][0], previous);
        layoutManager.allocatePanels();
        assert.equal(layoutManager.struts.has([...layoutManager.chrome][0]), true);
    }
    extension.disable();
});

test('refresh coalesces transitions and never recreates panels while locked', () => {
    const {extension, layoutManager, overview, screenShield, timeouts, flushTimeouts} = createShell(false);
    extension.enable();
    overview.emit('shown');
    overview.emit('hidden');
    assert.equal(timeouts.size, 1);
    screenShield.active = true;
    screenShield.emit('active-changed');
    const previous = [...layoutManager.chrome][0];
    flushTimeouts();
    assert.equal(previous.destroyed, undefined);
    assert.equal(timeouts.size, 0);
    screenShield.active = false;
    screenShield.emit('active-changed');
    flushTimeouts();
    assert.equal(previous.destroyed, true);
    extension.disable();
});

test('enable during unlock refreshes after the shield becomes inactive', () => {
    const {extension, layoutManager, screenShield, flushTimeouts} = createShell(false);
    screenShield.active = true;
    extension.enable();
    const previous = [...layoutManager.chrome][0];
    flushTimeouts();
    assert.equal(previous.destroyed, undefined);
    screenShield.active = false;
    screenShield.emit('active-changed');
    flushTimeouts();
    assert.equal(previous.destroyed, true);
    extension.disable();
});

test('disable cancels refresh and disconnects overview and shield signals', () => {
    const {extension, layoutManager, overview, screenShield, timeouts, flushTimeouts} = createShell(false);
    extension.enable();
    overview.emit('shown');
    assert.equal(timeouts.size, 1);
    extension.disable();
    assert.equal(timeouts.size, 0);
    assert.equal(overview.handlers.length, 0);
    assert.equal(screenShield.handlers.length, 0);
    overview.emit('hidden');
    screenShield.emit('active-changed');
    flushTimeouts();
    assert.equal(layoutManager.chrome.size, 0);
    extension.enable();
    assert.equal(overview.handlers.length, 2);
    assert.equal(screenShield.handlers.length, 1);
    extension.disable();
});


test('normal enable does not queue a refresh that could close a newly opened menu', () => {
    const {extension, timeouts} = createShell(false);
    extension.enable();
    assert.equal(timeouts.size, 0);
    extension.disable();
});


test('refresh waits for open menus to close without polling or destroying their source', () => {
    const {extension, layoutManager, overview, menus, timeouts, flushTimeouts} = createShell(false);
    extension.enable();
    const previous = [...layoutManager.chrome][0];
    menus[0].setOpen(true);
    menus[1].setOpen(true);
    overview.emit('hidden');
    flushTimeouts();
    assert.equal(previous.destroyed, undefined);
    assert.equal(timeouts.size, 0, 'wait on menu signals instead of polling');
    menus[0].setOpen(false);
    flushTimeouts();
    assert.equal(previous.destroyed, undefined, 'the other menu is still open');
    menus[1].setOpen(false);
    flushTimeouts();
    assert.equal(previous.destroyed, true);
    assert.equal(timeouts.size, 0);
    menus[0].setOpen(true);
    menus[0].setOpen(false);
    assert.equal(timeouts.size, 0, 'ordinary menu closure does not refresh');
    extension.disable();
    assert.ok(menus.every(menu => menu.handlers.length === 0));
});

test('disable drops a refresh deferred by an open menu', () => {
    const {extension, layoutManager, overview, menus, timeouts, flushTimeouts} = createShell(false);
    extension.enable();
    menus[0].setOpen(true);
    overview.emit('hidden');
    flushTimeouts();
    extension.disable();
    menus[0].setOpen(false);
    assert.equal(timeouts.size, 0);
    assert.equal(layoutManager.chrome.size, 0);
    assert.ok(menus.every(menu => menu.handlers.length === 0));
});


test('refresh waits for a pressed button to release before replacing its panel', () => {
    const {extension, layoutManager, overview, timeouts, flushTimeouts} = createShell(false);
    extension.enable();
    const previous = [...layoutManager.chrome][0];
    const button = previous.children[0].statusArea.dateMenu;
    button.pressed = true;
    overview.emit('hidden');
    flushTimeouts();
    assert.equal(previous.destroyed, undefined, 'do not interrupt a click between press and release');
    assert.equal(timeouts.size, 0);
    button.pressed = false;
    button.emit('notify::pressed');
    flushTimeouts();
    assert.equal(previous.destroyed, true);
    extension.disable();
});
