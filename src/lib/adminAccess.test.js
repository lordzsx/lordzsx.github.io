import test from 'node:test';
import assert from 'node:assert/strict';
import { assignableRoles, builtInRole, canManage, effectiveRole, isSiteManager, sectionsFor } from './adminAccess.js';

const p = (id, admin_role, extra = {}) => ({ id, admin_role, role: builtInRole(admin_role), ...extra });

test('ordinary, unknown and suspended accounts get no sections at all', () => {
  for (const x of [null, undefined, {}, p(1, 'user'), p(1, 'user', { permissions: ['users.view'] }), p(1, 'owner', { suspended: true }), p(1, 'moderator'), p(1, 'constructor'), p(1, 'moderator', { suspended: true, permissions: ['users.view'] })]) {
    assert.deepEqual(sectionsFor(x), []);
  }
});

test('managers get everything, a moderator only what was granted', () => {
  for (const r of ['admin', 'super_admin', 'owner']) assert.equal(sectionsFor(p(1, r)).length, 6);
  assert.deepEqual(sectionsFor(p(1, 'moderator', { permissions: ['audit.view', 'users.manage'] })), ['log']);
  assert.ok(!isSiteManager({ role: 'admin', admin_role: 'moderator' }));
  assert.equal(effectiveRole({ role: 'admin', adminRole: 'user' }), 'admin');
});

test('nobody manages themselves, an equal or a superior', () => {
  const [owner, sup, adm, usr] = [p(1, 'owner'), p(2, 'super_admin'), p(3, 'admin'), p(4, 'user')];
  assert.ok(canManage(owner, sup) && canManage(sup, adm) && canManage(adm, usr));
  assert.ok(!canManage(adm, sup) && !canManage(adm, p(5, 'admin')) && !canManage(owner, owner) && !canManage(usr, usr));
  assert.ok(!canManage(p(3, 'admin', { suspended: true }), usr));
  assert.deepEqual(assignableRoles(adm).sort(), ['moderator', 'user']);
  assert.deepEqual(assignableRoles(p(3, 'admin', { suspended: true })), []);
  assert.deepEqual(assignableRoles(p(6, 'moderator')), []);
});
