# Smart QC — Android shell

The APK is a thin WebView around the live web app:

    https://elkokany-png.github.io/Smart-QC-Web/?layout=phone

- it always opens the phone layout (bottom bar), and it always shows the newest
  build of the page, so a web update needs no new APK
- no internet: an Arabic screen with a "حاول تاني" button instead of a blank page
- links to other sites open in the phone's browser
- the page keeps its native bridge (mic, speak, saving a report) through
  `window.ReactNativeWebView`

Built by `.github/workflows/build-apk.yml` on every push that touches `mobile/`:
`expo prebuild` → `gradlew assembleRelease` → GitHub Release `v1.0` asset `smart-qc.apk`.

Local build: `npm ci` then `npx expo prebuild --platform android --no-install`
then `cd android && ./gradlew assembleRelease`.
