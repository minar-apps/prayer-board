# Release signing — steps for Musty (do this on your own computer)

**Do NOT create the release keystore on a shared machine or commit it to
git.** The keystore + its passwords are the app's identity: if they leak or
are lost, the app can never be updated under the same Play listing. Keep
the file and the passwords somewhere only you can reach (e.g. your password
manager + an encrypted backup).

## 1. Create the keystore (once, ever)

Needs a JDK (Android Studio bundles one: Android Studio → Settings →
Build → Build Tools → Gradle → Gradle JDK, or `keytool` from any JDK 17+).

```bash
keytool -genkeypair -v \
  -keystore ~/baitul-ghaffar-release.keystore \
  -alias baitul-ghaffar \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -storepass '<CHOOSE-A-STRONG-STORE-PASSWORD>' \
  -keypass '<CHOOSE-A-STRONG-KEY-PASSWORD>' \
  -dname "CN=Mustjab Qasim Kang, O=Baitul Ghaffar, L=Vaughan, ST=Ontario, C=CA"
```

Write down: the keystore path, the alias (`baitul-ghaffar`), both
passwords, and the validity date. Back the `.keystore` file up in two
places (e.g. password manager secure note + encrypted USB).

## 2. Tell Gradle about it (local only — never commit)

Create `android/keystore.properties` on the build machine (this file is
git-ignored by the `android/.gitignore` added in this stream):

```properties
storeFile=/home/musty/baitul-ghaffar-release.keystore
storePassword=<STORE-PASSWORD>
keyAlias=baitul-ghaffar
keyPassword=<KEY-PASSWORD>
```

Then add a `signingConfigs.release` block to `android/app/build.gradle`
reading that file — the coordinator applies this when the first signed
build is done (it is a 10-line, well-known snippet; not added here because
there is no keystore to point it at yet and an unpointed config breaks
every build).

## 3. Play App Signing (recommended, on by default)

When you upload the first AAB, Play Console enrols the app in Play App
Signing: Google holds the final signing key and your keystore becomes the
*upload* key. That means a lost upload key can be reset by Google, while a
lost final key cannot — another reason to use Play App Signing and keep
the upload keystore backed up anyway.

## 4. Build the signed bundle

```bash
cd android && ./gradlew :app:bundleRelease
# android/app/build/outputs/bundle/release/app-release.aab
```

Upload that `.aab` to Play Console → the closed-test track (see
`CLOSED_TEST_PLAN.md`). Do not upload an APK to production.

## What is NOT in the repo

No keystore, no password, no `keystore.properties`, no signing config.
If any of those ever appear in a diff, stop and remove them before pushing.
