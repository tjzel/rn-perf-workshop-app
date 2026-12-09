import { requireOptionalNativeModule } from "expo";

export type LaunchConfig = {
    WorkshopApiUrl?: string;
    WorkshopSentryEnvironment?: string;
};

type LaunchConfigModule = {
    getLaunchConfig(): LaunchConfig;
};

const nativeModule = requireOptionalNativeModule<LaunchConfigModule>("LaunchConfig");

export function getLaunchConfig(): LaunchConfig {
    return nativeModule?.getLaunchConfig() ?? {};
}
