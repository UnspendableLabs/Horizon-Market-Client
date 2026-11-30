// Main client
export { HorizonMarketClient } from "./client.js";
export type {
  OpenSellOrderParams,
  FillSwapsParams,
  DelistSwapOptions,
  CounterpartyBalance,
  ZeldBalance,
  KontorBalance,
  KontorNftHolding,
  KontorHoldings,
  KontorUnavailableReason,
} from "./client.js";

// Unified send / withdraw (all asset types)
export { sendAsset, prepareSend } from "./send/index.js";
export type {
  SendRequest,
  SendResult,
  SendKind,
  SendDeps,
  SendNetwork,
  PreparedSend,
} from "./send/index.js";

// Kontor (KOR token + NFT) sell params and orphan-recovery error
export type {
  KontorSellParams,
  KontorTokenSellParams,
  KontorNftSellParams,
} from "./workflows/sell-kontor.js";
export { KontorListingNotRecordedError } from "./workflows/sell-kontor.js";
export { KontorDelistNotRecordedError } from "./workflows/delist-kontor.js";
export { KontorPurchaseNotRecordedError } from "./workflows/buy-kontor.js";
// A Kontor write whose broadcast could not be confirmed even after a read-only
// re-check: it may be on-chain, so the operation must not be started again. It
// carries the SDK's recovery handle for the exact signed package.
export {
  KontorPublicationUnresolvedError,
  type KontorPublicationOperation,
} from "./kontor/publication.js";
// Safe recovery for a KontorPurchaseNotRecordedError: replay only the recording
// POST (client.recordKontorPurchase) with the carried txid — never re-accept.
export {
  kontorPurchaseRecovery,
  type KontorPurchaseRecovery,
} from "./kontor/purchase-recovery.js";
// Thrown by every Kontor operation when the client was not constructed with
// `kontorNetwork` — exported so consumers can `instanceof` it.
export { KontorUnavailableError } from "./kontor/runtime.js";
// Pre-flight failures — thrown before anything is signed, broadcast, or paid,
// so a caller catching these can surface a fix ("fund your Kontor account with
// KOR", "connect the owning wallet") and let the user retry safely.
export {
  KontorInsufficientGasError,
  KontorAssetUnavailableError,
  KontorEscrowNotFundedError,
  isKontorPreflightRefusal,
  korCostForGas,
  detachGasLimitFromBlob,
  maxListableKor,
  KONTOR_ATTACH_GAS_LIMIT,
  KONTOR_ACCEPT_GAS_LIMIT,
  KONTOR_DETACH_GAS_LIMIT,
} from "./kontor/preflight.js";
export type {
  KontorGasOperation,
  KontorPreflightRefusal,
  KontorPreflightResult,
  KontorListingPreflightParams,
} from "./kontor/preflight.js";
export type { KontorListingFeePreview } from "./api/kontor.js";
// A Kontor recipient is named by PUBLIC KEY, never by Bitcoin address: validate
// one a user pasted (`toPublicKey` of a kor / kontor-nft send), and read the key
// a wallet receives on — what a receive screen must show instead of an address.
export {
  normalizeKontorRecipientKey,
  kontorPublicKeyFromAddresses,
} from "./kontor/recipient.js";
// The signet KOR faucet — the way out of the "no gas, so no way to get gas"
// deadlock the pre-flights above report. `client.requestKontorFaucet()` is the
// ergonomic form (it knows the wallet's key and the configured endpoint); this
// is the bare wire call, for a caller holding a recipient key and nothing else.
export {
  requestKontorFaucet,
  KONTOR_FAUCET_AMOUNT_KOR,
} from "./kontor/faucet.js";
export type {
  KontorFaucetResult,
  RequestKontorFaucetParams,
} from "./kontor/faucet.js";
// Listing reports — the reason catalogue a report form offers, with labels, and
// the bare wire calls behind `client.reportListing()` /
// `client.findReportableListingId()`.
export {
  reportListing,
  findReportableListingId,
  reportableListingQueryFor,
  LISTING_REPORT_REASONS,
  LISTING_REPORT_REASON_LABELS,
  LISTING_REPORT_DETAILS_MAX_LENGTH,
} from "./api/reports.js";
// Account deletion (App Store guideline 5.1.1(v)) — the bare wire call behind
// `client.requestAccountDeletion()`, its server limits, and the free-text
// address parser a deletion form needs.
export {
  requestAccountDeletion,
  parseAccountDeletionAddresses,
  ACCOUNT_DELETION_MESSAGE_MAX_LENGTH,
  ACCOUNT_DELETION_MAX_ADDRESSES,
} from "./api/account-deletion.js";
export type {
  PsbtSellOrderParams,
  SellBroadcastTx,
  SellBroadcastTxKind,
} from "./workflows/sell.js";

// Error class
export { HorizonMarketApiError } from "./api/http.js";

// Signer
export type { Signer, SignPsbtHexOptions } from "./crypto/signer.js";
// LocalSigner: single-key (web3auth). HDSigner: Horizon-Wallet-compatible HD (BIP84 + BIP86).
export { LocalSigner, HDSigner } from "./crypto/signer.js";

// Mnemonic / BIP39 (generate, validate, derive keys, web3auth-key bridge)
export {
  generateMnemonic,
  validateMnemonic,
  mnemonicToPrivateKey,
  privateKeyToMnemonic,
  mnemonicToPrivateKeyEntropy,
  deriveHorizonWalletKeys,
  horizonWalletPath,
  coinTypeForNetwork,
  DEFAULT_DERIVATION_PATH,
  SEGWIT_PURPOSE,
  TAPROOT_PURPOSE,
} from "./crypto/mnemonic.js";
export type {
  MnemonicDeriveOptions,
  HorizonWalletDeriveOptions,
  HorizonWalletKeys,
  DerivedKey,
  PrivateKeyToMnemonicOptions,
} from "./crypto/mnemonic.js";

// Cross-platform encrypted keystore helpers (string → string, no file I/O)
export { encryptKeystore, decryptKeystore } from "./crypto/keystore.js";
export type { Keystore } from "./crypto/keystore.js";

// Domain types
export type {
  AccountDeletionRequest,
  AccountDeletionRequestParams,
  AtomicSwap,
  AssetNameSearchResult,
  AtomicSwapCreateRequest,
  BuyQuote,
  BuyQuoteParams,
  ConfirmDelistResult,
  ListingReport,
  ListingReportReason,
  ReportableListingQuery,
  ReportListingParams,
  CreateSwapResult,
  DelistRequest,
  FeePayment,
  FeeQuoteBtc,
  FeeQuoteZeldTransferPrep,
  KontorAssetKind,
  KontorFunding,
  KontorUtxoInput,
  ListingType,
  ListSwapsParams,
  ListSwapsResult,
  ListSwapGroupsParams,
  ListSwapGroupsResult,
  SwapGroup,
  SwapFacets,
  SwapFacetsParams,
  PriceBucketFacet,
  CollectionFacet,
  AssetFacet,
  LockedAssetUtxoIds,
  Network,
  OnChainPayment,
  Pagination,
  PendingSale,
  PrepKind,
  RequestOptions,
  SellQuote,
  SellQuoteParams,
  ZeldPayment,
  DelistSwapStep,
  FillSwapsStep,
  OpenSellOrderStep,
  WorkflowName,
  WorkflowOptions,
  WorkflowProgressEvent,
  WorkflowProgressPhase,
  WorkflowStep,
} from "./types/index.js";

// Config
export type { HorizonMarketClientOptions } from "./config.js";
export {
  DEFAULT_BASE_URL,
  DEFAULT_KONTOR_INDEXER_URL,
  DEFAULT_COUNTERPARTY_API_BASE_URL,
  DEFAULT_ZELD_API_BASE_URL,
} from "./config.js";

// Advanced (fee-quotes)
export type { FeeQuoteParams } from "./api/fee-quotes.js";

// Authentication (wallet sign-in for platform-fee credits)
export type {
  WalletChallenge,
  WalletSignInParams,
  SessionInfo,
  CreditBalance,
  WalletTokenSignIn,
} from "./api/auth.js";

// Profiles (`/api/profiles/*`) — the account's own profile (session-gated) and
// the public read surface. `isPlaceholderUsername` tells the random UUID a fresh
// account is created with apart from a username the user actually picked;
// `publicAvatarUrl` builds a public avatar URL without a round-trip (the
// client's own methods carry the configured origin).
export { isPlaceholderUsername, publicAvatarUrl } from "./api/profiles.js";
export type {
  MyProfile,
  PublicProfile,
  UpdateMyProfileParams,
  UsernameAvailability,
  ProfileWallet,
  WalletVisibility,
  ProfileAsset,
  ProfileAssetPage,
  ProfileSwapPage,
  ProfilePageParams,
  PointsSummary,
  RewardAction,
  RewardActionStatus,
  FollowState,
  AvatarUpload,
  AvatarUploadResult,
} from "./api/profiles.js";

// Tokens (`/api/tokens/*`) — ONE payload shape for all five asset types
// (Counterparty, ZELD, Ordinals, Kontor KOR, Kontor NFT), so a token screen is
// one component tree rather than five. `tokenApiPath` is the single place the
// five URL shapes live; `tokenRefFromSwap` turns a listing from `listSwaps`
// into the token it sells (null when it names none), which is what makes an
// asset name in a swap list linkable.
export {
  tokenApiPath,
  tokenRefFromSwap,
  BROWSABLE_TOKEN_PROTOCOLS,
} from "./api/tokens.js";
export type {
  TokenRef,
  TokenProtocol,
  TokenNetwork,
  TokenDetail,
  TokenMedia,
  TokenMediaKind,
  TokenMarket,
  TokenOffers,
  TokenLink,
  TokenSection,
  TokenStat,
  TokenProperty,
  TokenPropertyGroup,
  TokenValue,
  TokenValueType,
  TokenValueTone,
  TokenChart,
  TokenChartPoint,
  TokenChartRange,
  TokenChartParams,
  TokenActivityItem,
  TokenActivityPage,
  TokenActivityParams,
  TokenSummary,
  TokenSearchSummary,
  TokenMatch,
  TokenMatchField,
  TokenMatchKind,
  TokenSearchParams,
  TokenSearchResult,
  TokenSearchSourceStatus,
  TokenOfferAggregateStatus,
  BrowsableTokenProtocol,
  TokenListSource,
  TokenHydrationStatus,
  TokenArtworkStatus,
  TokenListParams,
  TokenListPage,
} from "./api/tokens.js";

// Token creation (`/api/creations/*`) — the write counterpart of the tokens
// API: one request shape composes a Counterparty issuance or an ordinal
// inscription, and `client.createToken()` runs quote → sign → broadcast over it.
// The constants are the server's own limits, so a form stops guessing them.
export {
  MAX_CREATION_NAME_LENGTH,
  MAX_CREATION_DESCRIPTION_LENGTH,
  MAX_CREATION_ATTRIBUTES,
  MAX_CREATION_ATTRIBUTE_BYTES,
  MAX_CREATION_MEDIA_BYTES,
  MAX_INSCRIPTION_BYTES,
  CREATION_MEDIA_TYPES,
  commitTxidFromCreationError,
  creationSubmitMayHaveBroadcast,
} from "./api/creations.js";
export type {
  CreationType,
  CreatableType,
  CreationAttributes,
  CreationQuote,
  CreationQuoteParams,
  CounterpartyCreationQuoteParams,
  OrdinalsCreationQuoteParams,
  CounterpartyCreationOptions,
  OrdinalsCreationOptions,
  SubmitCreationParams,
  CreationResult,
  CreationMediaUpload,
  CreationMediaResult,
  UploadCreationMediaOptions,
} from "./api/creations.js";
// A failed submit is recoverable ONLY by replaying the same body — see the
// error's own docblock. `creationRetry` is what reads it back out.
export {
  CreationNotBroadcastError,
  creationRetry,
  // The one resolution of "which address funds a creation", shared by the quote
  // and the transaction so the two cannot be composed from different params.
  creationQuoteParams,
  // Refuses a quote whose reveal this wallet cannot sign (out-of-date server)
  // — call it right after quoting so the user hears before a confirm modal.
  assertCreationQuoteSignable,
} from "./workflows/create.js";
export type {
  CreateTokenParams,
  CreateTokenResult,
  CreationRetry,
  CreationAddresses,
} from "./workflows/create.js";
// Local guards, so a create form can reject a bad name before spending a quote
// (which pins to IPFS before it can fail).
export {
  validateCounterpartyAssetName,
  assertCounterpartyAssetName,
  validateCreationQuantity,
  validateCreationAttributes,
  parentAssetOf,
  isNumericAssetName,
  // A free name, so creating never requires holding XCP first.
  randomNumericAssetName,
  xcpNameFee,
  isIpfsUri,
  isFundableCreationAddress,
  COUNTERPARTY_NUMERIC_MIN,
  COUNTERPARTY_NUMERIC_MAX,
} from "./creation-params.js";
/** Re-encode the creations API's base64 PSBT as the hex every signer here takes. */
export { psbtBase64ToHex } from "./utils.js";

// Manual sell workflow helper (quote → sign → submit)
export {
  signAndFinalizeSellPrep,
  signSellPrepReveal,
  assertSellQuoteRevealSignable,
  type SignedSellPrepResult,
} from "./workflows/sell-prep.js";

// Counterparty taproot reveal signing (Counterparty Core ≥ 11.5.0,
// `require_reveal_source_signature`): the wallet, not the node, signs the reveal
// of a taproot-encoded message. `createToken` / `openSellOrder` do this
// themselves; the pieces are exported for wallets and staged flows that drive
// the compose API directly.
export {
  signReveal,
  signVerifiedReveal,
  verifyReveal,
  readRevealCommit,
  signerKeys,
  buildRevealPsbt,
  assertSignedReveal,
  assertCommitUnchanged,
  carriesInlineCounterpartyData,
  unsignedTxHexFromPsbt,
  envelopeSigningKey,
  PresignedRevealError,
  RevealVerificationError,
  TAPSCRIPT_LEAF_VERSION,
} from "./crypto/reveal.js";
export type {
  RevealCommit,
  RevealSigningMaterial,
  SignedReveal,
  SignRevealParams,
  VerifiedReveal,
  VerifyRevealOptions,
} from "./crypto/reveal.js";
