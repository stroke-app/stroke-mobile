# Stroke mobile

Stroke on your phone, built with [Nitro UI](https://nitro-ui.com) 0.6.1 (Margelo's Hermes renderer with
UIKit and AndroidX hosts; no React Native). The design follows T3 Code mobile: large titles, inset grouped
cards, native stacks and sheets, Stroke's zinc-and-blue palette in light and dark.

The phone never connects to a database itself. A host does: `npx strokedb pair` on a server, or the
Stroke desktop app (Settings, Phone access). The phone reaches it from anywhere through the relay at
stroke.click, and every request and answer is sealed end to end (AES-GCM with the key from the pair
code), so the relay only moves bytes. Hosts are read-only: they refuse anything that writes.

## What it does

- **Sign in** with my Stroke account by device code: the phone shows a code, I approve it at
  stroke.click/link. A sign-in QR from the desktop also carries the sync key, so no passphrase.
- **Unlock** the hosts saved on my account with the sync passphrase (Argon2id, on the phone).
- **Scan** a pair code from a server or a computer. The host is listed at once and saved to my account,
  sealed with the sync key, so my other phones get it too. Any number of phones work.
- **Hosts**: servers and computers, with a live online dot. Pull to refresh.
- **Connections**, **Tables** (schema picker, search, row counts), **Rows** (pages of 50 as cards up to
  5,000, a `WHERE` filter, sort by any column) and **Row** (every value; long ones fold, a tap copies).
- **SQL**: read-only queries with a monospace editor, a draft per database, the last 20 queries, and
  results capped at 500 rows.
- **Settings**: account, sign in and out, unlock, forget a host, scan, version.

## How it behaves

- **Feel**: buttons squash on press and spring back on release; every tap target is at least 44 pt. A tap
  during a screen transition runs once when it ends (taps on the screen that's leaving are dropped, so
  no double pushes). A recycled list row still opens the item it showed when the tap started. A good scan
  freezes on a check mark with a success buzz for 240 ms before moving on.
- **Waiting**: skeleton rows while lists load; connections and tables from last time show at once and
  refresh behind; forgetting a host removes it at once and puts it back with the error if the account
  refuses.
- **Network**: per-call timeouts; reads retry twice with exponential backoff and full jitter, writes and
  SQL never do; after 3 failures a host counts as asleep and is probed on `/status` with backoff; at
  most 4 calls in flight per host; a newer request cancels the one it replaces. Going to the background
  cancels reads and pauses sign-in polling; coming back refreshes the screen on top. Sign-in polling
  honors the server's `interval` and `slow_down`.
- **Saved on the phone (MMKV)**: account and hosts, the screens open last time (restored on launch),
  sort and filter per table, SQL drafts and history, cached lists with their age. Keys are versioned
  and a corrupt value reads as empty.
- **Merging**: hosts merge by id; when the phone and the account disagree, the newer pairing wins. Hosts
  the phone's sync key can't open are hidden and counted.

## Run it

Native builds need an Apple Silicon Mac with Xcode 27 for iOS, or JDK 17 + Android SDK 36 / NDK
29.0.14206865 for Android. Bun is the package manager.

```sh
bun install            # also runs nitro-ui prepare
bun run start          # dev server; press i or a to build and open the app
bun run android --build-only --release
```

Something to scan: `npx strokedb pair ./some.db` prints a pair QR in the terminal.

Checks that run anywhere (Linux included):

```sh
bun run typecheck
bun test                                                   # ciphers vs the desktop's Rust vectors, links, relay client
bun run test/relay-live.ts ../stroke/cli/bin/strokedb.js   # live: a real host through stroke.click
```

The live test pairs a 10,000-row SQLite file and walks what the screens do. My last run: 20 pages of 50
rows at p50 146 ms and p95 188 ms; the Rows screen's path to its 5,000-row cap took 100 pages at 147 ms
each, with 4.6 ms of card building in all; 12 pages at once through the 4-call gate took 601 ms.

## Layout

- `Modules/StrokeKit`: the app's native module. QR scanner (VisionKit on iOS, Google code scanner on
  Android, which needs no camera permission), secure random bytes, haptics, clipboard, foreground
  state, and traits for the focused text field (secure entry, autocorrect, monospace, return).
- `src/crypto`: the relay, host-record and sync-key ciphers on @noble/ciphers and @noble/hashes.
- `src/api`: the relay client (gate, breaker, retries), the account API, the app-wide abort signal.
- `src/state`: MMKV stores: account, hosts, list cache, table choices, SQL, last screens.
- `src/ui`: theme, typography, pressable, icons, grouped cards, fields, chips, skeletons, the scan flash.
- `src/screens`: Welcome, SignIn, Unlock, Hosts, Connections, Tables, Rows, Row, Query, the Schema and
  Sort sheets, Settings.
- `scripts/icons.ts`: writes `src/assets/icons/*.svg` from Lucide (the desktop app's icons), each as one
  path so iOS and Android's VectorDrawable conversion both take it.
- `src/assets/fonts`: DejaVu Sans Mono Bold for the sign-in code (Bitstream Vera license, in the folder).
