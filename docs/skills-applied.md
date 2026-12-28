# Design and engineering guidance applied

- **Mobile design** (`mobile-design`): phone navigation is task-first; touch targets meet 48dp; native UI uses React Native primitives rather than DOM components; auth material belongs in SecureStore and queued structured drafts in SQLite; loading, empty, error, offline, and sync states are explicit.
- **Responsive accessibility** (`responsive-accessibility`): use flexible widths, content reflow, relative type, and scrollable dialogs. Validate 320px, portrait/landscape, and 200% browser zoom; preserve every action at compact widths.
- The skills request representative emulator/device and zoom checks. No Android/iOS device or running browser was available during this initial scaffold, so those checks remain outstanding.
