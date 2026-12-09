import { type Href, router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

type DefectId = keyof typeof DEFECTS;
type Entry = { defect: DefectId; screen: string; href: Href };
type WorkshopModule = { number: number; title: string; entries: Entry[] };

const DEFECTS = {
    D1: "Sequential & duplicate API requests",
    D2: "Heavy list rows & unresized images",
    D3: "Shared Context re-rendering all rows",
    D5: "SQLite lock blocking the Main thread",
};

const MODULE_COLORS: Record<number, string> = {
    2: "#0D74CE",
};

const MODULES: WorkshopModule[] = [
    {
        number: 2,
        title: "Observability and local reproduction",
        entries: [
            {
                defect: "D1",
                screen: "Catalog Feed",
                href: { pathname: "/catalog", params: { module: "2" } },
            },
            {
                defect: "D2",
                screen: "Catalog Feed",
                href: { pathname: "/catalog", params: { module: "2" } },
            },
            {
                defect: "D3",
                screen: "Live Search & Filter",
                href: { pathname: "/search", params: { module: "2" } },
            },
            {
                defect: "D5",
                screen: "Order Sync & Checkout",
                href: { pathname: "/checkout", params: { module: "2" } },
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
    cardPressed: { backgroundColor: "#E8E8EC", opacity: 0.75, transform: [{ scale: 0.98 }] },
});
