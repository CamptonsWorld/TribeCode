# Android app

GitHub builds this for you (Actions > Android app). The finished app is under Releases as `app.apk`.

- **Test build** (no secrets): install it by hand on your phone. It opens https://tribecode.org/app/.
- **Store build**: add the secrets named at the top of `.github/workflows/tribecode-android.yml`, then upload `app.aab` in Google Play Console.
- **No address bar**: Android hides the bar only when `/.well-known/assetlinks.json` on your site's domain lists this app's signing fingerprint. Each release carries a ready `assetlinks.json`. On a `<name>.github.io/<project>/` address that file has to live in your `<name>.github.io` project, in a folder called `.well-known` (with an empty `.nojekyll` file beside it).

This folder is a small Android project: `app/build.gradle` and `app/src/main/AndroidManifest.xml`. It is written again on every publish, so change things in TribeCode, not here.
