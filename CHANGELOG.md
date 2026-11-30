# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.9.0] - 2026-11-30

**Kontor assets go to a public key.** KOR and Kontor NFTs sent to a Taproot
address were credited to a key the recipient could not act as: the address
only carries the BIP86-tweaked output key, while Kontor identifies a wallet by
the internal key it signs with. This release names Kontor recipients by public
key end to end: a send takes the recipient's key and refuses an address, and
every receive screen shows the wallet's own key with a copy button. It also
stops offering "Retry" after an uncertain Kontor publication, where starting
over could sign a second transfer of the same funds. Minor, not patch: the
`kor` and `kontor-nft` send requests replace `toAddress` with `toPublicKey`.

### Changed

- **BREAKING: Kontor sends take the recipient's public key, not an address.**
  The `kor` and `kontor-nft` variants of `SendRequest` (and
  `SendKontorTokenParams` / `SendKontorNftParams`) replace `toAddress` with
  `toPublicKey`: the recipient's taproot internal x-only key as hex (64 chars,
  or 66 compressed). A Bitcoin address is refused, as is a request still
  carrying `toAddress`. See the fix below for why. Migration: pass the key the
  recipient's receive screen shows, or
  `kontorPublicKeyFromAddresses(signer.getAddresses())` for a wallet you hold.
- `WithdrawForm` / `useWithdraw()` ask for the **recipient's Kontor public
  key** on KOR and Kontor NFT withdrawals, validate it on the form, and show
  the normalized key on the review step. `useWithdraw()` gains
  `destinationHint` and `destinationDisplay`.
- `WalletBalances` shows the wallet's **Kontor public key** wherever Kontor
  assets are received: a row in the addresses list (where Kontor is
  configured) and the KOR / Kontor NFT deposit modals, each with a copy
  button. It no longer shows the Taproot address there.
- CLI: `send --type kor|kontor-nft --to` takes the public key; `init` and
  `balances` print the wallet's own on signet.

### Fixed

- **KOR and Kontor NFTs sent to a Taproot address were stranded.** A send
  derived the recipient from their P2TR address, which only carries the
  BIP86-tweaked output key. Kontor identifies a wallet by its *internal* key,
  the one it signs reveals with, and that key cannot be recovered from the
  address. The asset was credited to a key its owner could not act as: visible
  in their balance, but impossible to spend or to pay gas with. Recipients are
  now named by public key end to end, so the credited key is the one the
  recipient signs with. Balances already stranded on a tweaked key are not
  moved by this change.
- **No "Retry" after an uncertain Kontor publication.** When a Kontor write
  ended in `KontorPublicationUnresolvedError` (signed, sent, maybe already
  on-chain), the default result screens still offered Back and Retry, and both
  started the operation over. For a KOR or NFT withdraw from `WalletBalances`,
  that composed and signed a second transfer, a second spend of the same funds
  once the first one lands. For a listing, it signed a second attach. The
  withdraw result now offers **Check again**, which re-sends the exact signed
  package through the SDK's `recovery.retry()`: nothing is composed or signed
  again, so Bitcoin cannot accept it twice. It turns into "Sent!" with the
  reveal txid once every transaction is observed, and keeps the original
  "do not send again" message while it still cannot tell. A listing, purchase
  or delist that ends unresolved now offers only a way out (Close, or the
  flow's completion button). Their recovery also has to record the result with
  Horizon Market, which a re-check alone does not do.

### Added

- `normalizeKontorRecipientKey(input)` and
  `kontorPublicKeyFromAddresses(addresses)`, exported from the package root.
- **`isUnresolved` on `useWithdraw`, `useSellOrder` / `useSellOrderForm` and
  `useSwapConfirmation`**, for hosts with their own result screen. When it is
  true, `goBack` does nothing (the form it reopens is one click away from
  signing again), and `retry` re-sends the same package for a withdraw and
  does nothing for the other flows. Don't render a "Retry" for it.

## [0.8.0] - 2026-11-23

**Kontor on the relaunched signet.** Kontor relaunched signet on a fresh
network (`https://signet.kontor.network:35000/api`) running the launch
transaction format, which `@kontor/sdk` rc.6 predates: every Kontor sell, buy,
delist and send this client composed was in the old format. This release moves
to rc.8, pinned exactly, keeps each input's requested sighash when an external
wallet signs, regenerates the contract bindings, and settles an uncertain
broadcast instead of starting it over. Minor, not patch: hosts must pin
`@kontor/sdk` 0.3.0-rc.8 alongside it and add `ESNext.Disposable` to their
TypeScript `lib`, and `signPsbtHex` gains an optional third argument.

### Changed

- **`@kontor/sdk` 0.3.0-rc.8, pinned exactly, for the relaunched Kontor
  signet.** The network now runs the launch transaction format (Kontor
  `9f5779f2`), which rc.6 predates: every Kontor transaction this client
  composed — sell, buy, delist, KOR and NFT sends — used the old format. rc.8
  signs direct transactions through the amount- and network-bound `kon`
  TapScript leaf under `ALL|ANYONECANPAY` (0x81), signs a marketplace seller's
  detach `SINGLE|ANYONECANPAY` (0x83) with the buyer's Sponsor bound to it, and
  verifies the composer's answers and every returned signature before
  broadcast. Pinned without a caret because rc.7 and rc.8 each changed the
  wire format: a host resolving a newer rc on its own would sign for a network
  it does not match. `fundingUtxos` is unchanged; funding now runs on rc.8's
  per-submission leases. TypeScript consumers need `ESNext.Disposable` in their
  `lib` (the SDK's Wasm `Wit` resource is `Disposable`), which this package's
  `tsconfig.json` now lists.
- **Default Kontor API: `https://signet.kontor.network:35000/api`.**
  `DEFAULT_KONTOR_INDEXER_URL` and the signet defaults of the CLI, web and
  native examples leave the retired `:35100`, whose port is closed. The CLI and
  web defaults also gain the `/api` prefix they lacked — every route 404s
  without it. The API answers CORS from any origin, so the web example's
  `/kontor-signet` dev proxy is optional now.
- **Contract bindings regenerated with rc.8's `kontor-codegen`.** The vendored
  ones fail to load under rc.8 (`WIT validation failed: exported functions
  must be synchronous`), which took every Kontor path down at import. Writes
  now resolve to their success value and throw `ContractError` on an outer
  `err`; `token.balances` and the NFT `list-*` views take a `{ after, limit }`
  cursor. `src/kontor/__generated__/README.md` documents regenerating them from
  the Kontor source WIT.
- **`getKontorHoldings` walks NFTs by cursor.** The relaunched contract's
  `list-nfts-by-holder` takes a `cursor-request`, not `(offset, limit)`. Reads
  stay capped at 1,000 NFTs per holder candidate, and the separate count
  request per holder is gone.
- **External-wallet Kontor signing keeps each input's sighash.** One signing
  request may mix sighashes — a delist's revoke asks for 0x81 on the escrow's
  leaf input and `SIGHASH_DEFAULT` on its key-path fee inputs — which the
  adapter used to refuse outright; `all-anyonecanpay` (0x81) is now mapped.
  Non-default sighashes are still stamped into the PSBT, and the full
  per-input map is also handed to `signPsbtHex` (see Added). A wallet that
  signs under any other sighash fails before anything is broadcast, since the
  SDK verifies every signature: test each wallet's 0x81, 0x83 and mixed
  requests before enabling Kontor on it.
- **Native example: `@kontor/sdk` and `@kontor/sdk-native` 0.3.0-rc.8**, bumped
  together. The native module moves to uniffi-bindgen-react-native 0.31, so the
  app needs a native rebuild, not just a new JS bundle.

### Added

- **`KontorPublicationUnresolvedError`.** Since rc.8 a failed broadcast request
  no longer means nothing was sent: the SDK throws `SubmissionError` with a
  recovery handle on the exact signed package. Every Kontor write (listing,
  purchase, delisting, KOR / NFT transfer) now re-checks that package once,
  read-only, and carries on when it landed — a purchase whose response was
  lost is still recorded, and a listing still posts the signed offer the SDK
  kept. Otherwise it throws `KontorPublicationUnresolvedError` carrying
  `{ operation, txid, recovery }`, worded to tell the user not to start over;
  `recovery.reconcile()` / `recovery.retry()` re-check or re-send the same
  bytes without signing again.
- **`signPsbtHex(psbtHex, indices, { sighashTypes })`.** An optional third
  argument (`SignPsbtHexOptions`) maps each input index to the sighash it must
  be signed under, for wallet APIs that take explicit lists (UniSat / OKX
  `toSignInputs[].sighashTypes`, …) rather than reading the PSBT. Two-argument
  signers keep working.

## [0.7.1] - 2026-11-05

**No raw server errors after login.** App Review rejected the iOS build (1.0,
build 12) under 2.1(a) for "a server error inside the app after login". Every
call that session made to Horizon Market answered 200, which leaves a wallet
failure notice echoing a third-party status line as the likeliest thing the
reviewer read. Those lines are gone: a failure the user cannot act on now reads
as temporarily unavailable, with a Retry, and a reason they can act on keeps
its text. Patch, not minor: no new API. The error strings the hooks expose
change wording, which nothing should parse; the technical error is unchanged on
the hook objects and in the console.

### Changed

- **No raw server errors on screen after login.** App Review rejected the iOS
  build under 2.1(a) for "a server error inside the app after login"; the only
  lines that could have read that way were the wallet's failure notices, which
  echoed the upstream status verbatim (`Couldn't load your BTC balance: mempool
  address returned 503`, `Ord API returned 502: Bad Gateway`, `HTTP 500: Failed
  to sign in`). Every default renderer and hook now words a failure for the
  person reading it, through one helper (`failureMessage`): a reason they can
  act on is kept — a Horizon Market 4xx (`Couldn't save your profile: Username
  already taken`), the Kontor faucet's own refusal, Kontor's "could not start
  here" — while a 5xx, a dead indexer or a dropped connection becomes
  `Couldn't load your Ordinals holdings right now. The service may be
  temporarily unavailable. Please try again in a moment.` with no status code
  or upstream text. Covers `WalletBalances` (BTC line + holdings tabs, web and
  native), the provider's `signInError`, `useProfile` / `useProfileWallets`,
  `useAccountDeletion` and `useKontorFaucet`. The technical error is unchanged
  on the hook objects (`error.cause` where the hook exposes an `Error`) and in
  the console.
- **Retry beside a failed wallet read.** The BTC line and the holdings notice
  in `WalletBalances` get a Retry that re-reads every source (the header's
  Refresh did the same, but a failure line with no way out of its own read as
  final); it disables itself while a read is in flight.

## [0.7.0] - 2026-10-19

**The iOS app ships without the marketplace.** App Review rejected the native
example's first iOS submission under guideline 3.1.1: buying and selling NFTs,
and the services around them (minting, listing, transferring), must go through
In-App Purchase, which a peer-to-peer swap priced in bitcoin cannot. The iOS
build is now a wallet and token explorer, and Android, already accepted on
Play, keeps the full market. The SDK gains the two opt-in gates that made this
possible; a client that does not pass them renders exactly as before.

### Added

- **`WalletBalances` `hideSell` / `canWithdrawAsset` (web + native).** Two
  opt-in gates on the per-asset actions, for a host that ships a build without
  the marketplace: `hideSell` removes every per-asset Sell action (token rows
  and holding tiles), so neither `onSellAsset` nor the built-in sell modal can
  be reached; `canWithdrawAsset(asset)` hides Withdraw for the assets it returns
  `false` for (the BTC withdraw is unaffected). Both default to today's
  behaviour. The rule lives in the shared `assetActionVisibility` helper, so the
  two renderers can't drift.

### Changed

- **Native example: the iOS build ships without the marketplace.** Every
  difference is a flag in `apps/native/lib/store-policy.ts`, derived from
  `Platform.OS === "ios"`. The Buy and Sell tabs sit behind a `Protected`
  guard, so iOS opens on Wallet, whose login gate offers Restore wallet: App
  Review's other finding (2.1(a)) was a reviewer who never reached it from the
  Buy tab's email-only login. Create redirects home, and the per-asset Sell,
  the Credits rows, a token's Offers tab and any issuer link to a marketplace
  or a purchase are gone. Withdraw stays, with NFT send behind its own switch
  (`IOS_ALLOW_NFT_SEND`) in case App Review objects to it. On the United States
  storefront only, which 3.1.1 exempts, a "Trade on horizon.market" link sits
  on the Wallet tab and the token screen. The storefront is read through
  StoreKit by a new iOS-only local Expo module, `horizon-storefront`, and an
  unknown storefront means no link. On Android every flag keeps the previous
  behaviour and the module is not linked.

## [0.6.0] - 2026-09-30

**The wallet signs the Counterparty reveal.** Counterparty Core v11.5.0
(security release, `require_reveal_source_signature`) stops the node from
signing the *reveal* of a taproot-encoded message: the network now attributes a
reveal to the address that funded its commit only when that address signed it,
and a reveal closed by a throwaway key — every reveal composed before 11.5.0 —
is silently ignored, fees paid, message lost. A Counterparty issuance whose
description does not fit an `OP_RETURN` is exactly such a message, so
`createToken` now signs the reveal itself, and refuses the pre-signed kind.

### Added

- **`signReveal()` and the `crypto/reveal` toolkit.** `verifyReveal` cross-checks
  the unsigned reveal, its signing material (`envelope_script`,
  `reveal_control_block`, `reveal_pubkey`, `reveal_lock_scripts[0]`,
  `reveal_inputs_values[0]` — Counterparty Core's own result keys, camel-cased as
  `RevealSigningMaterial`) and the commit before anything is signed: canonical
  envelope (`OP_FALSE OP_IF <pushes> OP_ENDIF <key> OP_CHECKSIG`), closed by a
  key **of the address funding the commit** — the node's own
  `source_controls_key` rule, P2TR / P2WPKH / nested P2WPKH / P2PKH, so a wallet
  key that funds nothing is refused — and by a key this wallet can sign with
  (`signerKeys`, exactly the keys the SDK signers close a leaf with), control
  block that commits the leaf to the commit's output 0, a reveal that spends
  exactly `commit:0` and carries an `OP_RETURN CNTRPRTY` output.
  `readRevealCommit` reads the commit and that funding address off the commit
  PSBT, and refuses a commit with an input that is not native segwit: its
  signature would move the txid the reveal spends. `buildRevealPsbt` then wraps
  the reveal as a one-input BIP371 PSBT (`witnessUtxo` + `tapLeafScript`, leaf
  version `0xc0`) so **any `Signer` — in-process key or external wallet — signs
  it through `signPsbtHex`** (`signVerifiedReveal` signs one already verified),
  and `assertSignedReveal` checks the finalized witness is
  `<64/65-byte Schnorr sig> <envelope> <control block>` and that the signature
  verifies over the BIP342 script-path sighash — also when the wallet hands the
  reveal back finalized. `assertCommitUnchanged` checks the wallet signed the
  commit it was shown. The cross-implementation test vector was produced by the
  node's own construction (bitcoinutils, as `composer.py`) and its reference
  wallet routine: the TypeScript sighash matches it byte for byte.
- **Tapscript inputs in `signPsbtHex` / `HDSigner`.** An input carrying a
  `tapLeafScript` is signed script-path with whichever key closes the leaf —
  untweaked (the BIP84 key for a P2WPKH source, the BIP86 internal key for a
  P2TR one), or the BIP86 *output* key for the composer's fallback when it was
  given no source key — and only `SIGHASH_DEFAULT` / `SIGHASH_ALL`, which is all
  the Counterparty parser accepts.
- **`assertCreationQuoteSignable(quote, commitPsbtHex, addresses?)`** — the
  guard `createToken` runs before its first wallet prompt, exported so a screen
  that quotes first fails at quote time rather than after a confirm modal
  (`useCreateToken` does, with the wallet's addresses). It throws
  `PresignedRevealError` for a reveal without signing material (an out-of-date
  server pre-signed it), `RevealVerificationError` for a reveal that does not
  check out, and refuses a Counterparty commit that came back with **no** reveal
  at all (a ≥ 11.5.0 node behind a server that only forwarded the old
  `signed_reveal_rawtransaction`): broadcasting that commit alone would strand
  its output. A commit "has no reveal" when it carries neither an `OP_RETURN`
  nor a whole bare-multisig data output — the multisig shape is matched, not a
  trailing `OP_CHECKMULTISIG` byte a hash or key can end in.
- Sell listings: `SellQuote.revealSigning`, `signSellPrepReveal()` and
  `assertSellQuoteRevealSignable(quote, addresses?)`. Should an attach ever come
  back as a commit/reveal pair, `openSellOrder` / `signAndFinalizeSellPrep`
  verify the reveal before the prep prompt, sign it after the commit
  (`signRevealTx` step), and refuse a pre-signed one or one with no attach
  commit to spend. In practice the server composes attaches inline, so this
  path is dormant.

### Changed

- **`CreationQuote.revealTxHex` is now *unsigned* for Counterparty** (ordinals
  unchanged: their reveal is not a Counterparty message, the server still
  pre-signs it and it is still echoed verbatim). `CreationQuote.revealSigning`
  carries the material; `submitCreation` takes the wallet-signed hex.
- **`createToken` sends `public_key` for a Counterparty creation funded from
  the signer's native-segwit address** (the compressed key; x-only for taproot
  as before). The server forwards it as Counterparty Core's `multisig_pubkey`,
  which closes the envelope with the key this wallet can sign for; without it
  the node searches the address's spending history and fails for an address
  that never spent. Only a well-formed compressed key is sent, so a wallet that
  shares none still creates inline issuances; ordinals still send none. An
  explicit `publicKey` that the server would reject is now refused locally for
  any funding address, before the quote pins its descriptor.
- **`createToken` checks the wallet signed exactly the quoted commit** whenever
  a reveal is bound to it — the Counterparty one, and the ordinal one the
  server pre-signs: a commit whose txid moved would strand its output. The
  reveal PSBT is built for the client's network rather than always mainnet.
- New progress step `signRevealTx` in `createToken` (5 steps when the issuance
  rides an envelope) and `openSellOrder`.
- `prepareCounterparty` / `sendCounterparty` refuse a compose response that
  carries a commit/reveal pair (signed or not) instead of broadcasting the
  commit alone.
- `finalizePsbtHex` keeps an input the wallet already finalized instead of
  throwing on it (external wallets may finalize what they sign), and moved to
  `crypto/psbt-finalize.ts` (re-exported from `psbt-signer`), so the reveal
  module — and through it the creation workflow — loads without the ECPair
  self-test that `crypto/ecc.ts` runs at import.

### Fixed

- `examples/sell.ts`: the manual flow awaits `signAndFinalizeSellPrep`, which
  returns a promise — it listed with neither the prep transaction nor its
  reveal.

### Server contract (Horizon Market API)

Quotes (`POST /api/creations/quotes`, and `sell-quotes` for completeness) pass
Counterparty Core's reveal fields through unchanged next to `reveal_tx_hex`;
`POST /api/creations` and `POST /api/atomic-swaps` take the wallet-signed
`reveal_tx_hex`. A server that still answers a Counterparty `reveal_tx_hex`
**without** `envelope_script` is refused by the SDK (`PresignedRevealError`).
The matching server (UnspendableLabs/Horizon-Market#1228) refuses to compose an
envelope for a request without `public_key` — what 0.5.x sends for a
native-segwit address — with a 400 asking for a client update, and verifies
the signed pair before broadcasting either half; issuances whose message fits
an `OP_RETURN` are unaffected. Upgrade to 0.6.0 to create the long-description
ones again.

## [0.5.1] - 2026-09-22

**Two workarounds, deleted upstream.** 0.5.0 shipped the native example with a
config plugin that recompiled `@kontor/sdk-native`'s JNI adapter for 16 KB
memory pages, and a launch wrapper that refused to start the app on a 16 KB
device precisely because the stock package could not run there. rc.7 moved the
flag into the package's own Gradle build, so both files are deleted and
`npm run android` is `expo run:android` again. The SDK itself is untouched:
this release is the example app and the dependency under it.

### Changed

- **Native example: `@kontor/sdk-native` 0.3.0-rc.7, and the 16 KB page-size
  workaround is gone.** 0.5.0 carried a `withKontorPageSize` config plugin
  because the package's JNI/JSI adapter — compiled from its own CMakeLists
  during our Gradle build — still linked at 4 KB, which Play rejects.
  KontorProtocol/Kontor#563 shipped in rc.7: the flag now lives in the
  package's own `android/build.gradle`, so the plugin and its `app.json` entry
  are deleted. Verified against an untouched rc.7 — `libkontor-sdk-native.so`
  links at 0x4000 on arm64-v8a and x86_64 (armeabi-v7a stays 4 KB; 32-bit ARM
  has no 16 KB pages), and every native library in the assembled APK is 16 KB
  aligned. `@kontor/sdk` stays on rc.6, still its newest published version.

- **Native example: `npm run android` is `expo run:android` again.** The
  `scripts/run-android.cjs` wrapper existed only to keep the launch off
  16 KB-page devices, which it refused outright. With the adapter aligned the
  app installs, resolves its activity and runs on a `ps16k` API 37 image
  (`PAGE_SIZE=16384`), so the wrapper now only stood between a developer and a
  current system image.

## [0.5.0] - 2026-09-20

**A token is a filter, not a destination.** 0.4.0 gave the buy feed one tile
per token, and a tile that says "412 offers" has to be able to show them — but
the only way to narrow the feed to a token was a fixed option with no setter,
so the jump had to be a navigation, landing the buyer on a pinned page with no
sidebar, no sort and no way back but the browser's. `setAssetKey` makes the
token an ordinary filter dimension instead: it narrows in place, keeps the sort
and the price range, and a matching `asset` facet puts the same jump in the
sidebar. Grouping steps aside while a token is selected and returns when it is
cleared.

### Added

- **Filter the feed to one token, in place.** `useSwapList` gains a settable
  `assetKey` (`defaultAssetKey` / `assetKey` / `setAssetKey`) and
  `getSwapFacets` a matching `asset` dimension — the tokens with **more than
  one** open offer, most offers first, each carrying the canonical `key` to
  filter by.

  This is what a grouped tile's "N offers" should do. Until now the only way to
  narrow to a token was the fixed `assetName` option, which has no setter, so a
  client had to navigate to a pinned view — landing the buyer on a page with no
  sidebar, no sort and no way back except the browser's. `setAssetKey` narrows
  the feed like any other filter: the sort, the price range and the facet
  counts all survive it.

  A canonical key rather than an asset name because a name does not identify a
  token: ZELD is listed both as a `zeld` listing and as an ordinary Counterparty
  asset, and KOR has no asset name at all. It is the same string `SwapGroup.key`
  already returns, so a tile and a sidebar row provably select the same
  listings.

  Selecting a token suspends grouping for as long as it is set — a grouped grid
  of one token is one tile, and asking for a token's offers is asking to see
  them individually — and clearing it restores whatever `groupBy` was.
  `SwapFacets.asset` reads as `[]` against a server that predates the dimension.

## [0.4.0] - 2026-09-20

**One tile per token.** A feed that lists every open offer, newest first, is
mostly whichever fungible assets carry the most listings — on Horizon that is
XCP and ZELD, hundreds of offers each — and the 1-of-1s worth scrolling past
never surface. `listSwapGroups()` returns the same marketplace aggregated by
token: one row per token, whatever it is backed by, carrying its open-offer
count, its floor prices and the cheapest listing itself, so a grouped grid
renders and a buy opens on a single request. It is opt-in and the flat feed is
untouched. The rest of the release is the native example clearing the last of
its store-submission blockers.

### Added

- **Grouped buy feed: one tile per token, not per listing.** New
  `client.listSwapGroups()` and a `defaultGroupBy: "asset"` option on
  `useSwapList()` return the marketplace aggregated by token — each
  `SwapGroup` carrying its open-offer count, its floor prices
  (`floorPrice`, `floorPricePerUnit`, `floorPricePerKor`) and the cheapest
  listing itself in `swap`, so a tile renders and a buy opens without a second
  request. A flat feed sorted by recency is dominated by whichever fungible
  assets carry the most listings — XCP and ZELD crowd out every 1-of-1 — and a
  grouped grid gives a token one tile whether it has one open offer or four
  hundred. `key` is the canonical token id (`counterparty:RAREPEPE`,
  `ordinals:<id>`, `zeld:ZELD`, `kontor:KOR`, `kontor-nft:<id>`), matching the
  tokens API.

  Grouping is opt-in and browse-only: without `defaultGroupBy` nothing changes
  for existing clients, and while "My swaps" or "Sold" is on the hook falls back
  to the flat feed (`grouped` reports which shape the current result is in)
  without disturbing the requested `groupBy`. `swaps` stays populated in both
  shapes — in grouped mode with the groups' representative listings, in order —
  so buy/delist, `removeSwap` and `isItemMySwap` work unchanged either way.

  Sorting applies to the group: `created_at` ranks a token by its newest offer
  descending and its oldest ascending, while the price sorts rank it by its
  floor. `total` and pagination count tokens, not listings. Facet counts stay
  per listing in both shapes — the facets endpoint rolls up offers — so label
  them as offers rather than next to a token `total`. The bundled `SwapList`
  renders the flat grid only and does not accept `defaultGroupBy`; a grouped
  grid is its own renderer over `useSwapList`.

### Changed

- **Native example: iPhone only.** `ios.supportsTablet` is now `false`, so the
  App Store build targets iPhone alone. With iPad in the device family, App
  Store Connect would not accept a submission without 13-inch iPad screenshots,
  and App Review would test the app on an iPad, where the portrait phone layout
  was never designed to run. iPads can still install it in iPhone compatibility
  mode. Dropping a device family is only allowed before an app's first public
  release, which is why this happens now.

### Fixed

- **Native example: the Android build supports 16 KB memory pages.** Play
  rejects an upload whose native libraries do not. `@kontor/sdk-native`'s
  prebuilt Rust core is already aligned, but the JNI/JSI adapter beside it is
  compiled from the package's own CMakeLists during the Gradle build, and NDK
  r27 links at 4 KB unless told otherwise — React Native's Gradle plugin passes
  `-DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON` to the app's CMake project only,
  never to a library's. A `withKontorPageSize` config plugin now adds it to that
  subproject. It has to be a plugin: `android/` is generated by `expo prebuild`
  and gitignored, and EAS installs the package fresh from npm, so neither an
  edit in the generated tree nor a `node_modules` patch would reach a cloud
  build. Temporary, pending the upstream fix in KontorProtocol/Kontor#563.

- **Native example: no more photo-library permission.** Play flagged the upload
  for `READ_MEDIA_IMAGES` — access to the user's whole photo library, which the
  app never reads. It arrived by manifest merge from `expo-screen-capture`,
  which declares it for its screenshot-*detection* API; we use only
  `usePreventScreenCapture`, a window flag needing no permission. Both it and
  `READ_MEDIA_VIDEO` are now in `android.blockedPermissions`. Avatar picking is
  unaffected: `expo-image-picker` goes through the Android photo picker, which
  grants per-image access without either permission.

## [0.3.1] - 2026-09-08

**What an app store asks for.** Two endpoints the mobile app needed before it
could ship: a way to report a listing, and a way to ask for an account to be
deleted. Neither is a trading feature — both are conditions of being in a store
at all (guidelines 1.2 and 5.1.1(v)) — and this release is the client half of
each, plus the screens that use them in the native example.

### Added

- **Listing reports.** `client.reportListing({ atomicSwapId, reason, details? })`
  files a report with Horizon Market's moderators
  (UnspendableLabs/Horizon-Market#1185, `POST /api/reports`); session-gated, and
  a replay from the same account answers `duplicate: true` rather than failing.
  A report names a *listing* — the one key every asset type shares — so
  `client.findReportableListingId(query)` resolves a token to one of its swaps
  (open, else sold, else delisted; `null` when it was never listed) and
  `reportableListingQueryFor(token)` builds that query from a `TokenDetail`.
  `LISTING_REPORT_REASONS` / `LISTING_REPORT_REASON_LABELS` are the reason
  catalogue a form offers. React: `useReportListing({ target })`, with
  `canReport` mirroring the wallet sign-in and an `"unlisted"` outcome distinct
  from `"error"`.
- **Account deletion requests.** `client.requestAccountDeletion({ email?,
  addresses?, message? })` asks for an account and the data attached to it to be
  deleted (UnspendableLabs/Horizon-Market#1192, `POST
  /api/account-deletion-requests`). Deliberately *not* session-gated — App Store
  guideline 5.1.1(v) requires the option to work for someone who can no longer
  sign in — so the request names the account by email and/or connected
  addresses and an admin matches it to a user before anything is deleted. The
  bearer token still rides along when there is one: a request whose identity the
  session owns arrives *proven*, which is what lets it take over one somebody
  else filed for the same identity. Asking twice answers `duplicate: true`
  rather than failing. `parseAccountDeletionAddresses(raw)` splits a free-text
  address field; `ACCOUNT_DELETION_MESSAGE_MAX_LENGTH` /
  `ACCOUNT_DELETION_MAX_ADDRESSES` are the server's limits. React:
  `useAccountDeletion()`, which names the connected wallet's addresses by
  default and separates an `"invalid"` empty request from an `"error"`.
- **Native example: Delete account in Settings.** An **Account** section on the
  Settings tab opens a form (what deletion does, email, other addresses, an
  optional message) behind a second confirm step. It works with no wallet
  connected, which is the case the flow exists for; connected, the wallet's
  addresses are named for it and the request arrives proven.
- **Native example: Report on the token page.** A **Report** control under the
  token's name opens a reason + details form (App Store guideline 1.2). With no
  wallet it points at the Wallet tab's sign-in; while the sign-in lands it
  waits, as `/profile` does.

## [0.3.0] - 2026-08-14

**Creating a token.** Every surface this client has ever had reads or trades what
already exists; issuing a Counterparty asset and inscribing an ordinal were
browser-only flows under `/create-asset`, sharing nothing but a page. The server
turned them into one API (UnspendableLabs/Horizon-Market#1164) — the same request
body for every protocol, every option defaulted — and this release is the client
half: the three endpoints as typed methods, a `createToken` workflow over them,
a `useCreateToken` hook, and a **Create** screen in the example mobile app,
reached from the hamburger menu next to the Token Explorer. The explorer lists
what exists; this adds to it.

The shape of the flow is the familiar `quote → sign → submit`, with one
difference that drives most of the design: **there is no side-effect-free
preview**. A sell or buy quote can be re-composed on every keystroke because
`preview: true` costs nothing; a creation quote pins a JSON descriptor to IPFS
(Counterparty) or pulls up to 350 kB of media through a gateway (ordinals),
behind a session gate, before it can answer. So a quote is taken once per
attempt, the fee rate is settled *before* it (on the form, not in the confirm
sheet), and the quote the user approved is handed back to `createToken` rather
than thrown away and re-composed — which is also what makes the fees on screen
the fees that get signed.

The other thing worth knowing before calling any of it: **a failed submit must
never be retried by re-running the workflow.** That composes a second
transaction — for Counterparty a duplicate issuance against the same UTXOs, and
for an ordinal a new commit that strands the first one's funds *permanently*,
because its reveal was pre-signed with a key the server discards at quote time.
`CreationNotBroadcastError` therefore carries the exact body to re-POST, and
broadcasting is idempotent, so replaying it is both safe and the only correct
recovery.

### Added

- **`requestCreationQuote(params)` / `submitCreation(params)` / `uploadCreationMedia(file, { thumbnail? })`** — the `/api/creations/*` surface. One request shape for `counterparty` and `ordinals`, discriminated on `type`, with every option server-defaulted so an untouched advanced section sends no `options` key at all. `image` is always an `ipfs://` URI — that is what lets one field mean the same thing on both chains (Counterparty stores it in a pinned descriptor, an ordinal inscribes the bytes behind it), and `uploadCreationMedia` is how a client without its own pinning gets one. `type: "kontor"` is reserved upstream (501 on signet, 404 elsewhere) and is not creatable here.
- **`createToken(params, options?)`** — the workflow: validate → quote → sign → broadcast, with progress events under a new `createToken` workflow name. Pass `params.quote` when a quote has already been shown to the user and the quote step is skipped entirely. It funds from the signer's native segwit address by default for both protocols — the cheapest input to spend, always present, and it keeps `public_key` out of the request, which matters because the server validates that key against the funding input's script rather than ignoring a wrong one (an `HDSigner`'s BIP84 and BIP86 keys differ). An ordinal's receive address is filled from the signer's `p2tr`, or fails locally with a clear message rather than a server 400.
- **`CreationNotBroadcastError` / `creationRetry(err)`** — recovery for a submit that failed, carrying the signed body to re-POST, a `possiblyBroadcast` flag, and the commit txid when the failure named one. The two are deliberately separate. `commitTxid` is a regex over a prose error message, which is fine for naming a transaction the user can go look up and far too weak to decide whether one *exists* — so `possiblyBroadcast` is what recovery branches on, and it clears only on a `4xx`, where the server validates the PSBT, the reveal and their binding before it touches a node. A `5xx`, a timeout or a dropped connection all leave it set, because the two mistakes are not symmetric: wrongly concluding "nothing was broadcast" lets a caller compose a second transaction and strand an ordinal's commit forever, while wrongly concluding the opposite costs one idempotent replay. `useCreateToken`'s `retry()` replays the submit alone; re-running the workflow is what the error exists to prevent.
- **`useCreateToken()` (react)** — the data layer for a create screen: form values, repeatable key/value attribute rows collapsed to the wire map (blank rows dropped, duplicates reported instead of silently overwritten), media upload, per-field validation, the quote-then-confirm step machine, progress, and reset/retry. The ordinals rule — one indivisible, locked inscription — is enforced in the hook's state, not in the form's `editable` props, so a custom UI cannot get around it; `"slow"` is withheld from the fee presets for ordinals, whose reveal is signed once and can never be fee-bumped. Any edit, including the fee rate, drops the held quote, so a Back-edit-Create round trip cannot sign against numbers nobody saw.
  Two things it will not let a screen do. Once `awaitingReplay` is set, the run has one exit and it is forward: the held submit body is what every `retry()` replays — however often the replay itself fails — and **`goBack()` refuses**, because returning to the form would drop that body and let the next Create compose and broadcast a *second* transaction. And a quote or a pin is taken once per press, guarded on a ref rather than the `quoting` / `uploadingImage` flags beside it: two taps land in one React batch, where the second callback still sees the first flag unset. A held quote is reused rather than re-asked, so backing out of the confirm sheet and pressing Create again costs nothing; `requestQuote()` also refuses outright when `canQuote` is false, since the form's `disabled` is not a place to keep a guard on a metered call.
- **A recovery survives a restart.** `useCreateToken` takes a `retryStore` — three JSON methods (`load` / `save` / `clear`) over `AsyncStorage`, `localStorage` or a file — and a held recovery is restored on mount, straight onto the failed step with `retry()` waiting. Refusing `goBack()` keeps the signed body away from the user; this keeps it away from the *process*, which is the half that actually matters: React state does not survive an OS kill or a swipe out of the app switcher, and losing that body is precisely the permanently stranded ordinal commit the whole replay design exists to prevent. Only a possibly-broadcast body is written; one the server positively rejected can be re-composed for the price of a pin. Key it by network and funding address — a recovery belongs to the wallet that signed it.
- **A replay that will not go through now has a way out.** A replay can be *refused* rather than merely fail — a node answering "transaction already in block chain" for one that is, in fact, mined — and a screen that only offers Retry then has no exit at all but killing the app, which drops the same body without saying so. `replayRejected` reports that the last replay came back `4xx`, `replayAttempts` counts them, and once `canAbandonReplay` is set — a replay was tried, and failed — `abandonReplay()` drops the body and returns to the form. It is locked until then, because before a replay has been tried Retry is simply the right answer and this is irreversible. `pendingSubmitJson` is the body in a form that can be copied out first; the native sheet requires that copy before it will let the button through.
- **`randomNumericAssetName()`** — a random numeric `A…` name, uniform over the whole valid range and 64 bits wide, which is the one form Counterparty registers for free. Surfaced on the hook as `generateName()` / `canGenerateName`, and in the native Create screen as a **Generate** button beside the name field, matching horizon.market's `/create-asset`. It is the difference between creating a token now and topping up XCP first.
- **The XCP name fee is surfaced, not discovered.** A quote's `totalCostSats` is BTC only, while Counterparty charges 0.5 XCP to register a named asset (0.25 for a subasset, free for a numeric `A…` name) — so a short balance used to surface as a generic compose error after the fees had been approved. A fee is a fact about a name, so an empty one costs nothing: pricing the untyped field as a named registration put a 0.5 XCP warning, a balance read and a red "you cannot afford this" on a form nobody had touched yet. `xcpNameFee(name)` is that number, and `useCreateToken` reads the **funding address's** XCP balance — Counterparty debits the fee from the issuance's source address, so XCP sitting on the wallet's taproot address cannot pay for it — to block a creation it positively cannot pay for. Positively: when the balance is unknown — the read failed, or no Counterparty API is configured for the network, which the new `counterpartyApiBaseUrl` on the React context distinguishes from an answered zero — it warns and lets the attempt through, because refusing on a balance nobody could read is worse than a clear warning. The live read is debounced for the form hint, so `requestQuote()` settles it on the spot rather than on the timer's schedule — otherwise pressing Create quickly enough walks straight past the guard, which is the exact metered failure it exists to prevent.
- **`counterpartyApiBaseUrl` on the React context** — the Counterparty API base URL the client actually reads from, with the client's own resolution applied, mirroring `zeldApiBaseUrl`. It is how a hook tells "we did not ask" apart from "the answer was zero" without reaching into the client's private config.
- **`dismissible` on `Modal`** (web + native, defaults to `true`) — withdraws all three dismiss affordances at once: the ✕, the backdrop, and Escape / the Android back button. For the steps that genuinely have one way out, where a ✕ wired to a handler that refuses would read as a broken app rather than a deliberate lock.
- **Local guards** — `validateCounterpartyAssetName` (named / numeric / subasset, mirroring the server's rules including the numeric range and the 250-char cap), `validateCreationQuantity`, `validateCreationAttributes` (measured in UTF-8 *bytes*, as the server does), `isIpfsUri`, `isFundableCreationAddress`, `parentAssetOf`, `isNumericAssetName`, plus the server's limits as constants. These exist because the quote endpoint spends real resources before it can fail: a name typo should cost a form hint, not an orphaned pin.
- **`creationQuoteParams(params, addresses)`** — the single resolution of which address funds a creation, which one receives an inscription, and when a `public_key` is owed. Exported because the quote and the transaction have to be composed from the *same* params: a screen that quotes first (to show real fees before asking for a signature) would otherwise hand-roll it, and a second definition of "which address funds a creation" is a divergence waiting to sign something other than what was quoted. `useCreateToken` and `createToken` both go through it, so the local guards now also run on the quote — the call that actually costs a pin.
- **`psbtBase64ToHex(psbt)`** — the creations API is the only endpoint that answers a base64 PSBT, and every signer in this SDK works in hex. Byte-level rather than a bitcoinjs round-trip, and it asserts the magic bytes rather than guessing at the encoding, since a base64 string can consist entirely of hex characters.
- The example mobile app (`apps/native`) gains a **Create screen** behind a new "Create" entry in the header's hamburger menu. Image (via `expo-image-picker`), name with live per-protocol validation, description, a fee-rate row, and an **Advanced** section behind a chevron: the Counterparty / Ordinals selector, then quantity, divisible and locked — read-only at their defaults under Ordinals rather than hidden, so nothing silently disappears — and the attribute rows with a "+" to add one. Pressing Create takes the quote and opens the same `Modal` the sell and buy flows use, showing the real fees as facts, then the same `WorkflowProgress`. It wears the app's normal chrome and shows the same login gate the Sell and Wallet tabs do, plus the Profile screen's sign-in notice, since both the quote and the upload are session-gated. Two mistakes are caught before they cost a round trip: an iOS HEIC photo, which the API's allowlist refuses — read from the picker's mimeType, or from the file extension when it reports none, and refused outright when neither can name it, since a default of "probably a JPEG" would wave that same HEIC through — and a file over the 350 kB inscription ceiling, which the server only enforces on the bytes it fetches back at quote time, so an oversized image otherwise uploads happily and fails later. Once the transaction may be on-chain the sheet drops its Back button and stops dismissing, leaving Retry: the affordance side of the hook's own refusal to walk away from a broadcast it can still finish. It stops dismissing mid-broadcast too, since `close()` refuses there as well and a ✕ that does nothing reads as a broken app. The held body outlives the app through an `AsyncStorage` `retryStore` keyed by network and funding address, and once a replay has failed the sheet offers to copy the signed transaction out and then give up — in that order, because giving up is irreversible and that is the only copy.

### Changed

- The three example apps (`apps/cli`, `apps/native`, `apps/web`) leave their scaffold versions (`0.1.0` / `0.0.1` / `0.0.1`) for `1.0.0` — the version `apps/native/app.json` already ships to TestFlight — and `apps/native` gains the `private` field the other two already had. All three are unpublished and the CLI's `--version` comes from this package, so nothing user-visible moves.

## [0.2.11] - 2026-08-11

**Profiles.** horizon.market's profile page — the username you trade under, the bio, the avatar, which of your wallets are public — had no client surface at all: it was a web page talking to its own session, and a mobile client could neither read a profile nor change one. The server side opened that up (UnspendableLabs/Horizon-Market#1149), and this release is the client half: every `/api/profiles/*` endpoint as a typed method, two React hooks over them, and a Profile screen in the example mobile app.

Everything under `me` is **session-gated** — unlike the atomic-swap endpoints there is no on-chain signature to stand in for authentication — so `signInWithWallet()` (which the React provider already runs on connect) is the prerequisite. The public read surface needs nothing: it serves only profiles whose owner made them public, and a private username 404s exactly like an unknown one, so nothing here reveals that an account exists.

**Tokens.** A listing told you what was for sale but nothing about *what it is*: 0.2.10 let a feed be pinned to one asset, and there was still no way to read that asset's supply, its floor, its artwork, its trade history — let alone find it by name. Five asset types meant five unrelated backends, which is why no client had ever tried. The server closed that with one API that speaks the same JSON for all five (UnspendableLabs/Horizon-Market#1152) plus a cross-protocol autocomplete (#1154) and a public browse endpoint (#1158); this release is the client half — every endpoint as a typed method, five React hooks over them, and three new screens in the example mobile app: a token, a search, and a Token Explorer behind a new header menu.

Building that explorer is what surfaced #1162: the browse feed answered a placeholder for essentially every Counterparty row, because `assets.image` is empty across most of the 280k catalogue and the artwork only exists once the asset *description* is resolved. The server now does that resolution under a deadline and reports the result in a new `artwork` status, which is why a page can be honest about being half-illustrated without calling it a failure.

The shape is what makes it worth having. `stats` and `properties` are ordered lists of **typed** values (`sats`, `address`, `datetime`, `badge`, …) rather than pre-formatted strings, so the server can add a row for any asset type and it renders with no client change, and formatting stays where the locale is known. `capabilities` / `availableSections` say which sub-resources exist, so a tab bar comes from the response instead of hard-coded protocol knowledge. And `offers.atomicSwapsQuery` is the literal query for `listSwaps()` — no second source of truth for what is buyable, and the listing a client fetches is exactly the set `offers.count` described.

Every price is an integer count of **satoshis, per whole unit** (so a floor and a last price are directly comparable); `supply` and an activity row's `quantity` stay decimal **strings**, because they are bigint at rest and exceed what a float represents exactly.

### Added

- **Own profile** on the client — `getMyProfile()`, `updateMyProfile({ username?, bio?, isPublic? })` (a partial update; picking a real username *and* going public completes profile setup and grants the one-off `profile-setup` reward), `checkUsernameAvailability(username)` (your own current name reports as available, so a no-op rename isn't a conflict), `listMyWallets()` / `setWalletVisibility(address, isPublic)` (an idempotent *set*, so a retry can't flip the value back), `listMyAssets()`, `listMyLikedAssets()`, `followAsset()` / `unfollowAsset()`, and `getMyPoints()`.
- **Avatars** — `uploadMyAvatar(image)` takes a `Blob`/`File` **or** a React Native `{ uri, name, type }` picker result and posts it as multipart (the boundary is left to `fetch`); the server re-encodes to a 512×512 PNG, max 5 MB. Reading your own avatar back is `getMyAvatarDataUrl()`, which returns a `data:` URL rather than a link: that endpoint is auth-gated and served `private, no-store`, so unlike a public profile's avatar its URL cannot be handed to an `<img>`/`<Image>`.
- **Public reads** — `getPublicProfile(username)` (`null` rather than a throw when nothing public lives there — the API deliberately can't distinguish private from unknown), `publicAvatarUrl(username)`, `listPublicCuratedAssets()`, `listPublicLikedAssets()`, and `listPublicProfileListings()` / `listPublicProfilePurchases()`, whose swaps come back in the same shape `listSwaps()` returns, so an existing parser applies unchanged.
- **`useProfile()` / `useProfileWallets()`** (react) — the data layer for a profile screen: load, edit-and-save (a rejected save lands in `saveError` instead of throwing at the form), debounce-able `checkUsername`, avatar upload with an automatic re-read of the bytes (the avatar URL is stable across uploads, so nothing repaints without it), and per-wallet visibility. Both stay idle until the wallet sign-in lands and clear themselves on sign-out.
- **`isPlaceholderUsername(username)`** — a fresh account is created with a random UUID username; this is the check for "never picked one", so a client shows an empty field instead of printing the UUID.
- The example mobile app (`apps/native`) gains a **Profile screen**, reached from a user icon added to the right of the header wordmark. Avatar (via `expo-image-picker`), username with live availability, bio, a public/private switch, points and credits. Disconnected, it shows the same login gate as the Sell and Wallet tabs. It wears the app's normal chrome — the same header above, the same tab bar below — so it reads as an ordinary screen and every tab stays one tap away. The per-wallet visibility toggles are deliberately left to the web app: a phone holds one wallet, so there is nothing to arbitrate between.
- **`getToken(ref)` / `getTokenChart(ref, …)` / `getTokenActivity(ref, …)` / `searchTokens(…)`** — the `/api/tokens/*` surface. A token is addressed by a `TokenRef` (`{ protocol, id }`) and `tokenApiPath()` is the one place the five URL shapes live, so the detail, chart and activity calls cannot drift onto different tokens. `getToken` and `getTokenChart` answer `null` rather than throwing on a 404: an unknown asset, a Kontor token asked of a mainnet host (Kontor is signet-only), and a one-of-a-kind token with no price series are all ordinary answers, not failures.
- **`tokenRefFromSwap(swap)`** — the token a listing sells, or `null` when it names none (a Kontor NFT row with no id, a hand-built fixture). This is what makes an asset name in a swap list linkable without the list knowing anything about protocols; a subasset resolves to its longname, which is the form the detail route documents.
- **`useToken()` / `useTokenChart()` / `useTokenActivity()` (react)** — the data layer for a token screen. All three key off the token's *identity* rather than the ref object, so a screen can build `{ protocol, id }` inline in its render without refetching forever, and a slower earlier read never overwrites a newer one. Every read is abortable and is dropped the moment it is superseded — a token switch, a range change or an unmount — rather than left to finish for a screen nobody is looking at; an aborted read is not an error. `loading` starts true for a non-null ref, since the read begins in an effect and starting at `false` gives a screen one frame that is neither loading nor loaded. `useTokenChart` keeps the previous series on screen while the next range loads, so changing range doesn't blank the graph.
- **`useTokenSearch()` (react)** — debounced (250 ms) autocomplete that aborts the superseded request rather than letting five upstreams finish for a query the user has already moved past. It surfaces `degraded` — a source that timed out, or a failed offer aggregate — because a partial answer is otherwise indistinguishable from a complete one: every row comes back unlisted and unpriced, which reads exactly like a page where nothing happens to be listed. A `skipped` source (a protocol filter, or Kontor off signet) is deterministic and deliberately *not* degradation.
- **`listTokens({ protocol, offset, limit, listedOnly })`** — the browse half of the tokens API (UnspendableLabs/Horizon-Market#1158): one page of one protocol's catalogue, in the same row shape `searchTokens()` returns, so a grid tile and a search hit render from one component and both open through `apiUrl`. One protocol per call and no merged feed — three catalogues ordered by three unrelated things (issuance height, inscription order, mint order) cannot be interleaved into a list that pages coherently, since page 2 would be computed from a different merge than page 1 the moment any upstream moved. `null` rather than an empty page when the network doesn't serve the protocol (Kontor NFTs off signet), which a caller would otherwise page through forever. `source` says where the page came from — a full `catalogue`, Horizon's `order_book` (under `listedOnly`), or a bounded `recent_window` of the newest inscriptions — so "the list ended at row 100" can be shown as the edge of what is browsable rather than as a bug.
- **`useTokenList()` (react)** — the data layer for a browse grid: the first page on mount, `loadMore()` from the loaded count, and a re-read from offset 0 whenever the feed's identity (`protocol`, `listedOnly`) changes, so one catalogue's rows are never appended to another's. Same guarantees as `useTokenActivity`: a superseded page is aborted and dropped rather than spliced in late, an aborted read is not an error, `loadMore` stays referentially stable for a grid's `onEndReached` and cannot double-fetch the same offset when that fires twice in a tick, and `notAvailable` distinguishes "this network doesn't serve this protocol" from an empty list. `degraded` covers the two statuses that mean something is missing (names, prices); `artworkPartial` is surfaced separately, because a grid that warns "something went wrong" over a picture the next read will supply is a worse grid. Every way a feed can end ends it: a page the host stopped serving, an empty page under a non-zero total, and the count itself all put `hasMore` at false, because anything else has `onEndReached` re-reading the same dead offset at every scroll. And rows are de-duplicated by `canonicalId` on append — paging is by offset over a list that moves, so an item added between two reads shifts everything after it (one shift per new inscription on a newest-first `recent_window`) and hands the tail of one page back at the head of the next. `pagedCount` is what the server has actually sent, which is where the next page is read from and which runs ahead of `tokens.length` once a duplicate has been dropped.
- **`hydration` / `artwork` / `offers` on a browse page** (`TokenHydrationStatus`, `TokenArtworkStatus`, `TokenOfferAggregateStatus`) — three ways a page can say less than the server normally would, each one producing a response that reads exactly like a healthy one. `hydration: "error"` means an `order_book` page could not be named and its rows read `A9587…` instead of `RAREPEPE.card`; `offers: "error"` means the aggregate failed and every row reads unlisted and unpriced, which is indistinguishable from a page where nothing is for sale. `artwork: "partial"` (UnspendableLabs/Horizon-Market#1162) is deliberately neither: most of the Counterparty catalogue keeps its image in the asset description rather than in a column, so illustrating a page means the server resolving those descriptions against third-party hosts under a deadline, and rows that lose that race keep a placeholder they shouldn't have. Nothing failed, and the resolutions that missed the deadline finish into the server's cache — so it is a reason to offer a re-read, never to show an error. `useTokenList` draws that line for you: `degraded` covers the first two, `artworkPartial` is its own signal. All three default to `"ok"` when absent, so the SDK works unchanged against a host that predates them.
- **`TokenSearchSummary`** — `TokenSummary` plus the `match` a search hit carries, mirroring the server-side split that made the row shared between search and browse. **The wire format is unchanged**; only the TS type moved, so code reading `results[i].match` off `searchTokens()` — or off `useTokenSearch().results`, which returns the search row too — still compiles, while a browse row no longer claims a field it never had.
- **`kontorAssetKind`, `excludePending` and `expired` on `listSwaps()`**, and `kontorAssetKind` / `expired` / `excludePending` / `unattached` / `listingType` as fixed pins on `useSwapList` alongside `assetName` / `kontorNftId`. KOR-token and NFT listings share one `listingType`, so a KOR-pinned feed without the kind also lists every Kontor NFT — against a `count` that excluded them. These are the keys the tokens API hands out in `offers.atomicSwapsQuery`, and a feed that drops any one of them answers a different set from the `offers.count` rendered above it, so `useSwapList` can now send all of them. The listing-state three narrow the open-offers feed only: "Sold" is completed sales, where "expired" and "purchase still unconfirmed" do not describe the same thing. `listingType` as a *pin* (as opposed to the existing `defaultListingType`, which only seeds the control) matters on a feed narrowed to one asset: the type is then a property of that asset, not a choice, so `setListingType` becomes a no-op and `listingTypePinned` lets a renderer hide the control instead of offering one that could only answer an empty list under a non-zero count. Both packaged `SwapList` components do exactly that.
- **`showToolbar` on both `SwapList` components** — draws the filter/sort/My-swaps/Sold row above the grid, on by default. Off is for a feed that is one *section* of a page rather than the page itself: a token detail's "Offers" tab is already narrowed to one asset, and stacking the Buy screen's browsing controls over a handful of same-asset rows offers a way out of the very thing the reader navigated to. Distinct from `listingTypePinned`, which hides one control that cannot move; this is about whether the surface should offer controls at all.
- **`onTokenPress` on the native `SwapList`** — makes each tile's asset name a link, handing the host the `TokenRef` to navigate with. Listings that name no token keep a plain, unlinked name rather than a tap target that goes nowhere, and omitting the prop leaves the list exactly as it was.
- The example mobile app (`apps/native`) gains a **token screen** and a **search screen**. The token screen is one component tree for all five asset types, with its section tabs built from `availableSections`. Above the tab bar stands only what identifies the token — artwork, name, subtitle, tagline — so the tabs are reachable without scrolling past a page of preamble; everything the payload says *about* it (description, market tiles, the typed stat and property rows, attributes, links) is the first tab, **Info**. Then the open offers (the same pinned `SwapList`, minus its toolbar, so the whole existing buy path applies unchanged), a price chart drawn with `react-native-svg`, and paginated sales. Search is reached from a magnifier added to the header; results carry a thumbnail and floor price, and tapping one lands on the same token screen. The header wordmark is now the way home, as on the website — it returns to Buy, the first tab, from anywhere including a pushed token or search screen. Artwork on both screens goes through one component, because `<Image source={{ uri }}/>` gets three cases wrong: a vector logo (KOR is served as `/kontor-mark.svg`) never paints, since React Native decodes no SVG; XCP has no artwork in the API at all and falls back to the generic placeholder, so its brand mark is drawn locally rather than pointed at the website's mainnet-hardcoded `xcp-logo.png`; and most Counterparty assets genuinely have no image anywhere, so they get the API's deterministic pastel placeholder (the one horizon.market draws, so a token looks the same on both) with the token's monogram over it — a bare gradient, and worse a dimmed one, reads as a broken image rather than as an unillustrated token. Both wear the app's normal chrome, like the Profile screen. The search screen states the server's two real limits up front — a Kontor NFT is findable by `nft_id` only and an inscription by number or id, since neither has a searchable on-chain name — so an empty result reads as a limit rather than a bug.
- The example mobile app (`apps/native`) gains a **hamburger menu** in the header and, behind it, a **Token Explorer** screen — horizon.market's `/token-explorer` as a phone screen. The Buy tab lists what is *for sale*; this lists what *exists*: a two-column grid of one protocol's catalogue, with the protocol tabs and the Listed/All toggle the website has, paging as the user scrolls. The Kontor tab appears on signet only, since off it the endpoint has nothing to serve; the toggle is offered for every protocol, Kontor included, because `listedOnly` pages Horizon's own protocol-agnostic order book rather than each protocol's listing index. Tiles carry the same artwork treatment as the search rows and open the same token screen, and the footer says when a feed is a *window* of recent items rather than the whole catalogue. A page the server could only half-illustrate gets a quiet tappable "still resolving — tap to reload" line rather than a warning banner, since re-reading is what actually fixes it. The menu is the header's third entry point (search, profile, menu) and is where the app's future non-tab destinations go: pages, as opposed to the four modes the bottom bar switches between.

## [0.2.10] - 2026-08-06

**The swap feed can now be pinned to a single asset.** An asset- or NFT-detail page needs "the listings for *this* one" — but `useSwapList` always browsed the whole marketplace, and for Kontor there was no way to ask at all: Kontor listings carry no asset name, and `listSwaps` had no parameter naming the escrowed NFT. Both gaps close here, so a URL-driven detail view (horizon.market's `/nfts/[nft_id]` page) can mount the same hook, the same grid, the same buy path — just narrowed to one asset.

### Added

- **`assetName` / `kontorNftId` options on `useSwapList`** — fixed exact filters threaded into every feed fetch for the hook's lifetime. Unlike the `default*` options there is no setter: a URL-driven view remounts to change them, and every user-facing control (sort, Sold, My swaps, pagination) keeps working *within* the pinned asset. `assetName` matches Counterparty assets and ordinal inscriptions (ordinal listings store the inscription id as their asset name); `kontorNftId` is its Kontor counterpart. Facet counts do **not** honor these filters — leave `includeFacets` off when pinning.
- **`kontorNftId` on `ListSwapsParams` / `client.listSwaps()`** — sent as `kontor_nft_id`, matching only the swap escrowing that NFT. `assetName` already existed here; this fills the Kontor half.
- The example mobile app (`apps/native`) shows a Horizon-branded header above the tabbed screens.

## [0.2.9] - 2026-08-05

**A protocol that isn't configured no longer renders as if it were merely empty.** The packaged surfaces showed every protocol everywhere: the wallet printed a KOR row on mainnet (where Kontor doesn't exist yet) and a ZELD row on signet (where ZELD has no API), and the swap filter offered a Kontor tab that could never return listings. The rule is now *configured ⇒ visible*: ZELD shows wherever a ZeldHash API resolves (mainnet by default, or an explicit `zeldApiBaseUrl`), Kontor wherever `kontorNetwork` is set — so lighting Kontor up on mainnet later is just configuring it there, no UI change.

**And a completed purchase no longer strands in an error dialog.** Seen dogfooding /buy on signet: the swap reveal broadcasts, the NFT detaches to the buyer — and the drawer shows "Purchase failed" anyway, because the recording POST raced the server's electrs view of the chain and lost. The buyer owned the asset; the marketplace just didn't know yet, and the only way out was a manual Retry behind a developer-facing warning.

### Added

- **`useProtocolVisibility()`** (react) — `{ zeld, kontor }` booleans derived from the provider config, the single rule behind every protocol-scoped surface. Exported so a host app can gate its own protocol UI (a custom filter sidebar, a nav entry) off the same switch.
- **`useSwapFilterTabs()`** (react) — `FILTER_TABS` with hidden protocols removed; what the packaged `<SwapList/>` now renders.
- **`visibleFilterTabs(visibility)`** + **`ProtocolVisibility`** (`/swaps`, WASM-free) — the pure form, for non-React or SSR-side consumers.
- The context now exposes the **resolved `zeldApiBaseUrl`** (the client's mainnet default applied), so hooks can tell "ZELD isn't read here" apart from "ZELD balance is 0".

### Changed

- **`WalletBalances` / `WalletBalanceSummary`**: the KOR and ZELD headline rows only render where their protocol is configured — a network the protocol doesn't run on gets no row at all, not a dead "0" inviting deposits nothing can read back. The "other holdings" **Kontor tab** likewise only exists where Kontor is configured (its "signet only" notice was a permanent dead tab everywhere else).
- **`useSellOrderForm().assetGroups`**: a hidden protocol contributes no group, even if the persistent balances cache still holds options seeded before the host dropped that endpoint.
- **`<SwapList/>`** (web + native) renders `useSwapFilterTabs()` instead of the static `FILTER_TABS`, which remains exported unchanged.
- **`KontorPurchaseNotRecordedError`'s message is written for the end user.** UIs surface it verbatim, and the old text ("Do NOT retry fillSwaps — the offer is already consumed…") read as a warning aimed at whoever was holding the screen. It now says what the user needs: the purchase went through on-chain, only the bookkeeping is missing, and Retry re-records the same transaction without signing, broadcasting, or paying again. The guidance for SDK consumers moved to the class JSDoc; detection by `error.name` is unchanged.

### Fixed

- **An unconfigured ZELD source reported `ok` with an empty list** — a confident "0" about a balance that was never looked up. It now reports `unread` with a reason, like ordinals and Kontor already did.
- **`fillSwaps` now retries the Kontor purchase recording itself** before surfacing anything. The reveal is already on-chain when the recording POST runs, so giving up on the first failure turns a done deal into an error dialog. Transient failures — a dropped response, a 5xx, or the server's verification not *finding* the just-broadcast reveal (or its commit/funding ancestors) yet — are retried on a ~30s backoff schedule (1s/2s/4s/8s/15s). Verdicts (already filled, buyer mismatch, wrong spender) still fail immediately: retrying cannot change them.
- **A recording the server already holds counts as recorded.** When a POST lands but its response is lost, the replay is refused with "already pending" while the pending sale actually exists. Every failed attempt now checks the pending-sales read (the same authority the UI polls) for the carried txid and returns success when it is there — someone *else's* pending txid still fails.

## [0.2.8] - 2026-08-03

**A registered wallet's KOR balance displayed doubled.** Found dogfooding the 0.2.7 faucet: request 10 KOR, watch the wallet show +20. The chain was innocent — one transfer, 10 KOR on the ledger; the read was not.

### Fixed

- **`getKontorHoldings()` no longer counts the same ledger row twice.** The holdings read sums KOR across every plausible holder ref — the registered `signer-id`, the wallet's internal x-only key, the bech32m-tweaked output key — a union built when those were distinct rows on the ledger. They no longer are: the Kontor runtime now *canonicalizes* an `x-only-pubkey` holder-ref to its registered `signer-id` before touching the ledger (`Holder::from_holder_ref`, in view frames too), so `balance(x-only)` and `balance(signer-id)` answer from the same row, and summing both showed it twice.
  - `holderCandidates` now drops the session key once a signer-id is resolved for it — the id came from that very key via the indexer's reverse index, so the alias is a certainty, not a heuristic. The key is still marked seen, so a taproot output key equal to it (wallets that expose the tweaked key as `xOnlyPubkey`) can't re-add the aliased row. A *different* tweaked key stays: that is a distinct identity with its own row, and summing it remains correct.
  - This hit **every** wallet with a signer-id, not just faucet users — any credit creates the recipient's identity row (the faucet transfer itself does), after which the reverse lookup resolves and the double-count began. NFTs were never double-counted (deduplicated by `nftId`); the on-chain balance was always correct — display only.

## [0.2.7] - 2026-07-31

**A faucet button in the wallet's KOR row.** A signet wallet holding no KOR is stuck: Kontor charges gas in KOR, an account with none has its operation dropped before execution, and buying KOR would itself cost gas. The pre-flights added in 0.2.5 report that deadlock accurately and leave the user with nowhere to go. This release ships the way out — the Portal's signet faucet, reachable from the wallet screen on web *and* mobile, next to the balance it fixes.

### Added

- **`useKontorFaucet()` and `client.requestKontorFaucet()` — ask the signet faucet for KOR.** The hook is a small state machine (`available`, `status`, `result`, `error`, `request()`, `reset()`) whose `request()` never rejects, so a button's `onPress` needs no try/catch; the client method is the same call for the CLI and for scripts. It credits the connected wallet's taproot key (`getAddresses().xOnlyPubkey` — the faucet credits a key, not an address) and resolves with the faucet's commit + reveal txids. The KOR lands when the reveal confirms, about a block later, so neither one refreshes balances — the host does that when it dismisses its success UI.
  - **`available` is the render condition, not a disabled state**: it is false off Kontor signet (mainnet has no faucet, and a greyed-out button there would advertise free coins that don't exist) and false for a wallet exposing no taproot key. The client method refuses the same cases before making a request.
  - Endpoint defaults to `${baseUrl}/api/kontor-faucet` — horizon.market's proxy in front of the Portal faucet, which is where a browser has to go anyway (the Portal sets no CORS headers of its own). Override with the new `kontorFaucetUrl` client option / provider prop to hit `{portal}/api/faucet` directly from Node or React Native.
  - **No `@kontor/sdk` behind any of it.** It is a plain `fetch`, so it works in a web bundle built to keep the Kontor WebAssembly out and on a React Native build with no `@kontor/sdk-native` linked — the very builds where every *other* Kontor call fails, and where funding an account is what you'd want to do about it. The main entry exports the bare wire call `requestKontorFaucet` (for a caller holding a recipient key and nothing else) alongside `KONTOR_FAUCET_AMOUNT_KOR`; `/react` exports the hook, `KONTOR_FAUCET_AMOUNT_KOR` and the `KontorFaucetResult` type.
- **`renderTokenAction` on `WalletBalances` (web + native) — where that button goes.** The headline token rows (XCP / KOR / ZELD) ship a fixed set of controls — Deposit / Withdraw / Sell — so a host with one more to add had to choose between forking the component and putting its button somewhere else on the page, away from the balance it acts on. The prop is called once per headline token with that row's line and its return value is rendered at the *start* of the action group, ahead of the SDK's own buttons; return `null` for the rows you don't extend. Both the horizon.market wallet page and the example mobile app now pass `line.symbol === "KOR" ? <KorFaucetAction /> : null` and nothing else.
  - The row shape is exported as `WalletTokenLine` (`symbol`, `amount`, `error`, `asset`, `sellAsset`) so the callback can be typed and can branch on the same balance the row prints — including telling "the wallet holds none" from "the read failed", which `amount: null` plus `error` already keep apart.
  - Same prop, same position, same type name on both entries, so a host that renders both platforms writes the branch once.
- **The example mobile app ships the faucet** (`apps/native`): a droplet button in the KOR row opening a confirm → requesting → txids modal, with the signet-explorer links and the same two Usermaven events the web wallet page reports (`wallet_faucet_opened` / `wallet_faucet_completed`), so the funnel is one chart across web and mobile.

## [0.2.6] - 2026-07-31

### Added

- **`useSellOrderForm()` — the packaged sell form's controller, now public.** An app rendering its own sell UI had `useSellOrder` + `useAssets` and nothing else, so it re-derived by hand every rule sitting between them: the picker's grouping/order/labels, whether the selected asset shows a quantity field, whether the form is submittable, what "Max" means, what to say when one balance source fails rather than comes back empty, and what the result step reports for a listing that broadcast one, two or no transactions. Each of those has a way of being subtly wrong — and one of them *is* wrong when re-derived naively: **Max for KOR is not the balance.** Escrowing KOR and paying the `attach`'s gas draw on the same balance and the gas hold lands first, so "list everything" is always a listing whose own gas makes it unexecutable. The controller has priced that in since 0.2.5; hosts couldn't reach it. It also carries the selection reconciliation a hand-rolled form tends to miss: after a balance refresh the selected option is re-pointed at the fresh object (so Max and the balance cap use current numbers) or cleared when the wallet no longer holds it.
  - Exported from `/react` as `useSellOrderForm` with `AssetGroup`, `SellTrackTx`, `SellResultView` and `UseSellOrderFormResult`. It wraps `useSellOrder` and `useAssets` and re-exposes both, so a host uses it *instead of* them, not alongside — one selection, one refresh cycle.
  - Same hook the packaged `SellOrderForm` renders on both platforms (it moved from `react/internal/` to `react/hooks/` and was renamed from `useSellOrderFormController`; it was never exported, so nothing breaks). What a host builds and what the SDK ships now diverge only in markup.
- **Kontor gas pricing re-exported from `/react`**: `korCostForGas`, `maxListableKor`, `detachGasLimitFromBlob` and the three gas limits. They were reachable only from the main entry, which statically imports `@kontor/sdk` — so a React host wanting to print "gas ≈ 0.0001 KOR" next to a balance had to choose between duplicating the arithmetic and pulling the Kontor WASM backend into a bundle built to avoid it. `kontor/gas.ts` has no `@kontor/sdk` import precisely so it can sit on this side of that line.

### Fixed

- **The React entries' freedom from `@kontor/sdk` is now a test, not a manual check.** 0.2.5 fixed the web bundle eagerly compiling the Kontor WebAssembly and verified it by inspection — but the property is one accidental re-export away from breaking (a helper pulled from a module that happens to neighbour Kontor code is enough), and nothing about the failure is visible in normal use: the entry just gets heavier, and Hermes builds without `@kontor/sdk-native` linked start crashing on import. `react/bundle-purity.test.ts` walks the static import graph of both entries from source and fails on any `@kontor/*` specifier that survives compilation — following relative imports (erroring on one it can't resolve, so the test can't pass by not looking), and deliberately ignoring `import type` (erased) and `import()` (the mechanism that keeps Kontor out of the entry). A companion assertion pins the other direction, because "reaches no Kontor backend" is satisfied just as well by a graph that reaches *nothing*: the entries must still statically reach `kontor/gas.ts`, and that file must still be free of `@kontor/sdk`. Moving the Max affordance's arithmetic behind a module that does pull the backend would keep the first assertion green while the React layer silently lost its ability to price gas at all — so the two are checked together, and with the same import walker, so both directions agree that a bare `import "@kontor/sdk"` counts and an erased `import type` does not.

## [0.2.5] - 2026-07-31

### Added

- **`client.preflightKontorListing()` / `preflightKontorPurchase()` / `preflightKontorDelist()`** — the Kontor gate below, available as an ordinary read so a review screen can refuse *before* asking the user to confirm rather than after. They resolve with `{ ok, error, balanceKor, requiredKor, gasLimit, signerId }` instead of throwing, and are read-only: `view` calls against a **read-only** session, so no funding UTXOs and no wallet signing prompt — bound to the same identity that would sign (both derive from `getAddresses().xOnlyPubkey`), because a pre-flight that checked a different account than the one that pays would prove nothing.
  - `ok: false` carries one of the three refusals — something the wallet can fix. A failure to *check* (unreachable indexer, Kontor not configured) **throws** instead: it is not a verdict, and reporting it as one would tell a funded user to go fund their account. `balanceKor` / `requiredKor` are filled in either way, so a review screen can print the gas cost next to the balance it just read.
  - The workflows call these very functions — `openSellOrder` / `fillSwaps` / `delistSwap` throw `verdict.error` — so what a review screen reported and what the broadcast enforces cannot drift apart. There is one check, with two ergonomics.
  - `isKontorPreflightRefusal(err)` is exported for the throwing side too: a host catching from a workflow can tell a safe, nothing-happened refusal from a real failure without importing three classes to `instanceof`.
  - `horizon sell` / `horizon buy` now run it before their confirmation prompt, and print the gas cost alongside the fee review.
- **React: every packaged review screen refuses a doomed Kontor flow before the user commits** (web + native, one implementation each). The workflows already refuse to broadcast, so this changes *when* the user finds out: previously they confirmed, watched the progress modal, and read the refusal on the result screen. Now the button is disabled with the reason beside it, on all three flows and both platforms:
  - `useBuyReview` / `<BuyReview/>` — a Kontor buy has no composable quote to fail on, so the chain read is its equivalent early warning. `canConfirm` now follows it (it was hard-coded `true` for Kontor).
  - `useSellReview` / `<SellReview/>` — asked off the very params about to be submitted, and the one that saves the most: `openSellOrder` reserves the listing fee (and can burn a listing credit) before its own gate would find out. Folded into `canSign`.
  - `useSwapConfirmation` / `<SwapConfirmation/>` — gains an optional `swap` option, used to gate a Kontor **delist**. The most consequential of the three: a revoke spends the escrow UTXO, so a dropped `detach` can never be retried.
  - All three expose the verdict as `preflight` (`{ loading, blockedReason, checkError, requiredKor, balanceKor, canSubmit, recheck }`), and `useKontorPreflight` / `kontorPreflightNotice` are exported from `/react` so an app rendering its own review UI can gate the same way, with the same wording.
  - **A failed check never blocks.** A refusal disables the button; an unreachable indexer shows a note and leaves it enabled — blocking there would strand a funded user behind a transient outage, and buy nothing, since the workflow re-runs the same check before it broadcasts anything.

### Fixed

- **No Kontor transaction is broadcast any more until chain state says it will actually execute.** Every Kontor contract call is gas-metered: the node holds `gas_limit × gas_to_token_multiplier` KOR from the op's payer *before* dispatching the call, and rejects the op when the payer can't cover it. That rejection happens ahead of execution, so the node writes **no result row** — the op leaves no trace in `/results`, `GET /transactions/{txid}/inspect` still reports it as `Materialized` with a null result, and the SDK's poller (which synthesises its events from result rows) never sees it. The Bitcoin side settles regardless: the seller's attach reveal still creates its escrow output and still pays the listing fee; the buyer's swap reveal still pays the seller; a revoke still spends the escrow. On signet this produced a live listing whose NFT was never escrowed, and then a purchase where the buyer paid 3333 sats and received nothing — with every API surface reporting success. All three Kontor flows now gate on chain state first, with `view` calls only (no signature, no transaction, nothing spent), and every app on this SDK — web, native and the CLI — inherits the gate through `openSellOrder` / `fillSwaps` / `delistSwap`:
  - `openSellOrder` (`listingType: "kontor"`) checks that the seller can pay the attach's gas and **actually holds** the NFT / KOR being listed, before the fee quote is reserved (so a blocked listing never burns a listing credit) and before the attach reveal is broadcast.
  - `fillSwaps` on a Kontor swap checks that the buyer can pay the `Sponsor`'s gas **and that the listing's escrow really holds the advertised asset** — `IncomingOffer.inspect()` is a structural check on the offer blob and says nothing about chain state, so an unbacked listing was previously indistinguishable from a good one right up until the buyer had paid for it.
  - `delistSwap` on a Kontor swap checks that the seller can pay the `detach`'s gas, priced from the limit baked into that offer blob rather than assumed. This is the flow whose failure is **unrecoverable**: a revoke spends the escrow UTXO, so a dropped detach leaves the asset credited to an outpoint that no longer exists and `revoke()` can never be retried. It was previously ungated.
  - All three emit a new `preflightKontor` progress step (Kontor `openSellOrder` / `fillSwaps` / `delistSwap` are now 5 steps), and throw `KontorInsufficientGasError`, `KontorAssetUnavailableError` or `KontorEscrowNotFundedError` — all exported, all carrying the amounts involved (`requiredKor` / `availableKor`) so a host can render "you need KOR" with a top-up affordance. Every one of them is raised before signing, so the user can fund the account and retry with nothing lost.
  - The gate reads the **payer's** holder — the signer-id resolved from the session's internal x-only key — and nothing else. Balance *display* also queries the bech32m-tweaked taproot output key, but that is a different Kontor identity with its own signer-id: the node resolves the payer from the commit envelope's internal key and `attach` moves the asset from `ctx.signer()`, so counting the tweaked key's holdings would have let a wallet clear the gate on KOR the node cannot spend — precisely the silent drop being fixed.
  - An unregistered wallet is answered as "holds nothing" without a chain read at all. Every credit path canonicalises its holder-ref to a signer-id row and creates the signer entry on the way, so "no signer row" implies "no holdings" — and a holder-ref `view` for an unknown x-only key is a deterministic *error* inside the node, which would have turned the commonest way to hit this gate (a brand-new wallet with no KOR) into a cryptic failure instead of a gas error.
  - Listing KOR now requires the amount **plus** its own gas. The two come out of one balance and the hold lands first, so "list my whole balance" cleared both checks taken separately and still had its `attach` dropped. The React sell form's **Max** button for KOR stops short of the gas for the same reason, and disappears when the balance can't cover even that. (It is arithmetic on the *displayed* balance, which sums every holder the wallet might use, so it is a good default rather than a verdict — the review step's `preflight` is what answers authoritatively.)
  - Pricing the gas and checking the asset are one pair of reads, not two. The gas half already resolves the signer-id and the KOR balance, so a listing pre-flight hands both to the asset half instead of asking the indexer the same two questions again — halving its round-trips and removing a window where the two halves of one verdict could describe different moments.
  - An indexer failure during the check surfaces as an error, never as "you have no KOR": the signer lookup distinguishes a 404 (unregistered ⇒ genuinely zero) from a failed request. The workflows pass the client's own `fetch` into it (`KontorContext` gained the field), so a host-supplied `fetch` — a proxy, a React Native polyfill — is honoured here as it already is by every other indexer read; bypassing it would make the check fail to reach an indexer the rest of the SDK reaches fine, and a failed lookup *throws*, so it would block the very flow it protects.
  - A listing that doesn't record **which** asset its escrow holds is treated as unverifiable, not unbacked. `kontorAmount` / `kontorNftId` / `kontorContractAddress` are each nullable on `AtomicSwap` — a pre-convention or third-party listing may name its escrow but not its contents — so the escrow half is skipped (as it already was for a missing `assetUtxoId`) and the gas half still runs. Treating it as a parameter error instead would have taken a listing that is buyable today and made it unbuyable behind a cryptic throw. A field that is present but *malformed* still throws: corrupted listing data is worth surfacing rather than silently disarming the check.
  - **`onProgress` can no longer break a workflow.** A throw from the host's progress callback used to propagate out of the step that had just *succeeded* — on `acceptKontorOffer` that meant an already-broadcast swap reveal surfacing as a raw callback error instead of `KontorPurchaseNotRecordedError`, losing the txid the recovery needs; on the new pre-flight step it would have let the Kontor session escape its `try/finally` unclosed. Progress reporting is telemetry, so it is now contained: a throwing listener is swallowed, the step's own error is never replaced by it, and later events still fire.
  - Also exported: `korCostForGas(gasLimit)`, `detachGasLimitFromBlob(blob)`, `maxListableKor(balance)`, `KONTOR_ATTACH_GAS_LIMIT`, `KONTOR_ACCEPT_GAS_LIMIT`, `KONTOR_DETACH_GAS_LIMIT` and the `KontorGasOperation` type. The pricing half lives in `kontor/gas.ts`, which imports no `@kontor/sdk` — so the React layer can size a Max button from it without pulling the Kontor WASM backend into a bundle that must not load it.
- **The web `./react` bundle stopped eagerly loading the Kontor WASM backend.** The client reaches every Kontor module through a dynamic `import()` precisely so `@kontor/sdk` never evaluates at startup — but the web React entry was built with `splitting: false`, so esbuild inlined those modules and hoisted their top-level `import … from "@kontor/sdk"` into the entry. Importing `/react` at all therefore compiled the Kontor WebAssembly, in apps that never touch Kontor. The native entry already sets `splitting: true` for exactly this reason (there the eager load *crashes* Hermes rather than merely costing); the web entry now does too. Verified: nothing reachable from `dist/react/index.js`'s static import graph references `@kontor/sdk`, and the entry is ~19% smaller. This is also what makes `kontor/gas.ts`'s no-`@kontor/sdk` rule pay off on web, rather than being undone by the bundler.
- **CLI: `--json` now carries a code for the errors a script has to branch on.** Every SDK failure was emitted as `{ error: { message } }`, so telling "fund the account and retry" apart from "the chain already moved, do NOT retry" meant grepping English prose. The SDK's Kontor errors are now mapped to stable codes — `KONTOR_INSUFFICIENT_GAS`, `KONTOR_ASSET_UNAVAILABLE`, `KONTOR_ESCROW_NOT_FUNDED`, `KONTOR_LISTING_NOT_RECORDED`, `KONTOR_PURCHASE_NOT_RECORDED`, `KONTOR_DELIST_NOT_RECORDED`, `KONTOR_UNAVAILABLE`, `ZELD_TOO_MANY_UTXOS` — alongside the CLI's own.

## [0.2.4] - 2026-07-30

### Added

- React: **buy / delist funnel observer callbacks** on `useSwapList` / `<SwapList/>` (web + native) — `onLoginRequired`, `onBuyStarted`, `onDelistStarted` on `useSwapList`, and `onBuySuccess`, `onBuyError`, `onDelistSuccess`, `onDelistError` on `<SwapList/>`. Previously a host could only observe the raw `onSwapSelect` tap (fires for both buy and sell) with no visibility into the login/confirm/result funnel — buy/delist results were consumed entirely inside the component. These are **observers, not overrides**: the built-in login modal, confirmation modal, and result screens still drive the UX unchanged — the callbacks only notify, each passed the full `AtomicSwap` (not just the asset-poor `PendingSale`) so a host can build rich analytics and branch kontor-vs-multisig via `swap.listingType`.
  - `onLoginRequired(swap)` fires from `onItemAction` when acting while logged out, before the login modal opens.
  - `onBuyStarted(swap)` / `onDelistStarted(swap)` fire when the buy/delist confirmation modal opens — immediately, or after a successful login.
  - `onBuySuccess(swap, sales)` / `onBuyError(swap, error)` and `onDelistSuccess(swap)` / `onDelistError(swap, error)` fire from `SwapList`'s existing confirmation wiring.

### Fixed

- **A failed balance read no longer masquerades as an empty wallet.** `WalletBalances` (web + native) rendered "No {group} holdings yet." whenever a tab had no options — including when that source's fetch had *failed*, since `useAssets` resolves a rejected source to an empty list and only records the reason in `errors`, which the component never read. An unreachable indexer, a down API, or a wallet the SDK can't identify all produced a confident, wrong "you own nothing" with no way to tell. A failure is only one of three ways an empty group can lie, so `useAssets` now publishes the whole picture as `sources: Record<SourceKey, SourceState>` — `loading` (the read hasn't settled; previously every tab claimed "no holdings" for the length of the first fetch), `ok`, `error`, or `unread` (this app never asks for that source: no `ordApiBaseUrl`, Kontor off this network). Each `OtherGroup` carries its source's `state`, and the shared `emptyGroupNotice()` decides what both renderers show — **only `ok` licenses the "No {group} holdings yet." claim** and its deposit affordance. A failure also marks the tab (`!`) so it's visible from a non-active tab; `unread` and `loading` don't, being nothing to alarm the user about. `unread` deliberately stays out of `errors`: nothing went wrong and there is nothing to retry.
- **`isEmpty` no longer counts a failed read as an empty wallet.** It was `loadedOnce && !allAssets.length` — true even when every source had failed, which is exactly the conflation the rest of this fix removes. It now also requires that no source failed, so the empty states driven by it are only ever shown for a wallet that was actually read. `SellOrderForm`'s asset picker gets a distinct "Couldn't load your assets" placeholder for that case (the per-source reasons were already listed under it).
- **The headline balances stop reporting a failed read as `0`.** The same lie sat above the tabs: XCP / KOR / ZELD fell back to `"0"` whenever their source yielded no holdings, failure included. `TokenLine` now carries an `error` (XCP ← counterparty, ZELD ← zeld, KOR ← kontor, BTC ← the BTC read) and a null `amount` when set; all four render sites (web + native × full list + dropdown summary) print `—` instead of a balance they could not read, with the reason in the tooltip / accessibility label — and spelled out under the BTC line, which has room for it. This also gives `errors.zeld` a consumer: ZELD has no other-holdings tab, so its failure was previously unreportable.
- **`getKontorHoldings()` now reports why it read nothing.** It deliberately degrades to empty holdings rather than throwing (a Kontor outage must not break the whole balances read), so its silent bail-outs — no `@kontor/sdk` backend, a non-signet network, or a wallet exposing no taproot x-only key — were indistinguishable from an empty wallet and never reached `errors.kontor` at all. The result gains `unavailable: KontorUnavailableReason | null` (`"runtime" | "network" | "wallet-key"`), which `useAssets` turns into a user-facing `errors.kontor`. Null both on success and when Kontor is simply not configured. **Note:** consumers that *construct* a `KontorHoldings` (test doubles) must add the field.
- **CLI: `horizon balances` stops printing `0` for a source it couldn't read.** Same bug, same shape — every read was folded into an empty list on rejection. XCP / ZELD / KOR now print `—` when their read failed (KOR also when `getKontorHoldings()` reports `unavailable`), each failure is named under the table it explains, and `--json` gains an `errors` object (null per source on success) so scripts can tell "holds none" from "couldn't look". The BTC price feed is tracked as its own source (`errors.price`) — without it a down feed just dropped the `(…)` USD suffix, reading as "no price for you" — and an ord API that didn't answer is reported under its own `Ordinals` heading rather than printing nothing at all, which is what an inscription-free wallet also does.
- **The balances cache no longer persists a failed read — or re-fetches everything because of one.** It stored holdings only, so a later mount seeding from it reported no errors and replayed the silent, wrong "you hold nothing" for the rest of the one-hour TTL. The stored payload is now `{ assets, stale }` (cache key bumped `v1` → `v2`, old entries read as a clean miss): the sources that answered are cached, the ones that failed are named, and the next mount paints the cached part immediately while re-fetching *only* the stale sources. Dropping the whole snapshot instead would have made one flaky source — the ord API, typically — cost a full re-read of the other three on every mount until it recovered. A topped-up entry keeps its original timestamp, so a source that keeps failing can't extend the others' TTL indefinitely.

## [0.2.3] - 2026-07-23

### Added

- React: **deposit / withdraw observer callbacks** on `<WalletBalances/>` (web + native) — `onDeposit`, `onWithdraw`, and `onWithdrawComplete`. Previously the only host-observable action was `onSellAsset`; deposit and withdraw happened entirely inside the component, so a host could not track them. These three are **observers, not overrides**: the built-in deposit modal and withdraw form still drive the UX unchanged — the callbacks only notify.
  - `onDeposit(event: WalletDepositEvent)` fires when a deposit address is opened (`{ symbol, depositType, asset? }` — `asset` set when opened from a specific holding).
  - `onWithdraw(event: WalletWithdrawEvent)` fires when a withdraw flow is opened for a balance (`{ target }`, covering BTC + every asset kind).
  - `onWithdrawComplete(event: WalletWithdrawCompleteEvent)` fires when a withdraw broadcasts successfully (`{ target, txid }`).
  - New exported types: `WalletDepositEvent`, `WalletWithdrawEvent`, `WalletWithdrawCompleteEvent`. The shared `useWalletBalancesController` now accepts an optional `{ onDeposit, onWithdraw }` and exposes `openWithdraw(target)`, so both renderers fire the callbacks identically.

## [0.2.2] - 2026-07-22

### Added

- `useSwapList` / `SwapList`: **price-range and collection filters**. New options `defaultPriceMin` / `defaultPriceMax` (inclusive sat bounds) and `defaultCollection` (a collection slug), surfaced as reactive state `priceMin` / `priceMax` / `collection` with setters `setPriceRange(min, max)` and `setCollection(slug)`. Both reset to the first page and re-query `listSwaps` with the matching `priceMin` / `priceMax` / `collection` params (added to the client in 0.1.2); unset bounds are omitted from the query (sent as `undefined`, never `null`). Pair `setPriceRange` with a price bucket's sat-bounds from the facets below.
- `useSwapList` / `SwapList`: opt-in **reactive facet counts** via `includeFacets`. When on, one `getSwapFacets` request (added in 0.1.2) runs per filter change — never one per option — using the exact same filters as the feed (minus sort/pagination), and the counts are exposed as `facets` (per `type`, per price bucket, per `collection`) and `facetsLoading`. Stale responses are seq-guarded, the last-known counts stay visible while the next request is in flight (no flicker to empty), and a facets failure is swallowed — it never surfaces the main `error` banner. Powers a faceted filter sidebar with live, filter-aware counts.
- New **`@unspendablelabs/horizon-market-client/swaps` subpath** — a WASM-free entry that re-exports the SDK's pure swap-list logic: the display derivations (`swapDisplayName`, `swapDisplayTitle`, `swapListItemView`, `swapMonogram`, `swapImageUrl`, `swapDisplayQuantity`, `swapDisplayPricePerUnit`, `pendingSwapTrackingTxid`, `formatQuantity`), the list utilities (`mergeSwapsById`, `sortSwaps`, `paginateSwaps`, `clampPage`, `getSellerAddresses`, `checkIsMySwap`), and the list constants / sort presets / types (`DEFAULT_LIMIT`, `FILTER_TABS`, `SORT_OPTIONS`, `SORT_OPTION_LABELS`, `SORT_MAP`, `SortOption`, `SwapListingType`, `SwapListOrderBy`, `SwapListOrder`, the `PENDING_ORDERS_*` / `MY_SWAPS_*` caps). Unlike the main (`.`) and `./react` barrels — which statically import `@kontor/sdk` and eagerly compile WebAssembly on import — this entry has **zero** runtime dependency on `@kontor/sdk`, `bitcoinjs-lib`, `@scure/*`, `ecpair`, or React, so it imports cleanly in Node unit tests and SSR-reachable code. It lets a host build its own faceted swap browser on the exact pure logic the packaged `<SwapList/>` uses, without duplicating it.

### Changed

- (internal, no consumer-facing change) The swap-list sort presets, list constants, and the `SortOption` / `SwapListingType` / `SwapListOrderBy` / `SwapListOrder` types moved out of the React `useSwapList` module into the WASM-free `swapListConstants` module (the one now published at `./swaps`), removing the circular import between them. They stay re-exported from the `./react` entry, so existing imports (`SORT_OPTIONS`, `SORT_OPTION_LABELS`, `SortOption`, …) are unchanged.

## [0.2.1] - 2026-07-21

### Added

- React: new `onSellAsset?: (asset: AssetOption) => void` prop on the web `<WalletBalances/>` — override the per-asset "Sell" action. When provided, clicking Sell (on the XCP / KOR / ZELD headline tokens and on every "other holdings" tile) calls the host callback with the pre-selected asset instead of opening the built-in inline `<SellOrderForm/>` modal — e.g. to navigate to a dedicated Sell screen. When omitted, the internal modal is used as before. Brings the web component to parity with the native `WalletBalances`, which already exposes `onSellAsset`.
- Counterparty subasset **long names** are now captured and surfaced for display. Subassets list on-chain under a numeric `A…` name; the human-readable long name (e.g. `PEPENARDO.CARD`) was previously fetched from the API but discarded. Now:
  - `CounterpartyBalance` gains `assetLongname: string | null` (read from the balances endpoint's `asset_info.asset_longname`).
  - `AtomicSwap` gains `assetLongname?: string | null` (mapped from the `asset_longname` field the Horizon backend resolves on `listSwaps` / `getSwap`).
  - The owned-asset `AssetOption` (counterparty variant) gains `assetLongname?: string | null`.
- React: every packaged display surface now shows `assetLongname ?? assetName`, so subassets read as their long name instead of `A4950…` — the swap-list tiles / `<SwapList/>`, the buy & sell review screens (`<SwapConfirmation/>` / `<SellOrderForm/>`), and `<WalletBalances/>` (headline + "other holdings" tiles, deposit / withdraw modals, and the placeholder monogram). `assetName` remains the identifier used for image resolution and API calls; only the display label changed.

### Changed

- Withdraw / send: the wallet signature is now requested at **broadcast time, on confirm** — not while preparing the review screen. `prepareSend` (and `prepareBtc` / `prepareCounterparty` / `prepareZeld` / `prepareOrdinal`) now compose and fund the transaction but leave it **unsigned**; `PreparedSend.broadcast()` signs it (prompting the wallet) then publishes. The packaged `<WalletBalances/>` withdraw flow therefore shows its confirmation screen first and only pops the wallet when the user hits "Confirm & send". `feeSats` is unchanged — it is computed from UTXO selection at compose time, so the review screen still shows the exact miner fee before any signature. Kontor sends (`kor` / `kontor-nft`) were already sign-on-broadcast. `SendClient.send()` / `sendAsset()` (the one-shot `prepare().broadcast()` helpers) are unaffected.

## [0.2.0] - 2026-07-20

### Added

- Asynchronous signers: `Signer.signPsbtHex` / `signMessage` may now return `string` **or** `Promise<string>`, so a custom `Signer` can delegate to an external wallet (browser extension / mobile) that signs through a prompt and never exposes its key. Every workflow (`openSellOrder`, `fillSwaps`, `delistSwap`), send helper, and `signAndFinalizeSellPrep` awaits the result; `LocalSigner` / `HDSigner` are unchanged (still synchronous). `getAddresses()` stays synchronous.
- **Kontor now works with external wallets** (browser extension / mobile — Xverse, Horizon Wallet, …), not just in-process key signers. When a `Signer` doesn't implement `getKontorSigning` but exposes a Taproot address and its x-only public key (`getAddresses()` → `{ p2tr, xOnlyPubkey }`), the SDK builds a wallet-backed Kontor `Signing` that delegates transaction signing to `signPsbtHex` and message signing to `signMessage` — so `openSellOrder` / `fillSwaps` / `delistSwap` for KOR & Kontor-NFT listings run through the connected wallet's signing prompt, key never exposed. The wallet's **internal** taproot x-only key is Kontor's identity (re-tweaked to the P2TR address, which is asserted to match the wallet's own so a wrong key/network fails loudly). BLS registration (raw Schnorr-over-digest) is the only Kontor capability unavailable this way, and no marketplace flow needs it. Adds `@scure/btc-signer` / `@scure/base` as direct dependencies.
- React: `HorizonMarketProvider` context gains `initializeWithSigner(signer)` — connect from a host-supplied `Signer` (external wallet) instead of a raw key or phrase; addresses come from the signer, `exportMnemonic()` returns `null`, and `sessionSource` reports `"external"`.
- React: new `autoSignIn` prop on `HorizonMarketProvider` (default `true`) — set `false` to skip the automatic BIP322 wallet sign-in on connect (for hosts that authenticate another way, e.g. a same-origin session cookie, or an external signer whose message signing would pop the wallet). Sign-in stays available on demand via `client.signInWithWallet()`.
- React: exported the sell-review data layer — `useSellReview` plus `SellCost`, `UseSellReviewArgs`, `UseSellReviewResult`, `FeeOption`, and the `FEE_HINTS` / `FEE_LABELS` / `FEE_OPTIONS` constants. It powers the packaged `<SellOrderForm/>` confirm step (listing/attach/network cost breakdown, live fee-rate selection, fee waiver, Kontor listing + attach-miner fee estimates); exporting it lets a host render its own confirmation UI on the exact same data, the way apps already build on `useSellOrder`.
- React: exported the buy-review data layer — `useBuyReview` plus `UseBuyReviewArgs` / `UseBuyReviewResult` (its `FeeOption` and the `FEE_HINTS` / `FEE_LABELS` / `FEE_OPTIONS` constants are already exported via `useSellReview`). It powers the packaged `<SwapConfirmation/>` buy confirm step (price + royalty + buyer miner-fee breakdown, live fee-rate selection, Kontor estimates); exporting it lets a host render its own buy confirmation UI on the exact same data, symmetric with `useSellReview`.

### Changed

- **BREAKING:** `signAndFinalizeSellPrep(quote, signer, btcNetwork)` is now `async` and returns `Promise<SignedSellPrepResult | undefined>` (was synchronous), so it can await asynchronous signers. Add `await` at call sites.

### Fixed

- Native example app (iOS): fixed a launch crash on TestFlight and physical iPhones — `dyld: Library not loaded: @rpath/RNWorklets.framework/RNWorklets`. Expo 57's precompiled native modules shipped a dynamic `RNReanimated.framework` that links `@rpath/RNWorklets.framework`, but that `RNWorklets.framework` was not embedded in the device IPA, so dyld failed before JS started (the simulator build embedded it and hid the issue). `react-native-reanimated` and `react-native-worklets` are now forced to build from source via `expo.autolinking.ios.buildFromSource`; under the app's static linking they compile into static libs, so no dynamic `RNWorklets.framework` is produced and the `@rpath` load disappears. Both must be source-built together — building only worklets leaves the precompiled reanimated referencing the un-embedded framework.

## [0.1.2] - 2026-07-17

### Added

- Price-range and collection filters on `listSwaps`: new `ListSwapsParams.priceMin` / `priceMax` (inclusive bounds in sats) and `collection` (a collection slug the server expands to its asset names, so only Counterparty listings match) — combinable with every existing filter
- `HorizonMarketClient.getSwapFacets(params?, options?)` — one request returns reactive facet counts for a filter set (`SwapFacets`: listings per `type`, per price bucket, and per `collection`); each dimension is counted excluding its own active selection so sibling options keep clickable, non-zero counts. Takes the same filter shape as `listSwaps` minus pagination/sort (`SwapFacetsParams`); new types `SwapFacets`, `SwapFacetsParams`, `PriceBucketFacet` (USD presets resolved to sat-bounds server-side), and `CollectionFacet`

## [0.1.1] - 2026-07-17

### Added

- Pending-order surfacing on `listSwaps`: new `ListSwapsParams.pendingAddress` (a single address, or an array — one query prioritizes a wallet's in-progress orders across all its addresses) plus two new `AtomicSwap` fields, `pendingRole` (`"seller" | "buyer" | null`) and `pendingTxid` (`string | null`), populated only for that address's pending rows and `null` everywhere else
- `useSwapList` / `SwapList` — opt-in `includePendingOrders` surfaces the connected wallet's in-progress orders (pending sell listings still settling on-chain + pending purchases whose buy tx is unconfirmed) as `pendingOrders`, self-polling until each tx confirms; `trackPendingBuy(swap, txid)` optimistically shows a just-made Kontor buy immediately, independent of the server's `pending_address` decoration
- "Sold" feed on `useSwapList` / `SwapList` — `defaultShowSold` option and `showSold` / `setShowSold` / `canShowSold`: browse completed sales (the whole marketplace's, or narrowed to the wallet's own when combined with "My swaps"), as an independent dimension from the "My swaps" filter
- `HorizonMarketClient.recordKontorPurchase(swapId, { buyerAddress, txId })` — safe recovery that replays only the recording POST for a Kontor purchase whose swap reveal is already broadcast on-chain, never re-accepting (and re-broadcasting) the consumed offer
- `kontorPurchaseRecovery(err)` helper and the `KontorPurchaseRecovery` type — extract `{ swapId, txId, buyerAddress }` from a caught `KontorPurchaseNotRecordedError` without pulling the heavy `@kontor/sdk` backend into the main bundle

### Fixed

- Kontor KOR / NFT balance reads now resolve the wallet's registered Kontor `signer-id` (cached per x-only pubkey) and sum balances across every plausible holder ref (signer-id + both x-only-pubkey forms) — a wallet whose assets were credited to its signer-id previously read as a zero balance
- Kontor purchase recording failures now surface the real underlying cause instead of a generic error, and support a safe record-only retry

## [0.1.0] - 2026-07-13

Initial public release.

### Added

- `HorizonMarketClient` — quote → sign → submit atomic-swap workflows: `openSellOrder` (counterparty existing-UTXO + attach prep, ordinal, ZELD existing-UTXO + transfer prep), `fillSwaps` (counterparty / zeld / ordinal, single or multi-buy), and `delistSwap` (BIP322 confirmation)
- Typed REST helpers for all v1 atomic-swap endpoints, each accepting an optional `{ signal?: AbortSignal }` for cancellation
- `LocalSigner` — local P2WPKH + P2TR PSBT signing and BIP322 message signing
- `signAndFinalizeSellPrep` — signs and finalizes attach / ZELD transfer-prep PSBTs for manual sell flows
- Kontor (KOR token + NFT) atomic swaps on signet: `listingType: "kontor"` across `openSellOrder` / `fillSwaps` / `delistSwap`, composed, signed, and broadcast client-side by the embedded `@kontor/sdk`; client options `kontorNetwork` / `kontorIndexerUrl`; `previewKontorListingFee`; orphan-recovery errors `KontorListingNotRecordedError`, `KontorPurchaseNotRecordedError`, `KontorDelistNotRecordedError`, plus `KontorUnavailableError`
- Mnemonic / BIP39 support (pure-JS, web/native-safe): `generateMnemonic`, `validateMnemonic`, `mnemonicToPrivateKey`, `DEFAULT_DERIVATION_PATH` (BIP86 `m/86'/0'/0'/0/0`), and `LocalSigner.fromMnemonic` — the single-key web3auth model (one BIP86 key backs both addresses)
- `HDSigner` — Horizon-Wallet-compatible two-key derivation (BIP84 segwit + BIP86 taproot, `coin_type` per network) with helpers `deriveHorizonWalletKeys`, `horizonWalletPath`, `coinTypeForNetwork`, `privateKeyToMnemonic`. Client options `mnemonic` / `mnemonicOptions` (`{ account?, passphrase? }`; precedence `signer` > `privateKey` > `mnemonic`) derive via `HDSigner.fromMnemonic`
- Cross-platform encrypted keystore helpers (string → string, no file I/O): `encryptKeystore` / `decryptKeystore` (scrypt + AES-256-GCM) and the `Keystore` type, reusable in Node, the browser, and React Native
- Unified send / withdraw for every supported asset type (BTC / Counterparty / ZELD / ordinal / KOR / Kontor NFT): `prepareSend` (exact fee + `broadcast()`) and `send`, with `SendRequest` / `SendResult` / `PreparedSend` types and inscription-UTXO protection
- Owned-balance reads: `getCounterpartyBalances`, `getZeldBalances`, `getKontorHoldings` read the connected wallet's real holdings across both addresses; types `CounterpartyBalance`, `ZeldBalance`, `KontorBalance`, `KontorNftHolding`, `KontorHoldings`
- Wallet sign-in & platform-fee credits: `signInWithWallet` (bearer token) / `signInWithWalletCookie`, `getCredits`, `getSession`, `isAuthenticated`, `signOut`; client options `bearerToken` / `sessionToken`
- Optional progress callbacks on `openSellOrder` / `fillSwaps` / `delistSwap` via a second `WorkflowOptions` argument with `onProgress`; exported types `WorkflowProgressEvent`, `WorkflowOptions`, `OpenSellOrderStep`, `FillSwapsStep`, `DelistSwapStep`
- Client options `counterpartyApiBaseUrl`, `zeldApiBaseUrl`, `kontorNftContractAddress`, plus provider `balancesCacheTtlMs`; exported defaults `DEFAULT_COUNTERPARTY_API_BASE_URL`, `DEFAULT_ZELD_API_BASE_URL`
- `AtomicSwap.imageUrl` and `AtomicSwap.thumbnailUrl` mapped from the API
- React / React Native UI layer (`@unspendablelabs/horizon-market-client/react`): `HorizonMarketProvider`, headless hooks, and platform components `LoginPanel`, `SwapList`, `SellOrderForm`, `SwapConfirmation`, `WorkflowProgress`
- `SwapList` / `useSwapList` — browse funded listings with filters, sort, pagination, and integrated buy/delist flows
- `SellOrderForm` / `useAssets` — list only the connected wallet's owned assets with balances, a persistent 1h cache, a "Refresh" button with "Updated <time>", and a human-units quantity field with a "Max" button; `AssetOption` is a discriminated union scoped to the holding address (`counterparty` / `zeld` / `ordinal` / `kor` / `kontor-nft`)
- Wallet UI components `WithdrawForm`, `WalletBalances`, `WalletBalanceSummary`, `Modal`, plus hooks `useBtcBalance`, `useWithdraw`, `usePrices`, `useFeeEstimates`
- The `horizon` CLI (`init` / `list` / `balances` / `sell` / `buy` / `send`) ships as the package **bin** — `npm install -g @unspendablelabs/horizon-market-client` puts `horizon` on the PATH. Source in `apps/cli`; `init --import` imports a mnemonic via hidden prompt or stdin (no argv exposure)
- ZELD idempotency handling (transfer-prep creates may return HTTP 200 with `created: false` on replay, or 409 on conflict)
- Dual ESM/CJS build with TypeScript declarations

### Security

- Private keys never leave the client: write operations send only signed PSBTs, signed transactions, or BIP322 signatures to the API.
- `decryptKeystore` rejects out-of-bounds scrypt parameters in imported keystores (memory/CPU DoS hardening).

[Unreleased]: https://github.com/UnspendableLabs/Horizon-Market-Client/compare/v0.9.0...HEAD
[0.9.0]: https://github.com/UnspendableLabs/Horizon-Market-Client/compare/v0.8.0...v0.9.0
[0.8.0]: https://github.com/UnspendableLabs/Horizon-Market-Client/compare/v0.7.1...v0.8.0
[0.7.1]: https://github.com/UnspendableLabs/Horizon-Market-Client/compare/v0.7.0...v0.7.1
[0.7.0]: https://github.com/UnspendableLabs/Horizon-Market-Client/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/UnspendableLabs/Horizon-Market-Client/compare/v0.5.1...v0.6.0
[0.5.1]: https://github.com/UnspendableLabs/Horizon-Market-Client/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/UnspendableLabs/Horizon-Market-Client/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/UnspendableLabs/Horizon-Market-Client/compare/v0.3.1...v0.4.0
[0.3.1]: https://github.com/UnspendableLabs/Horizon-Market-Client/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/UnspendableLabs/Horizon-Market-Client/compare/v0.2.11...v0.3.0
[0.2.11]: https://github.com/UnspendableLabs/Horizon-Market-Client/compare/v0.2.10...v0.2.11
[0.2.10]: https://github.com/UnspendableLabs/Horizon-Market-Client/compare/v0.2.9...v0.2.10
[0.2.9]: https://github.com/UnspendableLabs/Horizon-Market-Client/compare/v0.2.8...v0.2.9
[0.2.8]: https://github.com/UnspendableLabs/Horizon-Market-Client/compare/v0.2.7...v0.2.8
[0.2.7]: https://github.com/UnspendableLabs/Horizon-Market-Client/compare/v0.2.6...v0.2.7
[0.2.6]: https://github.com/UnspendableLabs/Horizon-Market-Client/compare/v0.2.5...v0.2.6
[0.2.5]: https://github.com/UnspendableLabs/Horizon-Market-Client/compare/v0.2.4...v0.2.5
[0.2.4]: https://github.com/UnspendableLabs/Horizon-Market-Client/compare/v0.2.3...v0.2.4
[0.2.3]: https://github.com/UnspendableLabs/Horizon-Market-Client/compare/v0.2.2...v0.2.3
[0.2.2]: https://github.com/UnspendableLabs/Horizon-Market-Client/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/UnspendableLabs/Horizon-Market-Client/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/UnspendableLabs/Horizon-Market-Client/compare/v0.1.2...v0.2.0
[0.1.2]: https://github.com/UnspendableLabs/Horizon-Market-Client/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/UnspendableLabs/Horizon-Market-Client/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/UnspendableLabs/Horizon-Market-Client/releases/tag/v0.1.0
