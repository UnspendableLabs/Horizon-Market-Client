import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import type { AssetOption } from "../hooks/useAssets.js";
import { useHorizonMarket } from "../context.js";
import { useTheme } from "../hooks/useTheme.js";
import type { ResolvedTheme } from "../theme.js";
import { failureMessage } from "../internal/failureMessage.js";
import { assetImageUrl, assetKey, truncate } from "../internal/format.js";
import {
  CheckIcon,
  CopyIcon,
  DepositIcon,
  NoImageIcon,
  SellIcon,
  WithdrawIcon,
} from "../internal/icons.native.js";
import {
  TokenMark,
  tokenAmountText,
  tokenAmountTitle,
  type TokenLine,
} from "../internal/walletBalances.native.js";
import {
  ACTION_LABEL,
  KONTOR_PUBLIC_KEY_LABEL,
  assetActionVisibility,
  emptyGroupNotice,
  otherLabel,
  tokenDepositType,
  useWalletBalancesController,
  withdrawKey,
  withdrawTitle,
  type ActionKind,
  type DepositType,
  type WalletAssetActionGates,
  type WalletDepositEvent,
  type WalletWithdrawEvent,
  type WalletWithdrawCompleteEvent,
} from "../internal/useWalletBalancesController.js";
import { ListHeader } from "../internal/ListHeader.native.js";
import { Modal } from "./Modal.native.js";
import { SellOrderForm } from "./SellOrderForm.native.js";
import { WithdrawForm } from "./WithdrawForm.native.js";

export interface WalletBalancesStyles {
  root?: StyleProp<ViewStyle>;
  header?: StyleProp<ViewStyle>;
  /** The "Refresh" control in the header. */
  buttonSecondary?: StyleProp<ViewStyle>;
  btc?: StyleProp<ViewStyle>;
  token?: StyleProp<ViewStyle>;
  tile?: StyleProp<ViewStyle>;
  /** The Counterparty · Kontor · Ordinals tab row. */
  groupHeader?: StyleProp<ViewStyle>;
}

export interface WalletBalancesProps {
  /** Optional heading rendered at the top-left of the header row. */
  title?: ReactNode;
  /**
   * Override the per-asset "Sell" action. When provided, tapping Sell calls this
   * instead of opening the built-in sell modal — e.g. to navigate to a dedicated
   * Sell screen with the asset pre-selected. When omitted, the internal modal
   * (an inline {@link SellOrderForm}) is used.
   */
  onSellAsset?: (asset: AssetOption) => void;
  /**
   * Hide every per-asset "Sell" action — token rows and holding tiles alike — so
   * neither {@link onSellAsset} nor the built-in sell modal can be reached. For
   * hosts that ship without the marketplace. Default `false`.
   */
  hideSell?: boolean;
  /**
   * Per-asset gate for the "Withdraw" action on token rows and holding tiles:
   * return `false` to hide it for that asset (e.g. NFTs). The BTC withdraw is
   * unaffected. Omitted, every asset can be withdrawn.
   */
  canWithdrawAsset?: (asset: AssetOption) => boolean;
  /**
   * Notified when a deposit address is opened. Observation only — the built-in
   * deposit modal still shows. Use it for analytics.
   */
  onDeposit?: (event: WalletDepositEvent) => void;
  /** Notified when a withdraw flow is opened for a balance. Observation only. */
  onWithdraw?: (event: WalletWithdrawEvent) => void;
  /** Notified when a withdraw broadcasts successfully (funds have left). */
  onWithdrawComplete?: (event: WalletWithdrawCompleteEvent) => void;
  /**
   * Host-rendered extra control for a headline token row (XCP/KOR/ZELD), placed
   * at the start of that row's action group, ahead of Deposit/Withdraw/Sell.
   * Called once per token — return null for the ones you don't extend (e.g. a
   * signet-only KOR faucet button).
   */
  renderTokenAction?: (line: TokenLine) => ReactNode;
  style?: StyleProp<ViewStyle>;
  styles?: WalletBalancesStyles;
}

// Same deposit/withdraw observer payloads as the web component (shared controller).
export type {
  WalletDepositEvent,
  WalletWithdrawEvent,
  WalletWithdrawCompleteEvent,
} from "../internal/useWalletBalancesController.js";

function createSheet(theme: ResolvedTheme) {
  return StyleSheet.create({
    root: { gap: 20 },
    section: { gap: theme.spacing.md },
    sectionTitle: { fontSize: theme.typography.fontSizeLg, fontWeight: "700", color: theme.colors.text },
    addressList: { gap: theme.spacing.md },
    addressRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing.md,
      paddingHorizontal: 16,
      paddingVertical: 14,
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radii.md,
    },
    addressLabel: { width: 108, fontSize: theme.typography.fontSizeBase, fontWeight: "600", color: theme.colors.textMuted },
    addressValue: { flex: 1, fontFamily: "monospace", fontSize: theme.typography.fontSizeBase, color: theme.colors.text },
    // BTC headline card.
    btcCard: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: theme.spacing.md,
      paddingHorizontal: 20,
      paddingVertical: 20,
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radii.lg,
    },
    balanceInfo: { flexDirection: "row", alignItems: "center", gap: theme.spacing.md, flexShrink: 1 },
    btcAmount: { fontSize: 26, fontWeight: "700", color: theme.colors.text },
    btcUnit: { fontSize: 15, fontWeight: "600", color: theme.colors.textMuted },
    btcUsd: { marginTop: 2, fontSize: theme.typography.fontSizeSm, color: theme.colors.textMuted },
    // XCP/KOR/ZELD headline rows (stacked full-width cards on mobile).
    tokenCard: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: theme.spacing.sm,
      paddingHorizontal: 18,
      paddingVertical: 16,
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radii.lg,
    },
    tokenAmount: { fontSize: 18, fontWeight: "700", color: theme.colors.text },
    tokenSymbol: { marginTop: 2, fontSize: theme.typography.fontSizeBase, color: theme.colors.textMuted },
    actionRow: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 0 },
    // BTC headline: the Deposit / Withdraw buttons stack vertically and stretch
    // to a common width, right-aligned, so the (large) BTC amount keeps the row.
    btcActions: { flexDirection: "column", alignItems: "stretch", gap: 6, flexShrink: 0 },
    labeledAction: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 5,
      height: 30,
      paddingHorizontal: 10,
      borderWidth: theme.borderWidth,
      borderColor: theme.colors.border,
      borderRadius: theme.radii.md,
    },
    labeledActionText: { fontSize: theme.typography.fontSizeSm, fontWeight: "600", color: theme.colors.text },
    iconAction: {
      width: 30,
      height: 30,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: theme.borderWidth,
      borderColor: theme.colors.border,
      borderRadius: theme.radii.md,
    },
    disabled: { opacity: 0.4 },
    // Tabs for the "other holdings" groups.
    tabRow: { flexDirection: "row", alignItems: "flex-end", gap: theme.spacing.lg, flexWrap: "wrap" },
    tab: { paddingBottom: theme.spacing.sm, borderBottomWidth: 2, borderBottomColor: "transparent" },
    tabActive: { borderBottomColor: theme.colors.primary },
    tabText: { fontSize: theme.typography.fontSizeBase, fontWeight: "700", color: theme.colors.textMuted },
    tabTextActive: { color: theme.colors.text },
    emptyOthers: { flexDirection: "row", alignItems: "center", gap: theme.spacing.md, flexWrap: "wrap" },
    emptyText: { color: theme.colors.textMuted, fontSize: theme.typography.fontSizeSm },
    errorText: { color: theme.colors.error, fontSize: theme.typography.fontSizeSm, flexShrink: 1 },
    // A failure line with its Retry beside it (wrapping under it when narrow).
    inlineNotice: { flexDirection: "row", alignItems: "center", gap: theme.spacing.sm, flexWrap: "wrap" },
    retryText: { fontSize: theme.typography.fontSizeSm, fontWeight: "600", color: theme.colors.primary },
    // Applied over an amount style, so it must carry the color only.
    amountError: { color: theme.colors.error },
    // Other-holdings tiles: 2-column flex-wrap.
    tilesWrap: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.md },
    tile: { width: "47%", gap: theme.spacing.sm, flexGrow: 1 },
    media: {
      width: "100%",
      aspectRatio: 1,
      borderRadius: theme.radii.md,
      backgroundColor: "rgba(0,0,0,0.33)",
    },
    mediaPlaceholder: {
      width: "100%",
      aspectRatio: 1,
      borderRadius: theme.radii.md,
      backgroundColor: "rgba(0,0,0,0.33)",
      alignItems: "center",
      justifyContent: "center",
    },
    tileName: { fontWeight: "600", color: theme.colors.text },
    tileFooter: { flexDirection: "row", alignItems: "center", gap: theme.spacing.sm },
    tileBalance: { flexShrink: 1, fontSize: theme.typography.fontSizeSm, color: theme.colors.text },
    tileActions: { flexDirection: "row", gap: 6, marginLeft: "auto" },
    // Deposit modal.
    depositHint: { color: theme.colors.textMuted, fontSize: theme.typography.fontSizeSm, lineHeight: 20 },
    depositLabel: { fontSize: theme.typography.fontSizeSm, color: theme.colors.textMuted, marginBottom: theme.spacing.xs },
    addressBox: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing.sm,
      padding: theme.spacing.sm,
      backgroundColor: theme.colors.background,
      borderWidth: theme.borderWidth,
      borderColor: theme.colors.border,
      borderRadius: theme.radii.sm,
    },
    addressBoxText: { flex: 1, fontFamily: "monospace", fontSize: theme.typography.fontSizeSm, color: theme.colors.text },
    copyButton: {
      width: 32,
      height: 32,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: theme.borderWidth,
      borderColor: theme.colors.border,
      borderRadius: theme.radii.sm,
    },
  });
}

type Sheet = ReturnType<typeof createSheet>;

/** Copies text to the clipboard, flashing a check for 1.5s. */
function CopyButton({
  value,
  sheet,
  color,
  what = "address",
}: {
  value: string;
  sheet: Sheet;
  color: string;
  /** What is being copied, for assistive tech ("address", "public key"). */
  what?: string;
}) {
  const [copied, setCopied] = useState(false);
  const onCopy = () => {
    void Clipboard.setStringAsync(value)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => {});
  };
  return (
    <Pressable onPress={onCopy} style={sheet.copyButton} accessibilityLabel={`Copy ${what}`}>
      {copied ? <CheckIcon size={14} color={color} /> : <CopyIcon size={14} color={color} />}
    </Pressable>
  );
}

function ActionGlyph({ kind, size, color }: { kind: ActionKind; size: number; color: string }) {
  if (kind === "deposit") return <DepositIcon size={size} color={color} />;
  if (kind === "withdraw") return <WithdrawIcon size={size} color={color} />;
  return <SellIcon size={size} color={color} />;
}

function LabeledAction({
  kind,
  disabled,
  hint,
  onPress,
  sheet,
  color,
}: {
  kind: ActionKind;
  disabled?: boolean;
  /** Reason surfaced to assistive tech when disabled (native has no hover title). */
  hint?: string;
  onPress: () => void;
  sheet: Sheet;
  color: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityState={{ disabled: Boolean(disabled) }}
      accessibilityHint={disabled ? hint : undefined}
      style={[sheet.labeledAction, disabled && sheet.disabled]}
    >
      <ActionGlyph kind={kind} size={14} color={color} />
      <Text style={sheet.labeledActionText}>{ACTION_LABEL[kind]}</Text>
    </Pressable>
  );
}

/**
 * The Retry beside a failed read. The header's Refresh does the same thing,
 * but a failure line without its own way out reads as final; this one re-reads
 * every source and disables itself while the read is in flight.
 */
function RetryAction({
  onPress,
  busy,
  sheet,
}: {
  onPress: () => void;
  busy: boolean;
  sheet: Sheet;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityState={{ disabled: busy }}
      style={busy && sheet.disabled}
    >
      <Text style={sheet.retryText}>{busy ? "Retrying…" : "Retry"}</Text>
    </Pressable>
  );
}

function IconAction({
  kind,
  disabled,
  hint,
  onPress,
  sheet,
  color,
}: {
  kind: ActionKind;
  disabled?: boolean;
  /** Reason surfaced to assistive tech when disabled (native has no hover title). */
  hint?: string;
  onPress: () => void;
  sheet: Sheet;
  color: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityState={{ disabled: Boolean(disabled) }}
      accessibilityHint={disabled ? hint : undefined}
      style={[sheet.iconAction, disabled && sheet.disabled]}
      accessibilityLabel={ACTION_LABEL[kind]}
    >
      <ActionGlyph kind={kind} size={16} color={color} />
    </Pressable>
  );
}

function AddressRow({
  label,
  address,
  sheet,
  color,
  what,
}: {
  label: string;
  address: string;
  sheet: Sheet;
  color: string;
  what?: string;
}) {
  return (
    <View style={sheet.addressRow}>
      <Text style={sheet.addressLabel}>{label}</Text>
      <Text style={sheet.addressValue} numberOfLines={1}>
        {truncate(address, 12, 8)}
      </Text>
      <CopyButton value={address} sheet={sheet} color={color} what={what} />
    </View>
  );
}

/** Square artwork panel with a placeholder fallback (swap-list style). */
function AssetMedia({ asset, sheet, mutedColor }: { asset: AssetOption; sheet: Sheet; mutedColor: string }) {
  const { baseUrl } = useHorizonMarket();
  const [errored, setErrored] = useState(false);
  const url = assetImageUrl(baseUrl, asset, "image");
  if (url && !errored) {
    return (
      <Image
        source={{ uri: url }}
        onError={() => setErrored(true)}
        resizeMode="contain"
        style={sheet.media}
      />
    );
  }
  return (
    <View style={sheet.mediaPlaceholder}>
      <NoImageIcon size={28} color={mutedColor} />
    </View>
  );
}

function OtherAssetTile({
  asset,
  gates,
  onDeposit,
  onWithdraw,
  onSell,
  sheet,
  color,
  mutedColor,
  styleProp,
}: {
  asset: AssetOption;
  gates: WalletAssetActionGates;
  onDeposit: (asset: AssetOption) => void;
  onWithdraw: (asset: AssetOption) => void;
  onSell: (asset: AssetOption) => void;
  sheet: Sheet;
  color: string;
  mutedColor: string;
  styleProp?: StyleProp<ViewStyle>;
}) {
  const { name, sub } = otherLabel(asset);
  const shown = assetActionVisibility(asset, gates);
  return (
    <View style={[sheet.tile, styleProp]}>
      <AssetMedia asset={asset} sheet={sheet} mutedColor={mutedColor} />
      <Text style={sheet.tileName}>{name}</Text>
      <View style={sheet.tileFooter}>
        {sub ? (
          <Text style={sheet.tileBalance} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
        <View style={sheet.tileActions}>
          <IconAction kind="deposit" onPress={() => onDeposit(asset)} sheet={sheet} color={color} />
          {shown.withdraw && (
            <IconAction kind="withdraw" onPress={() => onWithdraw(asset)} sheet={sheet} color={color} />
          )}
          {shown.sell && (
            <IconAction kind="sell" onPress={() => onSell(asset)} sheet={sheet} color={color} />
          )}
        </View>
      </View>
    </View>
  );
}

/** XCP / KOR / ZELD headline card: brand mark + amount + Deposit/Withdraw/Sell. */
function TokenCell({
  line,
  action,
  gates,
  onDeposit,
  onWithdraw,
  onSell,
  sheet,
  color,
  styleProp,
}: {
  line: TokenLine;
  action?: ReactNode;
  gates: WalletAssetActionGates;
  onDeposit: (symbol: string, type: DepositType) => void;
  onWithdraw: (asset: AssetOption) => void;
  onSell: (asset: AssetOption) => void;
  sheet: Sheet;
  color: string;
  styleProp?: StyleProp<ViewStyle>;
}) {
  const depositType = tokenDepositType(line.symbol);
  const sellAsset = line.sellAsset;
  const shown = assetActionVisibility(sellAsset, gates);
  return (
    <View style={[sheet.tokenCard, styleProp]}>
      <View style={sheet.balanceInfo}>
        <TokenMark line={line} size={38} />
        <View style={{ flexShrink: 1 }}>
          {/* "—" (not "0") when the read failed — the balance is unknown, and
              the accessibility label carries the reason. */}
          <Text
            style={[sheet.tokenAmount, line.error && sheet.amountError]}
            numberOfLines={1}
            accessibilityLabel={tokenAmountTitle(line)}
          >
            {tokenAmountText(line)}
          </Text>
          <Text style={sheet.tokenSymbol}>{line.symbol}</Text>
        </View>
      </View>
      <View style={sheet.actionRow}>
        {action}
        <IconAction kind="deposit" onPress={() => onDeposit(line.symbol, depositType)} sheet={sheet} color={color} />
        {shown.withdraw && (
          <IconAction
            kind="withdraw"
            disabled={!sellAsset}
            hint={sellAsset ? undefined : `No ${line.symbol} to withdraw`}
            onPress={() => sellAsset && onWithdraw(sellAsset)}
            sheet={sheet}
            color={color}
          />
        )}
        {shown.sell && (
          <LabeledAction
            kind="sell"
            disabled={!sellAsset}
            hint={sellAsset ? undefined : `No ${line.symbol} to sell`}
            onPress={() => sellAsset && onSell(sellAsset)}
            sheet={sheet}
            color={color}
          />
        )}
      </View>
    </View>
  );
}

/**
 * Full wallet balances list with per-balance actions (native port of the web
 * {@link WalletBalances}). BTC is shown large at the top (Deposit / Withdraw);
 * the XCP / KOR / ZELD headline tokens each get a card with
 * Deposit / Withdraw / Sell; and every other holding is a tile with compact icon
 * actions, grouped by kind (Counterparty · Kontor · Ordinals). Consumes the
 * shared {@link useWalletTokenSummary} hook (same data as web).
 */
export function WalletBalances({
  title,
  onSellAsset,
  hideSell,
  canWithdrawAsset,
  onDeposit,
  onWithdraw,
  onWithdrawComplete,
  renderTokenAction,
  style,
  styles: stylesProp,
}: WalletBalancesProps) {
  const theme = useTheme();
  const sheet = useMemo(() => createSheet(theme), [theme]);
  const iconColor = theme.colors.text;
  const mutedColor = theme.colors.textMuted;

  const {
    btc,
    // btcSats is intentionally not destructured — the BTC withdraw affordance
    // now comes from `canWithdrawBtc` / `openBtcWithdraw` on the controller.
    primary,
    isFetching,
    lastFetchedAt,
    refresh,
    usd,
    addresses,
    kontorPublicKey,
    otherGroups,
    activeGroup,
    activeLabel,
    setOtherTab,
    deposit,
    closeDeposit,
    sellAsset,
    setSellAsset,
    withdraw,
    setWithdraw,
    canWithdrawBtc,
    openBtcWithdraw,
    openWithdraw,
    openDeposit,
    openDepositForAsset,
  } = useWalletBalancesController({ onDeposit, onWithdraw });

  const activeNotice = emptyGroupNotice(activeGroup);
  const gates: WalletAssetActionGates = { hideSell, canWithdrawAsset };

  return (
    <View style={[sheet.root, style, stylesProp?.root]}>
      <ListHeader
        title={title}
        lastFetchedAt={lastFetchedAt}
        busy={isFetching}
        onRefresh={refresh}
        style={stylesProp?.header}
        refreshStyle={stylesProp?.buttonSecondary}
      />

      {addresses ? (
        <View style={sheet.section}>
          <Text style={sheet.sectionTitle}>Addresses</Text>
          <View style={sheet.addressList}>
            <AddressRow label="Segwit (P2WPKH)" address={addresses.p2wpkh} sheet={sheet} color={iconColor} />
            {addresses.p2tr ? (
              <AddressRow label="Taproot (P2TR)" address={addresses.p2tr} sheet={sheet} color={iconColor} />
            ) : null}
            {kontorPublicKey ? (
              <AddressRow
                label={KONTOR_PUBLIC_KEY_LABEL}
                address={kontorPublicKey}
                sheet={sheet}
                color={iconColor}
                what="public key"
              />
            ) : null}
          </View>
        </View>
      ) : null}

      <Text style={sheet.sectionTitle}>Balances</Text>

      <View style={[sheet.btcCard, stylesProp?.btc]}>
        <View style={sheet.balanceInfo}>
          <TokenMark line={btc} size={44} />
          <View style={{ flexShrink: 1 }}>
            <Text numberOfLines={1} accessibilityLabel={tokenAmountTitle(btc)}>
              <Text style={[sheet.btcAmount, btc.error && sheet.amountError]}>
                {tokenAmountText(btc)}
              </Text>{" "}
              <Text style={sheet.btcUnit}>BTC</Text>
            </Text>
            {btc.error ? (
              <View style={sheet.inlineNotice}>
                <Text style={sheet.errorText}>
                  {failureMessage(btc.error, "load your BTC balance")}
                </Text>
                <RetryAction onPress={refresh} busy={isFetching} sheet={sheet} />
              </View>
            ) : usd ? (
              <Text style={sheet.btcUsd}>{usd}</Text>
            ) : null}
          </View>
        </View>
        <View style={sheet.btcActions}>
          <LabeledAction kind="deposit" onPress={() => openDeposit("BTC", "btc")} sheet={sheet} color={iconColor} />
          <LabeledAction
            kind="withdraw"
            disabled={!canWithdrawBtc}
            hint={canWithdrawBtc ? undefined : "No BTC to withdraw"}
            onPress={openBtcWithdraw}
            sheet={sheet}
            color={iconColor}
          />
        </View>
      </View>

      <View style={{ gap: theme.spacing.md }}>
        {primary.map((line) => (
          <TokenCell
            key={line.symbol}
            line={line}
            action={renderTokenAction?.(line)}
            gates={gates}
            onDeposit={openDeposit}
            onWithdraw={openWithdraw}
            onSell={onSellAsset ?? setSellAsset}
            sheet={sheet}
            color={iconColor}
            styleProp={stylesProp?.token}
          />
        ))}
      </View>

      <View style={sheet.section}>
        <View style={[sheet.tabRow, stylesProp?.groupHeader]}>
          {otherGroups.map((group) => {
            const active = group.label === activeLabel;
            return (
              <Pressable
                key={group.label}
                onPress={() => setOtherTab(group.label)}
                style={[sheet.tab, active && sheet.tabActive]}
              >
                {/* The marker is NESTED in the label Text, not a sibling: `tab`
                    is a column View, so a sibling would sit on its own line and
                    (with tabRow's flex-end alignment) shove the failing tab's
                    label out of line with the others. */}
                <Text style={[sheet.tabText, active && sheet.tabTextActive]}>
                  {group.label}
                  {/* A failed group is empty, so it never wins the "first
                      non-empty tab" default — without a marker its failure would
                      be invisible unless the user happened to tap it. Only
                      failures get one: an unread or still-loading source is not
                      something to alarm the user about. */}
                  {group.state.status === "error" && (
                    <Text style={sheet.errorText}> !</Text>
                  )}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {activeNotice && (
          <View style={sheet.emptyOthers}>
            <Text
              style={
                activeNotice.tone === "error" ? sheet.errorText : sheet.emptyText
              }
            >
              {activeNotice.message}
            </Text>
            {activeNotice.tone === "error" && (
              <RetryAction onPress={refresh} busy={isFetching} sheet={sheet} />
            )}
          </View>
        )}
        {activeGroup.options.length === 0 ? (
          // Only claim the wallet holds nothing when the read actually SUCCEEDED
          // — a failed, unconfigured or in-flight read yields the same empty
          // list, and `activeNotice` has already said which it was.
          !activeNotice && (
            <View style={sheet.emptyOthers}>
              <Text style={sheet.emptyText}>No {activeGroup.label} holdings yet.</Text>
              <LabeledAction
                kind="deposit"
                onPress={() => openDeposit(activeGroup.depositSymbol, activeGroup.depositType)}
                sheet={sheet}
                color={iconColor}
              />
            </View>
          )
        ) : (
          <View style={sheet.tilesWrap}>
            {activeGroup.options.map((a) => (
              <OtherAssetTile
                key={assetKey(a)}
                asset={a}
                gates={gates}
                onDeposit={openDepositForAsset}
                onWithdraw={openWithdraw}
                onSell={onSellAsset ?? setSellAsset}
                sheet={sheet}
                color={iconColor}
                mutedColor={mutedColor}
                styleProp={stylesProp?.tile}
              />
            ))}
          </View>
        )}
      </View>

      {/* Deposit modal */}
      <Modal
        open={deposit != null}
        onClose={closeDeposit}
        title={deposit ? `Deposit ${deposit.symbol}` : ""}
      >
        {deposit ? (
          <View style={{ gap: theme.spacing.md }}>
            <Text style={sheet.depositHint}>{deposit.hint}</Text>
            {deposit.value !== null ? (
              <View>
                <Text style={sheet.depositLabel}>{deposit.label}</Text>
                <View style={sheet.addressBox}>
                  <Text style={sheet.addressBoxText} numberOfLines={2}>
                    {deposit.value}
                  </Text>
                  <CopyButton
                    value={deposit.value}
                    sheet={sheet}
                    color={mutedColor}
                    what={deposit.kind === "address" ? "address" : "public key"}
                  />
                </View>
              </View>
            ) : null}
          </View>
        ) : null}
      </Modal>

      {/* Sell modal: launched straight to the asset's detail step (initialAsset),
          with the review rendered inline so it doesn't stack a second modal over
          this one. The detail-step back button dismisses back to the wallet. */}
      <Modal open={sellAsset != null} onClose={() => setSellAsset(null)} title="Sell">
        {sellAsset ? (
          <SellOrderForm
            key={assetKey(sellAsset)}
            initialAsset={sellAsset}
            reviewPresentation="inline"
            onClose={() => setSellAsset(null)}
          />
        ) : null}
      </Modal>

      {/* Withdraw modal */}
      <Modal
        open={withdraw != null}
        onClose={() => setWithdraw(null)}
        title={withdraw ? `Withdraw ${withdrawTitle(withdraw)}` : ""}
      >
        {withdraw ? (
          <WithdrawForm
            key={withdrawKey(withdraw)}
            target={withdraw}
            onSuccess={(txid) =>
              onWithdrawComplete?.({ target: withdraw, txid })
            }
            onClose={() => setWithdraw(null)}
          />
        ) : null}
      </Modal>
    </View>
  );
}
