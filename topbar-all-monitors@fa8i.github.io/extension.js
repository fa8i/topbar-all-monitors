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
        Main.layoutManager.connectObject(
            'startup-complete', () => this._rebuildPanels(),
            'monitors-changed', () => this._onMonitorsChanged(), this);
        this._rebuildPanels();
    }

    disable() {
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
            if (monitor.index !== layout.primaryIndex)
                this._panels.push(new SecondaryPanelBox(monitor));
        }
    }

    _destroyPanels() {
        for (const box of this._panels)
            box.destroy();
        this._panels = [];
    }
}
