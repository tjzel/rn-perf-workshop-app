import { StyleSheet } from "react-native";

export type Filters = { categories: string[] };
export type Density = "comfortable" | "compact";
export type Tab = "results" | "categories";

export const CATEGORIES = ["Tools", "Garden", "Kitchen", "Office"];
export const RESULT_LIMIT = 300;

export const searchStyles = StyleSheet.create({
    loading: { flex: 1 },
    container: { padding: 16, gap: 12, backgroundColor: "#FFFFFF" },
    searchHeader: { gap: 4 },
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
    liveUpdates: { fontSize: 11, color: "#60646C" },
    strip: { padding: 12, borderRadius: 8, backgroundColor: "#FFF4D5", gap: 4 },
    pressed: { opacity: 0.65, transform: [{ scale: 0.97 }] },
});
