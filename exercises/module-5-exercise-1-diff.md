# Module 5 — Exercise 1 Reference Changes (D2)

Exact before/after code for Steps 2 and 3 (Option A) of
[module-5-exercise-1.md](./module-5-exercise-1.md) in
`src/scenarios/catalog/catalog-feed-screen.tsx`.

Why `/catalog` burns memory and drops frames while scrolling:

1. **Full-size bitmap decoding:** `allowDownscaling={false}` decodes every 1200×900 PNG (~4.3 MB
   bitmap) into memory for a `96×96` thumbnail. On iOS, removing `allowDownscaling={false}` alone
   can raise memory until `enforceEarlyResizing` is also enabled.
2. **Broken Fabric View Flattening:** Extra `testID`s (`catalog-row-outer-*`, `catalog-row-inner-*`,
   `catalog-row-media-*`, `catalog-row-body-*`) and redundant `backgroundColor` / `opacity: 1`
   styles on layout-only `<View>` wrappers force Fabric to allocate unnecessary native views per
   row.
3. **Per-row `Intl.NumberFormat` construction and untuned `FlatList`:** Constructing a new currency
   formatter inside every `CatalogRow` render adds JS work per cell, and
   `removeClippedSubviews={false}` without `getItemLayout` or batch tuning mounts too much
   off-screen content during fast flings.

---

## 1. Fix Image Downsampling, View Flattening, and Formatter Caching (`src/scenarios/catalog/catalog-feed-screen.tsx`)

Caches `Intl.NumberFormat` per `locale:currency`, switches `<Image>` from `allowDownscaling={false}`
to `enforceEarlyResizing`, and removes redundant layout wrappers, `testID`s, and `backgroundColor` /
`opacity: 1` styles inside `CatalogRow`.

### Before (`src/scenarios/catalog/catalog-feed-screen.tsx`)

```tsx
function CatalogRow(props: {
    item: Product;
    currency: string;
    locale: string;
    onPress: () => void;
}) {
    const { item } = props;
    const formatter = new Intl.NumberFormat(props.locale, {
        style: "currency",
        currency: props.currency,
    });

    return (
        <Pressable onPress={props.onPress} testID={`catalog-row-${item.id}`}>
            <View testID={`catalog-row-outer-${item.id}`} style={styles.rowOuter}>
                <View testID={`catalog-row-inner-${item.id}`} style={styles.rowInner}>
                    <View testID={`catalog-row-media-${item.id}`} style={styles.mediaWrapper}>
                        <Image
                            source={{ uri: item.imageUrl }}
                            allowDownscaling={false}
                            contentFit="cover"
                            style={styles.image}
                        />
                    </View>
                    <View testID={`catalog-row-body-${item.id}`} style={styles.body}>
                        <View style={styles.titleWrapper}>
                            <Text style={styles.name}>{item.name}</Text>
                        </View>
                        <View style={styles.metaWrapper}>
                            <Text style={styles.meta}>
                                {item.brand} · {item.category} · ★ {item.rating} ({item.reviews})
                            </Text>
                        </View>
                        {/* ...badges & priceWrapper... */}
                    </View>
                </View>
            </View>
        </Pressable>
    );
}
```

### After (`src/scenarios/catalog/catalog-feed-screen.tsx`)

```tsx
const currencyFormatters = new Map<string, Intl.NumberFormat>();

function getCurrencyFormatter(locale: string, currency: string) {
    const key = `${locale}:${currency}`;
    let formatter = currencyFormatters.get(key);
    if (!formatter) {
        formatter = new Intl.NumberFormat(locale, { style: "currency", currency });
        currencyFormatters.set(key, formatter);
    }
    return formatter;
}

function CatalogRow(props: {
    item: Product;
    currency: string;
    locale: string;
    onPress: () => void;
}) {
    const { item } = props;
    const formatter = getCurrencyFormatter(props.locale, props.currency);

    return (
        <Pressable onPress={props.onPress} testID={`catalog-row-${item.id}`} style={styles.row}>
            <View style={styles.mediaWrapper}>
                <Image
                    source={{ uri: item.imageUrl }}
                    enforceEarlyResizing
                    contentFit="cover"
                    style={styles.image}
                />
            </View>
            <View style={styles.body}>
                <Text style={styles.name} numberOfLines={1}>
                    {item.name}
                </Text>
                <Text style={styles.meta} numberOfLines={1}>
                    {item.brand} · {item.category} · ★ {item.rating} ({item.reviews})
                </Text>
                <View style={styles.badges}>
                    {item.badges.map((badge, index) => (
                        <View key={index} style={styles.badge}>
                            <Text style={styles.badgeText}>{badge}</Text>
                        </View>
                    ))}
                </View>
                <View style={styles.priceWrapper}>
                    <Text style={styles.price}>{formatter.format(item.price)}</Text>
                    <Text style={styles.meta}>{item.stock} in stock</Text>
                </View>
            </View>
        </Pressable>
    );
}
```

**Apply Step 2 with a patch**
([01-d2-images-and-flattening.diff](./diffs/module-5-exercise-1/01-d2-images-and-flattening.diff)):

```bash
git apply exercises/diffs/module-5-exercise-1/01-d2-images-and-flattening.diff
```

---

## 2. Option A — Tuned `FlatList` (`src/scenarios/catalog/catalog-feed-screen.tsx`)

Removes `removeClippedSubviews={false}`, fixes row height (`ROW_HEIGHT = 128`) so `getItemLayout`
skips dynamic measurement, and tunes `initialNumToRender`, `maxToRenderPerBatch`, and `windowSize`.

### Before (`src/scenarios/catalog/catalog-feed-screen.tsx`)

```tsx
                <FlatList
                    testID="catalog-list"
                    data={sorted}
                    removeClippedSubviews={false}
                    renderItem={({ item }) => (
```

### After (`src/scenarios/catalog/catalog-feed-screen.tsx`)

```tsx
const ROW_HEIGHT = 128;
```

```tsx
                <FlatList
                    testID="catalog-list"
                    data={sorted}
                    keyExtractor={(item) => String(item.id)}
                    getItemLayout={(_data, index) => ({
                        length: ROW_HEIGHT,
                        offset: ROW_HEIGHT * index,
                        index,
                    })}
                    initialNumToRender={10}
                    maxToRenderPerBatch={10}
                    windowSize={5}
                    renderItem={({ item }) => (
```

**Apply Option A on top of Step 2 with a patch**
([02-d2-tuned-flatlist.diff](./diffs/module-5-exercise-1/02-d2-tuned-flatlist.diff)):

```bash
git apply exercises/diffs/module-5-exercise-1/02-d2-tuned-flatlist.diff
```

---

## Apply Both Patches in Sequence

Because both patches modify `src/scenarios/catalog/catalog-feed-screen.tsx`, apply them in order:

```bash
git apply exercises/diffs/module-5-exercise-1/01-d2-images-and-flattening.diff
git apply exercises/diffs/module-5-exercise-1/02-d2-tuned-flatlist.diff
```
