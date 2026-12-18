module.exports = {
  android: {
    adaptiveIcon: {
      foregroundImage: "./assets/images/adaptive-icon.png",
      backgroundColor: "#ffffff"
    },
    package: "com.draftbitbuildservices.newapp",
    versionCode: 2
  },
  assetBundlePatterns: ["**/*"],
  experiments: { typedRoutes: true, tsconfigPaths: true },
  icon: "./assets/images/icon.png",
  ios: { supportsTablet: true, bundleIdentifier: "com.draftbit.newapp", buildNumber: "2" },
  name: "new-app",
  orientation: "portrait",
  plugins: [
  "expo-font",
  "expo-asset",
  "expo-video",
  "expo-web-browser",
  "expo-image",
  [
  "expo-splash-screen",
  {
    image: "./assets/images/splash.png",
    resizeMode: "contain",
    backgroundColor: "#ffffff",
    imageWidth: 200
  }],


  "expo-status-bar",
  [
  "expo-router",
  {


  }]],





  scheme: "new-app",
  slug: "new-app",
  userInterfaceStyle: "automatic",
  version: "1.0.2",
  web: { bundler: "metro", output: "server", favicon: "./assets/images/favicon.png" },
  platforms: ["ios", "android", "web"]
};
