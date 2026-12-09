import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";

import { ThreadIndicators } from "@/components/thread-indicators";
import { fetchSearchIndex, type Product } from "@/lib/api";
import { DashboardContext } from "@/scenarios/search/dashboard-context";
import { ResultsList } from "@/scenarios/search/results-list";
import {
    CategoriesPanel,
    CategoryBar,
    DensityToggle,
    SearchBar,
} from "@/scenarios/search/search-controls";
import {
    type Density,
    type Filters,
    type Tab,
    searchStyles as styles,
} from "@/scenarios/search/search-styles";
import { SummaryStrip } from "@/scenarios/search/summary-strip";

export default function SearchScreen() {
    const [items, setItems] = useState<Product[]>([]);
    const [query, setQuery] = useState("");
    const [filters, setFilters] = useState<Filters>({ categories: [] });
    const [density, setDensity] = useState<Density>("comfortable");
    const [selection, setSelection] = useState<number | null>(null);
    const [tab, setTab] = useState<Tab>("results");
    const [liveCount, setLiveCount] = useState(0);

    useEffect(() => {
        fetchSearchIndex().then((index) => setItems(index.items));
    }, []);

    useEffect(() => {
        const interval = setInterval(() => setLiveCount((value) => value + 1), 1000);
        return () => clearInterval(interval);
    }, []);

    const results = filterAndSort(items, query, filters);

    const value = {
        items,
        results,
        query,
        setQuery,
        filters,
        setFilters,
        density,
        setDensity,
        selection,
        setSelection,
        liveCount,
    };

    if (items.length === 0) {
        return <ActivityIndicator style={styles.loading} testID="search-loading" />;
    }

    return (
        <DashboardContext.Provider value={value}>
            <ScrollView contentContainerStyle={styles.container} testID="screen-search">
                <ThreadIndicators />
                <View style={styles.searchHeader}>
                    <SearchBar />
                    <Text style={styles.liveUpdates}>Live updates: {liveCount}</Text>
                </View>
                <CategoryBar />
                <DensityToggle />
                <SummaryStrip results={results} density={density} />
                <View style={styles.tabs}>
                    {(["results", "categories"] as const).map((key) => (
                        <Pressable
                            key={key}
                            testID={`search-tab-${key}`}
                            onPress={() => setTab(key)}
                            style={({ pressed }) => [
                                styles.chip,
                                tab === key && styles.chipActive,
                                pressed && styles.pressed,
                            ]}
                        >
                            <Text style={tab === key ? styles.chipTextActive : undefined}>
                                {key}
                            </Text>
                        </Pressable>
                    ))}
                </View>
                {tab === "results" && <ResultsList />}
                {tab === "categories" && <CategoriesPanel />}
            </ScrollView>
        </DashboardContext.Provider>
    );
}

function filterAndSort(items: Product[], query: string, filters: Filters) {
    const needle = query.trim().toLowerCase();
    const matched: Product[] = [];
    for (const item of items) {
        if (filters.categories.length > 0 && !filters.categories.includes(item.category)) {
            continue;
        }
        if (
            needle.length > 0 &&
            !item.name.toLowerCase().includes(needle) &&
            !item.brand.toLowerCase().includes(needle) &&
            !item.category.toLowerCase().includes(needle) &&
            !item.sku.toLowerCase().includes(needle) &&
            !item.description.toLowerCase().includes(needle)
        ) {
            continue;
        }
        matched.push(item);
    }
    return matched.sort((a, b) => nameCollator.compare(a.name, b.name));
}

export function splitWords(text: string) {
    return text
        .replace(/[\u0300-\u036f]/g, "")
        .split(/[^a-z0-9]+/)
        .filter((word) => word.length > 0);
}

const nameCollator = new Intl.Collator("en", { sensitivity: "base" });
