import { Pressable, Text, View } from "react-native";

import type { Product } from "@/lib/api";
import { useDisplaySettings, useSearchResults } from "@/scenarios/search/dashboard-context";
import { splitWords } from "@/scenarios/search/search-dashboard-screen";
import { type Density, RESULT_LIMIT } from "@/scenarios/search/search-styles";

export function ResultsList({
    selection,
    onSelect,
}: {
    selection: number | null;
    onSelect: (id: number | null) => void;
}) {
    const { results, query } = useSearchResults();
    const { density } = useDisplaySettings();
    return (
        <View testID="search-results">
            {results.slice(0, RESULT_LIMIT).map((item) => (
                <ResultRow
                    key={item.id}
                    item={item}
                    query={query}
                    selected={selection === item.id}
                    density={density}
                    onSelect={onSelect}
                />
            ))}
        </View>
    );
}

function ResultRow({
    item,
    query,
    selected,
    density,
    onSelect,
}: {
    item: Product;
    query: string;
    selected: boolean;
    density: Density;
    onSelect: (id: number | null) => void;
}) {
    const details = formatRowDetails(item, query);
    return (
        <Pressable
            testID={`search-result-${item.id}`}
            onPress={() => onSelect(selected ? null : item.id)}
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
                {item.brand} · {item.category} · ★ {item.rating} · {details.priceLabel}
            </Text>
            <Text style={{ color: "#8B8D98", fontSize: 11 }}>{details.matchBadge}</Text>
        </Pressable>
    );
}

function formatRowDetails(item: Product, query: string) {
    const needle = query.trim().toLowerCase().normalize("NFD");
    const queryWords = splitWords(needle);
    const fields = [
        item.name,
        item.brand,
        item.category,
        item.sku,
        item.description,
        ...Object.entries(item.attributes).map(([key, value]) => `${key} ${value}`),
    ];

    let score = 0;
    let tokenCount = 0;
    for (let pass = 0; pass < 4; pass++) {
        let passScore = 0;
        let passTokens = 0;
        for (const raw of fields) {
            const normalized = raw.toLowerCase().normalize("NFD");
            const words = splitWords(normalized);
            passTokens += words.length;
            if (needle.length > 0 && normalized.includes(needle)) {
                passScore += 2;
            }
            for (const q of queryWords) {
                for (const word of words) {
                    if (word === q) {
                        passScore += 3;
                    } else if (word.startsWith(q)) {
                        passScore += 1;
                    }
                }
            }
        }
        score = passScore;
        tokenCount = passTokens;
    }

    const priceLabel = new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
    }).format(item.price);
    const matchBadge =
        needle.length > 0
            ? `Match score ${score} · ${tokenCount} indexed terms`
            : `${item.sku} · ${tokenCount} indexed terms`;

    return { priceLabel, matchBadge };
}
