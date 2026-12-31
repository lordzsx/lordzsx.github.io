# My Zord for Android

A small Trusted Web Activity: it opens https://lordzsx.github.io full screen in
the phone's own browser engine. Site updates reach the app by themselves; a new
APK is only needed when something in this folder changes.

- `/.well-known/assetlinks.json` holds the fingerprint of the signing key. If it
  is missing or wrong, the app opens with a browser bar on top.
- The signing key is **not** in this repository. Every update must be signed
  with the same key, or phones refuse to install it over the old version.
- To release:
  1. Raise `versionCode` and `versionName` in `app/build.gradle`.
  2. In `release.json` set the same `versionCode`, write `releaseNotes` in Arabic
     (people see them in the update window), and set `forceUpdate` to `true` only
     when older versions must stop working.
  3. `MYZORD_KEYSTORE_PROPERTIES=/path/to/keystore.properties ./gradlew assembleRelease`
  4. `node scripts/release-apk.mjs` from the repository root, then commit
     `my-zord.apk` and `my-zord.json` together.

## Updates inside the app

- `Updates.java` reads `/my-zord.json`, downloads the APK, checks its SHA-256 and
  hands it to Android. `apkUrl` may point to any https address, such as a GitHub
  Releases file. Keep `size` and `sha256`: versions 1.4 to 1.6 need them too.
- `StartActivity.java` opens the site and, on a plain opening, the update window
  (`UpdateActivity.java`): version, notes, Update now, Later (asks again after a
  day; no Later when forced). Links, messages and calls go straight in.
- `UpdateJob.java` does the same in the background a few times a day: silently
  while the screen is off on Android 12 and later once the owner allowed it to
  install apps, otherwise through a notification that opens the window.
- The app is opened by the old name `…trusted.LauncherActivity`, now an alias of
  `StartActivity`: do not rename it, or home-screen icons disappear.

The app runs on the phone's default browser engine, except when that engine
cannot show an app's notifications (Samsung Internet, Firefox, Edge): then it
uses Chrome if the phone has it (`MyZordApp.java`).

Notifications (`AlertService.java`): the site's web notifications arrive here
through the browser. Tags `chat-…` become the app's own message notifications,
tags `call-…` with two buttons ring as a phone call (`CallActivity.java`), and
everything else shows as the browser made it.

`Direct.java` gets calls and messages without the browser. It asks Google Play
services for an address over a connection (`Services.java`); do not go back to the
`com.google.iid.TOKEN_REQUEST` broadcast, which newer Play services can leave unanswered.
The call setup page (`myzord://calls`) shows whether the address was given, why
not, and when something last arrived this way.
