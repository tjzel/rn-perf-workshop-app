import { Sentry } from "@/lib/sentry";

import { Stack } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";

function RootLayout() {
    return (
        <GestureHandlerRootView style={{ flex: 1 }}>
            <Stack
                screenOptions={{
                    headerBackTitle: "Back",
                    headerStyle: { backgroundColor: "#FFFFFF" },
                    headerTintColor: "#1C2024",
                    headerTitleStyle: { fontWeight: "700" },
                }}
            >
                <Stack.Screen name="index" options={{ title: "Workshop scenarios" }} />
                <Stack.Screen name="checkout" options={{ title: "Order Sync & Checkout" }} />
                <Stack.Screen
                    name="diagnostics"
                    options={{ presentation: "modal", title: "Diagnostics & fixtures" }}
                />
            </Stack>
        </GestureHandlerRootView>
    );
}

export default Sentry.wrap(RootLayout);
