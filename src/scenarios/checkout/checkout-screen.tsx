import OrderStorage, { type SyncProgressEvent } from "order-storage";
import PricingEngine from "pricing-engine";
import { useEffect, useMemo, useState } from "react";
import {
    ActivityIndicator,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from "react-native";

import { ThreadIndicators } from "@/components/thread-indicators";
import { API_URL, fetchCartProducts, fetchOrderHistory, type Product } from "@/lib/api";
import { getFixtures } from "@/lib/fixtures";
import { isDefectEnabled, useScenarioModule } from "@/lib/scenario-module";

type CartLine = { product: Product; quantity: number };
type SyncPhase = "idle" | "fetching" | "writing" | "done";
type Totals = {
    total: number;
    nativeCalls: number;
    durationMs: number;
};

const FETCH_CART_SIZE = 300;
const CART_SIZE = Platform.OS === "ios" ? 1500 : 300;

export default function CheckoutScreen() {
    const nativePricing = isDefectEnabled("d7", useScenarioModule());
    const [cart, setCart] = useState<CartLine[]>([]);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [loadAttempt, setLoadAttempt] = useState(0);
    const [syncPhase, setSyncPhase] = useState<SyncPhase>("idle");
    const [syncState, setSyncState] = useState("idle");
    const [checkoutState, setCheckoutState] = useState("");
    const [syncRun, setSyncRun] = useState(0);
    const [storeInfo] = useState(() => OrderStorage.getStoreInfo());

    useEffect(() => {
        fetchCartProducts(FETCH_CART_SIZE)
            .then(({ items }) => {
                const lines: CartLine[] = [];
                for (let index = 0; index < CART_SIZE; index++) {
                    const product = items[index % items.length];
                    lines.push({ product, quantity: (index % 4) + 1 });
                }
                setCart(lines);
            })
            .catch((error) => setLoadError(String(error)));
    }, [loadAttempt]);

    const totals = useCartTotals(cart, nativePricing);

    async function startSync(rows: number) {
        setSyncRun((run) => run + 1);
        setSyncPhase("fetching");
        setSyncState(`fetching ${rows} orders`);
        let orders;
        try {
            ({ orders } = await fetchOrderHistory(rows));
        } catch (error) {
            setSyncPhase("idle");
            setSyncState(`error: ${String(error)}`);
            return;
        }
        setSyncState(`writing ${orders.length} orders`);
        const subscription = OrderStorage.addListener("onSyncProgress", () => {
            subscription.remove();
            setSyncPhase("writing");
        });
        try {
            const stats = await OrderStorage.syncOrderHistory(orders);
            setSyncPhase("done");
            setSyncState(`synced ${stats.rows} rows in ${Math.round(stats.durationMs)} ms`);
            return stats;
        } finally {
            subscription.remove();
        }
    }

    async function placeOrder() {
        setCheckoutState("checking cached session");
        const session = await OrderStorage.readCachedSession();
        setCheckoutState(
            `session ok (${session.orders} orders), waited ${Math.round(session.waitedMs)} ms`,
        );
    }

    if (loadError) {
        return (
            <View style={styles.errorBox} testID="checkout-error">
                <Text style={styles.errorTitle}>Could not load checkout data</Text>
                <Text style={styles.muted}>API: {API_URL}</Text>
                <Text style={styles.errorMessage}>{loadError}</Text>
                <Button
                    label="Retry"
                    testID="checkout-retry"
                    onPress={() => {
                        setLoadError(null);
                        setLoadAttempt((attempt) => attempt + 1);
                    }}
                />
            </View>
        );
    }

    if (cart.length === 0) {
        return <ActivityIndicator style={styles.loading} testID="checkout-loading" />;
    }

    return (
        <ScrollView contentContainerStyle={styles.container} testID="screen-checkout">
            <ThreadIndicators />

            <Text style={styles.sectionTitle}>Order sync & checkout</Text>
            <View style={styles.row}>
                <Button
                    label="Sync order history"
                    testID="sync-orders"
                    onPress={() => startSync(getFixtures().syncRows)}
                />
                <Button
                    label="Place order"
                    testID="place-order"
                    disabled={syncPhase === "idle" || syncPhase === "fetching"}
                    onPress={placeOrder}
                />
            </View>
            <Text testID="sync-state">Sync: {syncState}</Text>
            <Text testID="checkout-state">Checkout: {checkoutState}</Text>
            <Text style={styles.muted} testID="store-info">
                SQLite journal_mode={storeInfo.journalMode}
            </Text>
            <SyncProgress key={syncRun} phase={syncPhase} />

            <Text style={styles.sectionTitle}>Cart pricing</Text>
            <View style={styles.row}>
                <Button
                    label="Recalculate"
                    testID="recalculate-cart"
                    onPress={() => setCart((lines) => [...lines])}
                />
                <Button
                    label="+1 all"
                    testID="bump-quantities"
                    onPress={() =>
                        setCart(cart.map((line) => ({ ...line, quantity: line.quantity + 1 })))
                    }
                />
            </View>
            <View style={styles.totals} testID="checkout-totals">
                <Text style={styles.total}>Total {totals.total.toFixed(2)}</Text>
                <Text style={styles.muted} testID="pricing-stats">
                    {totals.nativeCalls} native calls · {totals.durationMs.toFixed(1)} ms
                </Text>
            </View>
            {cart.slice(0, 30).map((line, index) => (
                <View key={line.product.id} style={styles.line}>
                    <Text style={styles.lineName} numberOfLines={1}>
                        {line.product.name}
                    </Text>
                    <Pressable
                        testID={`line-plus-${index}`}
                        style={({ pressed }) => [styles.stepper, pressed && styles.pressed]}
                        onPress={() =>
                            setCart(
                                cart.map((entry, entryIndex) =>
                                    entryIndex === index
                                        ? { ...entry, quantity: entry.quantity + 1 }
                                        : entry,
                                ),
                            )
                        }
                    >
                        <Text>＋ {line.quantity}</Text>
                    </Pressable>
                </View>
            ))}
        </ScrollView>
    );
}

function SyncProgress({ phase }: { phase: SyncPhase }) {
    const [progress, setProgress] = useState<SyncProgressEvent>({ written: 0, total: 0 });

    useEffect(() => {
        const subscription = OrderStorage.addListener("onSyncProgress", (event) => {
            setProgress(event);
        });
        return () => subscription.remove();
    }, []);

    const percent =
        phase === "done"
            ? 100
            : progress.total === 0
              ? 0
              : Math.round((progress.written / progress.total) * 100);
    const label =
        phase === "idle"
            ? "Idle"
            : phase === "fetching"
              ? "Fetching orders…"
              : phase === "done"
                ? "Sync complete"
                : `Syncing… ${percent}%`;
    return (
        <View testID="sync-progress">
            <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${percent}%` }]} />
            </View>
            <Text style={styles.muted} testID="sync-progress-label">
                {label}
            </Text>
        </View>
    );
}

const EMPTY_TOTALS: Totals = { total: 0, nativeCalls: 0, durationMs: 0 };

function useCartTotals(cart: CartLine[], nativePricing: boolean): Totals {
    const [nativeTotals, setNativeTotals] = useState(EMPTY_TOTALS);
    const jsTotals = useMemo(
        () => (nativePricing ? EMPTY_TOTALS : computeTotalsInJs(cart)),
        [cart, nativePricing],
    );

    useEffect(() => {
        if (!nativePricing) {
            return;
        }
        let cancelled = false;
        const started = performance.now();
        PricingEngine.calculateCart(
            cart.map((line) => line.product.price),
            cart.map((line) => line.quantity),
        ).then((result) => {
            if (!cancelled) {
                setNativeTotals({
                    total: result.total,
                    nativeCalls: 1,
                    durationMs: performance.now() - started,
                });
            }
        });
        return () => {
            cancelled = true;
        };
    }, [cart, nativePricing]);

    return nativePricing ? nativeTotals : jsTotals;
}

function computeTotalsInJs(cart: CartLine[]): Totals {
    const started = performance.now();
    let total = 0;
    for (const line of cart) {
        if (line.product.price > 0) {
            total += line.product.price * line.quantity;
        }
    }
    return {
        total,
        nativeCalls: 0,
        durationMs: performance.now() - started,
    };
}

function Button(props: {
    label: string;
    testID: string;
    disabled?: boolean;
    onPress: () => void;
}) {
    return (
        <Pressable
            testID={props.testID}
            disabled={props.disabled}
            onPress={props.onPress}
            style={({ pressed }) => [
                styles.button,
                props.disabled && styles.buttonDisabled,
                !props.disabled && pressed && styles.pressed,
            ]}
        >
            <Text style={[styles.buttonText, props.disabled && styles.buttonTextDisabled]}>
                {props.label}
            </Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    loading: { flex: 1 },
    errorBox: {
        flex: 1,
        padding: 20,
        gap: 10,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: "#FFFFFF",
    },
    errorTitle: { fontSize: 17, fontWeight: "700", color: "#CE2C31" },
    errorMessage: { color: "#1C2024", textAlign: "center" },
    container: { padding: 16, gap: 10, backgroundColor: "#FFFFFF" },
    sectionTitle: { fontSize: 17, fontWeight: "700", marginTop: 12, color: "#1C2024" },
    row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    button: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 8,
        backgroundColor: "#F0F0F3",
    },
    buttonDisabled: { opacity: 0.45 },
    buttonText: { color: "#1C2024", fontWeight: "600" },
    buttonTextDisabled: { color: "#60646C" },
    pressed: { opacity: 0.6, backgroundColor: "#D9D9E0", transform: [{ scale: 0.97 }] },
    totals: {
        padding: 12,
        borderRadius: 8,
        backgroundColor: "#F9F9FB",
        borderLeftWidth: 4,
        borderLeftColor: "#AB6400",
        gap: 2,
    },
    total: { fontSize: 20, fontWeight: "700", color: "#1C2024" },
    muted: { color: "#60646C", fontSize: 12 },
    line: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    lineName: { flex: 1 },
    stepper: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 6,
        backgroundColor: "#F0F0F3",
    },
    progressTrack: { height: 8, borderRadius: 4, backgroundColor: "#E0E1E6", overflow: "hidden" },
    progressFill: { height: 8, backgroundColor: "#218358" },
});
