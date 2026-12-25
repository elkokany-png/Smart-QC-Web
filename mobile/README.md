# Smart QC — Android shell

The APK is a thin WebView around the live web app.

- Online: every launch loads `https://elkokany-png.github.io/Smart-QC-Web/?layout=phone`
  network-first with no cached copy, so a web change is in the app on the next open.
- Offline: after a successful load the shell keeps that exact page; if the site cannot
  be reached it opens the saved copy (same origin, so the same records and the same
  waiting-to-upload list), with a banner saying so.
- The page that ships inside the APK is only the first-run fallback for a phone that
  has never loaded the page. The build fetches it from the live site and checks the
  hash against what the site served.
- The shell reports its own version to the page in the user agent: `SmartQCApp/<version>`,
  written from `mobile/app.json` at build time.
- Links to other sites open in the phone's browser. The page keeps its native bridge
  (mic, speak, saving a report) through `window.ReactNativeWebView`.

Built by `.github/workflows/build-apk.yml` on every push that touches `mobile/` or the
workflow: `expo prebuild` → `gradlew assembleRelease` → GitHub Release asset `smart-qc.apk`.
The workflow signs every release with the repository's Android release keystore. Configure
the GitHub Actions secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`,
`ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD`; builds fail rather than publishing an APK
signed with the debug key when any of them is missing. The keystore must match the signing
certificate on the APK already installed by users, or Android will reject the update.
