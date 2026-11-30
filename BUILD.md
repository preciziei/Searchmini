# Building the APK on GitHub Actions

This fork has been set up so the APK is built automatically on GitHub's servers — no Android Studio required.

## What the workflow does

`.github/workflows/build-apk.yml` runs on every push to `master` / `main`, every pull request, and on demand via the **Actions → Build APK → Run workflow** button.

It:
1. Spins up an `ubuntu-latest` runner.
2. Installs JDK 17 (Temurin) and the Android SDK, then runs the Gradle wrapper.
3. Runs `./gradlew assembleDebug` and `./gradlew assembleRelease`.
4. Uploads **two artifacts** you can download from the run page:
   - `app-debug-apk` — `app-debug.apk` (signed with the debug key, ready to install)
   - `app-release-apk` — `app-release.apk` when the signing secrets below are set, otherwise `app-release-unsigned.apk`

## How to use it

1. Create a new (empty) repository on GitHub, e.g. `Searchmini`.
   - Do **not** initialize it with a README / .gitignore / license — keep it empty.
2. Push this folder to that repository:
   ```bash
   git init
   git add .
   git commit -m "Initial commit — Searchmini webview app with GitHub Actions build"
   git branch -M main
   git remote add origin https://github.com/<your-user>/Searchmini.git
   git push -u origin main
   ```
3. Open the repo on GitHub → **Actions** tab → **Build APK** workflow → watch the run.
4. When the run finishes, scroll down to **Artifacts** and download the APK you want.

## Signing notes

The release keystore is not in the repo. The workflow decodes it from GitHub Actions secrets when they are set (Settings → Secrets and variables → Actions):

- `SEARCHMINI_KEYSTORE_BASE64` — output of `base64 -w0 your.keystore`
- `SEARCHMINI_KEYSTORE_PASSWORD`
- `SEARCHMINI_KEY_ALIAS`
- `SEARCHMINI_KEY_PASSWORD`

With those secrets, the artifact is a signed `app-release.apk`. If they are unset, `assembleRelease` still succeeds and uploads an unsigned `app-release-unsigned.apk`. The debug artifact stays installable.

## Local build (optional)

You don't need this — that's the whole point of the workflow — but if you want to build locally:

```bash
# Requires JDK 17 and Android SDK with platforms;android-34
./gradlew assembleDebug
./gradlew assembleRelease
```

Local release builds use the same four values as environment variables or in `~/.gradle/gradle.properties` (not the project's `gradle.properties`). Without `SEARCHMINI_KEYSTORE`, the release APK is unsigned.

The APKs land in `app/build/outputs/apk/{debug,release}/`.

## Customizing the app

- **Web URL**: edit `URL` (`https://www.google.com/ai`) in
  `app/src/main/java/com/searchmini/app/MainActivity.java`.
  Shared text uses `https://www.google.com/search?udm=50&q=...`.
- **In-app navigation**: `staysInApp()` in `MainActivity.java` keeps `/ai`,
  `udm=50` searches, follow-up `/search` queries, pagination, and Google
  sign-in/consent inside the WebView. Other links open in the browser.
- **App name**: edit `<string name="app_name">Searchmini</string>` in
  `app/src/main/res/values/strings.xml`.
- **App icon**: edit `app/src/main/res/drawable/ic_launcher_foreground.xml` (vector drawable)
  and regenerate the PNG fallbacks, or just replace the `ic_launcher.png` files under
  `app/src/main/res/mipmap-*/`.
- **Version**: edit `versionCode` / `versionName` in `app/build.gradle`.
