import { Image } from "expo-image";
import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    Animated,
    Dimensions,
    PanResponder,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from "react-native";
import Svg, { Circle, Line, Polyline, Rect, Text as SvgText } from "react-native-svg";

import { fetchProductDetail, type MetricPoint, type ProductDetail } from "@/lib/api";
import { isDefectEnabled } from "@/lib/scenario-module";
import { HeaderBadge } from "@/scenarios/catalog/header-badge";
import {
    markDetailLeft,
    persistIfStale,
    recordDetailPayload,
} from "@/scenarios/catalog/product-cache";

type Series = "views" | "orders" | "conversion";

const CHART_WIDTH = Dimensions.get("window").width - 32;
const CHART_HEIGHT = 220;
const SHEET_MIN = 120;
const SHEET_MAX = 420;
const CHART_POINTS = 1500;
const SLIDER_THUMB = 24;
const priceFormatter = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });

export default function ProductDetailScreen() {
    const { id, module } = useLocalSearchParams<{ id: string; module?: string }>();
    const decoysEnabled = isDefectEnabled("d10", module);
    const [detail, setDetail] = useState<ProductDetail | null>(null);
    const [sheetHeight, setSheetHeight] = useState(SHEET_MIN);
    const [series, setSeries] = useState<Series[]>(["views", "orders"]);
    const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
    const dragStart = useRef(SHEET_MIN);
    const currentHeight = useRef(SHEET_MIN);
    currentHeight.current = sheetHeight;

    useEffect(() => {
        let active = true;
        if (decoysEnabled) {
            persistIfStale();
        }
        fetchProductDetail(Number(id)).then((payload) => {
            if (active) {
                recordDetailPayload(payload);
                setDetail(payload);
            }
        });
        return () => {
            active = false;
            markDetailLeft();
        };
    }, [id, decoysEnabled]);

    const panResponder = useRef(
        PanResponder.create({
            onStartShouldSetPanResponder: () => true,
            onMoveShouldSetPanResponder: () => true,
            onPanResponderGrant: () => {
                dragStart.current = currentHeight.current;
            },
            onPanResponderMove: (_event, gesture) => {
                setSheetHeight(
                    Math.min(SHEET_MAX, Math.max(SHEET_MIN, dragStart.current - gesture.dy)),
                );
            },
        }),
    ).current;

    const headerOptions = decoysEnabled ? (
        <Stack.Screen options={{ headerRight: () => <HeaderBadge /> }} />
    ) : null;

    if (!detail) {
        return (
            <>
                {headerOptions}
                <ActivityIndicator style={styles.loading} testID="product-loading" />
            </>
        );
    }

    const visibleMetrics = detail.metrics.slice(-CHART_POINTS);
    const formatted = visibleMetrics.map((point) => formatPoint(point));
    const highlightIndex = selectedIndex ?? visibleMetrics.length - 1;
    const headerScale = new Animated.Value(1 - (sheetHeight - SHEET_MIN) / (SHEET_MAX * 3));

    return (
        <>
            {headerOptions}
            <View style={styles.screen} testID="screen-product">
                <ScrollView contentContainerStyle={styles.content}>
                    <Animated.View style={{ transform: [{ scale: headerScale }] }}>
                        <Image
                            source={{ uri: detail.product.imageUrl }}
                            allowDownscaling={false}
                            style={styles.hero}
                            contentFit="cover"
                        />
                        <Text style={styles.title} testID="product-title">
                            {detail.product.name}
                        </Text>
                        <Text style={styles.meta}>
                            {detail.product.brand} · {formatted[highlightIndex]?.label}
                        </Text>
                    </Animated.View>
                    <View style={styles.toggles}>
                        {(["views", "orders", "conversion"] as const).map((key) => (
                            <Pressable
                                key={key}
                                testID={`series-${key}`}
                                onPress={() =>
                                    setSeries(
                                        series.includes(key)
                                            ? series.filter((item) => item !== key)
                                            : [...series, key],
                                    )
                                }
                                style={({ pressed }) => [
                                    styles.toggle,
                                    series.includes(key) && styles.toggleActive,
                                    pressed && styles.pressed,
                                ]}
                            >
                                <Text
                                    style={
                                        series.includes(key) ? styles.toggleTextActive : undefined
                                    }
                                >
                                    {key}
                                </Text>
                            </Pressable>
                        ))}
                    </View>
                    <MetricsChart
                        metrics={visibleMetrics}
                        series={series}
                        highlightIndex={highlightIndex}
                    />
                    <TimeSlider
                        count={visibleMetrics.length}
                        value={highlightIndex}
                        onChange={setSelectedIndex}
                    />
                    <Text style={styles.sectionTitle}>Overview</Text>
                    <View style={styles.facts} testID="product-overview">
                        <Fact label="Price" value={priceFormatter.format(detail.product.price)} />
                        <Fact
                            label="Rating"
                            value={`★ ${detail.product.rating} (${detail.product.reviews} reviews)`}
                        />
                        <Fact label="In stock" value={String(detail.product.stock)} />
                        <Fact label="Category" value={detail.product.category} />
                        <Fact label="SKU" value={detail.product.sku} />
                        <Fact
                            label="Badges"
                            value={
                                detail.product.badges.length > 0
                                    ? detail.product.badges.join(", ")
                                    : "—"
                            }
                        />
                    </View>
                    <Text style={styles.sectionTitle}>Specifications</Text>
                    <View style={styles.facts} testID="product-specifications">
                        <Fact
                            label="Dimensions"
                            value={`${detail.product.dimensions.width} × ${detail.product.dimensions.height} × ${detail.product.dimensions.depth} cm`}
                        />
                        <Fact label="Weight" value={`${detail.product.dimensions.weightKg} kg`} />
                        {Object.entries(detail.product.attributes).map(([key, value]) => (
                            <Fact
                                key={key}
                                label={key.replace("attr_", "Attribute ")}
                                value={value}
                            />
                        ))}
                    </View>
                    <Text style={styles.sectionTitle}>Description</Text>
                    <Text style={styles.description}>{detail.product.description}</Text>
                    <Text style={styles.sectionTitle}>Related items</Text>
                    <ScrollView
                        horizontal
                        contentContainerStyle={styles.related}
                        testID="product-related"
                    >
                        {detail.related.map((product) => (
                            <View key={product.id} style={styles.relatedCard}>
                                <Image
                                    source={{ uri: product.imageUrl }}
                                    allowDownscaling={false}
                                    style={styles.relatedImage}
                                />
                                <Text numberOfLines={1}>{product.name}</Text>
                            </View>
                        ))}
                    </ScrollView>
                </ScrollView>
                <View
                    {...panResponder.panHandlers}
                    style={[styles.sheet, { height: sheetHeight }]}
                    testID="detail-sheet"
                >
                    <View style={styles.handleArea} testID="detail-sheet-handle">
                        <View style={styles.handle} />
                    </View>
                    <Text style={styles.sectionTitle}>Selected point</Text>
                    <Text testID="detail-sheet-value">
                        {formatted[highlightIndex]?.label}: {formatted[highlightIndex]?.summary}
                    </Text>
                </View>
            </View>
        </>
    );
}

function Fact(props: { label: string; value: string }) {
    return (
        <View style={styles.fact}>
            <Text style={styles.factLabel}>{props.label}</Text>
            <Text style={styles.factValue}>{props.value}</Text>
        </View>
    );
}

function TimeSlider(props: { count: number; value: number; onChange: (index: number) => void }) {
    const { count, onChange } = props;
    const [panResponder] = useState(() => {
        const select = (x: number) => {
            const ratio = Math.min(1, Math.max(0, x / CHART_WIDTH));
            onChange(Math.round(ratio * (count - 1)));
        };
        return PanResponder.create({
            onStartShouldSetPanResponder: () => true,
            onMoveShouldSetPanResponder: () => true,
            onPanResponderTerminationRequest: () => false,
            onPanResponderGrant: (event) => select(event.nativeEvent.locationX),
            onPanResponderMove: (event) => select(event.nativeEvent.locationX),
        });
    });

    const left = (props.value / Math.max(1, props.count - 1)) * CHART_WIDTH;

    return (
        <View {...panResponder.panHandlers} style={styles.slider} testID="metrics-slider">
            <View pointerEvents="none" style={styles.sliderTrack} />
            <View
                pointerEvents="none"
                style={[styles.sliderThumb, { left: left - SLIDER_THUMB / 2 }]}
                testID="metrics-slider-thumb"
            />
        </View>
    );
}

function MetricsChart(props: { metrics: MetricPoint[]; series: Series[]; highlightIndex: number }) {
    const { metrics } = props;
    const step = CHART_WIDTH / Math.max(1, metrics.length - 1);
    const maxima = {
        views: Math.max(...metrics.map((point) => point.views)),
        orders: Math.max(...metrics.map((point) => point.orders)),
        conversion: Math.max(...metrics.map((point) => point.conversion)),
    };
    const colors = { views: "#0D74CE", orders: "#218358", conversion: "#CE2C31" };
    const y = (value: number, max: number) => CHART_HEIGHT - (value / max) * (CHART_HEIGHT - 20);

    return (
        <Svg width={CHART_WIDTH} height={CHART_HEIGHT} testID="metrics-chart">
            <Rect x={0} y={0} width={CHART_WIDTH} height={CHART_HEIGHT} fill="#FAFAFB" />
            {Array.from({ length: 40 }, (_, index) => (
                <Line
                    key={`grid-${index}`}
                    x1={(index * CHART_WIDTH) / 40}
                    x2={(index * CHART_WIDTH) / 40}
                    y1={0}
                    y2={CHART_HEIGHT}
                    stroke="#E0E1E6"
                    strokeWidth={0.5}
                />
            ))}
            {props.series.map((key) => (
                <Polyline
                    key={`line-${key}`}
                    points={metrics
                        .map((point, index) => `${index * step},${y(point[key], maxima[key])}`)
                        .join(" ")}
                    fill="none"
                    stroke={colors[key]}
                    strokeWidth={1}
                />
            ))}
            {props.series.map((key) =>
                metrics.map((point, index) => (
                    <Circle
                        key={`dot-${key}-${index}`}
                        cx={index * step}
                        cy={y(point[key], maxima[key])}
                        r={index === props.highlightIndex ? 5 : 1.2}
                        fill={colors[key]}
                    />
                )),
            )}
            <SvgText x={8} y={14} fontSize={11} fill="#60646C">
                {metrics.length} points
            </SvgText>
        </Svg>
    );
}

const dateFormatter = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });
const percentFormatter = new Intl.NumberFormat("en-GB", {
    style: "percent",
    maximumFractionDigits: 2,
});

function formatPoint(point: MetricPoint) {
    return {
        label: dateFormatter.format(new Date(point.t)),
        summary: `${point.views} views · ${point.orders} orders · ${percentFormatter.format(point.conversion)}`,
    };
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: "white" },
    loading: { flex: 1 },
    content: { padding: 16, gap: 12, paddingBottom: SHEET_MAX + 40 },
    hero: { width: "100%", height: 220, borderRadius: 4 },
    title: {
        fontSize: 24,
        fontWeight: "700",
        marginTop: 12,
        color: "#1C2024",
        letterSpacing: -0.3,
    },
    meta: { color: "#60646C" },
    toggles: { flexDirection: "row", gap: 8 },
    toggle: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
        backgroundColor: "#F0F0F3",
    },
    toggleActive: { backgroundColor: "#1C2024" },
    toggleTextActive: { color: "white", fontWeight: "600" },
    slider: { width: CHART_WIDTH, height: 36, justifyContent: "center" },
    sliderTrack: { height: 4, borderRadius: 2, backgroundColor: "#E0E1E6" },
    sliderThumb: {
        position: "absolute",
        top: 6,
        width: SLIDER_THUMB,
        height: SLIDER_THUMB,
        borderRadius: SLIDER_THUMB / 2,
        backgroundColor: "#1C2024",
    },
    facts: { borderRadius: 8, backgroundColor: "#F9F9FB", paddingHorizontal: 12 },
    fact: {
        flexDirection: "row",
        justifyContent: "space-between",
        paddingVertical: 8,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderColor: "#E0E1E6",
    },
    factLabel: { color: "#60646C" },
    factValue: { fontWeight: "500", flexShrink: 1, textAlign: "right", marginLeft: 12 },
    sectionTitle: { fontWeight: "700", fontSize: 17, color: "#1C2024" },
    related: { gap: 12 },
    relatedCard: { width: 140, gap: 4 },
    relatedImage: { width: 140, height: 100, borderRadius: 4 },
    description: { color: "#60646C" },
    sheet: {
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: "white",
        borderTopLeftRadius: 16,
        borderTopRightRadius: 16,
        padding: 16,
        gap: 8,
        shadowColor: "#000",
        shadowOpacity: 0.15,
        shadowRadius: 12,
        elevation: 12,
    },
    handleArea: { alignItems: "center", paddingVertical: 8 },
    handle: { width: 48, height: 5, borderRadius: 3, backgroundColor: "#C1C4CB" },
    pressed: { opacity: 0.65, transform: [{ scale: 0.97 }] },
});
