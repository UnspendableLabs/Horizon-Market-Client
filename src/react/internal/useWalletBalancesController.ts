import { useMemo, useRef, useState } from "react";
import { useHorizonMarket } from "../context.js";
import type { AssetOption, SourceState } from "../hooks/useAssets.js";
import { usePrices } from "../hooks/usePrices.js";
import type { WithdrawTarget } from "../hooks/useWithdraw.js";
import { failureMessage } from "./failureMessage.js";
import { assetKey, formatUsd, truncate } from "./format.js";
import {
  useWalletTokenSummary,
  type TokenSymbol,
  type WalletTokenSummary,
} from "./useWalletTokenSummary.js";
import { useProtocolVisibility } from "./useProtocolVisibility.js";
import { kontorPublicKeyFromAddresses } from "../../kontor/recipient.js";

/** The per-balance action affordances. */
export type ActionKind = "deposit" | "withdraw" | "sell";

/**
 * Deposit picks what a given asset is (or would be) received on: a Bitcoin
 * address, or — for Kontor — the wallet's public key.
 */
export type DepositType = AssetOption["type"] | "btc";

/**
 * A deposit affordance was opened — the user is viewing a receive address.
 * Observation only: the built-in deposit modal still shows. Useful for analytics
 * (e.g. "intent to fund").
 */
export interface WalletDepositEvent {
  /** Human name of what's being received (e.g. "BTC", "XCP", "Ordinals"). */
  symbol: string;
  /** Which receive target (address family, or Kontor key) the deposit resolves to. */
  depositType: DepositType;
  /** The specific owned asset, when opened from a holding tile (else undefined). */
  asset?: AssetOption;
}

/** A withdraw flow was opened for a target. Observation only. */
export interface WalletWithdrawEvent {
  target: WithdrawTarget;
}

/** A withdraw broadcast succeeded (funds have left the wallet). */
export interface WalletWithdrawCompleteEvent {
  target: WithdrawTarget;
  txid: string;
}

/**
 * Optional observers for the wallet deposit/withdraw actions. Passed to the
 * controller so both renderers (web + native) fire them identically. They never
 * change behavior — the built-in modals still open — they only notify.
 */
export interface WalletBalancesCallbacks {
  onDeposit?: (event: WalletDepositEvent) => void;
  onWithdraw?: (event: WalletWithdrawEvent) => void;
}

export const ACTION_LABEL: Record<ActionKind, string> = {
  deposit: "Deposit",
  withdraw: "Withdraw",
  sell: "Sell",
};

/**
 * Host gates on the per-asset actions. Both are opt-in: omitted, every holding
 * shows Withdraw and Sell exactly as before. They exist for hosts that ship a
 * build without the marketplace (e.g. an App Store build) and so must not offer
 * Sell — or, per asset, Withdraw — at all, rather than offer it disabled.
 */
export interface WalletAssetActionGates {
  /** Hide every per-asset "Sell" action (token rows and holding tiles). */
  hideSell?: boolean;
  /**
   * Per-asset gate for the "Withdraw" action on token rows and holding tiles;
   * returning `false` hides it for that asset. The BTC withdraw is unaffected.
   */
  canWithdrawAsset?: (asset: AssetOption) => boolean;
}

/**
 * Which per-asset actions a balance row shows, shared by both renderers so the
 * gates can't drift between platforms. Deposit is always shown, so it isn't
 * part of the answer.
 *
 * `asset` is undefined for a headline token the wallet holds none of: its
 * Withdraw stays (disabled, as before), since there is no asset to ask the gate
 * about.
 */
export function assetActionVisibility(
  asset: AssetOption | null | undefined,
  gates: WalletAssetActionGates = {},
): { withdraw: boolean; sell: boolean } {
  return {
    withdraw: asset == null || gates.canWithdrawAsset?.(asset) !== false,
    sell: gates.hideSell !== true,
  };
}

/** What a deposit shows the user to hand to the sender. */
export interface DepositTarget {
  /**
   * `address` — a Bitcoin address. `kontor-public-key` — the wallet's Kontor
   * public key: Kontor assets are sent to a key, and an address would not do.
   */
  kind: "address" | "kontor-public-key";
  /** Name of the value shown (e.g. "Segwit (P2WPKH)", "Kontor public key"). */
  label: string;
  /**
   * The address or key to display and copy. Null only for a Kontor deposit on
   * a wallet that exposes no taproot public key: there is then nothing safe to
   * show (the P2TR address is NOT a substitute), and `hint` says so.
   */
  value: string | null;
}

export interface DepositInfo extends DepositTarget {
  /** Human-readable name of what's being received (e.g. "BTC", "XCP", "NFT"). */
  symbol: string;
  /** The sentence shown above the value — the same on web and native. */
  hint: string;
}

export const KONTOR_PUBLIC_KEY_LABEL = "Kontor public key";

/** The sentence a deposit modal opens with. */
export function depositHint(symbol: string, target: DepositTarget): string {
  if (target.kind === "address") {
    return (
      `Send ${symbol} from your exchange or preferred wallet to your ` +
      `${target.label} address below.`
    );
  }
  if (target.value === null) {
    return (
      "This wallet did not share its Taproot public key, so there is no " +
      "Kontor public key to show. Reconnect the wallet and try again."
    );
  }
  // No checksum on a raw key: the copy button is the safeguard, so say it.
  return (
    `${symbol} is sent to a public key, not to a Bitcoin address. Give the ` +
    "sender the key below, and copy it instead of retyping it: a mistyped " +
    "key cannot be detected."
  );
}

/** One "other holdings" tab: a group of non-headline assets of a single kind. */
export interface OtherGroup {
  label: string;
  depositType: DepositType;
  depositSymbol: string;
  options: AssetOption[];
  /**
   * Why this tab's `options` are empty, when they are. `useAssets` resolves a
   * rejected source to an empty list, doesn't fetch one it isn't configured for,
   * and starts out with all of them empty — so WITHOUT this an unreachable
   * indexer, an unsupported wallet key, a missing ord endpoint and a read still
   * in flight are all indistinguishable from "this wallet holds nothing". Only
   * `ok` licenses the renderers to say the latter.
   */
  state: SourceState;
}

/**
 * What to say in place of a tab's tiles when it has none, or null when the
 * "No {label} holdings yet." empty state (with its deposit affordance) is the
 * honest answer — i.e. only when the read actually SUCCEEDED. Shared by both
 * renderers so a failed, unconfigured or still-loading source can't read as an
 * empty wallet on one platform and as a notice on the other.
 */
export function emptyGroupNotice(
  group: OtherGroup,
): { tone: "error" | "muted"; message: string } | null {
  switch (group.state.status) {
    case "error":
      return {
        tone: "error",
        // Never the upstream status line ("Ord API returned 502"): a reason
        // the user can act on is kept, anything else reads as temporarily
        // unavailable, and the renderers pair it with a Retry.
        message: failureMessage(group.state.error, `load your ${group.label} holdings`),
      };
    case "unread":
      return { tone: "muted", message: group.state.reason };
    case "loading":
      return { tone: "muted", message: `Loading your ${group.label} holdings…` };
    case "ok":
      return null;
    default: {
      // A new `SourceState` variant has to decide what the tab says. Without
      // this the switch would fall through to `undefined`, which is falsy — so
      // the renderers would go right back to claiming "No {group} holdings yet."
      const exhaustive: never = group.state;
      return exhaustive;
    }
  }
}

/**
 * What to receive an asset on. Kontor assets (KOR token + Kontor NFTs) are
 * received on the wallet's PUBLIC KEY — its taproot internal x-only key, the
 * identity Kontor credits — never on the Taproot address, whose tweaked output
 * key the wallet cannot sign Kontor reveals with. Ordinals land on Taproot,
 * everything else (BTC, Counterparty tokens, ZELD) on Segwit.
 */
export function depositTargetFor(
  type: DepositType,
  addresses: { p2wpkh: string; p2tr?: string; xOnlyPubkey?: string },
): DepositTarget {
  if (type === "kontor-nft" || type === "kor") {
    return {
      kind: "kontor-public-key",
      label: KONTOR_PUBLIC_KEY_LABEL,
      value: kontorPublicKeyFromAddresses(addresses),
    };
  }
  if (type === "ordinal") {
    return {
      kind: "address",
      label: "Taproot (P2TR)",
      value: addresses.p2tr ?? addresses.p2wpkh,
    };
  }
  return { kind: "address", label: "Segwit (P2WPKH)", value: addresses.p2wpkh };
}

/** Short display name for an "other" holding, used in the deposit modal. */
export function assetDepositLabel(a: AssetOption): string {
  switch (a.type) {
    case "counterparty":
      return a.assetLongname ?? a.assetName;
    case "zeld":
      return "ZELD";
    case "kor":
      return "KOR";
    case "kontor-nft":
      return "NFT";
    case "ordinal":
      return "Inscription";
  }
}

/** Name + optional sub-line (balance / id) for an "other" holding tile. */
export function otherLabel(a: AssetOption): { name: string; sub: string | null } {
  switch (a.type) {
    case "counterparty":
      return { name: a.assetLongname ?? a.assetName, sub: a.quantityNormalized };
    case "kontor-nft":
      return { name: `NFT ${truncate(a.nftId)}`, sub: null };
    case "ordinal":
      return { name: "Inscription", sub: truncate(a.inscriptionId) };
    default:
      return { name: "", sub: null };
  }
}

/** Modal heading suffix for a withdraw target. */
export function withdrawTitle(target: WithdrawTarget): string {
  switch (target.type) {
    case "btc":
      return "BTC";
    case "counterparty":
      return target.assetLongname ?? target.assetName;
    case "zeld":
      return "ZELD";
    case "kor":
      return "KOR";
    case "ordinal":
      return "Ordinal";
    case "kontor-nft":
      return "NFT";
  }
}

/** Stable remount key for a withdraw target. */
export function withdrawKey(target: WithdrawTarget): string {
  return target.type === "btc" ? "btc" : assetKey(target);
}

/** The deposit type of a headline token (XCP/KOR/ZELD). */
export function tokenDepositType(symbol: TokenSymbol): DepositType {
  return symbol === "XCP" ? "counterparty" : symbol === "KOR" ? "kor" : "zeld";
}

export interface UseWalletBalancesControllerResult extends WalletTokenSummary {
  /** USD value of the BTC balance, or null without a price. */
  usd: string | null;
  /** Wallet addresses (Segwit / Taproot), or null when disconnected. */
  addresses: { p2wpkh: string; p2tr?: string } | null;
  /**
   * The key this wallet receives Kontor assets on, for the addresses list.
   * Null where Kontor isn't configured, or the wallet exposes no taproot key.
   */
  kontorPublicKey: string | null;
  /** The non-headline holdings grouped into the Counterparty/Kontor/Ordinals tabs. */
  otherGroups: OtherGroup[];
  /** The currently active "other holdings" tab (user choice, else first non-empty). */
  activeGroup: OtherGroup;
  activeLabel: string;
  setOtherTab: (label: string) => void;
  // Modal targets + setters.
  deposit: DepositInfo | null;
  closeDeposit: () => void;
  sellAsset: AssetOption | null;
  setSellAsset: (asset: AssetOption | null) => void;
  withdraw: WithdrawTarget | null;
  setWithdraw: (target: WithdrawTarget | null) => void;
  /** True when the BTC balance is loaded and non-zero (withdraw is possible). */
  canWithdrawBtc: boolean;
  /** Open the BTC withdraw modal (no-op unless {@link canWithdrawBtc}). */
  openBtcWithdraw: () => void;
  /** Open the withdraw modal for a target, firing the `onWithdraw` observer. */
  openWithdraw: (target: WithdrawTarget) => void;
  /** Open the deposit modal for a named symbol + deposit type. */
  openDeposit: (symbol: string, type: DepositType, asset?: AssetOption) => void;
  /** Open the deposit modal for a specific owned asset. */
  openDepositForAsset: (asset: AssetOption) => void;
}

/**
 * Platform-neutral controller for the `WalletBalances` renderers. Owns the
 * deposit/sell/withdraw modal state, the Counterparty/Kontor/Ordinals tab
 * grouping + active-tab fallback, the deposit-address resolution, and the USD
 * derivation — so the web and native components share one behavior and differ
 * only in markup.
 */
export function useWalletBalancesController(
  callbacks?: WalletBalancesCallbacks,
): UseWalletBalancesControllerResult {
  const summary = useWalletTokenSummary();
  const { btcSats, others, sources } = summary;
  const { btcUsd } = usePrices();
  const { addresses } = useHorizonMarket();
  const protocols = useProtocolVisibility();

  const [deposit, setDeposit] = useState<DepositInfo | null>(null);
  const [sellAsset, setSellAsset] = useState<AssetOption | null>(null);
  const [withdraw, setWithdraw] = useState<WithdrawTarget | null>(null);
  const [otherTab, setOtherTab] = useState<string | null>(null);

  // Latest callbacks without forcing the handlers to re-create per render.
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;

  const openDeposit = (symbol: string, type: DepositType, asset?: AssetOption) => {
    if (!addresses) return;
    const target = depositTargetFor(type, addresses);
    callbacksRef.current?.onDeposit?.({ symbol, depositType: type, asset });
    setDeposit({ ...target, symbol, hint: depositHint(symbol, target) });
  };
  const openDepositForAsset = (asset: AssetOption) =>
    openDeposit(assetDepositLabel(asset), asset.type, asset);

  // Single entry point for opening the withdraw modal, so the `onWithdraw`
  // observer fires from one place regardless of which balance triggered it.
  const openWithdraw = (target: WithdrawTarget) => {
    callbacksRef.current?.onWithdraw?.({ target });
    setWithdraw(target);
  };

  // The Kontor tab only exists where Kontor is configured at all — on other
  // networks its "signet only" notice would be a permanent dead tab, unlike
  // ordinals, whose unread state is an app choice worth surfacing.
  const otherGroups = useMemo<OtherGroup[]>(
    () => [
      {
        label: "Counterparty",
        depositType: "counterparty" as const,
        depositSymbol: "Counterparty assets",
        options: others.filter((a) => a.type === "counterparty"),
        state: sources.counterparty,
      },
      ...(protocols.kontor
        ? [
            {
              label: "Kontor",
              depositType: "kontor-nft" as const,
              depositSymbol: "Kontor NFTs",
              options: others.filter((a) => a.type === "kontor-nft"),
              state: sources.kontor,
            },
          ]
        : []),
      {
        label: "Ordinals",
        depositType: "ordinal" as const,
        depositSymbol: "Ordinals",
        options: others.filter((a) => a.type === "ordinal"),
        state: sources.ordinals,
      },
    ],
    [others, sources, protocols.kontor],
  );

  // Active other-holdings tab: user choice, else the first group that has any
  // holdings, else the first tab.
  const activeLabel =
    otherTab ??
    otherGroups.find((g) => g.options.length > 0)?.label ??
    otherGroups[0].label;
  const activeGroup =
    otherGroups.find((g) => g.label === activeLabel) ?? otherGroups[0];

  const usd = btcSats === null ? null : formatUsd(Number(btcSats), btcUsd);

  const kontorPublicKey = protocols.kontor
    ? kontorPublicKeyFromAddresses(addresses)
    : null;

  // Single source of truth for the BTC withdraw affordance, shared by both
  // renderers so the enable rule + target can't drift between platforms.
  const canWithdrawBtc = btcSats !== null && btcSats !== 0n;
  const openBtcWithdraw = () => {
    if (btcSats === null || btcSats === 0n) return;
    openWithdraw({ type: "btc", balanceSats: btcSats });
  };

  return {
    ...summary,
    usd,
    addresses,
    kontorPublicKey,
    otherGroups,
    activeGroup,
    activeLabel,
    setOtherTab,
    deposit,
    closeDeposit: () => setDeposit(null),
    sellAsset,
    setSellAsset,
    withdraw,
    setWithdraw,
    canWithdrawBtc,
    openBtcWithdraw,
    openWithdraw,
    openDeposit,
    openDepositForAsset,
  };
}
