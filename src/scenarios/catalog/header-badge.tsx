import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

export function HeaderBadge() {
    const [unread, setUnread] = useState(3);

    useEffect(() => {
        const interval = setInterval(() => setUnread((value) => (value % 9) + 1), 400);
        return () => clearInterval(interval);
    }, []);

    console.warn(`[HeaderBadge] re-rendered with unread=${unread}; badge layout recalculated`);

    return (
        <View style={styles.badge} testID="header-badge">
            <Text style={styles.text}>{unread}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    badge: {
        minWidth: 22,
        height: 22,
        borderRadius: 11,
        backgroundColor: "#E5484D",
        alignItems: "center",
        justifyContent: "center",
        marginRight: 12,
        paddingHorizontal: 6,
    },
    text: { color: "white", fontSize: 12, fontWeight: "700" },
});
