import { getLaunchConfig } from "launch-config";
import { Platform } from "react-native";

const launchConfig = getLaunchConfig();

export const API_URL =
    launchConfig.WorkshopApiUrl ??
    process.env.EXPO_PUBLIC_API_URL ??
    (Platform.OS === "android" ? "http://10.0.2.2:4600" : "http://localhost:4600");

export const SENTRY_ENVIRONMENT =
    launchConfig.WorkshopSentryEnvironment ??
    process.env.EXPO_PUBLIC_SENTRY_ENVIRONMENT ??
    "staging-full";

export const CONFIG_SOURCES = {
    apiUrl: launchConfig.WorkshopApiUrl
        ? "launch"
        : process.env.EXPO_PUBLIC_API_URL
          ? "build"
          : "default",
    sentryEnvironment: launchConfig.WorkshopSentryEnvironment
        ? "launch"
        : process.env.EXPO_PUBLIC_SENTRY_ENVIRONMENT
          ? "build"
          : "default",
};
