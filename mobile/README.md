# CUBE mobile app

Android and iPhone use a bundled React frontend with Capacitor 8. The app shares
the existing portal, authentication screens, attendance rules and water-testing
screens with the website. The Next.js server and MySQL remain hosted separately.

The default backend is `https://cube.multo.dev`. Point this DNS name to the deployed
Next.js service, provision a publicly trusted HTTPS certificate and set the server
environment `BETTER_AUTH_URL=https://cube.multo.dev`, `CUBE_DEPLOYMENT=shared` and
`CUBE_LOCAL_ACCESS=0`. Deploy MySQL, SMTP and the existing schema as described in
the root README. A domain name alone does not provide this running backend.

The sign-in screen's **Change project server** option supports testing a different
HTTPS origin. Only the public server address is stored in localStorage. Passwords
and session tokens are not stored there. Native HTTP uses the operating system's
cookie handling, preserves HttpOnly session cookies, supplies the selected server's
origin and leaves server authentication, CSRF and membership checks enabled. Only
API paths on that selected server are allowed. No wildcard CORS or trusted-origin
exception is required. The app never embeds database credentials or server secrets.

## Android

Requirements: Node 24, Android Studio, Android SDK 36 and Java 21 (Android Studio's
bundled JBR is suitable). Set `JAVA_HOME` and `ANDROID_HOME` locally if the tools
are not already configured. Do not commit `local.properties` or signing keys.

From the repository root:

```sh
npm ci
npm run mobile:build
npx cap sync android
npx cap open android
```

In Android Studio, use **Build APK(s)** for an installable debug APK, or **Generate
Signed App Bundle / APK** for a release. Alternatively, from `mobile/android`, run
`gradlew.bat assembleDebug` on Windows (`./gradlew assembleDebug` on macOS/Linux).
The output is `mobile/android/app/build/outputs/apk/debug/app-debug.apk`.

The APK bundles all UI, MediaPipe runtime and BlazeFace model files. Native camera
capture is camera-only, with preview/retake and one-face detection on the captured
image. GPS is requested only when submitting attendance. Android's camera app may
choose its default lens; switch to the front camera if necessary. Photos and files
use authenticated native HTTP. Downloads use the OS share sheet and a temporary
cache file. Native updates poll every 15 seconds and refresh when the app returns
to the foreground. Connectivity is required to record attendance. There is no
offline attendance queue or background location tracking.

With a publicly trusted HTTPS backend, users install no CA certificates. For a
local development server, the certificate must also be trusted by the app's OS;
do not disable certificate validation or ship trust-all settings.
The Android debug build additionally accepts user-installed CA certificates for
mkcert testing. Install the development CA on the test phone, then choose
**Change project server** and enter the local HTTPS address. Release builds trust
system CAs only; they do not use this debug trust override.

## iPhone

The generated Xcode project is `mobile/ios/App/App.xcodeproj`. On a Mac with Xcode,
run `npm ci`, `npm run mobile:build`, `npx cap sync ios`, and `npx cap open ios`.
Resolve the Swift package dependencies, select your Apple development team and
test on a real iPhone. The bundle identifier is `org.cube.hosurwater`; confirm
ownership/availability before store release. Camera and location usage descriptions
are already configured. Archive a signed build for TestFlight/App Store release.
Windows can generate the project but cannot compile or sign the iPhone app.

Invitation acceptance and password-reset links use the hosted website; after
completing them, return to the installed app and sign in. Universal/App Links,
push notifications and store publication are not configured in this first build.
Before submission, complete Apple's privacy disclosures for account details,
precise attendance location, photos and project content, and review them against
your deployed service's data practices. The included privacy manifest registers
the Filesystem plugin's required file-timestamp API reason.

## Validation

Run `npm test`, `npm run build` and `npm run test:integration` for the shared web
and API regressions, and `npm run mobile:build` for the bundled frontend. Before
release, test camera permission denial, zero/multiple faces, retakes, GPS denial,
outside-site review, interrupted uploads, duplicate retries, session restoration,
sign-out, file sharing and client photo restrictions on a real Android and iPhone.
