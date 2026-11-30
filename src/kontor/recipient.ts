/**
 * Kontor recipients are addressed by PUBLIC KEY, never by Bitcoin address.
 *
 * Kontor identifies a wallet by its taproot **internal** x-only key — the key
 * the wallet signs its Kontor reveals with. A `bc1p…` / `tb1p…` address only
 * carries the BIP86-*tweaked* output key, and the internal key cannot be
 * recovered from it. Crediting the tweaked key (what decoding the address
 * yields) strands the asset: its owner can neither spend it nor pay gas with
 * it. So a KOR / Kontor NFT send takes the recipient's public key, and every
 * receive screen shows that key.
 *
 * The key travels as raw hex with no checksum, so a mistyped character cannot
 * be detected in general. What can be checked is checked here (shape, and that
 * the value is a point on the curve); the rest is on the UI, which pushes
 * copy / paste on both ends.
 *
 * This module is deliberately free of `@kontor/sdk` imports: the withdraw form
 * validates with it, and that form must load without a Kontor backend.
 */

/** secp256k1 field prime. */
const FIELD_PRIME =
  0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn;

const HEX = /^[0-9a-f]+$/;
// Loose on purpose: these only decide which error message a non-key gets.
const BECH32_ADDRESS = /^(bc|tb|bcrt)1[02-9ac-hj-np-z]{6,}$/i;
const BASE58_ADDRESS = /^[123mn][1-9A-HJ-NP-Za-km-z]{25,34}$/;

function modPow(base: bigint, exponent: bigint, modulus: bigint): bigint {
  let result = 1n;
  let b = base % modulus;
  let e = exponent;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % modulus;
    b = (b * b) % modulus;
    e >>= 1n;
  }
  return result;
}

/** True when the 64-hex `xOnly` is the x coordinate of a secp256k1 point. */
function isOnCurve(xOnly: string): boolean {
  const x = BigInt(`0x${xOnly}`);
  if (x >= FIELD_PRIME) return false;
  // y² = x³ + 7 has a solution iff the right-hand side is a quadratic residue
  // (Euler's criterion).
  const rhs = (x * x * x + 7n) % FIELD_PRIME;
  return modPow(rhs, (FIELD_PRIME - 1n) / 2n, FIELD_PRIME) === 1n;
}

/**
 * Validate a Kontor recipient public key and return it as lowercase 64-hex
 * x-only — the form `HolderRef.xOnlyPubkey` takes.
 *
 * Accepts the 32-byte x-only key (64 hex) or the 33-byte compressed key (66
 * hex, `02` / `03` prefix); both name the same key. Surrounding whitespace and
 * a `0x` prefix are ignored.
 *
 * Throws with a message fit to show a user when the input is a Bitcoin address,
 * is not a key of either shape, or is not a point on the curve.
 */
export function normalizeKontorRecipientKey(input: string): string {
  const raw = typeof input === "string" ? input.trim() : "";
  if (!raw) throw new Error("Enter the recipient's Kontor public key");

  if (BECH32_ADDRESS.test(raw) || BASE58_ADDRESS.test(raw)) {
    throw new Error(
      "This is a Bitcoin address. Kontor assets are sent to a public key: " +
        "ask the recipient for the Kontor public key shown on their receive screen.",
    );
  }

  const clean = raw.toLowerCase().replace(/^0x/, "");
  const compressed = clean.length === 66 && /^0[23]/.test(clean);
  if (!HEX.test(clean) || (clean.length !== 64 && !compressed)) {
    throw new Error(
      "Not a Kontor public key. Expected 64 hexadecimal characters " +
        "(or 66 starting with 02 or 03).",
    );
  }

  const xOnly = compressed ? clean.slice(2) : clean;
  if (!isOnCurve(xOnly)) {
    throw new Error(
      "This is not a valid public key. Copy it again from the recipient's " +
        "receive screen instead of typing it.",
    );
  }
  return xOnly;
}

/**
 * The public key a wallet RECEIVES Kontor assets on: its taproot internal
 * x-only key, as 64-hex. Null when the signer did not expose one (or exposed
 * something that is not a key) — there is then nothing safe to show, and
 * callers must not fall back to the P2TR address.
 */
export function kontorPublicKeyFromAddresses(
  addresses: { xOnlyPubkey?: string } | null | undefined,
): string | null {
  const key = addresses?.xOnlyPubkey;
  if (!key) return null;
  try {
    return normalizeKontorRecipientKey(key);
  } catch {
    return null;
  }
}
