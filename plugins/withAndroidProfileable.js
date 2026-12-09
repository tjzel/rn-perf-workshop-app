const { withAndroidManifest } = require("expo/config-plugins");

module.exports = function withAndroidProfileable(config) {
    return withAndroidManifest(config, (modConfig) => {
        const application = modConfig.modResults.manifest.application?.[0];
        if (application) {
            application.profileable = [{ $: { "android:shell": "true" } }];
        }
        return modConfig;
    });
};
