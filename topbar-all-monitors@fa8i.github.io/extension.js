// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.

import GLib from 'gi://GLib';
import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {SecondaryPanel} from './panel.js';

class SecondaryPanelBox {
    constructor(monitor) {
        this.monitorIndex = monitor.index;
        this.panel = new SecondaryPanel(monitor.index);
        this.actor = new St.BoxLayout({
            style_class: 'topbar-all-monitors-panel-box',
            clip_to_allocation: true,
            x: monitor.x,
            y: monitor.y,
            width: monitor.width,
        });
        this.actor.add_child(this.panel);
        this._publishIdleId = 0;
        this.panel.connectObject('allocated', () => this._queuePublish(), this.actor);
        Main.layoutManager.addChrome(this.actor);
    }

    _queuePublish() {
        if (this._publishIdleId)
            return;

        // Blur My Shell checks the monitor as soon as it finds panelBox.
        this._publishIdleId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._publishIdleId = 0;
            if (this.panel.has_allocation() &&
                Main.layoutManager.findMonitorForActor(this.panel)?.index === this.monitorIndex) {
                this.panel.disconnectObject(this.actor);
                this.actor.name = 'panelBox';
                Main.layoutManager.untrackChrome(this.actor);
                Main.layoutManager.trackChrome(this.actor, {
                    affectsStruts: true,
                    trackFullscreen: true,
                });
            }
            return GLib.SOURCE_REMOVE;
        });
    }

    destroy() {
        this.panel.disconnectObject(this.actor);
        if (this._publishIdleId)
            GLib.Source.remove(this._publishIdleId);
        // Finish pending layout before detaching the box.
        this.actor.get_allocation_box();
        this.actor.hide();
        Main.layoutManager.untrackChrome(this.actor);
        this.actor.destroy();
        this.actor = null;
        this.panel = null;
    }
}

export default class TopBarAllMonitorsExtension extends Extension {
    enable() {
        this._panels = [];
        this._refreshId = 0;
        this._refreshPending = false;
        this._menus = ['dateMenu', 'quickSettings'].map(role => Main.panel.statusArea[role].menu);
        for (const menu of this._menus) {
            menu.connectObject('open-state-changed', (_menu, open) => {
                if (!open && this._refreshPending)
                    this._queueRefresh();
            }, this);
        }
        Main.overview.connectObject(
            'shown', () => this._queueRefresh(),
            'hidden', () => this._queueRefresh(), this);
        Main.screenShield?.connectObject('active-changed', () => {
            if (!Main.screenShield.active)
                this._queueRefresh();
        }, this);
        Main.layoutManager.connectObject(
            'startup-complete', () => this._rebuildPanels(),
            'monitors-changed', () => this._onMonitorsChanged(), this);
        this._rebuildPanels();
    }

    _queueRefresh() {
        this._refreshPending = true;
        if (this._refreshId)
            GLib.Source.remove(this._refreshId);
        // Recreate clones after the primary panel has settled. Reusing clones
        // across overview and lock transitions can leave stale paint geometry.
        this._refreshId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 250, () => {
            this._refreshId = 0;
            // Replacing a pressed button or an open menu source interrupts input.
            if (!Main.layoutManager._startingUp && !Main.screenShield?.active &&
                !this._menus.some(menu => menu.isOpen) &&
                !this._panels.some(box => Object.values(box.panel.statusArea).some(button => button.pressed))) {
                this._refreshPending = false;
                this._rebuildPanels();
            }
            return GLib.SOURCE_REMOVE;
        });
    }

    disable() {
        if (this._refreshId) {
            GLib.Source.remove(this._refreshId);
            this._refreshId = 0;
        }
        this._refreshPending = false;
        for (const menu of this._menus)
            menu.disconnectObject(this);
        this._menus = [];
        Main.overview.disconnectObject(this);
        Main.screenShield?.disconnectObject(this);
        Main.layoutManager.disconnectObject(this);
        global.stage.disconnectObject(this);
        this._destroyPanels();
    }

    _onMonitorsChanged() {
        this._destroyPanels();
        if (Main.layoutManager._startingUp)
            return;

        global.stage.disconnectObject(this);
        global.stage.connectObject('after-paint', () => {
            global.stage.disconnectObject(this);
            this._rebuildPanels();
        }, this);
        global.stage.queue_redraw();
    }

    _rebuildPanels() {
        this._destroyPanels();
        const layout = Main.layoutManager;
        if (layout._startingUp)
            return;

        for (const monitor of layout.monitors) {
            if (monitor.index === layout.primaryIndex)
                continue;
            const box = new SecondaryPanelBox(monitor);
            for (const button of Object.values(box.panel.statusArea)) {
                button.connectObject('notify::pressed', () => {
                    if (!button.pressed && this._refreshPending)
                        this._queueRefresh();
                }, this);
            }
            this._panels.push(box);
        }
    }

    _destroyPanels() {
        for (const box of this._panels)
            box.destroy();
        this._panels = [];
    }
}
