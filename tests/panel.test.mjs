import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL(
    '../topbar-all-monitors@fa8i.github.io/panel.js', import.meta.url
), 'utf8').replace(/^import .*;\n/gm, '').split('function draggableWindow')[0];

class Actor {
    bindings = [];
    handlers = [];

    constructor(properties = {}) { Object.assign(this, properties); }
    connect(...args) { this.handlers.push(args); }
    connectObject(...args) { this.handlers.push(args); }
    bind_property(property, target, targetProperty) {
        this.bindings.push({property, target, targetProperty});
        target[targetProperty] = this[property];
    }
    change(property, value) {
        this[property] = value;
        for (const binding of this.bindings) {
            if (binding.property === property)
                binding.target[binding.targetProperty] = value;
        }
    }
}

function makeMirror() {
    const original = new Actor({width: 145, height: 32, visible: true,
        accessible_name: 'Date and time', menu: new Actor()});
    const panel = {statusArea: {}, add_child() {}};
    const context = vm.createContext({
        Config: {PACKAGE_VERSION: '50.1'},
        GObject: {BindingFlags: {SYNC_CREATE: 1}},
        Clutter: {Clone: Actor, ActorAlign: {CENTER: 'center'}},
        St: {Button: Actor},
        Main: {panel: {statusArea: {dateMenu: original}}},
    });
    const addButton = vm.runInContext(`${source}\naddButton;`, context);
    addButton(panel, 'dateMenu', 'center');
    return {original, button: panel.statusArea.dateMenu};
}

test('clones preserve source dimensions without expanding into the button', () => {
    const {original, button} = makeMirror();
    assert.equal(button.child.source, original);
    assert.equal(button.child.width, 145);
    assert.equal(button.child.height, 32);
    assert.equal(button.child.x_expand, false);
    assert.equal(button.child.y_expand, false);
    assert.equal(button.child.x_align, 'center');
    assert.equal(button.child.y_align, 'center');
});

test('clones follow changing source allocation and visibility', () => {
    const {original, button} = makeMirror();
    original.change('width', 172);
    original.change('height', 40);
    assert.equal(button.child.width, 172);
    assert.equal(button.child.height, 40);
    original.change('visible', false);
    assert.equal(button.visible, false);
    original.change('width', 145);
    original.change('height', 32);
    original.change('visible', true);
    assert.equal(button.child.width, 145);
    assert.equal(button.child.height, 32);
    assert.equal(button.visible, true);
});
