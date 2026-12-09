# Module 4 — Exercise 2 Reference Changes (D4 + D3)

Exact before/after code for Steps 1 and 2 of [module-4-exercise-2.md](./module-4-exercise-2.md) in
`src/scenarios/search/search-dashboard-screen.tsx`.

Why `/search` drops frames and re-renders unnecessarily:

- **D4 (`SummaryStrip`):** Mutating `stats.topRated` during render forces React Compiler to bail out
  of memoizing `SummaryStrip`; mirroring derived averages into `useState` inside `useEffect` causes
  an extra trailing commit on every update; listing `density` in the effect's dependencies sends
  duplicate `[analytics] search_summary` events when toggling density.
- **D3 (`SearchScreen`):** A 1-second `setInterval` in `SearchScreen` plus a single monolithic
  `DashboardContext` forces all 300 `ResultRow` components to re-render on every timer tick,
  keystroke, filter toggle, or selection change; conditional tab rendering (`tab === "results" &&`)
  unmounts and remounts all 300 rows every time you leave and return to **results**.

---

## 1. Fix D4 — `SummaryStrip` (`src/scenarios/search/search-dashboard-screen.tsx`)

Removes the render-time prop mutation and derived-state `useEffect`, passes `{ results, density }`
directly, and wraps `trackSearchSummary` in `useEffectEvent` so `density` no longer triggers
duplicate analytics.

### Before (`src/scenarios/search/search-dashboard-screen.tsx`)

```tsx
                <SummaryStrip
                    stats={{ items: results, total: items.length }}
                    filters={filters}
                    density={density}
                    onSummaryChange={(summary) => setSummaryCount(summary.count)}
                />
                <Text style={styles.muted} testID="search-summary-count">
                    {summaryCount} matching products
                </Text>
```

```tsx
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
```

### After (`src/scenarios/search/search-dashboard-screen.tsx`)

```tsx
                <SummaryStrip results={results} density={density} />
                <Text style={styles.muted} testID="search-summary-count">
                    {results.length} matching products
                </Text>
```

```tsx
function SummaryStrip({ results, density }: { results: Product[]; density: Density }) {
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
        </View>
    );
}
```

**Apply D4 with a patch**
([01-fix-d4-summary-strip.diff](./diffs/module-4-exercise-2/01-fix-d4-summary-strip.diff)):

```bash
git apply exercises/diffs/module-4-exercise-2/01-fix-d4-summary-strip.diff
```

---

## 2. Fix D3 — Timer, Split Context, Transitions, and `<Activity>` (`src/scenarios/search/search-dashboard-screen.tsx`)

Moves the 1-second timer into `LiveUpdates`, splits `DashboardContext` into `SearchResultsContext`
and `DisplaySettingsContext`, defers search/filter updates with `useDeferredValue` and
`useTransition`, passes `selected`/`density`/`onSelect` as props to `ResultRow`, and wraps both tabs
in `<Activity>`.

### Before (`src/scenarios/search/search-dashboard-screen.tsx`)

```tsx
const DashboardContext = createContext<DashboardState | null>(null);
```

```tsx
const [liveCount, setLiveCount] = useState(0);

useEffect(() => {
    const interval = setInterval(() => setLiveCount((value) => value + 1), 1000);
    return () => clearInterval(interval);
}, []);

const results = filterAndSort(items, query, filters);
// ...
{
    tab === "results" && <ResultsList />;
}
{
    tab === "facets" && <FacetPanel />;
}
```

```tsx
function ResultRow({ item }: { item: Product }) {
    const { selection, setSelection, density } = useDashboard();
    const selected = selection === item.id;
    return (
        <Pressable
            testID={`search-result-${item.id}`}
            onPress={() => setSelection(selected ? null : item.id)}
```

### After (`src/scenarios/search/search-dashboard-screen.tsx`)

```tsx
type SearchResults = { items: Product[]; results: Product[] };
type DisplaySettings = { density: Density; setDensity: (density: Density) => void };

const SearchResultsContext = createContext<SearchResults | null>(null);
const DisplaySettingsContext = createContext<DisplaySettings | null>(null);
```

```tsx
const [isFilterPending, startFilterTransition] = useTransition();
const deferredQuery = useDeferredValue(query);
// ...
const results = filterAndSort(items, deferredQuery, filters);
const searchResults = { items, results };
const displaySettings = { density, setDensity };
const isUpdating = isFilterPending || query !== deferredQuery;
// ...
<SearchResultsContext.Provider value={searchResults}>
    <DisplaySettingsContext.Provider value={displaySettings}>
        <ScrollView contentContainerStyle={styles.container} testID="screen-search">
            <ThreadIndicators />
            <SearchBar query={query} onQueryChange={setQuery} />
            <FacetBar
                filters={filters}
                onFiltersChange={(next) => startFilterTransition(() => setFilters(next))}
            />
            <DensityToggle />
            <SummaryStrip results={results} density={density} />
            <Text style={styles.muted} testID="search-summary-count">
                {results.length} matching products
            </Text>
            <Text style={styles.muted} testID="search-pending">
                {isUpdating ? "Updating…" : " "}
            </Text>
            {/* ...tabs... */}
            <Activity mode={tab === "results" ? "visible" : "hidden"}>
                <ResultsList selection={selection} onSelect={setSelection} />
            </Activity>
            <Activity mode={tab === "facets" ? "visible" : "hidden"}>
                <FacetPanel />
            </Activity>
        </ScrollView>
    </DisplaySettingsContext.Provider>
</SearchResultsContext.Provider>;
```

```tsx
function LiveUpdates() {
    const [liveCount, setLiveCount] = useState(0);

    useEffect(() => {
        const interval = setInterval(() => setLiveCount((value) => value + 1), 1000);
        return () => clearInterval(interval);
    }, []);

    return <Text style={{ fontSize: 11, color: "#60646C" }}>Live updates: {liveCount}</Text>;
}
```

```tsx
function ResultRow({
    item,
    selected,
    density,
    onSelect,
}: {
    item: Product;
    selected: boolean;
    density: Density;
    onSelect: (id: number | null) => void;
}) {
    return (
        <Pressable
            testID={`search-result-${item.id}`}
            onPress={() => onSelect(selected ? null : item.id)}
```

**Apply D3 on top of D4 with a patch**
([02-fix-d3-context-transitions-activity.diff](./diffs/module-4-exercise-2/02-fix-d3-context-transitions-activity.diff)):

```bash
git apply exercises/diffs/module-4-exercise-2/02-fix-d3-context-transitions-activity.diff
```

---

## Apply Both Patches in Sequence

Because both patches modify `src/scenarios/search/search-dashboard-screen.tsx`, apply them in order:

```bash
git apply exercises/diffs/module-4-exercise-2/01-fix-d4-summary-strip.diff
git apply exercises/diffs/module-4-exercise-2/02-fix-d3-context-transitions-activity.diff
```

Or switch directly to the checkpoint branches:

```bash
# D4 fixed only
git switch step/module-4-d4-compiler-bailout-effect

# D4 + D3 fixed
git switch solution/module-4
```
