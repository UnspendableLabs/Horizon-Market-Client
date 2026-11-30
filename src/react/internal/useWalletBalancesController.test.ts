// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeCtx, renderHook, act, type CtxRef } from "../hook-test-utils.js";
import type { AssetOption } from "../hooks/useAssets.js";
import type { WithdrawTarget } from "../hooks/useWithdraw.js";
import {
  useWalletBalancesController,
  assetActionVisibility,
  depositTargetFor,
  assetDepositLabel,
  emptyGroupNotice,
  otherLabel,
  withdrawTitle,
  withdrawKey,
  tokenDepositType,
  type OtherGroup,
} from "./useWalletBalancesController.js";
import type { WalletTokenSummary } from "./useWalletTokenSummary.js";
import { TEMPORARILY_UNAVAILABLE, UserFacingError } from "./failureMessage.js";

const { ctxRef, summaryRef, pricesRef } = vi.hoisted(() => ({
  ctxRef: { current: null } as CtxRef,
  summaryRef: { current: null } as { current: WalletTokenSummary | null },
  pricesRef: { current: { btcUsd: null as number | null, loading: false } },
}));
vi.mock("../context.js", () => ({ useHorizonMarket: () => ctxRef.current }));
vi.mock("./useWalletTokenSummary.js", () => ({
  useWalletTokenSummary: () => summaryRef.current,
}));
vi.mock("../hooks/usePrices.js", () => ({ usePrices: () => pricesRef.current }));

const PEPE: AssetOption = {
  type: "counterparty",
  assetName: "PEPE",
  address: "bc1qwallet",
  balance: 42n,
  quantityNormalized: "42",
  divisible: false,
};
const NFT: AssetOption = {
  type: "kontor-nft",
  nftId: "nft-1234567890abcdef",
  contractAddress: "0xcontract",
  address: "bc1pwallet",
};
const ORD: AssetOption = {
  type: "ordinal",
  inscriptionId: "insc-abcdefghijklmnop",
  utxoId: "txid:0",
  address: "bc1pwallet",
};

function makeSummary(o: Partial<WalletTokenSummary> = {}): WalletTokenSummary {
  const btcLine = {
    symbol: "BTC" as const,
    amount: null,
    error: null,
    asset: null,
    sellAsset: null,
  };
  return {
    btc: btcLine,
    btcSats: null,
    primary: [],
    tokens: [btcLine],
    others: [],
    errors: { counterparty: null, zeld: null, ordinals: null, kontor: null },
    sources: {
      counterparty: { status: "ok" },
      zeld: { status: "ok" },
      ordinals: { status: "ok" },
      kontor: { status: "ok" },
    },
    loading: false,
    isFetching: false,
    lastFetchedAt: null,
    refresh: vi.fn(),
    ...o,
  };
}

// The wallet's Kontor public key: its taproot INTERNAL x-only key (the BIP86
// test vector). `bc1pwallet` stands for the address carrying the tweaked key.
const KONTOR_KEY =
  "cc8a4bc64d897bddc5fbc2f670f7a8ba0b386779106cf1223c6fc5d7cd6fc115";
const WALLET = {
  p2wpkh: "bc1qwallet",
  p2tr: "bc1pwallet",
  publicKey: "02aa",
  xOnlyPubkey: KONTOR_KEY,
};

describe("useWalletBalancesController", () => {
  beforeEach(() => {
    // Kontor configured so the full Counterparty/Kontor/Ordinals tab set is
    // exercised; the visibility test below covers the tab disappearing with it.
    ctxRef.current = makeCtx({ kontorNetwork: "signet", addresses: WALLET });
    summaryRef.current = makeSummary();
    pricesRef.current = { btcUsd: null, loading: false };
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("passes through the token summary and derives the USD value", () => {
    summaryRef.current = makeSummary({ btcSats: 100_000_000n });
    pricesRef.current = { btcUsd: 50_000, loading: false };

    const { result } = renderHook(() => useWalletBalancesController());

    expect(result.current.btcSats).toBe(100_000_000n);
    expect(result.current.addresses).toEqual(ctxRef.current!.addresses);
    expect(result.current.usd).toContain("50,000");
  });

  it("returns null USD when there is no BTC balance", () => {
    summaryRef.current = makeSummary({ btcSats: null });
    pricesRef.current = { btcUsd: 50_000, loading: false };

    const { result } = renderHook(() => useWalletBalancesController());
    expect(result.current.usd).toBeNull();
  });

  it("returns null USD when there is no price", () => {
    summaryRef.current = makeSummary({ btcSats: 100_000_000n });
    pricesRef.current = { btcUsd: null, loading: false };

    const { result } = renderHook(() => useWalletBalancesController());
    expect(result.current.usd).toBeNull();
  });

  it("groups other holdings and defaults to the first non-empty tab", () => {
    summaryRef.current = makeSummary({ others: [PEPE, NFT, ORD] });

    const { result } = renderHook(() => useWalletBalancesController());

    expect(result.current.otherGroups.map((g) => g.label)).toEqual([
      "Counterparty",
      "Kontor",
      "Ordinals",
    ]);
    expect(result.current.otherGroups[0].options).toEqual([PEPE]);
    expect(result.current.otherGroups[1].options).toEqual([NFT]);
    expect(result.current.otherGroups[2].options).toEqual([ORD]);
    expect(result.current.activeLabel).toBe("Counterparty");
    expect(result.current.activeGroup.label).toBe("Counterparty");
  });

  it("attaches each source's read state to its tab", () => {
    const kontorErr = new Error("kontor down");
    summaryRef.current = makeSummary({
      others: [PEPE],
      sources: {
        counterparty: { status: "ok" },
        zeld: { status: "ok" },
        ordinals: { status: "loading" },
        kontor: { status: "error", error: kontorErr },
      },
    });

    const { result } = renderHook(() => useWalletBalancesController());
    const byLabel = Object.fromEntries(
      result.current.otherGroups.map((g) => [g.label, g]),
    );

    expect(byLabel.Kontor.state).toEqual({ status: "error", error: kontorErr });
    // A failed group is empty, so it can never win the "first non-empty tab"
    // default — the renderers mark the tab instead.
    expect(byLabel.Kontor.options).toEqual([]);
    expect(result.current.activeLabel).toBe("Counterparty");
    expect(byLabel.Counterparty.state).toEqual({ status: "ok" });
    expect(byLabel.Ordinals.state).toEqual({ status: "loading" });
  });

  it("drops the Kontor tab entirely when Kontor isn't configured", () => {
    // A mainnet app today: the tab would only ever show its "signet only"
    // notice, so it doesn't exist at all.
    ctxRef.current = makeCtx({ kontorNetwork: undefined });
    summaryRef.current = makeSummary({ others: [PEPE, NFT, ORD] });

    const { result } = renderHook(() => useWalletBalancesController());

    expect(result.current.otherGroups.map((g) => g.label)).toEqual([
      "Counterparty",
      "Ordinals",
    ]);
  });

  it("only lets an `ok` tab claim the wallet holds nothing", () => {
    const err = new Error("ord api down");
    const notice = (state: OtherGroup["state"]) =>
      emptyGroupNotice({
        label: "Ordinals",
        depositType: "ordinal",
        depositSymbol: "Ordinals",
        options: [],
        state,
      });

    // Only `ok` yields no notice — i.e. only there does the renderer fall
    // through to "No Ordinals holdings yet." + the deposit affordance.
    expect(notice({ status: "ok" })).toBeNull();
    // The upstream status line never reaches the screen: a failed read is
    // "temporarily unavailable", with the renderers' Retry beside it.
    expect(notice({ status: "error", error: err })).toEqual({
      tone: "error",
      message: `Couldn't load your Ordinals holdings right now. ${TEMPORARILY_UNAVAILABLE}`,
    });
    // A reason written for the user (Kontor's "could not start here") is kept.
    expect(
      notice({ status: "error", error: new UserFacingError("Kontor could not start here.") }),
    ).toEqual({
      tone: "error",
      message: "Couldn't load your Ordinals holdings: Kontor could not start here.",
    });
    // Not configured is not a failure: muted wording, no error styling, and
    // (in the renderers) no "!" marker on the tab.
    expect(notice({ status: "unread", reason: "not set up here" })).toEqual({
      tone: "muted",
      message: "not set up here",
    });
    expect(notice({ status: "loading" })).toEqual({
      tone: "muted",
      message: "Loading your Ordinals holdings…",
    });
  });

  it("defaults active tab to the first non-empty group when Counterparty is empty", () => {
    summaryRef.current = makeSummary({ others: [ORD] });

    const { result } = renderHook(() => useWalletBalancesController());
    expect(result.current.activeLabel).toBe("Ordinals");
    expect(result.current.activeGroup.label).toBe("Ordinals");
  });

  it("falls back to the first tab when there are no holdings at all", () => {
    summaryRef.current = makeSummary({ others: [] });

    const { result } = renderHook(() => useWalletBalancesController());
    expect(result.current.activeLabel).toBe("Counterparty");
    expect(result.current.activeGroup.label).toBe("Counterparty");
  });

  it("honours an explicit tab selection", () => {
    summaryRef.current = makeSummary({ others: [PEPE, NFT, ORD] });

    const { result } = renderHook(() => useWalletBalancesController());
    act(() => result.current.setOtherTab("Kontor"));

    expect(result.current.activeLabel).toBe("Kontor");
    expect(result.current.activeGroup.label).toBe("Kontor");
  });

  it("falls back to the first group when the selected tab does not exist", () => {
    summaryRef.current = makeSummary({ others: [PEPE] });

    const { result } = renderHook(() => useWalletBalancesController());
    act(() => result.current.setOtherTab("Nonexistent"));

    expect(result.current.activeLabel).toBe("Nonexistent");
    expect(result.current.activeGroup.label).toBe("Counterparty");
  });

  it("opens a Segwit deposit for a Counterparty symbol", () => {
    const { result } = renderHook(() => useWalletBalancesController());
    act(() => result.current.openDeposit("XCP", "counterparty"));

    expect(result.current.deposit).toEqual({
      symbol: "XCP",
      kind: "address",
      label: "Segwit (P2WPKH)",
      value: "bc1qwallet",
      hint:
        "Send XCP from your exchange or preferred wallet to your " +
        "Segwit (P2WPKH) address below.",
    });
  });

  it("opens a public-key deposit, not a Taproot address, for a Kontor symbol", () => {
    const { result } = renderHook(() => useWalletBalancesController());
    act(() => result.current.openDeposit("KOR", "kor"));

    expect(result.current.deposit).toEqual({
      symbol: "KOR",
      kind: "kontor-public-key",
      label: "Kontor public key",
      value: KONTOR_KEY,
      hint:
        "KOR is sent to a public key, not to a Bitcoin address. Give the " +
        "sender the key below, and copy it instead of retyping it: a " +
        "mistyped key cannot be detected.",
    });
  });

  it("shows no value for a Kontor deposit when the wallet exposes no taproot key", () => {
    // Never the P2TR address as a stand-in: KOR sent there is stranded.
    ctxRef.current = makeCtx({
      kontorNetwork: "signet",
      addresses: { p2wpkh: "bc1qwallet", p2tr: "bc1pwallet", publicKey: "02aa" },
    });
    const { result } = renderHook(() => useWalletBalancesController());
    act(() => result.current.openDeposit("KOR", "kor"));

    expect(result.current.deposit).toMatchObject({
      kind: "kontor-public-key",
      value: null,
    });
    expect(result.current.deposit?.hint).toMatch(
      /did not share its Taproot public key/,
    );
    expect(result.current.kontorPublicKey).toBeNull();
  });

  it("lists the Kontor public key with the addresses only where Kontor is configured", () => {
    const signet = renderHook(() => useWalletBalancesController());
    expect(signet.result.current.kontorPublicKey).toBe(KONTOR_KEY);

    ctxRef.current = makeCtx({ addresses: WALLET });
    const mainnet = renderHook(() => useWalletBalancesController());
    expect(mainnet.result.current.kontorPublicKey).toBeNull();
  });

  it("does not open a deposit while disconnected", () => {
    ctxRef.current = makeCtx({ addresses: null });

    const { result } = renderHook(() => useWalletBalancesController());
    act(() => result.current.openDeposit("XCP", "counterparty"));

    expect(result.current.deposit).toBeNull();
    expect(result.current.addresses).toBeNull();
  });

  it("opens a deposit for a specific owned asset", () => {
    const { result } = renderHook(() => useWalletBalancesController());
    act(() => result.current.openDepositForAsset(PEPE));
    expect(result.current.deposit).toMatchObject({
      symbol: "PEPE",
      label: "Segwit (P2WPKH)",
    });

    act(() => result.current.openDepositForAsset(NFT));
    expect(result.current.deposit).toMatchObject({
      symbol: "NFT",
      kind: "kontor-public-key",
      label: "Kontor public key",
      value: KONTOR_KEY,
    });
  });

  it("closes the deposit modal", () => {
    const { result } = renderHook(() => useWalletBalancesController());
    act(() => result.current.openDeposit("XCP", "counterparty"));
    expect(result.current.deposit).not.toBeNull();

    act(() => result.current.closeDeposit());
    expect(result.current.deposit).toBeNull();
  });

  it("tracks the sell and withdraw modal targets", () => {
    const { result } = renderHook(() => useWalletBalancesController());

    act(() => result.current.setSellAsset(PEPE));
    expect(result.current.sellAsset).toBe(PEPE);

    const target: WithdrawTarget = PEPE;
    act(() => result.current.setWithdraw(target));
    expect(result.current.withdraw).toBe(target);
  });

  it("enables and opens the BTC withdraw when the balance is non-zero", () => {
    summaryRef.current = makeSummary({ btcSats: 500n });

    const { result } = renderHook(() => useWalletBalancesController());
    expect(result.current.canWithdrawBtc).toBe(true);

    act(() => result.current.openBtcWithdraw());
    expect(result.current.withdraw).toEqual({ type: "btc", balanceSats: 500n });
  });

  it("disables the BTC withdraw for a zero balance and no-ops open", () => {
    summaryRef.current = makeSummary({ btcSats: 0n });

    const { result } = renderHook(() => useWalletBalancesController());
    expect(result.current.canWithdrawBtc).toBe(false);

    act(() => result.current.openBtcWithdraw());
    expect(result.current.withdraw).toBeNull();
  });

  it("disables the BTC withdraw for a null balance and no-ops open", () => {
    summaryRef.current = makeSummary({ btcSats: null });

    const { result } = renderHook(() => useWalletBalancesController());
    expect(result.current.canWithdrawBtc).toBe(false);

    act(() => result.current.openBtcWithdraw());
    expect(result.current.withdraw).toBeNull();
  });

  it("notifies onDeposit when a deposit opens (symbol only, then with the asset)", () => {
    const onDeposit = vi.fn();
    const { result } = renderHook(() =>
      useWalletBalancesController({ onDeposit }),
    );

    act(() => result.current.openDeposit("XCP", "counterparty"));
    expect(onDeposit).toHaveBeenLastCalledWith({
      symbol: "XCP",
      depositType: "counterparty",
      asset: undefined,
    });

    act(() => result.current.openDepositForAsset(PEPE));
    expect(onDeposit).toHaveBeenLastCalledWith({
      symbol: "PEPE",
      depositType: "counterparty",
      asset: PEPE,
    });
  });

  it("does not notify onDeposit while disconnected (no modal opens)", () => {
    ctxRef.current = makeCtx({ addresses: null });
    const onDeposit = vi.fn();
    const { result } = renderHook(() =>
      useWalletBalancesController({ onDeposit }),
    );

    act(() => result.current.openDeposit("XCP", "counterparty"));
    expect(onDeposit).not.toHaveBeenCalled();
  });

  it("notifies onWithdraw for an asset target and for BTC", () => {
    summaryRef.current = makeSummary({ btcSats: 500n });
    const onWithdraw = vi.fn();
    const { result } = renderHook(() =>
      useWalletBalancesController({ onWithdraw }),
    );

    act(() => result.current.openWithdraw(PEPE));
    expect(onWithdraw).toHaveBeenLastCalledWith({ target: PEPE });
    expect(result.current.withdraw).toBe(PEPE);

    act(() => result.current.openBtcWithdraw());
    expect(onWithdraw).toHaveBeenLastCalledWith({
      target: { type: "btc", balanceSats: 500n },
    });
  });

  it("does not notify onWithdraw when the BTC balance is zero", () => {
    summaryRef.current = makeSummary({ btcSats: 0n });
    const onWithdraw = vi.fn();
    const { result } = renderHook(() =>
      useWalletBalancesController({ onWithdraw }),
    );

    act(() => result.current.openBtcWithdraw());
    expect(onWithdraw).not.toHaveBeenCalled();
  });
});

describe("depositTargetFor", () => {
  const addrs = { p2wpkh: "bc1qseg", p2tr: "bc1ptap", xOnlyPubkey: KONTOR_KEY };

  it("routes Kontor assets to the wallet's public key, never an address", () => {
    for (const type of ["kontor-nft", "kor"] as const) {
      expect(depositTargetFor(type, addrs)).toEqual({
        kind: "kontor-public-key",
        label: "Kontor public key",
        value: KONTOR_KEY,
      });
    }
  });

  it("normalizes a compressed taproot key to the x-only key Kontor credits", () => {
    expect(
      depositTargetFor("kor", { ...addrs, xOnlyPubkey: `02${KONTOR_KEY}` }).value,
    ).toBe(KONTOR_KEY);
  });

  it("has no Kontor value, rather than the Taproot address, without a key", () => {
    expect(
      depositTargetFor("kor", { p2wpkh: "bc1qseg", p2tr: "bc1ptap" }),
    ).toEqual({
      kind: "kontor-public-key",
      label: "Kontor public key",
      value: null,
    });
  });

  it("routes ordinals to Taproot", () => {
    expect(depositTargetFor("ordinal", addrs)).toEqual({
      kind: "address",
      label: "Taproot (P2TR)",
      value: "bc1ptap",
    });
  });

  it("routes everything else to Segwit", () => {
    for (const type of ["counterparty", "btc", "zeld"] as const) {
      expect(depositTargetFor(type, addrs)).toEqual({
        kind: "address",
        label: "Segwit (P2WPKH)",
        value: "bc1qseg",
      });
    }
  });

  it("falls back to Segwit address when Taproot is missing", () => {
    expect(depositTargetFor("ordinal", { p2wpkh: "bc1qonly" })).toEqual({
      kind: "address",
      label: "Taproot (P2TR)",
      value: "bc1qonly",
    });
  });
});

describe("assetDepositLabel", () => {
  it("names each owned-asset type", () => {
    expect(assetDepositLabel(PEPE)).toBe("PEPE");
    expect(
      assetDepositLabel({
        type: "zeld",
        address: "a",
        balance: 1n,
        quantityNormalized: "1",
        divisible: true,
      }),
    ).toBe("ZELD");
    expect(assetDepositLabel({ type: "kor", address: "a", amount: "1" })).toBe(
      "KOR",
    );
    expect(assetDepositLabel(NFT)).toBe("NFT");
    expect(assetDepositLabel(ORD)).toBe("Inscription");
  });
});

describe("otherLabel", () => {
  it("labels counterparty, NFT, ordinal, and the default", () => {
    expect(otherLabel(PEPE)).toEqual({ name: "PEPE", sub: "42" });
    expect(otherLabel(NFT).name).toMatch(/^NFT /);
    expect(otherLabel(NFT).sub).toBeNull();
    expect(otherLabel(ORD).name).toBe("Inscription");
    expect(otherLabel(ORD).sub).not.toBeNull();
    expect(otherLabel({ type: "kor", address: "a", amount: "1" })).toEqual({
      name: "",
      sub: null,
    });
  });
});

describe("withdrawTitle", () => {
  it("titles every withdraw target type", () => {
    expect(withdrawTitle({ type: "btc", balanceSats: null })).toBe("BTC");
    expect(withdrawTitle(PEPE)).toBe("PEPE");
    expect(
      withdrawTitle({
        type: "zeld",
        address: "a",
        balance: 1n,
        quantityNormalized: "1",
        divisible: true,
      }),
    ).toBe("ZELD");
    expect(withdrawTitle({ type: "kor", address: "a", amount: "1" })).toBe("KOR");
    expect(withdrawTitle(ORD)).toBe("Ordinal");
    expect(withdrawTitle(NFT)).toBe("NFT");
  });
});

describe("withdrawKey", () => {
  it("keys BTC as 'btc' and assets by their asset key", () => {
    expect(withdrawKey({ type: "btc", balanceSats: null })).toBe("btc");
    expect(withdrawKey(PEPE)).toBe("cp:bc1qwallet:PEPE");
  });
});

describe("tokenDepositType", () => {
  it("maps headline symbols to deposit types", () => {
    expect(tokenDepositType("XCP")).toBe("counterparty");
    expect(tokenDepositType("KOR")).toBe("kor");
    expect(tokenDepositType("ZELD")).toBe("zeld");
  });
});

describe("assetActionVisibility", () => {
  it("shows Withdraw and Sell for every asset when no gate is set", () => {
    for (const asset of [PEPE, NFT, ORD]) {
      expect(assetActionVisibility(asset)).toEqual({ withdraw: true, sell: true });
      expect(assetActionVisibility(asset, {})).toEqual({
        withdraw: true,
        sell: true,
      });
    }
  });

  it("keeps a headline token's (disabled) Withdraw when there is no asset", () => {
    const canWithdrawAsset = vi.fn(() => false);
    expect(assetActionVisibility(null, { canWithdrawAsset })).toEqual({
      withdraw: true,
      sell: true,
    });
    expect(assetActionVisibility(undefined, { canWithdrawAsset })).toEqual({
      withdraw: true,
      sell: true,
    });
    expect(canWithdrawAsset).not.toHaveBeenCalled();
  });

  it("hides Sell everywhere with hideSell, leaving Withdraw alone", () => {
    expect(assetActionVisibility(PEPE, { hideSell: true })).toEqual({
      withdraw: true,
      sell: false,
    });
    expect(assetActionVisibility(null, { hideSell: true })).toEqual({
      withdraw: true,
      sell: false,
    });
    expect(assetActionVisibility(PEPE, { hideSell: false })).toEqual({
      withdraw: true,
      sell: true,
    });
  });

  it("asks canWithdrawAsset per asset and hides Withdraw only on false", () => {
    const canWithdrawAsset = vi.fn(
      (asset: AssetOption) => asset.type !== "ordinal" && asset.type !== "kontor-nft",
    );
    expect(assetActionVisibility(PEPE, { canWithdrawAsset })).toEqual({
      withdraw: true,
      sell: true,
    });
    expect(assetActionVisibility(ORD, { canWithdrawAsset })).toEqual({
      withdraw: false,
      sell: true,
    });
    expect(assetActionVisibility(NFT, { canWithdrawAsset })).toEqual({
      withdraw: false,
      sell: true,
    });
    expect(canWithdrawAsset).toHaveBeenNthCalledWith(1, PEPE);
    expect(canWithdrawAsset).toHaveBeenNthCalledWith(2, ORD);
    expect(canWithdrawAsset).toHaveBeenNthCalledWith(3, NFT);
  });

  it("combines both gates", () => {
    expect(
      assetActionVisibility(NFT, {
        hideSell: true,
        canWithdrawAsset: () => false,
      }),
    ).toEqual({ withdraw: false, sell: false });
  });
});
