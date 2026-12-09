import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withTiming,
} from "react-native-reanimated";

export function UiThreadIndicator() {
    const progress = useSharedValue(0);

    useEffect(() => {
        progress.value = withRepeat(withTiming(1, { duration: 1200, easing: Easing.linear }), -1);
    }, [progress]);

    const spinnerStyle = useAnimatedStyle(() => ({
        transform: [{ rotate: `${progress.value * 360}deg` }],
    }));

    return (
        <View style={styles.container} testID="ui-thread-indicator">
            <Animated.View style={[styles.spinner, spinnerStyle]} />
            <Text style={styles.label}>UI thread</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flexDirection: "row", alignItems: "center", gap: 8 },
    spinner: {
        width: 22,
        height: 22,
        borderRadius: 11,
        borderWidth: 3,
        borderColor: "#0D74CE",
        borderTopColor: "transparent",
    },
    label: { fontSize: 12, color: "#60646C", fontVariant: ["tabular-nums"] },
    jsSpinner: {
        width: 22,
        height: 22,
        borderRadius: 11,
        borderWidth: 3,
        borderColor: "#CE2C31",
        borderTopColor: "transparent",
    },
    row: { flexDirection: "row", gap: 20, alignItems: "center" },
});

export function JsThreadIndicator() {
    const [tick, setTick] = useState(0);

    useEffect(() => {
        const interval = setInterval(() => setTick((value) => value + 1), 100);
        return () => clearInterval(interval);
    }, []);

    return (
        <View style={styles.container} testID="js-thread-indicator">
            <View
                style={[styles.jsSpinner, { transform: [{ rotate: `${(tick % 12) * 30}deg` }] }]}
            />
            <Text style={styles.label}>JS thread</Text>
        </View>
    );
}

export function ThreadIndicators() {
    return (
        <View style={styles.row}>
            <UiThreadIndicator />
            <JsThreadIndicator />
        </View>
    );
}
