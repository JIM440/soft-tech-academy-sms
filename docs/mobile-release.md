# Mobile release setup

`apps/mobile/eas.json` defines development, preview, and production EAS profiles. Development can use the Android emulator default from `apps/mobile/.env.example`. A production profile fails during Expo config evaluation unless the following public settings are supplied:

```dotenv
EXPO_PUBLIC_API_URL=https://<production-api-host>/api
EXPO_PUBLIC_SITE_URL=https://<production-school-site-host>
EXPO_PUBLIC_PRIVACY_URL=https://<approved-privacy-policy-url>
EXPO_PUBLIC_SUPPORT_EMAIL=<monitored-support-address>
```

The production API, school site, and privacy URLs must use public HTTPS hosts. Do not use emulator or localhost URLs. The privacy policy and support address are also surfaced in the signed-in mobile settings screen. No production URLs or approved policy/contact details are configured in this repository.

With those operator-provided values available in the EAS build environment, verify config and create native builds:

```powershell
pnpm --filter @academy/mobile exec expo config --type public
pnpm --filter @academy/mobile exec eas build --platform android --profile production
pnpm --filter @academy/mobile exec eas build --platform ios --profile production
```

The native builds need an EAS account, Android/iOS signing credentials, and store access. Before submission, install both binaries on real devices and verify SQLCipher, encrypted-draft migration, sign-in refresh, offline/reconnect behavior, accessibility, and support links. Store listing content, privacy disclosures, staged rollout, and release approval are operator-owned. Submit only after those checks:

```powershell
pnpm --filter @academy/mobile exec eas submit --platform android --profile production
pnpm --filter @academy/mobile exec eas submit --platform ios --profile production
```

The local `expo export --platform all` check validates JavaScript bundles only; it does not produce or validate installable native binaries or SQLCipher behavior.
