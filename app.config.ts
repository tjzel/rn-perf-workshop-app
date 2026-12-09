import type { ConfigContext, ExpoConfig } from "expo/config";

const enableSentryUpload =
    process.env.SENTRY_AUTO_UPLOAD === "1" && process.env.WORKSHOP_UNSYMBOLICATED !== "1";

export default ({ config }: ConfigContext): ExpoConfig => ({
    ...config,
    name: "Workshop Ops",
    slug: "workshop-ops",
    version: "1.0.0",
    orientation: "portrait",
    icon: "./assets/images/icon.png",
    scheme: "workshopops",
    userInterfaceStyle: "light",
    ios: {
        bundleIdentifier: "com.swmansion.workshopops",
        icon: "./assets/expo.icon",
        infoPlist: {
            NSAppTransportSecurity: { NSAllowsArbitraryLoads: true, NSAllowsLocalNetworking: true },
        },
    },
    android: {
        package: "com.swmansion.workshopops",
        versionCode: Number(process.env.WORKSHOP_VERSION_CODE ?? 1),
        adaptiveIcon: {
            backgroundColor: "#E6F4FE",
            foregroundImage: "./assets/images/android-icon-foreground.png",
            backgroundImage: "./assets/images/android-icon-background.png",
            monochromeImage: "./assets/images/android-icon-monochrome.png",
        },
        predictiveBackGestureEnabled: false,
    },
    plugins: [
        "expo-router",
        [
            "expo-splash-screen",
            {
                backgroundColor: "#208AEF",
                image: "./assets/images/splash-icon.png",
                imageWidth: 76,
            },
        ],
        ["expo-build-properties", { android: { usesCleartextTraffic: true } }],
        [
            "@sentry/react-native/expo",
            {
                organization: process.env.SENTRY_ORG,
                project: process.env.SENTRY_PROJECT,
                url: process.env.SENTRY_URL ?? "https://sentry.io/",
                disableAutoUpload: !enableSentryUpload,
                experimental_android: {
                    enableAndroidGradlePlugin: true,
                    includeProguardMapping: enableSentryUpload,
                    autoUploadProguardMapping: enableSentryUpload,
                    uploadNativeSymbols: enableSentryUpload,
                    autoUploadNativeSymbols: enableSentryUpload,
                    includeNativeSources: enableSentryUpload,
                    includeSourceContext: false,
                },
            },
        ],
        "./plugins/withAndroidProfileable",
    ],
    experiments: {
        typedRoutes: true,
        reactCompiler: true,
    },
});
