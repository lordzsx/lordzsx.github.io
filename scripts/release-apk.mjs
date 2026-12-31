// After `./gradlew assembleRelease`: puts the new APK on the site and announces it in
// my-zord.json, which installed apps read to update themselves (UpdateJob.java).
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'

const root = new URL('..', import.meta.url)
const out = new URL('android/app/build/outputs/apk/release/', root)
const { elements: [built] } = JSON.parse(await readFile(new URL('output-metadata.json', out), 'utf8'))
const apk = await readFile(new URL(built.outputFile, out))
if (built.outputFile.includes('unsigned')) throw new Error('This APK is not signed: set MYZORD_KEYSTORE_PROPERTIES')
const before = JSON.parse(await readFile(new URL('my-zord.json', root), 'utf8').catch(() => '{"versionCode":0}'))
if (built.versionCode <= before.versionCode) throw new Error(`versionCode ${built.versionCode} must be higher than ${before.versionCode}`)

const sha256 = createHash('sha256').update(apk).digest('hex')
await writeFile(new URL('my-zord.apk', root), apk)
await writeFile(new URL('my-zord.json', root), `${JSON.stringify({ versionCode: built.versionCode, versionName: built.versionName, size: apk.length, sha256 }, null, 2)}\n`)
const page = new URL('src/lib/installApp.js', root)
await writeFile(page, (await readFile(page, 'utf8')).replace(/SELF_APK_SIZE = \d+/, `SELF_APK_SIZE = ${apk.length}`))
console.log(`my-zord.apk ${built.versionName} (${built.versionCode}), ${apk.length} bytes`)
