import { Pressable, Text, TextInput, View } from "react-native";

import { useDisplaySettings, useSearchResults } from "@/scenarios/search/dashboard-context";
import { CATEGORIES, type Filters, searchStyles as styles } from "@/scenarios/search/search-styles";

export function SearchBar({
    query,
    onQueryChange,
}: {
    query: string;
    onQueryChange: (query: string) => void;
}) {
    return (
        <TextInput
            testID="search-input"
            value={query}
            onChangeText={onQueryChange}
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
    );
}

export function CategoryBar({
    filters,
    onFiltersChange,
}: {
    filters: Filters;
    onFiltersChange: (filters: Filters) => void;
}) {
    return (
        <View style={styles.tabs}>
            {CATEGORIES.map((category) => {
                const active = filters.categories.includes(category);
                return (
                    <Pressable
                        key={category}
                        testID={`category-${category}`}
                        onPress={() =>
                            onFiltersChange({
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

export function DensityToggle() {
    const { density, setDensity } = useDisplaySettings();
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

export function CategoriesPanel() {
    const { results } = useSearchResults();
    const counts = CATEGORIES.map((category) => ({
        category,
        count: results.filter((item) => item.category === category).length,
    }));
    return (
        <View testID="search-categories">
            {counts.map((entry) => (
                <Text key={entry.category}>
                    {entry.category}: {entry.count}
                </Text>
            ))}
        </View>
    );
}
