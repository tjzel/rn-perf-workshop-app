import { createContext, useContext } from "react";

import type { Product } from "@/lib/api";
import type { Density, Filters } from "@/scenarios/search/search-styles";

export type DashboardState = {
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

export const DashboardContext = createContext<DashboardState | null>(null);

export function useDashboard() {
    const value = useContext(DashboardContext);
    if (!value) {
        throw new Error("DashboardContext is missing");
    }
    return value;
}
