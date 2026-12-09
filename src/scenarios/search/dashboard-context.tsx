import { createContext, useContext } from "react";

import type { Product } from "@/lib/api";
import type { Density } from "@/scenarios/search/search-styles";

export type SearchResults = { items: Product[]; results: Product[]; query: string };
export type DisplaySettings = { density: Density; setDensity: (density: Density) => void };

export const SearchResultsContext = createContext<SearchResults | null>(null);
export const DisplaySettingsContext = createContext<DisplaySettings | null>(null);

export function useSearchResults() {
    const value = useContext(SearchResultsContext);
    if (!value) {
        throw new Error("SearchResultsContext is missing");
    }
    return value;
}

export function useDisplaySettings() {
    const value = useContext(DisplaySettingsContext);
    if (!value) {
        throw new Error("DisplaySettingsContext is missing");
    }
    return value;
}
