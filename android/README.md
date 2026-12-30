# My Zord for Android

A small Trusted Web Activity: it opens https://lordzsx.github.io full screen in
the phone's own browser engine. Site updates reach the app by themselves; a new
APK is only needed when something in this folder changes.

- `/.well-known/assetlinks.json` holds the fingerprint of the signing key. If it
  is missing or wrong, the app opens with a browser bar on top.
- The signing key is **not** in this repository. Every update must be signed
  with the same key, or phones refuse to install it over the old version.
- To release: raise `versionCode` and `versionName` in `app/build.gradle`, then
  `MYZORD_KEYSTORE_PROPERTIES=/path/to/keystore.properties ./gradlew assembleRelease`

The app runs on the phone's default browser engine, except when that engine
cannot show an app's notifications (Samsung Internet, Firefox, Edge): then it
uses Chrome if the phone has it (`MyZordApp.java`).
