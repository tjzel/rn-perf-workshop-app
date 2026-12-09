import { router, Stack } from "expo-router";
import OrderStorage from "order-storage";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { resetFixtures, setFixtures, useFixtures } from "@/lib/fixtures";
import { API_URL, CONFIG_SOURCES, SENTRY_ENVIRONMENT } from "@/lib/runtime-config";
import { clearProductCache, getProductCacheStats } from "@/scenarios/catalog/product-cache";
import { Sentry } from "@/lib/sentry";

const ROW_PRESETS = [1000, 6000, 8000, 20000, 50000];
const LATENCY_PRESETS = [0, 250, 800];

export default function DiagnosticsScreen() {
    const fixtures = useFixtures();
    const [status, setStatus] = useState("");

    return (
        <ScrollView contentContainerStyle={styles.container} testID="screen-diagnostics">
            <Stack.Screen
                options={{
                    headerBackVisible: false,
                    headerLeft: () => (
                        <Pressable
                            accessibilityRole="button"
                            hitSlop={8}
                            onPress={() => router.back()}
                            style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}
                            testID="diagnostics-close"
                        >
                            <Text numberOfLines={1} style={styles.close}>
                                Done
                            </Text>
                        </Pressable>
                    ),
                }}
            />
            <Section title="D5: SQLite lock blocking the Main thread — sync batch rows">
                {ROW_PRESETS.map((rows) => (
                    <Chip
                        key={rows}
                        label={String(rows)}
                        active={fixtures.syncRows === rows}
                        testID={`fixture-rows-${rows}`}
                        onPress={() => setFixtures({ syncRows: rows })}
                    />
                ))}
            </Section>
            <Section title="D10: Intermittent freeze when revisiting a screen — payload size">
                {(["normal", "oversized"] as const).map((payload) => (
                    <Chip
                        key={payload}
                        label={payload}
                        active={fixtures.payload === payload}
                        testID={`fixture-payload-${payload}`}
                        onPress={() => setFixtures({ payload })}
                    />
                ))}
            </Section>
            <Section title="API latency (ms)">
                {LATENCY_PRESETS.map((latency) => (
                    <Chip
                        key={latency}
                        label={String(latency)}
                        active={fixtures.apiLatencyMs === latency}
                        testID={`fixture-latency-${latency}`}
                        onPress={() => setFixtures({ apiLatencyMs: latency })}
                    />
                ))}
            </Section>
            <Section title="Storage">
                <Chip
                    label="Reset order DB"
                    testID="reset-order-db"
                    onPress={async () => {
                        await OrderStorage.resetStore();
                        setStatus("Order database cleared");
                    }}
                />
                <Chip
                    label="Clear product cache"
                    testID="clear-product-cache"
                    onPress={() => {
                        clearProductCache();
                        setStatus("Product cache cleared");
                    }}
                />
                <Chip label="Reset fixtures" testID="reset-fixtures" onPress={resetFixtures} />
            </Section>
            <Section title="D1: Sentry error & crash triggers">
                <Chip
                    label="Native crash"
                    testID="trigger-native-crash"
                    onPress={() => Sentry.nativeCrash()}
                />
                <Chip
                    label="JS error"
                    testID="trigger-js-error"
                    onPress={() => {
                        throw new Error("Workshop JS error from diagnostics");
                    }}
                />
            </Section>
            <Section title="Runtime configuration">
                <Text testID="config-api-url">
                    API: {API_URL} ({CONFIG_SOURCES.apiUrl})
                </Text>
                <Text testID="config-sentry-environment">
                    Sentry environment: {SENTRY_ENVIRONMENT} ({CONFIG_SOURCES.sentryEnvironment})
                </Text>
            </Section>
            <Text style={styles.status} testID="diagnostics-status">
                {status || `Product cache entries: ${getProductCacheStats().entries}`}
            </Text>
        </ScrollView>
    );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <View style={styles.section}>
            <Text style={styles.sectionTitle}>{title}</Text>
            <View style={styles.chips}>{children}</View>
        </View>
    );
}

function Chip(props: { label: string; active?: boolean; testID: string; onPress: () => void }) {
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityState={props.active === undefined ? undefined : { selected: props.active }}
            onPress={props.onPress}
            testID={props.testID}
            style={({ pressed }) => [
                styles.chip,
                props.active && styles.chipActive,
                pressed && styles.pressed,
            ]}
        >
            <Text style={props.active ? styles.chipTextActive : undefined}>{props.label}</Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    closeButton: {
        marginRight: 12,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
        backgroundColor: "#1C2024",
    },
    close: { color: "#FFFFFF", fontSize: 15, fontWeight: "600" },
    container: { padding: 16, gap: 22, backgroundColor: "#FFFFFF" },
    section: { gap: 8 },
    sectionTitle: { fontWeight: "700", fontSize: 15, color: "#1C2024" },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    chip: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 8,
        backgroundColor: "#F0F0F3",
    },
    chipActive: { backgroundColor: "#1C2024" },
    chipTextActive: { color: "white", fontWeight: "600" },
    pressed: { opacity: 0.65, transform: [{ scale: 0.97 }] },
    status: { color: "#60646C" },
});
