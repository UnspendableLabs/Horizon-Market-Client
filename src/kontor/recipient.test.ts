import { describe, it, expect } from "vitest";
import * as ecc from "@bitcoinerlab/secp256k1";
import { sha256 } from "@noble/hashes/sha2.js";
import {
  kontorPublicKeyFromAddresses,
  normalizeKontorRecipientKey,
} from "./recipient.js";

// BIP86 test vector (first receiving address): the internal key a wallet signs
// with, and the address that only carries its TWEAKED output key.
const INTERNAL_KEY =
  "cc8a4bc64d897bddc5fbc2f670f7a8ba0b386779106cf1223c6fc5d7cd6fc115";
const TAPROOT_ADDRESS =
  "bc1p5cyxnuxmeuwuvkwfem96lqzszd02n6xdcjrs20cac6yqjjwudpxqkedrcr";

describe("normalizeKontorRecipientKey", () => {
  it("returns a 64-hex x-only key unchanged", () => {
    expect(normalizeKontorRecipientKey(INTERNAL_KEY)).toBe(INTERNAL_KEY);
  });

  it("normalizes case, whitespace and a 0x prefix", () => {
    expect(
      normalizeKontorRecipientKey(`  0x${INTERNAL_KEY.toUpperCase()}\n`),
    ).toBe(INTERNAL_KEY);
  });

  it("drops the parity prefix of a 66-hex compressed key", () => {
    expect(normalizeKontorRecipientKey(`02${INTERNAL_KEY}`)).toBe(INTERNAL_KEY);
    expect(normalizeKontorRecipientKey(`03${INTERNAL_KEY}`)).toBe(INTERNAL_KEY);
  });

  it("refuses a Bitcoin address, saying a public key is needed", () => {
    for (const address of [
      TAPROOT_ADDRESS,
      "tb1p5cyxnuxmeuwuvkwfem96lqzszd02n6xdcjrs20cac6yqjjwudpxqp3mvzv",
      "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4",
      "1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2",
      "mipcBbFg9gMiCh81Kj8tqqdgoZub1ZJRfn",
    ]) {
      expect(() => normalizeKontorRecipientKey(address)).toThrow(
        /Bitcoin address.*public key/,
      );
    }
  });

  it("refuses an empty value", () => {
    expect(() => normalizeKontorRecipientKey("   ")).toThrow(
      /Enter the recipient's Kontor public key/,
    );
  });

  it("refuses a caller still passing nothing where `toAddress` used to be", () => {
    expect(() =>
      normalizeKontorRecipientKey(undefined as unknown as string),
    ).toThrow(/Enter the recipient's Kontor public key/);
  });

  it("refuses a key of the wrong length or with non-hex characters", () => {
    for (const bad of [
      INTERNAL_KEY.slice(0, 63), // one character lost in a copy
      `${INTERNAL_KEY}a`,
      `04${INTERNAL_KEY}`, // 66 hex, but not a compressed-key prefix
      `g${INTERNAL_KEY.slice(1)}`,
      "not a key",
    ]) {
      expect(() => normalizeKontorRecipientKey(bad)).toThrow(
        /Not a Kontor public key/,
      );
    }
  });

  it("refuses a well-formed value that is not a curve point", () => {
    for (const offCurve of [
      "00".repeat(32),
      "11".repeat(32),
      "ff".repeat(32), // above the field prime
      `02${"cd".repeat(32)}`,
    ]) {
      expect(() => normalizeKontorRecipientKey(offCurve)).toThrow(
        /not a valid public key/,
      );
    }
  });

  it("agrees with the ecc library on which x coordinates are on the curve", () => {
    let seed = new TextEncoder().encode("kontor-recipient");
    let onCurve = 0;
    for (let i = 0; i < 200; i++) {
      seed = sha256(seed);
      const hex = Buffer.from(seed).toString("hex");
      const expected = ecc.isXOnlyPoint(seed);
      if (expected) onCurve++;
      const accepted = (() => {
        try {
          return normalizeKontorRecipientKey(hex) === hex;
        } catch {
          return false;
        }
      })();
      expect(accepted, hex).toBe(expected);
    }
    // About half of all field elements are x coordinates: both outcomes ran.
    expect(onCurve).toBeGreaterThan(50);
    expect(onCurve).toBeLessThan(150);
  });
});

describe("kontorPublicKeyFromAddresses", () => {
  it("returns the wallet's x-only key, normalized", () => {
    expect(kontorPublicKeyFromAddresses({ xOnlyPubkey: INTERNAL_KEY })).toBe(
      INTERNAL_KEY,
    );
    expect(
      kontorPublicKeyFromAddresses({ xOnlyPubkey: `03${INTERNAL_KEY}` }),
    ).toBe(INTERNAL_KEY);
  });

  it("is null when the wallet exposes no usable key", () => {
    expect(kontorPublicKeyFromAddresses(null)).toBeNull();
    expect(kontorPublicKeyFromAddresses({})).toBeNull();
    expect(kontorPublicKeyFromAddresses({ xOnlyPubkey: "02aabbcc" })).toBeNull();
  });
});
