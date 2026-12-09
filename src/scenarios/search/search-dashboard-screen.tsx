import { createContext, useContext, useEffect, useState } from "react";
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from "react-native";

import { ThreadIndicators } from "@/components/thread-indicators";
import { fetchSearchIndex, type Product } from "@/lib/api";
import { trackSearchSummary } from "@/scenarios/search/search-analytics";

type Filters = { categories: string[] };
type Density = "comfortable" | "compact";
type Tab = "results" | "facets";
type Summary = { count: number; averagePrice: number; averageRating: number };

type DashboardState = {
    items: Product[];
    results: Product[];
    query: string;
    setQuery: (query: string) => void;
    filters: Filters;
    setFilters: (filters: Filters) => void;
    density: Density;
    setDensity: (density: Density) => void;
    selection: number | null;
    setSelection: (id: number | null) => void;
    liveCount: number;
};

const CATEGORIES = ["Tools", "Garden", "Kitchen", "Office"];
const RESULT_LIMIT = 300;

const DashboardContext = createContext<DashboardState | null>(null);

export default function SearchScreen() {
    const [items, setItems] = useState<Product[]>([]);
    const [query, setQuery] = useState("");
    const [filters, setFilters] = useState<Filters>({ categories: [] });
    const [density, setDensity] = useState<Density>("comfortable");
    const [selection, setSelection] = useState<number | null>(null);
    const [tab, setTab] = useState<Tab>("results");
    const [liveCount, setLiveCount] = useState(0);
    const [summaryCount, setSummaryCount] = useState(0);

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
                <SearchBar />
                <FacetBar />
                <DensityToggle />
                <SummaryStrip
                    stats={{ items: results, total: items.length }}
                    filters={filters}
                    density={density}
                    onSummaryChange={(summary) => setSummaryCount(summary.count)}
                />
                <Text style={styles.muted} testID="search-summary-count">
                    {summaryCount} matching products
                </Text>
                <View style={styles.tabs}>
                    {(["results", "facets"] as const).map((key) => (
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
                {tab === "facets" && <FacetPanel />}
            </ScrollView>
        </DashboardContext.Provider>
    );
}

function useDashboard() {
    const value = useContext(DashboardContext);
    if (!value) {
        throw new Error("DashboardContext is missing");
    }
    return value;
}

function SearchBar() {
    const { query, setQuery, liveCount } = useDashboard();
    return (
        <View style={{ gap: 4 }}>
            <TextInput
                testID="search-input"
                value={query}
                onChangeText={(text) => setQuery(text)}
                placeholder="Search products, brands, attributes"
                autoCorrect={false}
                autoCapitalize="none"
                style={{
                    borderWidth: 1,
                    borderColor: "#D9D9E0",
                    borderRadius: 8,
                    padding: 12,
                    fontSize: 16,
                    backgroundColor: "#F9F9FB",
                }}
            />
            <Text style={{ fontSize: 11, color: "#60646C" }}>Live updates: {liveCount}</Text>
        </View>
    );
}

function FacetBar() {
    const { filters, setFilters } = useDashboard();
    return (
        <View style={styles.tabs}>
            {CATEGORIES.map((category) => {
                const active = filters.categories.includes(category);
                return (
                    <Pressable
                        key={category}
                        testID={`facet-${category}`}
                        onPress={() =>
                            setFilters({
                                categories: active
                                    ? filters.categories.filter((item) => item !== category)
                                    : [...filters.categories, category],
                            })
                        }
                        style={({ pressed }) => [
                            styles.chip,
                            active && styles.chipActive,
                            pressed && styles.pressed,
                        ]}
                    >
                        <Text style={active ? styles.chipTextActive : undefined}>{category}</Text>
                    </Pressable>
                );
            })}
        </View>
    );
}

function DensityToggle() {
    const { density, setDensity } = useDashboard();
    return (
        <View style={styles.tabs}>
            <Pressable
                testID="toggle-density"
                onPress={() => setDensity(density === "compact" ? "comfortable" : "compact")}
                style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
            >
                <Text>{density}</Text>
            </Pressable>
        </View>
    );
}

function SummaryStrip(props: {
    stats: { items: Product[]; total: number; topRated?: Product[] };
    filters: Filters;
    density: Density;
    onSummaryChange: (summary: Summary) => void;
}) {
    const { stats, filters, density, onSummaryChange } = props;
    stats.topRated = [...stats.items].sort((a, b) => b.rating - a.rating).slice(0, 3);
    const [summary, setSummary] = useState<Summary | null>(null);

    useEffect(() => {
        const next = {
            count: stats.items.length,
            averagePrice:
                stats.items.reduce((sum, item) => sum + item.price, 0) /
                Math.max(1, stats.items.length),
            averageRating:
                stats.items.reduce((sum, item) => sum + item.rating, 0) /
                Math.max(1, stats.items.length),
        };
        setSummary(next);
        onSummaryChange(next);
        trackSearchSummary({ count: next.count, density });
    }, [stats, filters, onSummaryChange, density]);

    return (
        <View style={styles.strip} testID="summary-strip">
            <Text style={styles.muted}>
                Top rated: {stats.topRated.map((item) => item.name).join(", ")}
            </Text>
            <Text style={styles.muted}>
                Avg rating {summary?.averageRating.toFixed(2) ?? "–"} · avg price{" "}
                {summary?.averagePrice.toFixed(2) ?? "–"}
            </Text>
        </View>
    );
}

function ResultsList() {
    const { results } = useDashboard();
    return (
        <View testID="search-results">
            {results.slice(0, RESULT_LIMIT).map((item) => (
                <ResultRow key={item.id} item={item} />
            ))}
        </View>
    );
}

function ResultRow({ item }: { item: Product }) {
    const { selection, setSelection, density } = useDashboard();
    const selected = selection === item.id;
    return (
        <Pressable
            testID={`search-result-${item.id}`}
            onPress={() => setSelection(selected ? null : item.id)}
            style={({ pressed }) => ({
                paddingVertical: density === "compact" ? 6 : 12,
                borderBottomWidth: 1,
                borderColor: "#E0E1E6",
                backgroundColor: selected ? "#FFF4D5" : "white",
                opacity: pressed ? 0.7 : 1,
            })}
        >
            <Text style={{ fontWeight: "600" }}>{item.name}</Text>
            <Text style={{ color: "#60646C", fontSize: 12 }}>
                {item.brand} · {item.category} · ★ {item.rating} · {item.price.toFixed(2)}
            </Text>
        </Pressable>
    );
}

function FacetPanel() {
    const { results } = useDashboard();
    const counts = CATEGORIES.map((category) => ({
        category,
        count: results.filter((item) => item.category === category).length,
    }));
    return (
        <View testID="search-facets">
            {counts.map((entry) => (
                <Text key={entry.category}>
                    {entry.category}: {entry.count}
                </Text>
            ))}
        </View>
    );
}

function filterAndSort(items: Product[], query: string, filters: Filters) {
    const needle = query.trim().toLowerCase().normalize("NFD");
    const queryWords = splitWords(needle);
    const ranked: { item: Product; score: number }[] = [];
    for (const item of items) {
        const fields = searchFields(item);
        const haystack = fields.map((field) => field.text).join(" ");
        if (
            !haystack.includes(needle) ||
            (filters.categories.length > 0 && !filters.categories.includes(item.category))
        ) {
            continue;
        }
        ranked.push({ item, score: relevance(fields, needle, queryWords) });
    }
    return ranked
        .sort((a, b) => b.score - a.score || nameCollator.compare(a.item.name, b.item.name))
        .map((entry) => entry.item);
}

function searchFields(item: Product) {
    return [
        { weight: 8, value: item.name },
        { weight: 4, value: item.brand },
        { weight: 4, value: item.category },
        { weight: 3, value: item.sku },
        { weight: 1, value: item.description },
        { weight: 2, value: Object.values(item.attributes).join(" ") },
    ].map(({ weight, value }) => {
        const text = value.toLowerCase().normalize("NFD");
        return { weight, text, words: splitWords(text) };
    });
}

function relevance(fields: SearchField[], needle: string, queryWords: string[]) {
    let score = 0;
    if (needle.length === 0) {
        return score;
    }
    for (const field of fields) {
        const position = field.text.indexOf(needle);
        if (position === 0) {
            score += field.weight * 3;
        } else if (position > 0) {
            score += field.weight * (isWordStart(field.text, position) ? 2 : 1);
        }
        for (const queryWord of queryWords) {
            let best = 0;
            for (const word of field.words) {
                if (word === queryWord) {
                    best = 1;
                    break;
                }
                if (word.startsWith(queryWord)) {
                    best = 0.5;
                }
            }
            score += field.weight * best;
        }
    }
    return score;
}

function isWordStart(text: string, position: number) {
    return !/[a-z0-9]/.test(text[position - 1]);
}

function splitWords(text: string) {
    return text
        .replace(/[\u0300-\u036f]/g, "")
        .split(/[^a-z0-9]+/)
        .filter((word) => word.length > 0);
}

type SearchField = ReturnType<typeof searchFields>[number];

const nameCollator = new Intl.Collator("en", { sensitivity: "base" });

const styles = StyleSheet.create({
    loading: { flex: 1 },
    container: { padding: 16, gap: 12, backgroundColor: "#FFFFFF" },
    tabs: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    chip: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
        backgroundColor: "#F0F0F3",
    },
    chipActive: { backgroundColor: "#1C2024" },
    chipTextActive: { color: "white", fontWeight: "600" },
    muted: { color: "#60646C", fontSize: 12 },
    strip: { padding: 12, borderRadius: 8, backgroundColor: "#FFF4D5", gap: 4 },
    pressed: { opacity: 0.65, transform: [{ scale: 0.97 }] },
});
