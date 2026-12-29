// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Graphene from 'gi://Graphene';
import Meta from 'gi://Meta';
import St from 'gi://St';

import * as Config from 'resource:///org/gnome/shell/misc/config.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const shellMajor = Number.parseInt(Config.PACKAGE_VERSION, 10);

function addButton(panel, role, alignment) {
    const source = Main.panel.statusArea[role];
    if (!source)
        return;

    // Keep a one-to-one copy instead of stretching the source allocation.
    const clone = new Clutter.Clone({
        source,
        x_align: Clutter.ActorAlign.CENTER,
        y_align: Clutter.ActorAlign.CENTER,
        x_expand: false,
        y_expand: false,
    });
    const sync = GObject.BindingFlags.SYNC_CREATE;
    source.bind_property('width', clone, 'width', sync);
    source.bind_property('height', clone, 'height', sync);
    const button = new St.Button({
        accessible_name: source.accessible_name,
        can_focus: true,
        x_align: alignment,
        x_expand: true,
        y_expand: true,
        child: clone,
    });
    source.bind_property('visible', button, 'visible', GObject.BindingFlags.SYNC_CREATE);
    panel.add_child(button);
    panel.statusArea[role] = button;

    if (role === 'activities') {
        button.connect('clicked', () => Main.overview.toggle());
        return;
    }

    // Fullscreen on the primary display can hide the original menu button.
    const menu = source.menu;
    const restore = () => {
        if (menu.sourceActor === button)
            menu.sourceActor = source;
    };
    menu.connectObject('open-state-changed', (_menu, open) => {
        if (!open)
            restore();
    }, button);
    button.connect('notify::mapped', () => {
        if (!button.mapped && menu.sourceActor === button)
            menu.close();
    });
    button.connect('clicked', () => {
        if (!menu.isOpen)
            menu.sourceActor = button;
        menu.toggle();
        if (!menu.isOpen)
            restore();
    });
}

function draggableWindow(index, x) {
    const workspace = global.workspace_manager.get_active_workspace();
    const windows = global.display.sort_windows_by_stacking(workspace.list_windows());
    return windows.reverse().find(win => {
        const rect = win.get_frame_rect();
        return win.get_monitor() === index && win.showing_on_its_workspace() &&
            win.get_window_type() !== Meta.WindowType.DESKTOP &&
            win.maximized_vertically && x > rect.x && x < rect.x + rect.width;
    });
}

function setupDrag(panel, index) {
    function drag(event) {
        if (Main.modalCount > 0 || global.stage.get_event_actor(event) !== panel)
            return Clutter.EVENT_PROPAGATE;

        const [x, y] = event.get_coords();
        const win = draggableWindow(index, x);
        if (!win)
            return Clutter.EVENT_PROPAGATE;

        const point = new Graphene.Point({x, y});
        const op = Meta.GrabOp.MOVING;
        if (shellMajor < 49)
            return win.begin_grab_op(op, event.get_device(), event.get_event_sequence(), event.get_time(), point);

        const backend = global.stage.get_context().get_backend();
        return win.begin_grab_op(op, backend.get_sprite(global.stage, event), event.get_time(), point);
    }

    if (shellMajor >= 50) {
        const gesture = new Clutter.ClickGesture({recognize_on_press: true});
        gesture.connect('recognize', () => drag(gesture.get_point_event(0)));
        panel.add_action_full('window-drag', Clutter.EventPhase.TARGET, gesture);
    } else {
        panel.connect('button-press-event', (_actor, event) =>
            event.get_button() === Clutter.BUTTON_PRIMARY && drag(event));
        panel.connect('touch-event', (_actor, event) =>
            event.type() === Clutter.EventType.TOUCH_BEGIN && drag(event));
    }
}

export const SecondaryPanel = GObject.registerClass({
    Signals: {allocated: {}},
}, class SecondaryPanel extends St.Widget {
    constructor(index) {
        super({
            name: 'panel',
            x_expand: true,
            reactive: true,
            layout_manager: new Clutter.BinLayout(),
        });
        this.statusArea = {};
        const sync = GObject.BindingFlags.SYNC_CREATE;
        Main.panel.bind_property('style-class', this, 'style-class', sync);
        Main.panel.bind_property('pseudo-class', this, 'pseudo-class', sync);
        addButton(this, 'activities', Clutter.ActorAlign.START);
        addButton(this, 'dateMenu', Clutter.ActorAlign.CENTER);
        addButton(this, 'quickSettings', Clutter.ActorAlign.END);
        setupDrag(this, index);
    }

    vfunc_allocate(box) {
        super.vfunc_allocate(box);
        // notify::allocation skips layouts that keep the same size.
        this.emit('allocated');
    }
});
