import test from 'node:test';
import assert from 'node:assert/strict';
import { enterToSend } from './enterToSend.js';

const press = (over = {}) => ({ key: 'Enter', nativeEvent: {}, prevented: false, preventDefault() { this.prevented = true; }, currentTarget: {}, ...over });

test('Enter sends once and adds no line', () => {
  let sent = 0;
  const event = press();
  enterToSend(() => { sent += 1; })(event);
  assert.equal(sent, 1);
  assert.equal(event.prevented, true);
});

test('Shift+Enter, other keys and a word still being composed are left alone', () => {
  let sent = 0;
  const handler = enterToSend(() => { sent += 1; });
  for (const over of [{ shiftKey: true }, { key: 'a' }, { nativeEvent: { isComposing: true } }, { keyCode: 229 }]) {
    const event = press(over);
    handler(event);
    assert.equal(event.prevented, false);
  }
  assert.equal(sent, 0);
});

test('without a send function the surrounding form is submitted', () => {
  let submitted = 0;
  enterToSend()(press({ currentTarget: { form: { requestSubmit: () => { submitted += 1; } } } }));
  assert.equal(submitted, 1);
});
