# Furnixcrm-app

The React Native mobile foundation for FurnixCRM, using Expo SDK 58, React Native 0.88.1, React 19.3, and strict TypeScript. Dependency versions are recorded in `bun.lock`; use Bun for this project. Use `bun run <script>` for project scripts and `bunx <tool>` for CLI tools. Do not commit npm, Yarn, or pnpm lockfiles.

## Start development

Use Bun 1.3.4 and Node.js 24 LTS (required by some Expo tooling). Local iOS builds require Xcode 26.4 or newer, per the [Expo SDK 58 requirements](https://docs.expo.dev/versions/v58.0.0/#support-for-android-and-ios-versions). Dependencies are already installed; on a fresh checkout, run `bun install --frozen-lockfile`.

```sh
cd Furnixcrm-app
cp .env.example .env.local
```

API requests go through `src/lib/apiClient.ts`, which picks the backend from `EXPO_PUBLIC_ENVIRONMENT` (`LOCAL`, `STAGING`, `DEMO`, `PRODUCTION`) like the web app. Set `EXPO_PUBLIC_API_URL` in `.env.local` to override it; `localhost` on a physical phone refers to the phone, so use your computer's LAN address for a local server (for example `http://192.168.1.10:7777/api`). Restart Expo after changing env files. Expo public variables are bundled into the app; use them only for public configuration.

Create and launch a development build:

```sh
bun run ios       # Requires Xcode and an iOS simulator or configured device
bun run android   # Requires Android Studio / SDK and an emulator or device
```

Once the development build is installed, run `bun run start` to start Metro. Rebuild the development client after adding or changing native dependencies or config plugins. SDK 58 was explicitly selected as the latest stable SDK; during Expo's SDK transition, physical-device Expo Go may support the previous SDK instead. Use the development build for this app.

`bun run web` opens the optional browser target.

### Missing iOS development build

If opening iOS from Metro reports `No development build (com.furnixcrm.app) ... is installed`, run `bun run ios` to compile and install the native app on the simulator first. Pressing `i` in Metro opens an installed app; it does not create the development build. If Metro is already running in another terminal, use `bun run ios --no-bundler` to build and install while keeping that server.

The first local build attempt generated the native iOS project and installed CocoaPods dependencies, but Xcode 26.0.1 failed compiling ExpoModulesJSI with `sending 'slot' risks causing data races`. The project includes a Bun patch for `expo-modules-jsi@58.0.22`, based on [Expo issue #52754](https://github.com/expo/expo/issues/52754), that passes the buffer address across a synchronous actor-isolated closure as an integer and reconstructs the pointer inside it. Bun reapplies `patches/expo-modules-jsi@58.0.22.patch` during installation; keep that file, `patchedDependencies` in package.json, and `bun.lock` together. Review and remove the patch when an upstream release fixes this compiler error.

This workaround addresses that specific compiler error. Xcode 26.0.1 remains below SDK 58's supported minimum. Updating Xcode to 26.4 or newer is the supported setup; after updating, open Xcode to finish component installation and confirm `xcodebuild -version` selects it.

With this patch, `bun run ios --no-bundler` successfully built the native app with Xcode 26.0.1 and installed and opened `com.furnixcrm.app` on the iPhone 16e simulator. Native compilation finished with zero errors and five warnings. This verifies the local simulator build; release builds and physical devices have not been tested.

## Included packages

| Purpose                       | Packages                                                 |
| ----------------------------- | -------------------------------------------------------- |
| Navigation                    | Expo Router, Screens, Safe Area Context                  |
| Animation and gestures        | Reanimated 4, Worklets, Gesture Handler                  |
| API requests and server cache | Axios, TanStack Query, NetInfo                           |
| Client state                  | Zustand                                                  |
| Forms and validation          | React Hook Form, Zod, Hook Form resolvers                |
| Local persistence             | Expo SecureStore, AsyncStorage                           |
| Lists and keyboard            | Shopify FlashList, Keyboard Controller                   |
| Images and icons              | Expo Image, Image Picker, Vector Icons, React Native SVG |
| Attachments                   | Document Picker, File System, Sharing                    |
| Device feedback and dates     | Expo Haptics, date-fns                                   |
| Development                   | Expo Dev Client, TypeScript, ESLint, Prettier            |

The root providers configure gesture handling, safe areas, keyboard management, and TanStack Query with native connectivity and app-focus updates. Expo's Babel preset configures Reanimated/Worklets automatically. The welcome screen uses Sora, local interior photography, a swipeable gallery, and the FurnixCRM brown/orange palette. Get Started opens the sign-in screen. NativeWind 4 and Tailwind CSS 3 provide utility styling on native and web.

Sign-in starts with an email and calls the backend's `/furnixcrm-mobile-app/auth` endpoints (only vendors with `is_furnixcrm_app_enabled` are searched). System users then enter their password; clients receive a 6-digit email code (valid 5 minutes, resend after 60 seconds). The response is stored in Redux like the web app, with the token in SecureStore and the rest of the session in AsyncStorage, and is restored on launch. The authenticated CRM workspace is future work.

## Source layout

```text
src/
  app/          # Expo Router screens and root layout
  lib/          # Shared services, including the Axios API client
  providers/    # App-wide providers and native query lifecycle
assets/         # Template icons and splash assets; replace before release
```

## Checks

```sh
bun run check       # TypeScript, ESLint, and formatting
bun run doctor      # Expo project and dependency diagnostics
bunx expo install --check
```

Install new packages with `bunx expo install <package> --bun` to choose SDK-compatible native versions. Run `bun run format` to format the project.

The initial dependency audit reports moderate advisories in Expo/ESLint transitive glob/minimatch tooling. Its proposed full fix downgrades Expo to SDK 52 and ESLint config to version 6, so it has not been applied. Recheck advisories as upstream compatible fixes become available.

## Build profiles

`eas.json` includes development, preview (Android APK), and production profiles. To use cloud builds, sign in with `bunx eas-cli@latest login`, link your own Expo project using `bunx eas-cli@latest init`, and run `bunx eas-cli@latest build --profile development --platform ios` (or `android`). Cloud builds and signing have not been run.

The initial native identifiers are `com.furnixcrm.app`. Confirm ownership of these identifiers, replace the template artwork, and configure your Expo account and backend before release.

## Styling and typography

NativeWind is configured through `babel.config.js`, `metro.config.js`, `tailwind.config.js`, and `src/global.css`. Restart Metro with `bun run start --clear` after changing Babel or Metro configuration.

The design tokens are primary `#493630`, secondary `#E25827`, and white foreground text. Use `bg-primary`, `bg-secondary`, and `text-foreground`. Sora and Wix Madefor Text font files are bundled locally via Expo Google Fonts and loaded before the splash screen hides. Use `font-sora`, `font-sora-medium`, `font-sora-semibold`, `font-sora-bold`, or the corresponding `font-madefor*` classes. `font-madefor-italic` is also available. Prefer explicit font-family classes rather than synthetic font weights. Native components can use `fonts` and `colors` from `src/constants/theme.ts`.
# Shambhala-Mobile-App
