// After `./gradlew assembleRelease`: puts the new APK on the site and announces it in
// my-zord.json, which installed apps read to update themselves (Updates.java).
// The notes people see and the forced-update switch come from android/release.json.
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'

const root = new URL('..', import.meta.url)
const out = new URL('android/app/build/outputs/apk/release/', root)
const { elements: [built] } = JSON.parse(await readFile(new URL('output-metadata.json', out), 'utf8'))
const apk = await readFile(new URL(built.outputFile, out))
if (built.outputFile.includes('unsigned')) throw new Error('This APK is not signed: set MYZORD_KEYSTORE_PROPERTIES')
const before = JSON.parse(await readFile(new URL('my-zord.json', root), 'utf8').catch(() => '{"versionCode":0}'))
if (built.versionCode <= before.versionCode) throw new Error(`versionCode ${built.versionCode} must be higher than ${before.versionCode}`)

const { versionCode: noted, releaseNotes, forceUpdate = false } = JSON.parse(await readFile(new URL('android/release.json', root), 'utf8'))
if (noted !== built.versionCode) throw new Error(`android/release.json still describes versionCode ${noted}: write the notes for ${built.versionCode}`)
if (!releaseNotes?.length) throw new Error('android/release.json has no releaseNotes')

const sha256 = createHash('sha256').update(apk).digest('hex')
await writeFile(new URL('my-zord.apk', root), apk)
await writeFile(new URL('my-zord.json', root), `${JSON.stringify({ versionCode: built.versionCode, versionName: built.versionName, apkUrl: 'https://lordzsx.github.io/my-zord.apk', size: apk.length, sha256, forceUpdate, releaseNotes }, null, 2)}\n`)
const page = new URL('src/lib/installApp.js', root)
await writeFile(page, (await readFile(page, 'utf8')).replace(/SELF_APK_SIZE = \d+/, `SELF_APK_SIZE = ${apk.length}`))
console.log(`my-zord.apk ${built.versionName} (${built.versionCode}), ${apk.length} bytes`)
