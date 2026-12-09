import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";

import {
    API_URL,
    fetchCatalog,
    fetchConfig,
    fetchPromotions,
    refreshAuth,
    type Product,
} from "@/lib/api";
import { useScenarioModule } from "@/lib/scenario-module";
import { rememberProductVisit } from "@/scenarios/catalog/product-cache";

type SortKey = "name" | "price" | "rating";

export default function CatalogScreen() {
    const module = useScenarioModule();
    const [items, setItems] = useState<Product[]>([]);
    const [currency, setCurrency] = useState("EUR");
    const [locale, setLocale] = useState("de-DE");
    const [sortKey, setSortKey] = useState<SortKey>("name");
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        loadCatalog();

        async function loadCatalog() {
            try {
                await refreshAuth();
                const config = await fetchConfig();
                setCurrency(config.currency);
                setLocale(config.locale);
                const catalog = await fetchCatalog();
                setItems(catalog.items);
                fetchPromotions().then((promotions) => console.log("promotions", promotions));
            } catch (loadError) {
                setError(String(loadError));
            }
        }
    }, []);

    const sorted = [...items].sort((a, b) =>
        sortKey === "name" ? a.name.localeCompare(b.name) : b[sortKey] - a[sortKey],
    );

    if (error) {
        return (
            <View style={styles.center} testID="catalog-error">
                <Text>API: {API_URL}</Text>
                <Text>{error}</Text>
            </View>
        );
    }

    return (
        <View style={styles.screen} testID="screen-catalog">
            <CatalogHeader sortKey={sortKey} onSort={setSortKey} />
            {items.length === 0 ? (
                <ActivityIndicator style={styles.center} testID="catalog-loading" />
            ) : (
                <FlatList
                    testID="catalog-list"
                    data={sorted}
                    removeClippedSubviews={false}
                    renderItem={({ item }) => (
                        <CatalogRow
                            item={item}
                            currency={currency}
                            locale={locale}
                            onPress={() => {
                                rememberProductVisit(item);
                                router.push({
                                    pathname: "/catalog/product/[id]",
                                    params: module
                                        ? { id: String(item.id), module }
                                        : { id: String(item.id) },
                                });
                            }}
                        />
                    )}
                />
            )}
        </View>
    );
}

function CatalogHeader({ sortKey, onSort }: { sortKey: SortKey; onSort: (key: SortKey) => void }) {
    const [flags, setFlags] = useState<string>("");

    useEffect(() => {
        refreshAuth()
            .then(() => fetchConfig())
            .then((config) => setFlags(config.locale));
    }, []);

    return (
        <View style={styles.header}>
            {(["name", "price", "rating"] as const).map((key) => (
                <Pressable
                    key={key}
                    testID={`catalog-sort-${key}`}
                    onPress={() => onSort(key)}
                    style={({ pressed }) => [
                        styles.sortChip,
                        sortKey === key && styles.sortChipActive,
                        pressed && styles.pressed,
                    ]}
                >
                    <Text style={sortKey === key ? styles.sortTextActive : undefined}>{key}</Text>
                </Pressable>
            ))}
            <Text style={styles.flags}>{flags}</Text>
        </View>
    );
}

const currencyFormatters = new Map<string, Intl.NumberFormat>();

function getCurrencyFormatter(locale: string, currency: string) {
    const key = `${locale}:${currency}`;
    let formatter = currencyFormatters.get(key);
    if (!formatter) {
        formatter = new Intl.NumberFormat(locale, { style: "currency", currency });
        currencyFormatters.set(key, formatter);
    }
    return formatter;
}

function CatalogRow(props: {
    item: Product;
    currency: string;
    locale: string;
    onPress: () => void;
}) {
    const { item } = props;
    const formatter = getCurrencyFormatter(props.locale, props.currency);

    return (
        <Pressable
            onPress={props.onPress}
            style={({ pressed }) => pressed && styles.rowPressed}
            testID={`catalog-row-${item.id}`}
        >
            <View testID={`catalog-row-outer-${item.id}`} style={styles.rowOuter}>
                <View testID={`catalog-row-inner-${item.id}`} style={styles.rowInner}>
                    <View testID={`catalog-row-media-${item.id}`} style={styles.mediaWrapper}>
                        <Image
                            source={{ uri: item.imageUrl }}
                            allowDownscaling={false}
                            contentFit="cover"
                            style={styles.image}
                        />
                    </View>
                    <View testID={`catalog-row-body-${item.id}`} style={styles.body}>
                        <View style={styles.titleWrapper}>
                            <Text style={styles.name}>{item.name}</Text>
                        </View>
                        <View style={styles.metaWrapper}>
                            <Text style={styles.meta}>
                                {item.brand} · {item.category} · ★ {item.rating} ({item.reviews})
                            </Text>
                        </View>
                        <View style={styles.badges}>
                            {item.badges.map((badge, index) => (
                                <View key={index} style={styles.badge}>
                                    <Text style={styles.badgeText}>{badge}</Text>
                                </View>
                            ))}
                        </View>
                        <View style={styles.priceWrapper}>
                            <Text style={styles.price}>{formatter.format(item.price)}</Text>
                            <Text style={styles.meta}>{item.stock} in stock</Text>
                        </View>
                    </View>
                </View>
            </View>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: "#FFFFFF" },
    center: { flex: 1, alignItems: "center", justifyContent: "center" },
    header: {
        flexDirection: "row",
        gap: 6,
        paddingHorizontal: 16,
        paddingVertical: 10,
        alignItems: "center",
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderColor: "#E0E1E6",
    },
    sortChip: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
        backgroundColor: "#F0F0F3",
    },
    sortChipActive: { backgroundColor: "#1C2024" },
    sortTextActive: { color: "white", fontWeight: "600" },
    flags: { marginLeft: "auto", color: "#80838D", fontSize: 12 },
    rowOuter: {
        backgroundColor: "#FFFFFF",
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderColor: "#E0E1E6",
        opacity: 1,
    },
    rowInner: {
        flexDirection: "row",
        paddingHorizontal: 16,
        paddingVertical: 14,
        gap: 16,
        backgroundColor: "#FFFFFF",
    },
    mediaWrapper: { borderRadius: 4, overflow: "hidden", backgroundColor: "#F0F0F3" },
    image: { width: 96, height: 96 },
    body: { flex: 1, gap: 5, backgroundColor: "#FFFFFF" },
    titleWrapper: { backgroundColor: "#FFFFFF" },
    metaWrapper: { backgroundColor: "#FFFFFF" },
    name: { fontSize: 17, fontWeight: "600", color: "#1C2024", letterSpacing: -0.2 },
    meta: { fontSize: 13, color: "#60646C" },
    badges: { flexDirection: "row", gap: 6, backgroundColor: "#FFFFFF" },
    badge: {
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 3,
        backgroundColor: "#FFF4D5",
    },
    badgeText: {
        fontSize: 10,
        fontWeight: "700",
        color: "#AB6400",
        textTransform: "uppercase",
        letterSpacing: 0.5,
    },
    priceWrapper: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "baseline",
        backgroundColor: "#FFFFFF",
    },
    price: { fontSize: 18, fontWeight: "700", color: "#1C2024" },
    pressed: { opacity: 0.65, transform: [{ scale: 0.97 }] },
    rowPressed: { opacity: 0.7 },
});
