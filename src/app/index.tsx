import { type Href, router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

type DefectId = keyof typeof DEFECTS;
type Entry = { defect: DefectId; screen: string; href: Href };
type WorkshopModule = { number: number; title: string; entries: Entry[] };

const DEFECTS = {
    D5: "SQLite lock blocking the Main thread",
    D6: "Main thread vs. JS thread freeze",
    D7: "Synchronous per-item JSI calls",
};

const MODULE_COLORS: Record<number, string> = {
    3: "#CE2C31",
};

const MODULES: WorkshopModule[] = [
    {
        number: 3,
        title: "Freezes, ANRs and Native Modules",
        entries: [
            {
                defect: "D5",
                screen: "Order Sync & Checkout",
                href: { pathname: "/checkout", params: { module: "3" } },
            },
            {
                defect: "D6",
                screen: "Order Sync & Checkout",
                href: { pathname: "/checkout", params: { module: "3" } },
            },
            {
                defect: "D7",
                screen: "Order Sync & Checkout",
                href: { pathname: "/checkout", params: { module: "3" } },
            },
        ],
    },
];

export default function LauncherScreen() {
    return (
        <ScrollView contentContainerStyle={styles.container} testID="screen-launcher">
            {MODULES.map((workshopModule) => {
                const firstHrefKey = JSON.stringify(workshopModule.entries[0].href);
                const singleTarget = workshopModule.entries.every(
                    (entry) => JSON.stringify(entry.href) === firstHrefKey,
                );
                const accent = MODULE_COLORS[workshopModule.number];
                const header = (
                    <View style={styles.sectionHeader}>
                        <View style={[styles.moduleBadge, { backgroundColor: accent }]}>
                            <Text style={styles.moduleBadgeText}>{workshopModule.number}</Text>
                        </View>
                        <Text style={styles.sectionTitle}>{workshopModule.title}</Text>
                    </View>
                );

                if (singleTarget) {
                    return (
                        <Pressable
                            key={workshopModule.number}
                            accessible={false}
                            accessibilityRole="button"
                            onPress={() => router.push(workshopModule.entries[0].href)}
                            style={({ pressed }) => [
                                styles.moduleTile,
                                { borderLeftColor: accent },
                                pressed && styles.cardPressed,
                            ]}
                            testID={`module-tile-${workshopModule.number}`}
                        >
                            {header}
                            {workshopModule.entries.map((entry) => {
                                const testID = `m${workshopModule.number}-${entry.defect.toLowerCase()}`;
                                return (
                                    <View
                                        key={testID}
                                        accessible
                                        style={styles.tileEntry}
                                        testID={testID}
                                    >
                                        <Text style={styles.cardTitle}>
                                            <Text style={{ color: accent }}>{entry.defect}</Text>
                                            {"  "}
                                            {DEFECTS[entry.defect]}
                                        </Text>
                                        <Text style={styles.cardDetail}>{entry.screen}</Text>
                                    </View>
                                );
                            })}
                        </Pressable>
                    );
                }

                return (
                    <View key={workshopModule.number} style={styles.section}>
                        {header}
                        {workshopModule.entries.map((entry) => {
                            const testID = `m${workshopModule.number}-${entry.defect.toLowerCase()}`;
                            return (
                                <Pressable
                                    key={testID}
                                    accessibilityRole="button"
                                    onPress={() => router.push(entry.href)}
                                    style={({ pressed }) => [
                                        styles.card,
                                        { borderLeftColor: accent },
                                        pressed && styles.cardPressed,
                                    ]}
                                    testID={testID}
                                >
                                    <Text style={styles.cardTitle}>
                                        <Text style={{ color: accent }}>{entry.defect}</Text>
                                        {"  "}
                                        {DEFECTS[entry.defect]}
                                    </Text>
                                    <Text style={styles.cardDetail}>{entry.screen}</Text>
                                </Pressable>
                            );
                        })}
                    </View>
                );
            })}
            <Pressable
                accessibilityRole="button"
                onPress={() => router.push("/diagnostics")}
                style={({ pressed }) => [styles.diagnostics, pressed && styles.diagnosticsPressed]}
                testID="open-diagnostics"
            >
                <Text style={styles.diagnosticsText}>Diagnostics & fixtures</Text>
            </Pressable>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { padding: 16, gap: 24, backgroundColor: "#FFFFFF" },
    section: { gap: 8 },
    moduleTile: {
        paddingVertical: 14,
        paddingHorizontal: 14,
        borderRadius: 12,
        backgroundColor: "#F9F9FB",
        borderLeftWidth: 4,
        gap: 12,
    },
    tileEntry: { gap: 3, paddingLeft: 2 },
    sectionHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
    moduleBadge: {
        width: 26,
        height: 26,
        borderRadius: 13,
        alignItems: "center",
        justifyContent: "center",
    },
    moduleBadgeText: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
    sectionTitle: { flex: 1, fontSize: 17, fontWeight: "700", color: "#1C2024" },
    card: {
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: 10,
        backgroundColor: "#F9F9FB",
        borderLeftWidth: 4,
        gap: 3,
    },
    cardTitle: { fontSize: 16, fontWeight: "600", color: "#1C2024" },
    cardDetail: { fontSize: 13, color: "#80838D" },
    diagnostics: { padding: 12, borderRadius: 8, backgroundColor: "#F0F0F3" },
    diagnosticsText: { textAlign: "center", color: "#1C2024", fontWeight: "700" },
    diagnosticsPressed: { backgroundColor: "#D9D9E0", opacity: 0.75, transform: [{ scale: 0.98 }] },
    cardPressed: { backgroundColor: "#E8E8EC", opacity: 0.75, transform: [{ scale: 0.98 }] },
});
