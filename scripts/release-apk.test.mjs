import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const file = (name) => readFile(new URL(`../${name}`, import.meta.url))

// Installed apps refuse an APK that differs from its announcement, so updates would silently stop.
test('my-zord.json describes the APK on the site', async () => {
  const apk = await file('my-zord.apk')
  const said = JSON.parse(await file('my-zord.json'))
  assert.equal(said.size, apk.length)
  assert.equal(said.sha256, createHash('sha256').update(apk).digest('hex'))
  assert.ok(Number.isInteger(said.versionCode) && said.versionCode >= 5)
})
