import { useEffect, useEffectEvent } from "react";
import { Text, View } from "react-native";

import type { Product } from "@/lib/api";
import { trackSearchSummary } from "@/scenarios/search/search-analytics";
import { type Density, searchStyles as styles } from "@/scenarios/search/search-styles";

export function SummaryStrip({ results, density }: { results: Product[]; density: Density }) {
    const topRated = [...results].sort((a, b) => b.rating - a.rating).slice(0, 3);
    const count = results.length;
    const averagePrice = results.reduce((sum, item) => sum + item.price, 0) / Math.max(1, count);
    const averageRating = results.reduce((sum, item) => sum + item.rating, 0) / Math.max(1, count);
    const onSummaryShown = useEffectEvent((shownCount: number) => {
        trackSearchSummary({ count: shownCount, density });
    });

    useEffect(() => {
        onSummaryShown(results.length);
    }, [results]);

    return (
        <View style={styles.strip} testID="summary-strip">
            <Text style={styles.muted}>
                Top rated: {topRated.map((item) => item.name).join(", ")}
            </Text>
            <Text style={styles.muted}>
                Avg rating {averageRating.toFixed(2)} · avg price {averagePrice.toFixed(2)}
            </Text>
            <Text style={styles.muted} testID="search-summary-count">
                {count} matching products
            </Text>
        </View>
    );
}
