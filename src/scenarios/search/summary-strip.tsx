import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";

import type { Product } from "@/lib/api";
import { trackSearchSummary } from "@/scenarios/search/search-analytics";
import { type Density, searchStyles as styles } from "@/scenarios/search/search-styles";

type Summary = { count: number; averagePrice: number; averageRating: number };

export function SummaryStrip({ results, density }: { results: Product[]; density: Density }) {
    const topRatedRef = useRef<Product[]>([]);
    topRatedRef.current = [...results].sort((a, b) => b.rating - a.rating).slice(0, 3);
    const [summary, setSummary] = useState<Summary | null>(null);

    useEffect(() => {
        const next = {
            count: results.length,
            averagePrice:
                results.reduce((sum, item) => sum + item.price, 0) / Math.max(1, results.length),
            averageRating:
                results.reduce((sum, item) => sum + item.rating, 0) / Math.max(1, results.length),
        };
        setSummary(next);
        trackSearchSummary({ count: next.count, density });
    }, [results, density]);

    return (
        <View style={styles.strip} testID="summary-strip">
            <Text style={styles.muted}>
                Top rated: {topRatedRef.current.map((item) => item.name).join(", ")}
            </Text>
            <Text style={styles.muted}>
                Avg rating {summary?.averageRating.toFixed(2) ?? "–"} · avg price{" "}
                {summary?.averagePrice.toFixed(2) ?? "–"}
            </Text>
            <Text style={styles.muted} testID="search-summary-count">
                {summary?.count ?? 0} matching products
            </Text>
        </View>
    );
}
