import { describe, it, expect, beforeEach, vi } from "vitest";
import type { SendDeps } from "./types.js";

/**
 * Unit tests for the Kontor send composers (`prepareKontorToken`,
 * `sendKontorToken`, `prepareKontorNft`, `sendKontorNft`). Every Kontor
 * collaborator — session, funding, signing, contract bindings and the SDK's
 * `HolderRef` — is mocked (the recipient-key validation is the real one), so these tests exercise the composer's
 * own orchestration and guards (ctx/amount/nftId/contractAddress/recipient/p2tr)
 * in isolation, with no WASM, network, or real key material involved.
 */

const h = vi.hoisted(() => {
  const holderRefValue = { __holder: true };
  const sessionClose = vi.fn();
  const submitToken = vi.fn(async () => ({ txid: "token-txid" }));
  const transferToken = vi.fn(() => ({ submit: submitToken }));
  const bindKontorToken = vi.fn(() => ({ transfer: transferToken }));
  const submitNft = vi.fn(async () => ({ txid: "nft-txid" }));
  const transferNft = vi.fn(() => ({ submit: submitNft }));
  const bindKontorNft = vi.fn(() => ({ transfer: transferNft }));
  return {
    holderRefValue,
    sessionClose,
    makeKontorSession: vi.fn(() => ({ close: sessionClose })),
    resolveKontorFunding: vi.fn(() => ({ kind: "funding" })),
    getKontorSigning: vi.fn(async () => ({
      identity: { address: "tb1pidentity" },
    })),
    submitToken,
    transferToken,
    bindKontorToken,
    submitNft,
    transferNft,
    bindKontorNft,
    Decimal: { from: vi.fn((v: string) => ({ __decimal: v })) },
    HolderRef: { xOnlyPubkey: vi.fn(() => holderRefValue) },
  };
});

vi.mock("../kontor/session.js", () => ({ makeKontorSession: h.makeKontorSession }));
vi.mock("../kontor/funding.js", () => ({
  resolveKontorFunding: h.resolveKontorFunding,
}));
vi.mock("../kontor/signing.js", () => ({ getKontorSigning: h.getKontorSigning }));
vi.mock("../kontor/contracts.js", () => ({
  bindKontorToken: h.bindKontorToken,
  bindKontorNft: h.bindKontorNft,
  Decimal: h.Decimal,
}));
vi.mock("@kontor/sdk", () => ({ HolderRef: h.HolderRef }));

import {
  prepareKontorToken,
  sendKontorToken,
  prepareKontorNft,
  sendKontorNft,
} from "./kontor.js";
import { makeKontorSubmissionError, makeSigner } from "../test-utils.js";
import { KontorPublicationUnresolvedError } from "../kontor/publication.js";

const TAPROOT = "tb1ptaproot";
// The recipient's Kontor public key: a BIP86 internal key (the BIP86 test
// vector), and the address that only carries its tweaked output key.
const RECIPIENT = "cc8a4bc64d897bddc5fbc2f670f7a8ba0b386779106cf1223c6fc5d7cd6fc115";
const RECIPIENT_ADDRESS =
  "bc1p5cyxnuxmeuwuvkwfem96lqzszd02n6xdcjrs20cac6yqjjwudpxqkedrcr";
const INDEXER = "https://indexer.example";
const chain = { name: "signet" };
const btcNetwork = { name: "testnet-network" };
const http = { request: vi.fn() };

function baseDeps(overrides: Partial<SendDeps> = {}): SendDeps {
  return {
    signer: makeSigner({ p2tr: TAPROOT }),
    fetch: vi.fn() as unknown as typeof globalThis.fetch,
    network: "testnet",
    btcNetwork: btcNetwork as unknown as SendDeps["btcNetwork"],
    kontorNetwork: "signet",
    http: http as unknown as SendDeps["http"],
    kontorCtx: {
      chain: chain as unknown as NonNullable<SendDeps["kontorCtx"]>["chain"],
      indexerUrl: INDEXER,
      btcNetwork: btcNetwork as unknown as SendDeps["btcNetwork"],
    },
    ...overrides,
  } as SendDeps;
}

beforeEach(() => {
  vi.clearAllMocks();
  // Re-establish default implementations cleared of call history above.
  h.makeKontorSession.mockReturnValue({ close: h.sessionClose });
  h.resolveKontorFunding.mockReturnValue({ kind: "funding" });
  h.getKontorSigning.mockResolvedValue({ identity: { address: "tb1pidentity" } });
  h.submitToken.mockResolvedValue({ txid: "token-txid" });
  h.transferToken.mockReturnValue({ submit: h.submitToken });
  h.bindKontorToken.mockReturnValue({ transfer: h.transferToken });
  h.submitNft.mockResolvedValue({ txid: "nft-txid" });
  h.transferNft.mockReturnValue({ submit: h.submitNft });
  h.bindKontorNft.mockReturnValue({ transfer: h.transferNft });
  h.Decimal.from.mockImplementation((v: string) => ({ __decimal: v }));
  h.HolderRef.xOnlyPubkey.mockReturnValue(h.holderRefValue);
});

describe("sendKontorToken", () => {
  it("composes, submits and returns the txid, closing the session", async () => {
    const deps = baseDeps();
    const result = await sendKontorToken(
      { toPublicKey: RECIPIENT, amount: "100.5", satsPerVbyte: 3 },
      deps,
    );

    expect(result).toEqual({ txid: "token-txid" });

    // The recipient holder is the public key itself — never a key decoded
    // from an address.
    expect(h.HolderRef.xOnlyPubkey).toHaveBeenCalledWith(RECIPIENT);

    // Signing derived from the signer against the ctx chain (key stays local).
    expect(h.getKontorSigning).toHaveBeenCalledWith(deps.signer, chain);

    // Funding resolved for the signer's OWN taproot address (public), no key.
    expect(h.resolveKontorFunding).toHaveBeenCalledWith(
      http,
      TAPROOT,
      btcNetwork,
      undefined,
    );

    // Session built with the ctx chain / indexer and the requested fee rate.
    expect(h.makeKontorSession).toHaveBeenCalledWith(
      expect.objectContaining({
        chain,
        indexerUrl: INDEXER,
        feeRate: 3,
        funding: { kind: "funding" },
        signing: { identity: { address: "tb1pidentity" } },
      }),
    );

    // Transfer targets the derived holder for the scaled Decimal amount.
    expect(h.bindKontorToken).toHaveBeenCalledWith({ close: h.sessionClose });
    expect(h.Decimal.from).toHaveBeenCalledWith("100.5");
    expect(h.transferToken).toHaveBeenCalledWith(h.holderRefValue, {
      __decimal: "100.5",
    });
    expect(h.sessionClose).toHaveBeenCalledTimes(1);
  });

  it("closes the session even when submit rejects", async () => {
    h.submitToken.mockRejectedValueOnce(new Error("submit blew up"));
    await expect(
      sendKontorToken({ toPublicKey: RECIPIENT, amount: "5" }, baseDeps()),
    ).rejects.toThrow(/submit blew up/);
    expect(h.sessionClose).toHaveBeenCalledTimes(1);
  });

  it("returns the saved txid when a lost broadcast response reconciles as accepted", async () => {
    // Re-sending a transfer whose first broadcast landed would send it twice:
    // the read-only re-check is the only way past an uncertain publication.
    const lost = makeKontorSubmissionError(async () => ({
      result: { txid: "reveal-txid" },
    }));
    h.submitToken.mockRejectedValueOnce(lost);

    await expect(
      sendKontorToken({ toPublicKey: RECIPIENT, amount: "5" }, baseDeps()),
    ).resolves.toEqual({ txid: "reveal-txid" });
    expect(h.submitToken).toHaveBeenCalledTimes(1);
    expect(h.sessionClose).toHaveBeenCalledTimes(1);
  });

  it("surfaces an unresolved transfer with its recovery handle instead of resending", async () => {
    const lost = makeKontorSubmissionError(() =>
      Promise.reject(new Error("unknown")),
    );
    h.submitToken.mockRejectedValueOnce(lost);

    const err = await sendKontorToken(
      { toPublicKey: RECIPIENT, amount: "5" },
      baseDeps(),
    ).catch((e: unknown) => e);

    expect(err).toBeInstanceOf(KontorPublicationUnresolvedError);
    expect((err as KontorPublicationUnresolvedError).operation).toBe("transfer");
    expect((err as KontorPublicationUnresolvedError).recovery).toBe(
      lost.recovery,
    );
    expect(h.submitToken).toHaveBeenCalledTimes(1);
  });

  it("throws when the Kontor context is missing", async () => {
    await expect(
      sendKontorToken(
        { toPublicKey: RECIPIENT, amount: "5" },
        baseDeps({ kontorCtx: undefined }),
      ),
    ).rejects.toThrow(/signet/);
  });

  it("throws when the amount is missing", async () => {
    await expect(
      sendKontorToken({ toPublicKey: RECIPIENT, amount: "" }, baseDeps()),
    ).rejects.toThrow(/KOR amount is required/);
  });

  it("refuses a Bitcoin address as the recipient, before opening a session", async () => {
    // The address only carries the tweaked output key: crediting it strands
    // the KOR. Nothing may be decoded from it, and nothing may be signed.
    await expect(
      sendKontorToken(
        { toPublicKey: RECIPIENT_ADDRESS, amount: "5" },
        baseDeps(),
      ),
    ).rejects.toThrow(/Bitcoin address.*public key/);
    expect(h.HolderRef.xOnlyPubkey).not.toHaveBeenCalled();
    expect(h.makeKontorSession).not.toHaveBeenCalled();
  });

  it("refuses a request that still carries the old `toAddress` field", async () => {
    await expect(
      sendKontorToken(
        { toAddress: RECIPIENT_ADDRESS, amount: "5" } as unknown as Parameters<
          typeof sendKontorToken
        >[0],
        baseDeps(),
      ),
    ).rejects.toThrow(/recipient's Kontor public key/);
    expect(h.makeKontorSession).not.toHaveBeenCalled();
  });

  it("credits the x-only key of a 66-hex compressed recipient key", async () => {
    await sendKontorToken(
      { toPublicKey: `03${RECIPIENT.toUpperCase()}`, amount: "5" },
      baseDeps(),
    );
    expect(h.HolderRef.xOnlyPubkey).toHaveBeenCalledWith(RECIPIENT);
  });

  it("throws when the signer has no P2TR address", async () => {
    await expect(
      sendKontorToken(
        { toPublicKey: RECIPIENT, amount: "5" },
        baseDeps({ signer: makeSigner({ p2tr: undefined }) }),
      ),
    ).rejects.toThrow(/P2TR address on the signer/);
  });
});

describe("prepareKontorToken", () => {
  it("returns a kor PreparedSend whose broadcast submits the transfer", async () => {
    const prepared = prepareKontorToken(
      { toPublicKey: RECIPIENT, amount: "42" },
      baseDeps(),
    );
    expect(prepared.kind).toBe("kor");
    expect(prepared.feeSats).toBeNull();
    // Nothing composed until broadcast.
    expect(h.bindKontorToken).not.toHaveBeenCalled();

    await expect(prepared.broadcast()).resolves.toEqual({ txid: "token-txid" });
    expect(h.bindKontorToken).toHaveBeenCalledTimes(1);
  });
});

describe("sendKontorNft", () => {
  const params = {
    contractAddress: "nft@307992.5",
    nftId: "nft-7",
    toPublicKey: RECIPIENT,
    satsPerVbyte: 2,
  };

  it("composes, submits and returns the txid, closing the session", async () => {
    const deps = baseDeps();
    const result = await sendKontorNft(params, deps);

    expect(result).toEqual({ txid: "nft-txid" });
    expect(h.HolderRef.xOnlyPubkey).toHaveBeenCalledWith(RECIPIENT);
    expect(h.getKontorSigning).toHaveBeenCalledWith(deps.signer, chain);
    expect(h.resolveKontorFunding).toHaveBeenCalledWith(
      http,
      TAPROOT,
      btcNetwork,
      undefined,
    );
    expect(h.makeKontorSession).toHaveBeenCalledWith(
      expect.objectContaining({ indexerUrl: INDEXER, feeRate: 2 }),
    );
    // NFT contract bound at its address; transfer targets (nftId, holder).
    expect(h.bindKontorNft).toHaveBeenCalledWith(
      { close: h.sessionClose },
      "nft@307992.5",
    );
    expect(h.transferNft).toHaveBeenCalledWith("nft-7", h.holderRefValue);
    expect(h.sessionClose).toHaveBeenCalledTimes(1);
  });

  it("closes the session even when submit rejects", async () => {
    h.submitNft.mockRejectedValueOnce(new Error("nft submit failed"));
    await expect(sendKontorNft(params, baseDeps())).rejects.toThrow(
      /nft submit failed/,
    );
    expect(h.sessionClose).toHaveBeenCalledTimes(1);
  });

  it("returns the saved txid when a lost broadcast response reconciles as accepted", async () => {
    h.submitNft.mockRejectedValueOnce(
      makeKontorSubmissionError(async () => ({ result: { txid: "nft-reveal" } })),
    );
    await expect(sendKontorNft(params, baseDeps())).resolves.toEqual({
      txid: "nft-reveal",
    });
  });

  it("throws when the Kontor context is missing", async () => {
    await expect(
      sendKontorNft(params, baseDeps({ kontorCtx: undefined })),
    ).rejects.toThrow(/signet/);
  });

  it("throws when the nftId is missing", async () => {
    await expect(
      sendKontorNft({ ...params, nftId: "" }, baseDeps()),
    ).rejects.toThrow(/nftId is required/);
  });

  it("throws when the contractAddress is missing", async () => {
    await expect(
      sendKontorNft({ ...params, contractAddress: "" }, baseDeps()),
    ).rejects.toThrow(/contractAddress is required/);
  });

  it("refuses a Bitcoin address as the recipient, before opening a session", async () => {
    await expect(
      sendKontorNft({ ...params, toPublicKey: RECIPIENT_ADDRESS }, baseDeps()),
    ).rejects.toThrow(/Bitcoin address.*public key/);
    expect(h.HolderRef.xOnlyPubkey).not.toHaveBeenCalled();
    expect(h.makeKontorSession).not.toHaveBeenCalled();
  });

  it("throws when the signer has no P2TR address", async () => {
    await expect(
      sendKontorNft(params, baseDeps({ signer: makeSigner({ p2tr: undefined }) })),
    ).rejects.toThrow(/P2TR address on the signer/);
  });
});

describe("prepareKontorNft", () => {
  it("returns a kontor-nft PreparedSend whose broadcast submits the transfer", async () => {
    const prepared = prepareKontorNft(
      {
        contractAddress: "nft@307992.5",
        nftId: "nft-7",
        toPublicKey: RECIPIENT,
      },
      baseDeps(),
    );
    expect(prepared.kind).toBe("kontor-nft");
    expect(prepared.feeSats).toBeNull();
    expect(h.bindKontorNft).not.toHaveBeenCalled();

    await expect(prepared.broadcast()).resolves.toEqual({ txid: "nft-txid" });
    expect(h.bindKontorNft).toHaveBeenCalledTimes(1);
  });
});
