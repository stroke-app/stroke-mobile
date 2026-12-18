# Stroke mobile

Stroke on your phone, built with [Nitro UI](https://nitro-ui.com) 0.6.1 (Margelo's Hermes renderer with
UIKit and AndroidX hosts; no React Native). The design follows T3 Code mobile: large titles, inset grouped
cards, native stacks and sheets, Stroke's zinc-and-blue palette in light and dark.

The phone does not connect to databases itself. It pairs with the Stroke desktop app, which runs the
drivers, holds the passwords and answers a small read-only API on the local network
(`src-tauri/src/mobile/` in the Stroke repo).

## What it does

- **Pair**: enter the computer's address and the one-time code from Stroke → Settings → Mobile app.
- **Databases**: the computer's saved connections; tap one to open it (Stroke on the computer switches to
  it, keychain, SSH tunnels and PIN lock included).
- **Tables**: schema picker, search, tables and views with row counts (exact counts fill in afterwards).
- **Rows**: pages of 50 as cards, loaded as you scroll (up to 5,000 per table), search, sort by any column.
- **Row**: every column in full, with its type and key marker.
- **Settings**: computer, address, version; unpair.

## Run it

Native builds need an Apple Silicon Mac with Xcode 27 for iOS, or JDK 17 + Android SDK 36 / NDK
29.0.14206865 for Android. Bun is the package manager.

```sh
bun install            # also runs nitro-ui prepare
bun run start          # dev server; press i or a to build and open the app
bun run ios --device <simulator-UDID>
bun run android --device <adb-serial>
```

Then on the computer: Stroke → Settings → Mobile app → Start, then Show code. On the phone: enter the
address shown there (for example `192.168.1.20:39850`) and the code.

Checks that run anywhere (Linux included):

```sh
bun run typecheck
bunx nitro-ui bundle --platform ios --output .nitro/bundle-ios.js --asset-catalog .nitro/bundle-ios.xcassets
bunx nitro-ui bundle --platform android --output .nitro/bundle-android.js --android-assets-dir .nitro/bundle-android-res
```

To try the app without the desktop app, the Stroke repo serves a fixture (10,000 orders, 300 tables):

```sh
cd ../stroke/src-tauri
STROKE_MOBILE_FIXTURE_PORT=39851 cargo test --lib fixture_server -- --ignored --nocapture
# prints the pairing code; pair with <this computer's IP>:39851
```

## Layout

- `src/api`: the HTTP client and the API's types.
- `src/state`: pairing (MMKV), sheet choices, the open row.
- `src/ui`: theme, typography, pressable, icons, grouped cards, fields and buttons.
- `src/screens`: Pair, Databases, Tables, Rows, Row, the Schema and Sort sheets, Settings.
- `scripts/icons.ts`: writes `src/assets/icons/*.svg` from Lucide (the desktop app's icons), each as one
  path so iOS and Android's VectorDrawable conversion both take it.

## Notes

- Traffic is plain HTTP on the local network, like a dev server: use it on networks you trust. The
  device token and the rows can be read by anyone who can watch that network.
- iOS asks for local network access on first use. Android allows cleartext traffic for this reason.
- Read-only by design: the API has no SQL, no edits and no filters (Stroke's filters can carry raw SQL).
