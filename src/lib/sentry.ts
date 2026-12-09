import * as Sentry from "@sentry/react-native";

import { SENTRY_ENVIRONMENT } from "@/lib/runtime-config";

const environment = SENTRY_ENVIRONMENT;
const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
const buildLabel = process.env.EXPO_PUBLIC_BUILD_LABEL ?? "symbolicated";
const spotlightUrl = process.env.EXPO_PUBLIC_SPOTLIGHT_URL;
const isUiProfiling = environment === "staging-ui-profiling";
const isFullFidelity = environment === "staging-full" || isUiProfiling;

Sentry.init({
    dsn,
    environment,
    initialScope: { tags: { build_label: buildLabel } },
    tracesSampleRate: isFullFidelity ? 1.0 : 0.1,
    profilesSampleRate: dsn && !isUiProfiling ? (isFullFidelity ? 1.0 : 0.1) : undefined,
    replaysSessionSampleRate: isFullFidelity ? 1.0 : 0,
    replaysOnErrorSampleRate: isFullFidelity ? 1.0 : 0,
    attachScreenshot: isFullFidelity,
    attachViewHierarchy: isFullFidelity,
    enableJsHangTracking: isFullFidelity,
    jsHangTimeoutInterval: 0.5,
    attachJsHangFlamegraph: isFullFidelity,
    enableAppHangTracking: true,
    appHangTimeoutInterval: 2,
    enableWatchdogTerminationTracking: true,
    enableNetworkBreadcrumbs: true,
    enableUserInteractionBreadcrumbs: true,
    spotlight: __DEV__ ? (spotlightUrl ?? true) : false,
    _experiments:
        dsn && isUiProfiling
            ? {
                  profilingOptions: {
                      profileSessionSampleRate: 1.0,
                      lifecycle: "trace",
                      startOnAppStart: true,
                  },
              }
            : undefined,
    integrations: [
        Sentry.expoRouterIntegration(),
        ...(dsn && isFullFidelity ? [Sentry.mobileReplayIntegration()] : []),
    ],
});

export { Sentry };
