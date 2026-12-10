# CLAUDE.md — Nusantara Legacy Frontend

> There is **no** root `CLAUDE.md` above this repo (an earlier version of this file pointed to
> `../CLAUDE.md`, which does not exist). This file and `nusantara-play-be/CLAUDE.md` are the project
> context. The sections from "Current direction" onwards are identical in both repos.

## Project Overview

Next.js 16 + React 19 + TypeScript + Tailwind v4 frontend for Nusantara Legacy — a digital
archive platform for Indonesian traditional games and sports (PROT). Login: Supabase (default) or, with
`NEXT_PUBLIC_AUTH_MODE=local`, the backend's self-hosted login (Phase 29; one auth facade in `lib/auth/`). A
NestJS backend (http://localhost:3000/api in development) serves all data.

## Commands

```bash
pnpm dev          # Start dev server on port 3001 (next dev -p 3001; the backend uses 3000)
pnpm build        # Production build (needs NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY, otherwise prerendering fails)
pnpm lint         # ESLint (no auto-fix)
pnpm test         # Vitest (vitest run); tests live in tests/**/*.test.{ts,tsx}, `@/` alias works like tsconfig (component tests render with react-dom/server)
pnpm jelajah:geo --download D:/dev-cache/tmp/jelajah-geo   # Rebuild public/jelajah/geo/indonesia-provinces.json (mapshaper; source pinned by SHA-256)
pnpm concept:map  # Rebuild lib/jelajah/concept/indonesia-paths.ts (concept video outline, from the file above; commit it)
node tests/e2e-local/auth-local.e2e.mjs   # Local login end-to-end run (Phase 29; NOT part of pnpm test; setup in tests/e2e-local/README.md)
node tests/e2e-local/uploads-local.e2e.mjs --mode=presigned|legacy   # Upload flow against the local MinIO (Phase 32; same README)
```

On this machine always add the D: store/cache flags to pnpm install/add (see "Local machine" below).
Build scripts of sharp and unrs-resolver are allowed in `pnpm-workspace.yaml` (see Decisions log),
so `pnpm install --frozen-lockfile` exits 0. Keep `pnpm-lock.yaml` at `lockfileVersion: '9.0'`.

## Git Workflow

This is a standalone git repo. Run all git commands directly — no need to `cd` first.

```bash
# Correct — plain git commands in this directory
git add app/(protected)/marketplace/page.tsx
git commit -m "feat(marketplace): implement browse page"
```

Never chain navigation with git using `&&` — always run them as separate commands.

## Architecture

**Route organization** (App Router):
- `app/(auth)/` — public auth pages (login, signup; local mode only since Phase 29: forgot-password, reset-password, verify-email, cek-email)
- `app/(protected)/` — authenticated pages with shared layout
- `app/prot/` — public-facing PROT browsing pages
- `app/jelajah/` — Jelajah Nusantara (login required since Phase 18): hub map `/jelajah`, province pages `/jelajah/[provinsi]` (Phase 10)
- `app/main/` — hosted games (public, Phase 17): `/main` lists them, `/main/congklak`, `/main/gasing` (Phase 20), `/main/egrang` (Phase 23), `/main/dapur-rasa` (Phase 39), `/main/galasin` (Phase 40), `/main/engklek` (Phase 41), `/main/lagu-daerah` (Phase 42)
- `app/api/` — Next.js API routes
- `app/page.tsx` — landing page; a **server component** that fetches stats and featured PROT on the server

**Data flow**: Page/component → domain hook (`hooks/use*.ts`) → API module (`lib/api/*.ts`) →
`apiClient` (`lib/api/client.ts`) → NestJS backend. `apiClient` (and the multipart uploads, through
`authorizedFetch`) attaches the access token of the build's login as `Authorization: Bearer <token>` (Supabase
mode: the Supabase JWT, as before; local mode: the in-memory local token, one refresh + one retry after a 401).

**Backend URL** (`lib/api/base-url.ts`, `getBackendApiUrl()`): in development it uses
`NEXT_PUBLIC_BACKEND_API_URL` (browser and server). In production, in the browser it returns
`${window.location.origin}/backend-api` on any domain (nusantaralegacy.org, `*.vercel.app` previews; the
retired nusantaravirtual.org is redirected to nusantaralegacy.org before any page loads, Phase 10). `next.config.ts` rewrites `/backend-api/:path*` to `<BACKEND_ORIGIN>/api/:path*`
(default `https://api.nusantaralegacy.org`; validated, an invalid value fails `pnpm build`), so browser
calls are same-origin and not subject to CORS. On the server (no `window`) it uses
`NEXT_PUBLIC_BACKEND_API_URL` directly. Since Phase 31 the proxy (`proxy.ts`, `middleware.ts` until Phase 33) also runs for `/backend-api` (matcher entry
`/backend-api/:path*`), but ONLY to set request headers, never the session check (no Supabase call) or a `/login`
redirect: it removes incoming `x-np-client-ip` / `x-np-proxy-secret` and, on Vercel with `NP_PROXY_SECRET`, adds them
(`lib/http/backend-proxy-headers.ts`; the backend trusts the IP only with the matching secret). Next forwards the
overridden request headers through the external rewrite (verified with `next start`); the browser's response carries
none of them. `/backend-api` is reserved: do not create `app/**/backend-api/`
(a test fails if you do). Every backend call, including raw multipart `fetch` uploads, must build its
URL with `getBackendApiUrl()`.

**Auth** (Phase 29: through the facade, see "Self-hosted login in the frontend (Phase 29)"): `contexts/AuthContext.tsx`
exposes `signedIn`, `isLoading`, `signIn`, `signUp`, `signOut`, `getAccessToken` and `client` (the facade);
`useCurrentUser()` gives the backend user with its role. `proxy.ts` (Next 16's name for middleware; renamed in Phase 33,
named export `proxy`, runs on the Node.js runtime; a test refuses a `middleware.ts` next to it) checks the session
(supabase mode: `updateSession`; local mode: the `np_logged_in` hint) and redirects unauthenticated users to `/login`.
The session helper behind it keeps its module name `@/lib/auth/impl/middleware`.
Since Phase 18 the redirect carries `redirectTo` (and `reason=jelajah` for Jelajah pages), and every login path honours
it; see "Brand, navbar and the Jelajah login gate (Phase 18)".

## Key Conventions

- All backend calls go through `apiClient` — never use raw `fetch` directly (except multipart file uploads where the browser must set the `Content-Type` boundary automatically). Files that currently call `fetch` directly: `app/page.tsx`, `hooks/useMarketplace.ts`, `lib/api/stats.ts` (Phase 33 removed the unused multipart helpers of `lib/api/nfts.ts` and `lib/api/prot.ts`; uploads go through `lib/uploads/`).
- **Every file upload goes through `lib/uploads/`** (Phase 32; `useUploadQueue()` + `UploadPanel`); no page or component
  builds `FormData` or calls an upload API itself (`tests/uploads/upload-queue.test.tsx` checks it).
- API modules live in `lib/api/` and return typed responses matching `types/*.ts`.
- Hooks follow the pattern: `useState` + `useEffect` with `isMounted` guard + optional `refetch` via a `refresh` counter. See `hooks/useEvents.ts` as the canonical example.
- Pages are mostly `'use client'` components that compose hooks + components. Keep pages thin.
- Use `useCurrentUser()` to get the authenticated user and check roles (`user.role`).
- Admin role is `'admin_kpoti'`. Check via `user.role === 'admin_kpoti'` or `['kurator_daerah', 'admin_kpoti'].includes(user.role)`.
- Audit log `changes` are always displayed through `redactSecrets()` (`components/audit/redact-secrets.ts`): values of secret-looking keys (password, token, secret, api key, authorization) show as `[REDACTED]` at any depth (Phase 07).
- PROT photos are rendered with `ProtPhoto` (`components/prot/ProtPhoto.tsx`, Phase 13), never with a plain `<img>`, on
  every page including the landing page (Phase 14). Image rules for all public pages: "Public page images (Phase 14)".
- The brand is `SITE_NAME` from `lib/brand.ts` (Phase 18); never write the site name as text in a page or component.
- Components are grouped by domain: `components/events/`, `components/prot/`, `components/marketplace/`, etc.

## Feature Modules

| Domain | Types | API | Hooks | Components | Pages |
|--------|-------|-----|-------|------------|-------|
| PROT | `types/prot.ts` | `lib/api/prot.ts` | `hooks/useBlockchainProof.ts` | `components/prot/` | `app/prot/` |
| Events | `types/events.ts` | `lib/api/events.ts` | `hooks/useEvents.ts` | `components/events/` | `app/(protected)/events/` |
| Calendar | `types/calendar.ts` | `lib/api/calendar.ts` | `hooks/useCalendar.ts` | `components/calendar/` | `app/(protected)/calendar/` |
| Marketplace | `types/marketplace.ts` | `lib/api/marketplace.ts` | `hooks/useMarketplace.ts` | `components/marketplace/` | `app/(protected)/marketplace/` |
| Jelajah | `lib/jelajah/data.ts` | `lib/jelajah/data.ts` (via `apiClient`) | `lib/jelajah/use-*.ts` | `components/jelajah/` | `app/jelajah/` |
| Games | `lib/games/congklak/*.ts`, `lib/games/gasing/*.ts`, `lib/games/egrang/*.ts`, `lib/games/dapur-rasa/*.ts`, `lib/games/galasin/*.ts`, `lib/games/engklek/*.ts`, `lib/games/lagu-daerah/**/*.ts` (songs: `lib/games/lagu-daerah/songs/`) | none (games record nothing) | none | `components/games/` (shared province backdrops: `components/games/shared/`) | `app/main/` |
| Characters | `lib/character/types.ts`, `lib/character/flat/` (2D, Phase 38; light entries `flat/canvas`, `flat/svg`, Phase 41) | `lib/api/character.ts` | `lib/character/use-character-choice.ts` | `components/character/`, `components/jelajah/three/CharacterPreview3D.tsx` | `app/(protected)/profile/karakter/`, `app/dev/karakter-2d/` (dev gallery) |

## Jelajah Nusantara (Phases 10 to 13)

Feature code lives only in `app/jelajah/`, `components/jelajah/`, `lib/jelajah/`, `public/jelajah/` (and `scripts/build-jelajah-geo.mjs`,
`scripts/optimize-jelajah-assets.mjs`, `scripts/check-jelajah-budget.mjs`, `scripts/build-concept-map.mjs`).

- `app/jelajah/page.tsx` (static) renders `JelajahHub` (client). `app/jelajah/[provinsi]/page.tsx`: `generateStaticParams` +
  `dynamicParams = false`, so only `ENTERABLE_PROVINCES` exist (five since Phase 22, see "More provinces (Phase 22)");
  every other slug is a 404.
  Since Phase 18 `/jelajah` and `/jelajah/*` need a login (`proxy.ts`, formerly `middleware.ts`); only the static files under
  `/jelajah/geo/`, `/jelajah/assets/` and `/jelajah/demo/` stay public. Navbar link "Jelajah" since Phase 18.
- Data (`lib/jelajah/data.ts`): provinces (`/daerah/provinces?limit=100`) and every public PROT (`/prot`, always
  `status=ARSIP_NASIONAL`, because `apiClient` sends the login token and kurator/admin would otherwise get drafts; 100 per
  page, max 50 pages), counted per province on the client. While loading or after an error, every province from
  `KNOWN_PROVINCES` (`lib/jelajah/provinces.ts`, the 35 production codes) is shown with 0 PROT, so the map still renders.
- Geometry (`lib/jelajah/geo.ts`, no three.js): GeoJSON → map units (1 unit = 1 degree, centred on 118°E 2.5°S), shapes
  matched to codes by normalized name (`matchShapesToProvinces`), point-in-polygon hit test, SVG paths.
- Views: `Map3D.tsx` (tiers full/lite; since Phase 28 the low-poly "paper" map, see "Paper map (Phase 28)": 4 to 6 draw
  calls, ~12k triangles; picking on the ground plane against the low-poly outline, not raycasting; drei `MapControls`
  without rotation; renders on demand in production) and `Map2D.tsx` (tier 2d, SVG in the same look, never imports three).
  Both take `MapViewProps` (`lib/jelajah/map-model.ts`). The province-name flags ("★ Jawa Tengah", Phase 43) are DOM buttons positioned
  from the 3D scene each frame (drei `<Html>` rendered empty in the production build).
- **three.js isolation**: only `components/jelajah/Map3D.tsx`, `components/jelajah/three/*` and `lib/jelajah/three/*` may
  import `three` or `@react-three/*`; `Map3D` is only loaded via `next/dynamic(..., { ssr: false })` from `JelajahHub`, and
  `three/VillageScene3D` only the same way from `ProvinceExperience` (`tests/jelajah/three-isolation.test.ts`). three.js loads on
  no route except `/jelajah` and `/jelajah/[provinsi]` and, since Phase 37, `/profile/karakter` (`three/CharacterPreview3D`,
  only via `next/dynamic` from `components/character/CharacterPage.tsx`), and the 2d tier never fetches the three chunk.
- Tiers (`lib/jelajah/device-tier.ts`, `use-device-tier.ts`): automatic tier cached in `localStorage['jelajah.autoTier.v1']`,
  user override in `localStorage['jelajah.tier']` (settings menu "Tampilan"); every storage access is in try/catch.
- Budgets (`lib/jelajah/budget.ts`): 30 fps, 5 MB cold download for /jelajah, 100 draw calls, 100k triangles. The stats
  overlay appears only with `?debug=1` (Phase 13, see below); in development the probe still warns in the console when
  the set of exceeded budgets changes.
- Colours (`lib/jelajah/palette.ts`, the paper-map palette since Phase 28: cream paper in the light theme, brown paper in
  the dark one); the theme comes from the `dark` class on `<html>` (`use-theme-mode.ts`, `useSyncExternalStore`), so the
  map recolours live when the navbar toggle is used.
- Everything simulated is labelled in the UI ("Demo"; simulated rewards "Simulasi · tidak disimpan") and never sent to
  the backend.

### Province scene engine (Phase 11)

`/jelajah/sumatera-selatan` is a walkable riverside village with 6 PROT stands. The engine is generic; a province is a data file.

- **Scene data** (`lib/jelajah/scenes/`): `types.ts` (`SceneDefinition`: assets, ground, river, plaza, paths, spawn, walkable
  rectangle, houses, stands in assignment order, decor with optional `collide` and `detail`, colours), one file per province
  (`sumatera-selatan.ts`) and the registry `index.ts` (`findScene(slug)`). Metres, +x east, -z north (river side); the camera
  looks north. Scene files may only use `import type` (the budget script loads them with Node type stripping). New province =
  new scene file + registry entry + slug in `ENTERABLE_PROVINCES` (checklist in "More provinces (Phase 22)").
- **Engine** (`lib/jelajah/engine/`, pure, unit-tested in `tests/jelajah/scene-engine.test.ts` and `scene-prot.test.ts`):
  `stands.ts` (`assignStands`: PROT in name order onto the stands, empty stands = "Segera hadir", more PROT than stands → the
  last stand is a notice board listing the rest; `INTERACT_DISTANCE` 2 m from the stand footprint), `collision.ts` (circle and
  turned-box colliders for houses, stands and decor, walkable rectangle, push-out resolution with sliding; no physics
  library), `input.ts` (joystick and WASD/arrow keys → input vector), `scene-prot.ts` (the province's ARSIP_NASIONAL PROT from
  `lib/jelajah/data.ts` → plain-text `SceneProt`, https photos only (Phase 13: plus loopback http while the page itself runs
on a loopback host), shortened texts), `help-hint.ts` (controls hint shown once,
  `localStorage['jelajah.sceneHelpSeen.v1']`, try/catch).
- **Views**: `ProvinceExperience.tsx` (client: data, tiers, overlays: Demo label, back to the map, help hint, loading screen with
  progress, "Lihat" button, `StandPanel` side panel / bottom sheet with Esc and focus return, screen-reader stand list),
  `three/VillageScene3D.tsx` (full/lite), `ProvinceScene2D.tsx` (2d: illustrated header + PROT card grid, same panel, no three).
- **3D build-up** (`lib/jelajah/three/`): `village-geometry.ts` merges ground, plaza, paths, river banks, the procedural raised
  houses ("terinspirasi rumah limas", never described otherwise) and the stand pavilions into ONE vertex-coloured mesh;
  `model-bake.ts` bakes the Nature Kit materials to vertex colours for one `InstancedMesh` per model; `canvas-textures.ts` draws
  the stand signs (canvas sprites, not drei `<Html>`) and the blob shadow. One directional + one ambient light, no realtime
  shadows. The player (Kenney mini character until Phase 37; now the procedural character, "Characters (Phase 37)") has a fixed-pitch follow camera and a silhouette pass (opaque render
  order scene 0 → fill 1 → edge 1.5 → player 2, `depthFunc: GreaterDepth`, stencil) so it stays visible behind roofs. Lite tier
  drops decor marked `detail` and the water streaks. Measured (dev overlay, spawn, 1440x900): Phase 11 full 43 draw calls /
  17.7k triangles, lite 34 / 9.2k; Phase 12 full 45 / 18.7k, lite 37 / 10.3k.
- **Assets** (`public/jelajah/assets/v1/`, versioned folder; bump to `v2/` instead of changing files in place): `nature.glb`
  (Phase 38: `player.glb`, `assets.player` and `--characters` removed), built by `pnpm jelajah:assets --nature <dir>` from packs downloaded to D: (never committed
  raw): meshopt (decoded by drei `useGLTF`), textures <= 1024 px as WebP, no KTX2. **Only CC0 packs**; every pack and the exact
  files used are recorded in `public/jelajah/assets/ASSET_LICENSES.md` (licence checked in the pack's own licence file).
- **Budget**: `pnpm check:jelajah` fails if a scene's asset files exceed 8 MB in total (or are missing) or any texture in
  `public/jelajah/assets/` (also inside .glb files) exceeds 1024 px. Phase 11: 195.6 KB of assets; cold load of the scene
  about 0.74 to 0.97 MB (3D) and 0.39 MB (2d).
- Scene text comes only from PROT data or neutral UI text; no cultural facts are invented.

### Camera, polish and simulated rewards (Phase 12)

- **Camera** (`lib/jelajah/engine/camera.ts`, pure, `tests/jelajah/camera.test.ts`): `frameCamera(aspect, spawnFramePoints(scene))`
  picks the field of view from the aspect ratio (62° portrait phone → 44° landscape) and the smallest distance at which the
  player, the two stands nearest to the spawn point (footprint and sign) and every sign top fit inside 92 % of the screen,
  with the player's chest in the lower third (`PLAYER_SCREEN_Y` -0.4). Fixed 40° pitch, never rotates (since Phase 34 this is
  the DEFAULT view of the orbit camera: "Village camera (Phase 34)"); `smoothDamp` follow
  (no allocations per frame); `introPose` = 1.5 s glide from higher and farther, full tier only, skipped by any input and
  never with reduced motion (`lib/jelajah/use-reduced-motion.ts`). The camera's fov and pose are written inside `useFrame`
  (the React compiler lint forbids mutating hook values elsewhere). Phone 390x844: 62°, 23.5 m (Phase 11: 34.9 m).
- **Signs** (`lib/jelajah/engine/sign-text.ts`, pure, `tests/jelajah/sign-text.test.ts`): one size for every sign (3.8 m wide,
  canvas 512x200, just above the roof); the title is drawn at 64, 56 or 48 px in at most two lines and shortened with "…"
  otherwise (the full name is in the panel). The canvas passes a `measure` function, the tests a fake one.
- **Scene**: `SceneDefinition.centrepiece` (`PavilionDef`: neutral open pavilion, merged mesh, box collider); silhouette in
  the primary colour with a light edge (see Decisions log); ambient life on the full tier without reduced motion only:
  water colour shimmer and drift, palm sway and canoe bob through instance matrices with reused scratch objects.
- **Overlays** (`ProvinceExperience.tsx`): reward HUD under the title bar (left), messages below it (help hint, error,
  empty-province banner "PROT <provinsi> sedang dalam proses kurasi. …" with "Kembali ke peta", once per visit); on phones
  the stand prompt sits right of the joystick. Movement keys pause while the panel, Paspor or Misi is open; the stand
  panel ignores Esc while a `<dialog>` is open.
- **Simulated rewards** (`lib/jelajah/demo-rewards.ts`, no imports at all; `tests/jelajah/demo-rewards.test.ts`): pure rules
  (`enterProvince`, `openProt`, `questProgress`, `levelForXp`, constants in `DEMO_REWARD_RULES`), sessionStorage persistence
  (`jelajah.demoRewards.v2` since Phase 13, validated, try/catch) and a tiny store (`demoRewardsStore`, read with `useDemoRewards()`). UI:
  `RewardHud.tsx` (level badge, XP bar, "Simulasi · tidak disimpan", Paspor and Misi buttons; on the hub and in the scene),
  `PasporModal.tsx` (35 provinces from `KNOWN_PROVINCES`, stamped first; reset button), `MisiPanel.tsx` (one quest per
  enterable province), `DemoDialog.tsx` (native `<dialog>` with `showModal()`: focus trap, Esc, focus return). Toasts
  through the site-wide sonner Toaster (top centre since Phase 13, `announceRewards`); sonner turns its animations off
  with reduced motion. A test fails
  if any of these files imports API code or calls `fetch`, `XMLHttpRequest`, `sendBeacon`, `WebSocket` or `EventSource`.
- **Measured** (Phase 12, production build): cold load `/jelajah` 664 to 684 KB, `/jelajah/sumatera-selatan` 715 to 742 KB
  (budget 5 MB / 8 MB); the three.js chunk (241 KB) loads only on the two /jelajah routes.

### Finish, real-device measurement and PROT photos (Phase 13)

- **Levels start at 1** (owner decision): level L needs 50 × (L − 1) × L total XP (L1 = 0, L2 = 100, L3 = 300);
  `MIN_LEVEL = 1`, `xpForLevel`, `levelForXp` in `lib/jelajah/demo-rewards.ts`; the HUD shows "Lv 1" at 0 XP. The state
  key moved to `sessionStorage['jelajah.demoRewards.v2']` (version 2), so Phase 12 state is ignored. The DEMO walk
  (105 XP) levels up exactly once, 1 → 2.
- **Toasts at the top centre, site-wide** (owner decision): `app/layout.tsx` `<Toaster position="top-center">` with
  `offset`/`mobileOffset` top `var(--toast-top, 72px)` (below the 64 px navbar). On the Jelajah pages
  `lib/jelajah/toast-clearance.ts` (pure, `tests/jelajah/toast-clearance.test.ts`) measures every element marked
  `data-toast-avoid` (title bar, "Tampilan", reward HUD, stand panel close button) and sets `--toast-top` just below the
  lowest one the toast's horizontal span would cover (sonner geometry: full width minus 16 px each side up to 600 px,
  otherwise 356 px centred). `useToastClearance()` re-measures on resize and overlay changes and resets on unmount;
  toast helpers call `placeToasts()` right before a toast. Measured: phone 390x844 and 360x740 toasts at y 229 (below
  the HUD), or below the panel close button while the bottom sheet is open; desktop y 72. No per-toast `position`.
- **Phone stand prompt** (`components/jelajah/StandPrompt.tsx`, tests in `tests/jelajah/stand-prompt.test.tsx`): on touch
  screens an empty stand shows "Segera hadir" (one line); a tap opens the full neutral message in a bubble above it.
  PROT names are clamped to two lines next to "Lihat". Every overlay was checked at 360x740 (no overflow, no overlap).
- **`?debug=1`** on `/jelajah` and `/jelajah/[provinsi]` (`lib/jelajah/use-debug-flag.ts`, read after hydration): the
  overlay (`StatsOverlay` in `components/jelajah/three/StatsProbe.tsx`, right edge, vertically centred) shows fps
  (2 s average, `FpsWindow` in `lib/jelajah/perf.ts`), draw calls, triangles, tier, `devicePixelRatio` → renderer pixel
  ratio, and the canvas size in device pixels. Without the flag neither probe nor overlay is mounted in production
  (development mounts only the probe for the console warnings). The hub map renders continuously only while the flag
  is on (otherwise on demand).
- **Automatic fallback** (province scene only; the hub map renders on demand, so idle time would look like low fps):
  `AutoFallbackProbe` (mounted only while the tier is automatic) feeds `fallbackStep()` (`lib/jelajah/perf.ts`, tests in
  `tests/jelajah/perf.test.ts`): 2 s average below 24 fps for 5 s → lite; on lite below 20 fps for another 5 s → 2d.
  Measuring starts after the 1.5 s intro (full tier) and needs a full 2 s window; a hidden tab resets the window and
  the timer. The result is cached in `localStorage['jelajah.autoTier.v1']` like the measured automatic tier
  (`useDeviceTier().fallBack`, exported `writeCachedAutoTier`); toast "Beralih ke mode Ringan agar lebih lancar" (or
  "Beralih ke Peta 2D agar lebih lancar"). A manually chosen tier is never overridden.
- **PROT photos** (`components/prot/ProtPhoto.tsx`, tests in `tests/prot/prot-photo.test.tsx`): next/image through Vercel
  Image Optimization for https URLs on `nusantara-play-storage.s3.ap-southeast-2.amazonaws.com` under `/prot/` without a
  query (`images.remotePatterns`, kept in sync by a test; since Phase 14 also `minimumCacheTTL`); every other URL is
  shown unoptimized. Two display sizes only: `cover` 400 px (srcset 640 / 828; /prot cards, detail main image, stand
  panel) and `thumb` 80 px (96 / 256; detail thumbnails, equipment photos, Jelajah 2d cards and hub card). The first
  visible photo is eager with `fetchpriority="high"`, all others lazy. On an optimizer error (for example the Hobby
  limit's 402) the original URL is shown. Used by `components/prot/ProtCard.tsx`, `app/prot/page.tsx`,
  `app/prot/[id]/page.tsx`, `components/jelajah/StandPanel.tsx`, `ProvinceScene2D.tsx`, `ProvinceCard.tsx`, and since
  Phase 14 the featured PROT on the landing page (`app/page.tsx`).
- **Local DEMO photo**: `public/jelajah/demo/foto-contoh.svg` (neutral placeholder, "Gambar contoh, bukan foto PROT") is
  the one photo of "DEMO PROT Sumsel 1" in the local seed. `firstPhoto()` accepts http only for a loopback photo host and
  only while the page itself is on a loopback host (`isLocalPage()`); the deployed site stays https-only.
- **Measured** (Phase 13, production build, headless Chrome, cache off): `/prot` phone cold load 2983 KB → 617 KB (desktop
  3009 → 567 KB); PROT detail 4606 → 455 KB and 2813 → 410 KB; `/jelajah` 670 to 690 KB; `/jelajah/sumatera-selatan` 727
  to 745 KB; the three.js chunk (241 KB) loads only on the two /jelajah routes. Debug overlay at spawn (1440x900,
  SwiftShader): full 45 draw calls / 18.7k triangles, lite 37 / 10.3k; hub 3 / 39.3k.

### Intro bumper (Phase 16)

A short animated tour of the whole site that covers `/jelajah` before the map (owner decision; Decisions log).

- **Structure**: `components/jelajah/bumper/` = `JelajahBumper.tsx` (full-screen `role="dialog"` at `z-[60]` above the
  navbar; progress dots, "Lewati", hint line, `AnimatePresence` cross-fade between scenes, keys, focus, scroll lock),
  `SceneLayout.tsx` (shared layout and framer-motion variants; `BumperReducedMotion` context switches every variant to a
  plain fade) and one file per scene: `BrandScene`, `ProtScene`, `MapScene`, `GameScene`, `CommunityScene`,
  `StartScene`. `lib/jelajah/bumper/` = `timeline.ts` (framework-free controller: auto-advance per scene, `next`, `skip`,
  pause while the tab is hidden with the remaining time kept, manual mode; fake-timer tests), `use-bumper-timeline.ts`
  (React wrapper, `visibilitychange`), `session.ts` (once-per-session rule), `scene-data.ts` (storyboard, data and texts,
  fallbacks). `SITE_NAME` and `SITE_TAGLINE` come from `lib/brand.ts` (Phase 18; `lib/jelajah/brand.ts` was removed),
  like every other place that shows the name.
- **Storyboard** (`BUMPER_SCENES`, 19 s): 1 brand (site icon `/apple-icon.png`, `SITE_NAME`, tagline) · 2 Arsip PROT (the
  hub's `totalProt` and up to 4 PROT photos through `ProtPhoto` `cover`, one per province first) · 3 Jelajah Nusantara
  (flat SVG of the hub's own province shapes via `svgPath`, provinces with public PROT in the primary colour, their
  count) · 4 "Segera hadir: mainkan permainan tradisional langsung di sini." · 5 events and members from
  `GET /stats/landing` through `apiClient` (tiles only for numbers above 0; on failure no numbers) · 6 XP and Paspor with
  `SIMULATION_LABEL` ("Simulasi · tidak disimpan") and the large "Mulai Jelajah" button. 3 s each, the last 4 s; after it
  the bumper ends by itself. Unknown numbers (loading, error) are left out of the text, never guessed.
- **Controls**: "Lewati" always visible (Esc, `aria-keyshortcuts`); tap or click anywhere or Enter = next scene (Enter is
  intercepted, so it never presses the focused "Lewati"); focus starts on "Lewati", Tab cycles inside; at the end the hub
  focuses its "Tampilan" button (`data-jelajah-menu`). Reduced motion: opacity fades only and no auto-advance (the
  current dot is shown full, the hint says "Ketuk atau tekan Enter untuk lanjut").
- **Once per day** (Phase 17; Phase 16 was once per session): `lib/jelajah/bumper/session.ts` stores the local date
  (`YYYY-MM-DD`) in `localStorage['jelajah.bumperLastPlayed.v1']` when the bumper mounts; it plays again on a later
  date. When localStorage is missing or throws (read or write), the Phase 16 rule takes over:
  `sessionStorage['jelajah.bumperSeen.v1'] = '1'`, plus an in-memory flag per page load. Every access in try/catch.
  `ProvinceExperience` also marks it, so deep links never lead to the bumper. "Putar intro" (bottom of the hub's
  "Tampilan" menu, `TierMenu` prop `onReplayIntro`) replays it any time.
- **Scene 4** (Phase 17): "Main congklak langsung di sini, tanpa masuk akun." and a "Main Congklak" button
  (`data-bumper-action`, so Enter presses it instead of advancing) that skips the bumper and opens
  `/main/congklak?from=jelajah`.
- **Phase 19**: after the bumper (or without it when it is not due) the concept video plays on the first visit per
  browser; see "Concept video (Phase 19)".
- **Preload** (`JelajahHub`): the hub always mounts (`inert` while covered). Server render and hydration show a plain
  cover in the bumper's colour; after mount the hub decides with `shouldAutoPlayBumper()`. On a first visit the
  auto-played bumper waits until `useDeviceTier().autoTier` is known (its 0.7 s fps probe must not measure the bumper;
  at most `BUMPER_TIER_WAIT_MS` 3 s). Meanwhile and during the bumper the hub loads the PROT data, the geometry and, for
  the full/lite tiers, the Map3D chunk; the 2d tier still never fetches three.js, and the bumper itself imports none
  (`tests/jelajah/bumper-scenes.test.tsx`). If the map is not ready when the bumper closes, the existing
  "Menyiapkan peta…" / "Memuat peta 3D…" state shows.
- **Weight**: framer-motion was already on every page (navbar theme toggle), so the bumper adds only its own code, the
  6 KB icon and the stats JSON. Measured (Phase 16, production build, production API read-only, headless Chrome, cache
  off): `/jelajah` cold load without the reused PROT photos phone 692 KB / desktop 712 KB vs `main` 666 to 672 KB /
  692 KB (+20 to 26 KB; budget +150 KB); the bumper's 4 PROT photos 156 to 220 KB (the shared `cover` variants). The map
  was rendered behind the bumper 1.5 to 5.4 s after navigation and was usable 371 to 391 ms (the 0.35 s fade-out) after
  "Mulai Jelajah". three.js still loads only on the two /jelajah routes.

### Concept video (Phase 19)

"Kenali" + `SITE_NAME`: a ≈48 s code-driven motion-graphics film between the intro bumper and the `/jelajah` map (owner
decision). React + framer-motion + SVG/CSS + an optional particle canvas; no video file, no three.js. Since Phase 21 it
has a synthesized score and sound effects: see "Sound (Phase 21)".

- **Gate** (`lib/jelajah/concept/gate.ts` `planIntro`, `seen.ts`; integrated in the hub's intro stage machine
  `pending → bumper → concept → done` in `JelajahHub.tsx`, tested in `tests/jelajah/concept-gate.test.ts`): the bumper keeps
  its once-per-day rule; the concept video plays by itself only on the first `/jelajah` visit per browser:
  `localStorage['np_concept_seen_v1'] = '1'` once it has played 1 s or ended (skipped too). localStorage failing → the same
  key in `sessionStorage`, then an in-memory flag; every access in try/catch. Order: bumper (if due) → concept (if unseen)
  → map. `/jelajah?concept=1` forces it (testing, like `?debug=1`). The bumper's "Main Congklak" leaves without starting
  it (`onLeave`); province pages do not mark it. "Tonton pengenalan" (bottom left of the map; icon + text from `md`, icon
  with aria-label on phones, 44 px) replays it; focus returns to that button.
- **Loading**: `components/jelajah/concept/ConceptVideo.tsx` only through `next/dynamic(..., { ssr: false })` from the hub
  (tested); requested only when it plays: 37.9 KB gz in 3 files (film 27.9 KB incl. captions and map paths, the
  `next/image` runtime 7.5 KB, the congklak core 2.5 KB; framer-motion is already on every page). The hub imports only
  `gate.ts` and `seen.ts`; the replay label `CONCEPT_REPLAY_LABEL` lives in `gate.ts` for that reason (importing
  `script.ts` put every caption into `/jelajah`'s initial JS, found in the Phase 19 build) and is re-exported by the script.
  While it plays, the hub stays mounted (data, geometry), prefetches the Map3D chunk (full/lite) and, if the 3D map is not
  mounted yet, mounts it from the last scene on; the hub is `invisible` (not painted) under the film.
- **Script = the one file to edit copy**: `lib/jelajah/concept/script.ts`: `CONCEPT_SCENES` (id, start, duration ms,
  caption, subcaption, `fadeIn`, `still`), `BEATS` (moments inside a scene, ms from its start), `CONCEPT_TEXT` (buttons,
  stamp, passport, XP chip, audiences, card fields, dialog label), `archiveSubcaption` (scene 4's live line, null for 0 or
  unknown), `FINAL_HOLD_MS` 3 s, `REDUCED_STEP_MS` 5 s, `CONCEPT_VOICEOVER` (Phase 21 voice-over list, empty). Change the strings, keep
  captions ≤ 70 characters and the timings contiguous (≈48 s), then `pnpm test`: `tests/jelajah/concept-script.test.ts`
  checks timings, beats, length, the brand and the forbidden words (poin, points, hadiah, uang, multiplayer). The brand
  only through `SITE_NAME`.
- **Scene 8 wordmark** (Phase 34, owner revision): solid cream #FEF3E2, no gradient (`Logotype variant="cream"`), also on the
  reduced-motion still, with a soft brand-brown halo: 3.44:1 at the backdrop's centre, 2.78:1 where a ray and a kawung
  line lie over it, 4.31:1 at every glyph edge with the halo (`lib/jelajah/concept/wordmark.ts`,
  `tests/jelajah/concept-wordmark.test.tsx`). Scene 3, the bumper and the site keep their wordmarks.
- **Scenes** (`components/jelajah/concept/scenes/`, art in `art/` = `Courtyard`, `MapArt`, `Village`, `MiniBoard`; shared
  `scene-kit.tsx`): 1 halaman, 2 terlupa, 3 nusantara, 4 arsip, 5 jelajah, 6 main, 7 bersama, 8 mulai. Each is a pure
  function of its local-time MotionValue. Three compositions (`lib/jelajah/concept/layout.ts`: portrait, landscape phone =
  height < 560, desktop) on full-screen art boards (`Stage`, `meet`, backgrounds bleed). Live data only from the hub:
  scene 4 cards = real published PROT names (one per province first; neutral cards without names otherwise) and the
  published counts; scene 6 = three real congklak moves (`lib/jelajah/concept/congklak-demo.ts`, the real engine, legal
  moves only) and the pilot province's stamp. The film's colours are fixed (the site theme does not change it).
- **Player**: ONE rAF clock (`lib/jelajah/concept/clock.ts`, fake-frame tests; at most 250 ms per frame) drives a
  MotionValue; React renders only at scene changes. "Lewati" (top right, 44 px, Esc) skips; Enter/Space on the last scene
  or "Mulai Menjelajah" continue; untouched it continues 3 s after the end; a pointer or key on the last scene holds it.
  Pauses while the tab is hidden. `role="dialog"` `aria-modal` `aria-label` "Pengenalan " + `SITE_NAME`; focus on the
  dialog, Tab trapped, back to the map's menu (or the replay button) on close; captions are text in an
  `aria-live="polite"` region; 18 px at 360 px, at most 2 lines (measured at 360x740, 390x844, 844x390). Reduced motion:
  the same 8 scenes as stills (`still` frame), cross-fades, "Lanjut" or every 5 s, no particles, no camera moves.
- **Particles** (`ParticleField.tsx`, `lib/jelajah/concept/particles.ts`): full 300, lite 120, 2d none (SVG fallback);
  dropped for the rest of the film when the 2 s average stays below 30 fps for 3 s. Deterministic (time + seed).
- **Performance rules** (measured; Decisions log): only transform and opacity animate; everything that moves sits on its
  own compositor layer (`LIVE`, `<Stage live>`), never in the same layer as a full-screen background; camera moves are
  CSS transforms (`cameraCss`); the lit map is painted once and revealed by a transform-only wipe.
- **Debug and tests**: `?debug=1` adds an overlay (fps over 2 s, tier, particles, layout, film time);
  `window.__nlConcept` (`seek`, `pause`, `resume`, `time`, `scenes` with their mid and still times) exists in development
  and with `?debug=1` in production.
- **Regenerate the map paths**: `pnpm concept:map` (`scripts/build-concept-map.mjs`: mapshaper on
  `public/jelajah/geo/indonesia-provinces.json`, names → codes with `lib/jelajah/provinces.ts`, integer relative paths,
  fails at 60 KB; 23 KB, 34 provinces) and commit `lib/jelajah/concept/indonesia-paths.ts` (`tests/jelajah/concept-map.test.ts`).
- **Re-record the film**: a local production build with a logged-in session (locally the frontend cannot log in: Phase
  19 used a fake Supabase auth endpoint on localhost plus a session cookie, scratch only, never committed; Phase 19
  report), Playwright `recordVideo` at 1920x1080 and 1080x1920 on `/jelajah?concept=1` until the dialog closes, temp files
  on D: only; then `ffmpeg -i concept.webm -c:v libx264 -preset veryfast -crf 20 -pix_fmt yuv420p concept-1080p.mp4`
  (this machine had no ffmpeg in Phase 19, so the `.webm` files were kept).
- **Measured** (Phase 19, production build, headless Chrome with software rendering, whose ceiling is about 51 to 58 fps
  even for an empty page): 4x CPU throttling, whole film: desktop 1440x900 full tier average 40.6 fps (worst scene
  terlupa 27, including a 1.6 s first-paint stall), phone 390x844 dpr 3 full 47.7 (worst 37), lite 46.6, 2d 50.7; no
  throttling desktop 45.6. The first version ran at 6.3 (desktop) and 14.6 (phone) fps before the layer rules above.
  `/jelajah` JS with both intros already seen: +1.6 to 1.7 KB vs `main` (2d tier desktop 283.0 → 284.6 KB, full tier
  531.1 → 532.8 KB). Real phones not measured yet: use `?debug=1`.

### Sound (Phase 21)

The concept film and the intro bumper have sound: a gamelan-inspired score and synced effects, all synthesized in code
with the Web Audio API (no audio files, no samples, no new dependency). Review material: the offline WAV renders
(below); the code cannot be listened to by the agent that wrote it.

- **Engine** (`lib/audio/`, framework-free, reusable by the games):
  - `core.ts`: ONE self-contained function `soundCore()` (seeded mulberry32, damped-resonator partials, RBJ biquads,
    Karplus–Strong) with every instrument: saron and bonang (inharmonic partials 1, 2.76, 5.4, 8.93 / 1, 2.01, 2.76, 4.1;
    two voices a few Hz apart for the "ombak" beating), gong ageng (65 Hz, slowly beating partials, soft mallet, ~6 s),
    kendang `dang`/`tak`, kecapi (Karplus–Strong), pad, drone, and the effects (whoosh, wind, gust, dust, paper, tap, stamp,
    seed click, gasing whirr, cricket, bird, chime, sparkle, shimmer, swell, UI tick). Self-contained because
    `buffers.ts` renders it in a Blob Web Worker (`render-worker-source.ts`, the congklak AI pattern: Turbopack does not
    bundle `new Worker(new URL(...))`); main-thread fallback one sound per task. Each sound renders ONCE per page, in
    first-use order (gong and scene 1 first), at 24 kHz (dark sounds 12 kHz), normalized to a 0.9 peak; deterministic
    (seeded from its key), so the offline render equals live playback.
  - `pitch.ts`: the ONE pelog-inspired pitch set (tonic 293.66 Hz, cents 0 120 270 540 675 785 950; frequency table in
    the file); melodies use pelog bem 1 2 3 5 6 (`bemStep`).
  - `engine.ts`: music bus → lowpass → duck, sfx bus, voice bus → master → DynamicsCompressor (gentle limiter) → −1 dB trim
    → output; one shared ConvolverNode room reverb with a seeded impulse (per-voice `wet` send); a ConstantSource "bend"
    on every music voice's playbackRate; `MIX` levels; at most `MAX_VOICES` 24 sounding at once, the oldest stolen with a
    15 ms fade (counted by scheduled time, so also offline).
  - `scheduler.ts`: plays a cue sheet on the player's OWN clock (the film clock, not wall time): 200 ms lookahead (1.5
    frames when slower), clock time → context time anchored on the time that will be heard when the frame is displayed
    (`getOutputTimestamp`, `heardAtNextFrame`; fallback `currentTime` − output latency), smoothed anchor correction,
    re-anchor on drift > 60 ms, clock jumps = seeks (group fade; `resumable` beds/pads/gongs continue part-way, short
    past cues skipped; nothing fires twice), automation ramps (`cutoff`, `bend`, `duck`), `scheduleAll()` offline.
  - `session.ts` (status starting/on/blocked/muted/unsupported), `context.ts` (the ONE shared lazy AudioContext,
    autoplay try with a 400 ms timeout, unlock in a gesture with a silent buffer for old iOS, suspend/resume,
    `navigator.audioSession`), `mute.ts`, `voice-over.ts`, `offline.ts` (OfflineAudioContext → 16-bit WAV; debug only),
    `runtime.ts` (what the players load), `support.ts`, `rng.ts`.
- **Loading**: both players load the engine with `import('@/lib/audio/runtime')` (one shared chunk, 9.3 KB gz); the
  bumper's sound component `components/jelajah/bumper/BumperSound.tsx` is a `next/dynamic` import of `JelajahBumper`;
  the film's cue sheet is in the film's chunk. `/jelajah` initial JS +0.3 KB gz; with both intros seen no audio code is
  requested (`tests/jelajah/bumper-sound.test.ts` checks the import structure).
- **Cue sheets**: film = `lib/jelajah/concept/sound-cues.ts` (every time from `CONCEPT_SCENES` and `BEATS`; never fixed
  seconds), bumper = `lib/jelajah/bumper/sound-cues.ts` (gong on `BRAND_MOMENT_MS` = SceneLayout's delayChildren + pop
  duration, a note per later scene). `BEATS` gained the constants the scenes used inline (seed roll, ring pulses, stamp
  drop, arc travel) so picture and sound read the same numbers. **To edit a cue**: change the scene's builder
  (`halaman()` … `mulai()`), keep it inside its scene, run `pnpm test` (`tests/jelajah/concept-sound-cues.test.ts`:
  scenes, beats, voice cap), re-render the WAV.
- **Player** (`components/jelajah/concept/use-concept-sound.ts`, `components/audio/SoundControls.tsx`): sound toggle
  🔊/🔇 (44 px, `aria-pressed`, `aria-label` "Suara") next to "Lewati"; when the browser blocks audio without a gesture
  (direct load) the film plays muted with "Nyalakan suara" there, one tap starts the sound in sync from the current time.
  Choice in `localStorage['np_sound_muted_v1']` ('1'/'0', try/catch, memory fallback), shared with the bumper; muted =
  no AudioContext at all. Hidden tab / test-hook pause = `suspend()`, back = `resume()`. "Lewati"/Esc fade 300 ms,
  reaching the map 600 ms, then the context is suspended unless the next player is live. "Mulai Menjelajah" plays a UI
  tick. Reduced motion keeps the sound: music bed + each scene's key hits on the stills' clock ("Lanjut" fires them).
  Without Web Audio: no controls, silent film, no errors.
- **iOS**: where `navigator.audioSession` exists (Safari 17+), its `type` is `'playback'` while sound is on (audible with
  the ring/silent switch on silent, like a video) and `'auto'` when muted or closed. Not measured on a device yet.
- **Add a voice-over**: put `public/jelajah/concept/vo/<scene>.m4a` and add `{ scene, src }` to `CONCEPT_VOICEOVER` in
  `script.ts`. Only listed files are fetched (no probing, no 404s); each plays on the voice bus from its scene's start and
  ducks the music by `VOICEOVER_DUCK_DB` (−8 dB).
- **Re-render the WAV / mp4**: production build + the local login harness (Phase 19), `/jelajah?concept=1&debug=1`, then
  `await window.__nlConceptAudio.renderWav()` (or `'reduced'`) and, with the bumper due, `window.__nlBumperAudio.renderWav()`:
  base64 16-bit stereo 48 kHz WAV (film time 0 = WAV time 0). Mux with a Playwright recording:
  `ffmpeg -i concept-1080p.webm -itsoffset <film start in the video, s> -i concept-soundtrack.wav -map 0:v -map 1:a -c:v libx264 -preset veryfast -crf 20 -pix_fmt yuv420p -c:a aac -b:a 160k concept-1080p.mp4`
  (no ffmpeg on this machine in Phase 21; Playwright's recorder needs its own ffmpeg component: install it with
  `PLAYWRIGHT_BROWSERS_PATH` on D:).
- **Debug**: `?debug=1` (or development): `window.__nlConceptAudio` (`status`, `log` = sync log, `stats` = render
  times / voices / context state, `clock`, `renderWav`) and `window.__nlBumperAudio`.
- **Measured** (Phase 21, production build, headless Chrome): concept soundtrack −15.6 LUFS integrated, sample peak
  −3.5 dBFS, no clipping, −36 dB above 8 kHz; 210 cues, 74 sounds, ≤ 22 voices. Sync (sound heard vs the beat's frame on
  screen): median 8 to 11 ms, p95 25 to 27 ms; outliers only next to visual stalls at scene changes. Sound costs 1.4 to
  1.8 fps (desktop full, 4x CPU) and 0.7 to 2.0 fps (phone) on average. All 74 sounds render in 0.6 to 0.73 s in the
  worker; gong + scene 1 within ~0.25 s (later beds join part-way).

### More provinces (Phase 22)

Five provinces are enterable: Sumatera Selatan (the pilot, unchanged, also the concept film's village), Aceh, Kepulauan
Riau, Jawa Tengah and Sulawesi Selatan, the four that have published archive records (Jawa Barat's only published
record is a test record, so it has no scene). Each is ONE data file in `lib/jelajah/scenes/` rendered by the same
engine; no new asset files (all use `v1/nature.glb` + `v1/player.glb`, 195.6 KB, shared URLs, so the browser cache
serves them to every province after the first).

- **Engine options** (`lib/jelajah/scenes/types.ts`, all optional; the default is the Phase 11 to 17 behaviour, so
  Sumatera Selatan is unchanged: `tests/jelajah/sumatera-selatan-identity.test.ts` holds fingerprints of its merged
  mesh, water, colliders, camera points and data recorded on `main` before Phase 22): `waterStyle` (`river` | `sea` =
  shore + beach + sea to the edge | `none` = one ground plane, no water mesh), `HouseDef.style` (`limas` | `malay` |
  `aceh` | `bugis`; the gable presets in `lib/jelajah/three/house-roofs.ts` `GABLE_STYLES`; Phase 35 adds the rumah adat
  styles, see "Rumah adat (Phase 35)"), `stiltDepth` (posts into
  the water), `stairs`, `PavilionDef.style` (`pavilion` | `arena` (gasing ring + shade) | `meunasah` (raised open hall) |
  `joglo` (stepped-roof pendopo)), `structures` (`jetty`, `mountain`, `terraces`, `boat`; merged into the village mesh by
  `lib/jelajah/three/structures.ts`, 0 extra draw calls; `structureColliders()` in `collision.ts`), `gameSoon` (the
  "Game segera hadir" board: post in the merged mesh, text = one canvas-textured plane leaning back 0.35 rad,
  `lib/jelajah/engine/game-soon.ts`), `fog` (default 34 to 80 m; the far plane follows it). Building blocks shared
  by those: `lib/jelajah/three/mesh-builder.ts` (moved unchanged out of `village-geometry.ts`), `water-level.ts`.
- **The first view never shows the horizon** (40 degree pitch; since Phase 34 the orbit camera can look lower, and a sky, hills
  and a boundary are there for it, outside the first view): a landmark meant to be "far away" must stand within
  about 50 to 95 m of the camera (portrait phones see the furthest) and inside the fog's middle range, otherwise it is
  never on screen or fully fogged. Desktop and landscape views see only about 45 m ahead at the spawn point.
- **Games at pavilions**: `PavilionDef.game` is `JelajahGame` (`'congklak' | 'gasing' | 'egrang'`, `lib/games/links.ts`); labels
  and descriptions in `GAME_TEXTS`, links by `gameHref(game, from)`, icons in `GamePrompt.tsx` `GAME_ICONS`.
  `GAME_LINK_PROVINCES` is keyed per game (`congklak: ['sumatera-selatan'], gasing: ['kepulauan-riau']`) and
  `backLinkFor(from, game)` allowlists `from=jelajah-<slug>` only on the page of the game that province opens
  (`tests/jelajah/pavilion.test.ts` keeps it equal to the scene data). A province without a game gets `gameSoon` (a
  test requires exactly one of the two); the 2d tier shows `GameSoonCard` (no button, no link).
  Phase 23: a game can also stand OUTSIDE the plaza: `SceneDefinition.gamePavilion` (a `PavilionDef`; `gamePavilion()`
  prefers it over the centrepiece), style `egrang` (a practice track `size` long with rails, a start line, a finish banner
  and the variant's stilts; `addEgrangTrack` in `village-geometry.ts`), `PavilionDef.variant` passed as `?varian=` by
  `gameHref(game, from, variant)`. Its collider and mesh are appended after everything else, so scenes without one are
  unchanged (fingerprints: `sumatera-selatan-identity.test.ts` and, since Phase 23, `province-identity.test.ts` for
  Kepulauan Riau and Aceh, unchanged, and Jawa Tengah and Sulawesi Selatan, recorded after the change).
  `GAME_LINK_PROVINCES.egrang` = Jawa Tengah (Bambu) and Sulawesi Selatan (Batok); Aceh keeps its sign.
- **Map**: `ENTERABLE_PROVINCES` (`lib/jelajah/provinces.ts`, kept equal to the scene registry by a test) drives the
  routes (`generateStaticParams`), clickability (`isClickable`: PROT > 0 or enterable), the soft colour while a province
  has no PROT, the markers on both maps (`markerLabel`: "★ " + the province name since Phase 43, was "★ Pilot" /
  "★ Desa"; 3D markers are DOM buttons with `data-marker=<slug>`), the card's "Masuk" ("Desa virtual" badge), the hub list badge and the Misi list.
- **Paspor stamps**: `lib/jelajah/stamps.ts` `STAMP_DESIGNS` (one colour and motif per enterable province, all
  distinct, tested) drawn by `components/jelajah/ProvinceStamp.tsx` (SVG, aria-hidden); the Paspor shows it for stamped
  provinces and the simulated stamp toast uses it as its icon.
- **2d tier**: the header illustration comes from the scene data (`lib/jelajah/engine/illustration.ts`
  `illustrationLook`: water, roof, plants, centre, landmarks); river + limas + palms is the Phase 11 picture.
- **Tests**: `tests/jelajah/province-scenes.test.ts` runs invariants on EVERY scene (shared asset URLs, `import type`
  only, spawn clear, stands inside and not overlapping, every stand and the game pavilion reachable on foot by a
  flood fill of the walkable grid, merged mesh < 20k triangles) and the new-province rules (3 stands, stand 1 nearest
  to the spawn point, the sign within 3 m of stand 1, houses in the water north of the shore), plus per-province checks.
- **Add the next province**: (1) check its published records (read-only `GET /prot?status=ARSIP_NASIONAL`); (2) copy
  a new scene file next to the others (`import type` only; slug = `provinceSlug(nama)`; 3 stands on a ring, the first
  nearest to the spawn point; colours; decor from the `NatureModel` list; optional styles and structures); (3) add it
  to `SCENES` (`scenes/index.ts`) and to `ENTERABLE_PROVINCES`; (4) a stamp design in `STAMP_DESIGNS` (new colour and
  motif; add the motif's paths to `ProvinceStamp.tsx`); (5) a game: set `centrepiece.game` and add the slug to that
  game's `GAME_LINK_PROVINCES` list, otherwise set `gameSoon` beside stand 1; (6) `pnpm test` and `pnpm check:jelajah`
  (8 MB per scene; new CC0 models only if needed, recorded in `ASSET_LICENSES.md`, in a new versioned folder);
  (7) look at it at 390x844, 844x390 and 1440x900 (full and 2d) and measure fps with `?debug=1`.
- **Bumper** (Phase 23): `GameScene` shows one button per entry of `JELAJAH_GAMES` ("Main Congklak", "Main Gasing",
  "Main Egrang", `gameHref(game, 'jelajah')`, `data-bumper-action` on each), side by side from `sm`, stacked on phones;
  its `SceneLayout` is `dense` (at most 500 px high: no visual, tighter type) so it fits landscape phones.
- **Measured** (Phase 22, production build, production API read-only, headless Chrome with software rendering, 4x CPU
  throttling; 4 s standing + 4 s walking): full tier phone 390x844 dpr 2 / desktop 1440x900: Sumatera Selatan 15.5 /
  13.7 fps, Kepulauan Riau 16.4 / 13.2, Aceh 16.0 / 13.5, Jawa Tengah 13.1 / 12.1, Sulawesi Selatan 17.5 / 13.0; lite
  tier: 32.2 / 20.5, 33.9 / 20.0, 34.2 / 20.6, 27.4 / 18.3, 34.9 / 18.8 (Jawa Tengah is the slowest: the volcano and the
  terraces fill much of the screen). Draw calls / triangles (full, desktop): Sumatera Selatan 45 / 18.7k, the new
  provinces 30 to 34 / 13.6k to 17.4k. Cold load (cache off, full tier): every province page 758 to 772 KB (Sumatera
  Selatan 758 to 770 KB), 2d tier 418 to 452 KB; `/jelajah` 706 KB; the PROT photo loads only when its panel opens.
  Real phones not measured yet: use `?debug=1`.

### Village camera (Phase 34)

Village revision part 1 of 3 (owner): a free 360° camera in every province and scenes that look finished from every
side. Parts 2 (new rumah adat from `docs/design/rumah-adat/`: done in Phase 35, see "Rumah adat (Phase 35)") and 3 (a
new player character, the art-style PDF in `docs/design/karakter/`) build on it: **the parameters below are the
contract**, houses and the character are replaceable.

- **Orbit camera** (`lib/jelajah/engine/orbit.ts`, pure, `tests/jelajah/orbit.test.ts`), full and lite tiers (2d
  unchanged): `ORBIT_LIMITS` = pitch 12° to 75° (default `CAMERA_PITCH` 40°), distance 6 to 45 m (default = the Phase 12
  framed distance; zoom is a multiplier on it), yaw unlimited. `CAMERA_TARGET_HEIGHT` 1.1 m (= `PLAYER_AIM_HEIGHT`, the
  chest; a taller character changes it here). Yaw 0 + 40° + zoom 1 is EXACTLY the Phase 12 view (`orbitCameraPosition`
  turns `cameraOffset` by the yaw; tested). Damped (`ORBIT_SMOOTH_TIME` 0.12 s), instant with reduced motion; the entry
  glide stops at the first orbit input. Movement is relative to the camera (`inputToWorldYaw`); the character turns
  towards its movement as before. No tap-to-move exists (none before either).
- **Input** (`orbit-gesture.ts`, `tests/jelajah/orbit-gesture.test.ts`; wired in `VillageScene3D` `useOrbitPointer`):
  on the canvas only (every button, the joystick and the prompts are DOM overlays above it): mouse left or right drag
  rotates (no context menu on the canvas), wheel zooms; one finger rotates, two fingers pinch; a press rotates only
  after `DRAG_THRESHOLD_PX` (mouse 4, touch 8) and a drag swallows its click, so a drag is never a tap. Keys: Q and
  comma turn left, E and period turn right (`KEY_YAW_SPEED` 100°/s), R resets. **E (owner decision)**: interacts while a
  "Lihat" / "Main …" prompt is shown, otherwise it turns; a turn started with E stays a turn (repeats never interact).
  Keys pause while a panel, Paspor or Misi is open. The canvas wrapper is `touch-none`.
- **UI** (`ProvinceExperience`): "Reset kamera" (`components/jelajah/CameraResetButton.tsx`, 44 px, `aria-label`,
  `aria-keyshortcuts="R"`, right under "Tampilan"; its compass needle turns with the camera and points north). One-time
  hint "Geser layar untuk melihat sekeliling" (+ a touch / desktop second line; `lib/jelajah/engine/orbit-hint.ts`,
  `localStorage['jelajah.orbitHintSeen.v1']`, try/catch) after the controls hint; "Mengerti" or turning the camera
  closes it. Test hook `window.__nlVillage` (`view`, `setView`, `player`, `teleport`) in development and with `?debug=1`.
- **The camera never moves by itself** (Phase 36, owner: the Phase 34 collision "suddenly adjusts itself when there is
  an object; users get confused and dizzy"). The camera collision is REMOVED: nothing pulls the camera in or lifts it
  over houses, stands, pavilions, gates, decor or the boundary, and the camera area has no walls any more. The camera
  moves ONLY from user input (drag, pinch, wheel, keys, reset), the entry glide and the smooth follow of the walking
  player. The one automatic change: a plain height clamp, never below the ground, the rice terraces or a mountain slope
  + `CAMERA_GROUND_CLEARANCE` 0.5 m (`clampCameraHeight` / `cameraFloor` in `lib/jelajah/engine/camera-volumes.ts`).
  Pitch and distance limits, the first view and the reset are unchanged. Tested from every walkable spot, yaw, pitch
  and zoom (`tests/jelajah/camera-volumes.test.ts`). Do not add camera corrections back; make things see-through.
- **See-through** (`lib/jelajah/engine/see-through.ts` = the rule and its numbers `SEE_THROUGH`, pure and tested;
  `lib/jelajah/three/see-through.ts` = the same formula as GLSL, `tests/jelajah/see-through.test.ts` keeps them equal):
  a fragment of the shared village material (the merged village mesh with houses, stands, pavilions and gate; the
  surroundings; every instanced decor and boundary model, trees and canopies included) and of the "Game segera hadir"
  text fades when it is in front of the player's chest (from 0.15, fully 0.5 m), its line of sight carried on to the
  player's depth passes inside a soft ellipse round the chest (`radius` 2.4 m wide, 1.3x as high, fully faded inside
  55 %) AND that line of sight is still above the ground at the player (so the ground, paths and floors in front of
  the player never fade). Anything within 0.6 to 1.5 m of the camera fades too. The fade is DITHERED (4x4 Bayer,
  `discard`): one `onBeforeCompile` on the shared material, one program, no extra draw call, the opaque pass and the
  silhouette pass unchanged; ONE uniform set written once per frame (`createSeeThrough().update`). **Compiled in only
  while needed**: a `discard` shader loses the early depth test (+9 to +20 % frame time in the first view in the Phase 36
  A/B, with nothing fading), so the code sits behind the define `NL_SEE_THROUGH` (`setActive`); each frame the camera
  → player segments (feet 0.3, chest 1.1, head 1.9 m) are tested against `occluderSolids` (the volumes + tree and
  bamboo canopies + the boundary planting, grown 0.5 m: `segmentBlocked`), and only while one is blocked (or the camera
  is inside a volume) the define is on and the strength ramps in (`SEE_THROUGH.rampTime` 0.12 s, instant with reduced
  motion). Both programs are compiled in the first frames (warm-up). `?debug=1`: `window.__nlVillage.seeThrough()`.
  Nothing in any first view is between camera and player (tested). Measured (Phase 36 A/B, 3 interleaved rounds, all
  provinces, full and lite, phone and desktop): first view −1.2 % to +4.5 % frame time (mean +1.7 %; always compiled
  in it was +9 to +20 %); looking through a house the branch shows far more of the village than `main`, whose camera
  was pulled into the roof (25 to 37 → 29 to 58 draw calls, at most 31.7k triangles), −34 % to +60 % frame time
  (desktop software rendering the most). **Phase 37 (owner): walls and roofs inside the circle stay faintly visible**:
  the fade peaks at 1 − `SEE_THROUGH.keep` (0.25 kept, dithered, the same soft edge) outside a building; fully clear
  only with the camera inside a building's volume (`full` ramps the cap to 1) and within `nearCamera` of the camera
  (program cache key `nl-see-through-v2`). Inside a building's
  volume (`insideSolid` with `INSIDE_MARGIN` 0.3 m on the Phase 34 solids) the ellipse widens to the whole view and
  everything standing more than 0.3 m above the ground fades too (raised floors, posts; the ground stays), in 0.18 s;
  instant with reduced motion (no animated transitions otherwise). Full and lite tiers alike; the 2d tier has
  none. **New houses / character**: keep `HouseDef` sizes honest (the inside test), change `CAMERA_TARGET_HEIGHT` and,
  for a much taller character, `SEE_THROUGH.radius`. The player colliders are unchanged.
- **Volumes** (`camera-volumes.ts`, formerly `camera-collision.ts`): every solid is a prism with heights (house body =
  the player collider up to the eaves + roof with `HOUSE_ROOF_OVERHANG` 0.9 m; stands and roofed pavilions body +
  roof; blocking decor with trunk heights from `MODEL_HEIGHT`, measured from `v1/nature.glb`; the sign; the boat's
  hull, rig and bowsprit; terraces) or a cone (mountains). Used only for the inside test and (terraces, mountains) the
  height clamp. **Rule** (kept): up to the chest a solid is never wider than the player's collider (wider parts start
  above it; tested for every standable spot).
- **Camera area** (`surroundings.ts` `cameraArea`): walkable + `CAMERA_AREA_MARGIN` 4 m, grown to hold every first-view
  camera; the boundary planting stands outside it. Since Phase 36 it is not walled: a camera zoomed out beyond it sees
  the boundary from outside, and the planting between it and the player is see-through.
- **Scenes from every side**: every roof is closed from below (downward soffits, `addSoffit`, colour
  `soffitColor`; invisible from above), the boat's bulwarks have an inside (`bulwarkColor`). `SceneDefinition.surroundings`
  (every province, tested): `boundary` (seed, shrub and tree models, `open` sides where water or a landmark is the
  boundary) → `boundaryDecor()`: a hedge row and two tree rows outside the camera area (outer row `detail`), kept out of
  water, paths, buildings, landmarks; `hills` (sectors, spacing, radius, size, colour) → `horizonHills()`; `skyZenith`
  (optional). **Nothing of it may show in the first view** (any of `FIRST_VIEW_ASPECTS`; dropped by the generator,
  tested independently for 390x844, 844x390, 1440x900). Meshes (`lib/jelajah/three/surroundings.ts`): ONE merged mesh
  for the ground beyond the scene's ground plane (the same grass / bank / river / sea bands out to `OUTER_GROUND` 320 m)
  and the hills; the sky dome (vertex colours: the fog colour up to the horizon, lighter towards the zenith, a faint
  warm glow towards the sun; no fog, no depth write, render order 0.5 so only uncovered pixels are shaded; one look in
  both site themes, owner decision; drawn only when the top of the view reaches above the horizon or the ground there
  lies beyond the dome, `skyNeeded()`, so the first view never pays for it). The boundary is static, in 16 sectors
  around the plaza, one InstancedMesh per sector and model plus one blob mesh per sector, so frustum culling skips
  every sector out of view (Phase 34 A/B: the first version, in the scene-wide meshes and with the sky always drawn,
  cost +21 % frame time). Stand signs (sprites, never mirrored) fade out within `SIGN_FADE` 9 to 5 m of
  the camera (never in the first view); the "Game segera hadir" text is two-sided
  (`lib/jelajah/three/game-soon-text.ts`, the back turned, not mirrored). Lighting unchanged: the ambient light already
  lights every back face (no black backsides; checked from every side).
- **Fingerprints**: `village` changed in all five provinces (the soffits; the mesh without them hashes to the old value,
  `tests/jelajah/fingerprint-helpers.ts` `withoutSoffits`), `scene` changed in all five (the surroundings data).
  Water, colliders and framing points are unchanged. The first view is pixel-identical to `main` except the reset
  button, the edge band at the top of portrait phones in the sea provinces (the world's end showed there; now the
  sea continues) and animation phase.
- **Add the next province** (in addition to the Phase 22 checklist): give it `surroundings` (boundary models and
  `open` sides, hills sectors away from its landmarks); `pnpm test` checks that nothing shows in the first view and
  that the camera is never inside a solid from any standable spot.
- **Measured** (Phase 34, production builds, `main` and the branch interleaved in one session, headless Chrome +
  SwiftShader, CPU 4x, 3 rounds of 4 s standing + 4 s walking at the spawn): frame time full tier -2.0 to +5.6 %
  (budget +15 %), lite fps -5.3 to -2.1 % (budget -10 %; one Jawa Tengah desktop lite sample of 3.2 fps under machine
  load, the other two faster than `main`, re-check faster than `main`). First view: +1 to +2 draw calls, +0.5k to +0.8k
  triangles; orbit views with the boundary in sight at most 63 draw calls / 25.4k triangles (full). `/jelajah/[provinsi]`
  JS +8.6 KB gzip (budget 10 KB). Real phones not measured yet: use `?debug=1`.

### Rumah adat (Phase 35)

Village revision part 2 of 3 (owner): the houses of Aceh, Sumatera Selatan, Jawa Tengah and Kepulauan Riau are built
procedurally after the design team's 2D reference renders (`docs/design/rumah-adat/<provinsi>/`, the reading of each
image and the plan in `docs/design/rumah-adat/README.md`; the images are never shipped or used as textures), every
village has a gate (gapura), and three Phase 34 findings are fixed. Sulawesi Selatan has no reference yet (Phase 22
`bugis` houses, gate in that style); Riau's reference is committed but Riau has no village.

- **How a house style is defined** (data and rules pure, no three.js; `lib/jelajah/rumah-adat/`):
  - one spec per style (`krong-bade.ts`, `rumah-limas.ts`, `joglo.ts`, `belah-bubung.ts`; `RumahAdatSpec` in
    `types.ts`): the palette as sampled from the reference, the stairs of the rumah utama and of the variants
    (`StairSpec`: side, position, width, run, kind ladder | wood | masonry), the roof's reach beyond the walls, the
    ornament height above the ridge, `roofBottom(h)` (the lowest eave edge) and the roof constants the builder uses
    (e.g. `JOGLO_ROOF`), so geometry, colliders and camera solids read the same numbers;
  - `index.ts`: the registry `RUMAH_ADAT`, `houseStairs`, `rumahAdatFootprint` (body = the house's width × depth, plus
    one box per stair: the player colliders and, up to the eaves, the camera's body solids), `houseRoofSpan` (the
    roof's camera solid), `houseDetail` (rumah utama or variant × full or lite: baluster and scallop spacing, carving
    level), and the gate rules (`gateFootprint`, `GATE_*`);
  - scene data: `HouseDef.style` = the style, `main: true` on exactly ONE house per village (the rumah utama, every
    ornament), the other houses are smaller variants of the same style (same silhouette and colours, fewer pieces);
    width = the front, depth = front to back, floor/wall/roof heights honest (the camera rules depend on them).
- **Geometry** (`lib/jelajah/three/rumah-adat/`, merged into the one village mesh: +0 draw calls): `parts.ts` = the
  shared parts (beams, stilt grids, plinths with pilasters, ladders, wooden stairs with railings, masonry stairs with
  curved walls, balustrades, two-sided scallops, carved gable ornaments, crossed finials, curled horns, buds, arched
  windows, louvred shutters, roof frustums and trims); `common.ts` = the build context, the gable roof with sloped
  undersides, soffits and `albedo()`; one builder per style; `gate.ts`; `index.ts` registers the builders.
  `buildVillageGeometry(scene, { lite })`: the lite tier builds the same silhouettes with fewer pieces.
- **Colours** (Phase 37 replaces the Phase 35 measured curve): `albedo(hex, lights)` inverts an exact display model
  (`lib/jelajah/engine/display-color.ts`: Lambert ÷ π, the Khronos PBR Neutral tone mapping, sRGB; average of a top
  and a front face; checked against real renders within 2.5/255 in `tests/jelajah/display-color.test.ts`) under the
  village's OWN lights (`villageLights(scene.colors)`, threaded into `addRumahAdat` and `addGate`). Every palette
  colour now shows within 2/255 of its sample (creams, golds and Kepulauan Riau's blue were up to 40/255 off); only
  the very top end clamps (the lights show white as about #F3E7D8). If the lights or the tone mapping change, change
  `VILLAGE_LIGHT` and the model follows (re-run the display-colour test against a fresh render).
- **Camera contract** ("Village camera (Phase 34)") holds: `houseSolids(h)` uses the footprint and `houseRoofSpan`;
  stairs are solid (the engine has no heights) and their solids reach up to the roof's lowest edge; every roof starts
  more than 1 m above the chest. `tests/jelajah/rumah-adat-houses.test.ts` checks EVERY vertex of every house: below
  the lowest eave inside the colliders (the chest-width rule), above it inside the roof solid; one rumah utama per
  village, no overlap with any other collider, fewer pieces on lite and for variants.
- **Gates**: `SceneDefinition.gate` (`GateDef`: x, z, rotation π = facing into the village, style = the houses'
  style or `bugis`) where the entrance path leaves the village through the southern boundary, on the hedge line
  (`cameraArea(scene).maxZ + BOUNDARY_ROWS.hedge`): behind the first-view camera, so it never shows in the first view
  (tested per vertex for every first-view shape) and shows when the camera turns round. Pillars are colliders, the
  lintel and roof a camera solid above 2.8 m; the boundary planting keeps `GATE_KEEP_CLEAR` 4.6 m away. Appended last
  to the village mesh and the colliders.
- **2d tier**: `ProvinceScene2D` draws the new silhouettes (`RumahAdatRoof`; the Joglo on a plinth).
- **Fixes**: (a) `resolveMove` checks its result: a clear player never ends up inside a collider at the walkable edge
  or in a pinch between two (slide along one axis, else stay; `isClear`); (b) the site-wide rich toasts meet AA
  (darker light-theme text colours in `app/globals.css`, 6.2:1 to 6.7:1; `tests/ui/toast-contrast.test.ts` reads
  sonner's stylesheet); (c) `EmptyProvinceBanner` is one compact line on viewports at most 500 px high.
- **Fingerprints**: provinces whose houses changed compare the village mesh, colliders and blocking decor built
  WITHOUT houses and gate (moved decor put back, `withoutHouses` in `tests/jelajah/fingerprint-helpers.ts`) with
  values recorded on `main` (8702be2); Sulawesi Selatan keeps its Phase 34 check without the gate.
- **Add the next province's house (e.g. Riau's Selaso Jatuh Kembar)**: (1) put the reference in
  `docs/design/rumah-adat/<provinsi>/`, describe it in the README; (2) add `RumahAdatStyle` + a spec file (palette
  sampled from the image, stairs, roof reach, `roofBottom`, roof constants) and register it in `RUMAH_ADAT`; (3) a
  builder in `lib/jelajah/three/rumah-adat/` from `parts.ts` (keep everything below the eaves inside the footprint
  and stairs), registered in `BUILDERS`; (4) a gate case in `gate.ts` and `GATE_HEIGHT`; (5) a roof in
  `RumahAdatRoof` (2d); (6) the scene data (one `main`, variants; move decor out of the way; a `gate` on the hedge
  line); (7) `pnpm test` (house, gate, camera, bounds, province and, since Phase 44, coplanar-surface tests: no two
  faces of a house in one plane, see "Depth and coplanar surfaces (Phase 44)"), render the house alone next to the
  reference, look at it in the village from every side, A/B the frame time.
- **Measured** (Phase 35, production builds, `main` and the branch interleaved in one session, headless Chrome +
  SwiftShader, CPU 4x, first view + two orbit views; budgets: full frame time ≤ +20 %, lite fps ≥ `main` − 10 %, draw
  calls ≤ `main` + 8, triangles < 100k, JS ≤ +20 KB gzip): full tier frame time −14.1 % to +9.5 % (every province and
  view), lite fps −7.7 % to +7.2 % (after the lite-tier reduction, re-measured); draw calls unchanged (−2 to 0: the
  gate takes a few boundary plants' place); triangles at most 36.2k (Kepulauan Riau, looking back, full); JS
  +13.3 KB gzip. Village mesh full / lite (triangles): Sumatera Selatan 10.4k / 6.7k, Aceh 8.1k / 4.6k, Jawa Tengah
  9.2k / 8.2k, Kepulauan Riau 15.5k / 8.8k, Sulawesi Selatan 2.9k (was 2.1k to 3.7k on `main`). A house: rumah utama
  3.0k to 4.8k, variant 1.7k to 2.1k. Real phones not measured yet: use `?debug=1`.

### Characters (Phase 37)

Village revision part 3 of 3 (owner): the player is a chibi art-toy character built in code after the design team's
renders (`docs/design/karakter/<slug>/{laki-laki,perempuan}-3d.jpg`, reading of every image in
`docs/design/karakter/README.md`; never shipped or used as textures), in the visited province's costume, with the
user's gender and skin tone; a "Karakter" page under Profil; neutral, brighter village lights.

- **Lights** (`lib/jelajah/engine/village-light.ts`, pure): `NeutralToneMapping` (was ACES), each province's light colours
  pulled `VILLAGE_LIGHT.neutralize` 0.6 of the way to white (still warm), ambient 2.6 + sun 1.9 (three.js lights are
  physically based). `villageLights(scene.colors)` feeds `VillageScene3D`, `albedo()` and the character;
  `PREVIEW_LIGHT_COLORS` is the character page's (about the provinces' average). The background, fog and sky are
  unchanged (the first view keeps its warm mood). Village shapes are unchanged (`tests/jelajah/village-light-identity.test.ts`:
  positions, normals and index equal `main`); only house and gate colours changed (fingerprints with reasons).
- **Pure data** (`lib/character/`, no three.js, no React except the hook): `types.ts` (THE five skin tones of the design
  team, `SKIN_TONES` #FFDDC8 #FFBD95 #EFAA80 #D18E66 #8B6046, ids 1..5; `Gender` 'laki-laki' | 'perempuan';
  `DEFAULT_CHOICE` laki-laki + tone 3; `parseChoice` for untrusted data), `provinces.ts` (`CHARACTER_PROVINCES` = the
  enterable villages west to east, Kepulauan Riau `provisional`; tested equal to `ENTERABLE_PROVINCES`),
  `animation.ts` (`GAIT`, `gaitWeights`, `cadence`, `poseAt`), `blink.ts` (2 to 6 s apart, 0.18 s, 20 % double, seeded),
  `preference.ts`, `use-character-choice.ts`, `page.ts` (the page's text and colours).
- **Body** (`lib/jelajah/three/character/`): `rig.ts` (12 bones, metres, faces +z; head 0.84 m wide, 1.84 m to the top
  of the head), `builder.ts` (`CharacterBuilder`: primitives placed in model space, painted `{ hex }` | `{ tile }` | `'skin'`,
  bound to a bone or blended (`skirtBind`: skirts and coat hems follow the thighs); `build()` = ONE skinned geometry,
  group 0 body = vertex colours × the pattern atlas, group 1 head = the face texture), `body.ts` (head, ears, nose,
  neck, torso, arms with hands, legs, slippers or sandals, hair styles `boy` | `boyUnderHat` | `bob` | `bun` |
  `sanggul` | `none`), `face.ts` (a 3-frame canvas: open, half, closed; planar projection of the head's front; the blink
  only moves the texture offset; the canvas background is the skin through `albedo`), `atlas.ts` (one 512 px canvas,
  128 px tiles drawn in code: batik parang, songket, meukeutop weave, tanjak, Sumatera Selatan panel / skirt / top,
  lipa' checks, Kepulauan Riau's provisional check, the meukeutop band), `build.ts` (`buildCharacter(spec)` →
  `{ mesh, rig, face, triangles, setSkinTone, dispose }`; `buildCharacterGeometry` without a DOM for tests),
  `animator.ts` (pose → bones, blink → face frame; no allocations per frame). Colours: every sampled hex through
  `albedoLinear(hex, lights)`, so the rendered skin matches the swatch (the lightest tone's red clamps a few values).
- **Costumes** (`costumes/<slug>.ts`, registry `costumes/index.ts`, shared parts `costumes/kit.ts`): a `Costume` = per
  gender the body's paints (top, sleeves, cuffs, collar, trousers or bare legs, footwear, hair) + `add(b)` for headwear,
  waist cloth / belt, skirt / coat, accessories. `b.lite` drops small pieces (studs, dangles, extra necklaces, jasmine
  buds) and uses fewer segments: same silhouette and colours. Budget per character 6k triangles full / 3k lite
  (`tests/character/costumes.test.ts`); measured full 3.7k to 5.9k, lite 1.6k to 2.3k; a build takes a few ms.
  **Add a province's costume**: (1) put the renders in `docs/design/karakter/<slug>/`, describe them in the README;
  (2) a file `costumes/<slug>.ts` (palette sampled from the render, `body` paints, `add(b)` from `kit.ts`; new
  patterns as a tile in `atlas.ts`); (3) register it in `COSTUMES` and the slug in `CHARACTER_PROVINCES`; (4) a
  flat 2D costume (`lib/character/flat/costumes/<slug>.ts`, "2D characters (Phase 38)"; replaced the Phase 37
  `CharacterBadge` headwear case); (5) `pnpm test`; render it next to the reference (Phase 37 report: the scratch render
  page) in T-pose, back and lite. Kepulauan Riau's outfit is PROVISIONAL.
- **Village** (`VillageScene3D` `Player`): `buildCharacter({ province: scene.slug, gender, skinTone, lite, lights })`
  replaces the Kenney model (Phase 38: `player.glb` and `assets.player` removed). The animation gets the ground speed
  really moved and the turn rate: idle below 0.05 m/s, walk to 2.2 m/s, run from 3.6 m/s (the village's top speed
  4.2 m/s = run). **Phase 38 (owner)**: the keyboard WALKS by default and runs while **Shift** is held
  (`lib/jelajah/engine/input.ts` `keyboardInput`, `KEY_WALK` 0.42); the joystick part-way walks, fully runs (unchanged);
  the help hint says both. Reduced motion: no idle motion and no turn lean; walk, run and blinking stay. The silhouette pass
  copies draw the LITE build of the character (same bones and silhouette; drawing the full one three times cost up to
  +17 % frame time in the A/B). `CAMERA_TARGET_HEIGHT` stays 1.1 m; the player collider (0.35 m) is
  unchanged. `?debug=1`: `window.__nlVillage.character()`. 2d tier: the flat 2D character's bust (`FlatCharacter`, Phase
  38; was `CharacterBadge`) in the header card.
- **Character page** `/profile/karakter` (protected; links "Karakter" on the profile page and in the account menu):
  `components/character/CharacterPage.tsx` after the design PDF (`docs/design/profil-karakter/`): gender avatars
  (native radios, the chosen one on a terracotta ring, the other greyscale), "Warna Kulit" swatches (native radios,
  44 px+), the 3D preview (`CharacterPreview3D`, `next/dynamic`, idle + blink, drag to rotate, the same lights) on a
  soft glow between two arrow buttons ("Provinsi sebelumnya" / "Provinsi berikutnya"; arrow keys on the focused
  preview too), the province name in plain **Cinzel** (Phase 38, owner: as the PDF; `components/character/cinzel.ts`,
  loaded on this page only) in #8B6045 (light) / #D9B28C (dark), a polite live region. Tier 2d, `Save-Data` or
  `prefers-reduced-data`: the flat 2D character as a still (Phase 38; three.js never requested). The gender avatars
  are the flat 2D characters' busts in the plain white T-shirt (Phase 38). Phones: avatars and
  swatches in rows above the preview.
- **Storage**: `localStorage['np_character_v1']` (`{ gender, skinTone }`, try/catch). Account: `GET / PUT
  /api/users/me/character` (backend, pending deployment), used only with the build flag `NEXT_PUBLIC_CHARACTER_SYNC=true`
  and a login; then the account wins and the browser's value is the fallback (`resolveChoice`).
- **Measured** (Phase 37, production builds, `main` and the branch interleaved in one session, headless Chrome + SwiftShader,
  CPU 4x, 2 rounds, every province, phone 390x844 and desktop 1440x900): full tier first view +1.3 % to +5.7 % frame time
  (mean +3.1 %), through a house −3.4 % to +3.8 % (after the silhouette copies were switched to the lite build: before,
  +2.6 % to +17.0 %); lite first view +0.5 % to +4.8 % (mean +1.6 %), through a house −1.3 % to +10.7 %. Draw calls −2
  everywhere; triangles at most 37.5k (full) / 22.2k (lite). JS: `/jelajah/[provinsi]` +16.8 KB gzip (and `player.glb`
  is no longer downloaded), `/jelajah` +0.5 KB; `/profile/karakter` 561 KB with the 3D preview, 301 KB on the 2d tier
  (no three.js). Real phones not measured yet: use `?debug=1`.

### 2D characters (Phase 38)

The flat 2D versions of the player characters for the mini games (owner; design team: "Flat vector solid color tanpa
outline/stroke untuk bagian in game mini game", `docs/design/karakter/rekomendasi-konsep-art-style-karakter.pdf` page
2, and the `<slug>/{laki-laki,perempuan}-2d.jpg` references, read in the Phase 38 report). Built in code (path data,
no image files; the references are never shipped or traced): flat solid colours, no strokes, no gradients, the same
chibi proportions and confident half-closed eyes as the references. Pure TypeScript in `lib/character/flat/` (no
React, no three.js, no API), so any game can use it.

- **Skeleton and poses** (`skeleton.ts`): 15 bones (pelvis → torso → head; upper / lower arm and hand; thigh / shin /
  foot), model units with the skull top at 100 (y down, x = 0 between the feet, the character's left at +x). Shapes are
  authored in the rest pose; a pose (`FlatPose`) = bone angles (rad, clockwise on screen; lifting the LEFT arm outwards
  is negative), an optional whole-figure offset / rotation, arms `behind` the body, `expression`, `blink` frame.
  `reachArm` / `reachLeg` = two-bone IK (a hand on a stilt, a foot on a shell; the sole stays level). Ready poses
  (`poses.ts`): `standPose`, `referencePose` (arms out like the references), `walkPose(phase)` (knee lifts, IK),
  `cheerPose(t)` (fists up beside the head: chibi arms cannot reach over it), `disappointedPose(t)`.
- **Parts** (`body.ts`, `costumes/`): parts on bones in a fixed layer order (`LAYERS`: hair behind, arms behind, legs,
  bottoms, torso, arms, hands, head, hair, face, headwear, chest jewellery); dynamic parts follow the legs and arms
  (`kit.ts` `skirt()`: the hem's corners sit outside the legs at the hem height; a sleeve drape that always hangs
  down). Small flat patterns (`patterns.ts`: parang, songket, zigzag bands, lipa' check, the meukeutop weave, a check)
  as tiles with a scale. Same-colour neighbouring shapes are merged at build time.
- **Face** (`face.ts`): brows, lids, eye whites, irises (glancing aside like the references), the lash flick for the
  girls, the mouth; expressions `neutral` (the confident look), `happy`, `surprised`, `tired` (+ a sweat drop); blink
  frames 0 / 1 / 2 from `lib/character/blink.ts` (the 3D character's rhythm). Nose and cheeks are static.
- **Inputs**: `buildFlatCharacter({ province, gender, skinTone, headwearTint })`: the costume of the province (Aceh,
  Sumatera Selatan, Jawa Tengah, Sulawesi Selatan after the 2D references, both genders; Kepulauan Riau PROVISIONAL like
  in 3D; `plain` = the avatars' white T-shirt, also the fallback), one of the five skin tones, `headwearTint: 'alt'` =
  the headwear's second colour set (silver for gold, indigo for brown batik). In React, the user's choice comes from
  the existing `useCharacterChoice()` (this browser today; the account behind `NEXT_PUBLIC_CHARACTER_SYNC` later).
- **Render API**: `flatCharacterSvg(ch, pose, { uid, viewBox, flip, label })` / `flatSvgModel` → static SVG (no DOM;
  `components/character/FlatCharacter.tsx` for React, `crop="bust"` for badges: the character page's avatars and still
  picture, the villages' 2d-tier badge since Phase 38). `drawFlatCharacter(ctx, ch, pose, { x, y, scale, flip, rot },
  cache)` → canvas at any size (cached `Path2D`s and pattern tiles; returns the bone matrices for props).
  `createFlatCanvasCache({ bitmap: true })` for games: a pose that holds for two frames is drawn as ONE cached image;
  while the limbs move, the runs of head / torso parts are cached images and only the limbs and hems are filled (this
  is what kept Egrang within +10 % frame time where the canvas is rasterised in software).
- **How a mini game uses them**: build the characters once per racer / player (`buildFlatCharacter`), one canvas cache
  each (`createFlatCanvasCache({ bitmap: true })`), a `createBlink(seed)` each stepped with real time
  (`stepBlink(state, dt)` → `pose.blink`); per frame make a pose (a ready pose or IK to your props), pick the
  expression, call `drawFlatCharacter` and draw the props around it (the returned matrices give the hands' positions).
  Keep the torso still while racing (the head and torso runs stay cached); move the figure with `x` / `y` / `rot`.
  Distinguish two characters by more than colour (a name tag, a patterned marker, `headwearTint`). Example:
  `components/games/egrang/racers.ts`. Phase 40: a figure that never holds still (Galasin's walking guards) gets a
  SPRITE BANK, one bitmap cache per quantised pose (`components/games/galasin/figures.ts`), so every frame is one cached
  image; move figures in whole pixels, not by rotating the cached image (cheaper where the canvas is rasterised in
  software). Static UI uses `FlatCharacter` with a fixed pose object per state (Congklak). Games may import only `use-character-choice`, `types`, `blink` and `flat`
  (Phase 41: the light entries `flat/canvas`, `flat/svg` and `flat/hop-poses`) from `lib/character`
  (`tests/games/games-record-nothing.test.ts`). Phase 41: the province costumes load on demand; see "Costume loading and
  the visited village (Phase 41)".
- **Gallery** `/dev/karakter-2d` (development, or `?debug=1` in production; a login page like the other non-public
  routes): every character next to its reference, two skin tones (selectable), the expressions, walk, cheer and the alt
  headwear. The references come from `app/dev/karakter-2d/referensi/[slug]/[file]/route.ts`, which answers only in
  development; `next.config.ts` excludes `docs/**` from that route's trace (tested).
- **Add a province**: the 2D references in `docs/design/karakter/<slug>/`, a file `lib/character/flat/costumes/<slug>.ts`
  (palette sampled from the reference; body helpers from `body.ts` and `kit.ts`), register it in `costumes/index.ts`,
  `pnpm test` (`tests/character/flat-costumes.test.ts` renders every gender and tone, checks the patterns, the alt
  tint), then compare in the gallery.
- **Tests**: `tests/character/flat-core.test.ts` (bones, rest pose, determinism, IK, skin tones, faces, blink rhythm,
  poses, draw order, the canvas renderer and its caches), `flat-costumes.test.ts`, `flat-gallery.test.tsx`.

## Games (Phase 17)

Hosted games, public, no login. **Games record nothing yet** (shared section, item 11): no network calls, no API
imports, only local settings (`tests/games/games-record-nothing.test.ts`). three.js never loads on `/main` routes.

- **Folders**: `lib/games/` (pure TypeScript, no React), `components/games/<game>/`, `app/main/` (`page.tsx` lists
  `GAMES` from `lib/games/registry.ts`; `/main` and `/main/*` are public in `lib/auth/public-routes.ts`, used by `proxy.ts`).
- **Congklak engine** (`lib/games/congklak/`):
  - `rules.ts`: THE rules config ("Aturan dasar": `holesPerSide` 7, `seedsPerHole` 7, `captureRequiresLap` false,
    `maxSowPerMove` 10,000). A curator changes rules only here; the "Cara bermain" text (`rules-text.ts`) is generated
    from it, so the sheet always matches the engine.
  - `core.ts`: the whole engine and AI in ONE self-contained function `congklakCore()` (type-only imports, no
    classes/async/generators; see Decisions log) so it can run in a Blob worker. `state.ts` (board model: ring of 16
    pits, 0..6 player 0, 7 their store, 8..14 player 1, 15 their store; opposite of i = 14 − i), `engine.ts`
    (`applyMove()` → new state + ordered events `pickup`, `sow`, `relay`, `capture`, `extra-turn`, `turn-end`, `sweep`,
    `game-over`; `simulateMove()` without events), `ai.ts` (Mudah random, Sedang best immediate result, Sulit
    alpha-beta with iterative deepening and a 300 ms limit) and `random.ts` (seedable mulberry32) are typed wrappers.
  - `replay.ts` (events → pit counts for the animation; replaying all events equals the final state, tested),
    `playback.ts` (step timing: Normal 230 ms, Cepat 90 ms per seed, faster after 40 seeds), `layout.ts` (SVG geometry
    of both board orientations, seed spiral), `announce.ts` (names, aria-live text, results), `settings.ts`
    (`localStorage['games.congklak.settings.v1']`: mode, level, speed), `from-link.ts` (allowlisted back link).
  - **AI worker**: `ai-worker-source.ts` (core source + message handler) → `ai-client.ts` (Blob URL worker, one per
    game page, terminated on unmount; main-thread fallback with a 40 ms limit). `ai-protocol.ts` has the messages.
- **Page** (`components/games/congklak/`): `CongklakGame.tsx` (start → play → end, animation driver, computer turns,
  "Lewati animasi", aria-live messages, `data-*` state attributes used by the headless checks), `StartScreen.tsx`,
  `RulesSheet.tsx` (reuses `components/jelajah/DemoDialog.tsx`), `CongklakBoard.tsx` (SVG wood board, memoized pits,
  roving tabindex: arrows choose, Enter plays; illegal holes disabled; hand marker; capture highlight). Portrait
  phones (max 767 px) get the vertical board; everything fits 360x740 without scrolling (holes 46 px there).
- **Jelajah link** (multi-game since Phase 22, see "More provinces (Phase 22)"): `PavilionDef.game` (scene data;
  Sumatera Selatan's centrepiece has `game: 'congklak'`, Kepulauan Riau's `game: 'gasing'`);
  `lib/jelajah/engine/pavilion.ts` `nearestTarget()` (stand or pavilion within `INTERACT_DISTANCE`, the closer
  wins); `components/jelajah/GamePrompt.tsx` ("Paviliun permainan" + "Main Congklak"; on phones one full-width
  button right of the joystick; E opens it too) and `GameCard` on the 2d tier. `GAME_LINK_PROVINCES` (per game,
  `lib/games/links.ts` since Phase 22) must list exactly the scenes whose pavilion opens that game (tested).
- **Measured** (production build, headless Chrome, cache off): `/main/congklak` cold load phone 344 KB, desktop
  364 KB, of which about 20 KB is the shared navbar prefetching `/calendar` and `/menu` at idle (desktop only; the
  page's own load is about 344 KB on both). The game's own chunk is about 20 KB gzip; starting a game downloads
  nothing (the worker is a Blob). Scripted games: no long task during AI turns (all levels; Sulit also at 4x CPU
  throttling); at 4x throttling the only long tasks were mounting the board (58 to 102 ms) and the end screen (54 to
  64 ms).
  Phase 18 (navbar links to `/calendar`, `/menu`, `/jelajah` no longer prefetched): phone 341 KB, desktop 355 KB
  (`main` 342 / 361 KB).

### Congklak players (Phase 40)

Both players are flat 2D characters beside the board, each on its own side (its row's and store's side: player 2 left,
player 1 right, in both orientations; `components/games/congklak/BoardPlayers.tsx`, static SVG through
`FlatCharacter`, re-rendered only when a reaction changes). Player 1 = the user's choice in Sumatera Selatan's costume
(the village whose pavilion opens congklak; a costume, not a claim about where congklak comes from); player 2 = another
province per game (seeded), the "alt" headwear. Reactions: sowing (two arm frames alternating per seed), "Tembak!" on a
capture (the other surprised) and "Main lagi!" on an extra turn (bubbles, 1.4 s), win (cheer, "Menang!"), lose
(disappointed), draw ("Seri!"); the turn = a raised hand AND a "Giliran" badge. Bubbles and badge are `aria-hidden`
(the live message says it). The result card covers the board only, so the reactions stay in view. Everything still fits
360x740 without scrolling. Phase 41: opened from a village, player 1 wears that village's costume (player 2 another province's). Measured: (Phase 40, A/B, CPU 4×, 2 rounds) frame rate while sowing +2.3 % frame time portrait, +5.5 % landscape, −6.9 % desktop; idle unchanged (60 fps). JS +17.8 KB gzip (the flat-character library 14.1 KB; budget +15 KB, see the report).

### Back link and pause sheet in every game (Phase 43)

Boss's playtest: "there is no way back out of a game". Every game (Congklak, Gasing, Egrang, Dapur Rasa, Galasin,
Engklek, Lagu Daerah) has ONE shared back control, `components/games/shared/GameBackLink.tsx` with the pure rules in
`lib/games/game-back.ts` (tests `tests/games/game-back.test.tsx`).

- **Target**: `resolveGameBack(backLinkFor(...))`: "← Semua game" (`/main`) by default; with an allowlisted `from=`
  (each game's existing `backLinkFor`) "Kembali ke desa" (`/jelajah/<slug>`) or "Kembali ke peta" (`/jelajah`).
  Top left of the start screen (`variant="start"`, a link) and of the play toolbar (`variant="bar"`: on phones and short
  screens the label is `sr-only`, the arrow stays); at least 44 × 44 px, labelled, keyboard reachable,
  `prefetch={false}`. The toolbar title truncates (`min-w-0 truncate`).
- **During a round** the control is a button (`aria-haspopup="dialog"`): it pauses the game through the existing
  `dialogOpen` prop and opens a native `<dialog>` (`PauseSheet`, a bottom sheet on phones): "Permainan dijeda", "Mau
  keluar dari permainan? Skor ronde ini tidak disimpan.", **Lanjut** (focused; also Esc and a backdrop click), **Main
  ulang**, **Keluar ke daftar game** / "Kembali ke desa" / "Kembali ke peta". Outside a round (start screen, end screen)
  it is a plain link. Each play component reports the end of a round with `onOver(over)` (Congklak: `game.over`).
- **Browser back / Android back gesture** open the same sheet: while a round runs ONE guard history entry
  (`{...history.state, nlGameGuard: true}`, `GUARD_KEY`) sits on top; `popstate` re-pushes it and opens the sheet;
  leaving replaces it (`router.replace`); when the round ends the guard is popped (`history.back()`, deferred, and only
  when no other instance owns it: the module-level `guardOwners` count survives the remount of "Main ulang"). Never one
  history entry per round. `guardAction(event, state)` is the pure decision table.
- Play components that size a canvas from a ResizeObserver ignore sizes under 64 px (the wrapper collapses for a frame
  while the page leaves; Dapur Rasa threw a negative-radius error there).

### Match end sound (Phase 43 addendum)

Gasing and Congklak end a match like the other games: the gong and the end phrase, synthesized on the Phase 21 engine
(`lib/games/end-sound.ts` `matchEndSounds(result)`: the gong at once; win = three rising saron notes (bem 5, 7, 9) from
0.25 s; lose = two falling bonang notes (bem 4, 2) from 0.3 s; draw = one saron then one bonang note on bem 5). **Since Phase 45**
the hook `use-match-end-sound.ts` is gone: each game's sound player plays the phrase (`end(result)`, on the sfx bus at
the same loudness, the music fading under it), and both games have the sound toggle; see "Congklak and Gasing sound
(Phase 45)". Gasing plays it at "match-over", Congklak when the end screen opens (against a friend the phrase is always
the win phrase). Tests
`tests/games/end-sound.test.ts`. Measured (Phase 43, production build, headless Chrome, 3 viewports × 2 themes): the gong
+ 3 notes start at the end of every match (Congklak 0.7 to 0.8 s after `data-over`), 0 sources and 0 contexts when
muted, axe 0 on both end screens.

### Congklak and Gasing sound (Phase 45)

Both games have full in-game sound, music and the sound toggle, synthesized on the Phase 21 engine (no files, no
samples, no new dependency). **The cue sheets** (event → sound → volume → max simultaneous, with the reasons) are in
`nusantara-play-be/docs/phase-reports/phase-45.md`; in code they are ONE file per game: `lib/games/congklak/sound.ts`
and `lib/games/gasing/sound.ts` (every number of the game's sound lives there; change a cue there and run `pnpm test`).

- **Layers**: cue sheet (pure) → sound player (`lib/games/<game>/sound-player.ts`, framework-free; EVERY method takes the
  context time `at` as its LAST argument) → controller (`lib/games/game-sound.ts`, framework-free) → thin hooks
  (`components/games/shared/use-game-sound.ts`, `components/games/congklak/use-congklak-sound.ts`,
  `components/games/gasing/use-gasing-sound.ts`). Shared pieces in `lib/games/sound-kit.ts` (`GameSound`,
  `playCapped`, `duckMusic`, `createMusicLoop` on the audio clock, `seededRandom`).
- **Engine additions** (`lib/audio/engine.ts`): `loop` (a looping buffer that sounds until `engine.stop(voice, ms, at)`;
  always `sustain`), `sustain` (stolen last when the pool is full), `Voice.panner`, `engine.played`. New sounds in
  `core.ts`: `biji` (a seed's wooden tok, 3 seeded variants), `dug` (store), `rattle` (v1..5 by seeds in the hand, v6 =
  the capture sweep), `dengung` (a top's hum, a 2 s seamless loop), `tali` (the rope creak, a folded 1 s loop), `kayu`
  (a wood "tak", v0..2 by impact), `ooh` (a small crowd), `clatter`. `pitch.ts`: `slendroStep` (Congklak's toks and
  music are slendro-like; Gasing keeps pelog bem).
- **Congklak**: one tok per seed, timed with the animation (`step()` calls `event(e, stepSec)`), on a slendro walk that
  rises across the mover's own holes and falls back across the other side (a gentle wave, 293.7 to 674.6 Hz, never more
  than one step); pickup / relay rattle by the seeds in hand (capped); store = dug + a tiny chime; capture = kendang +
  the seed sweep (music ducked); extra turn = a bonang ding; the turn passes = a soft low two-note gambang, rising to the
  player, falling to the computer / player 2; a tap on an unplayable hole during your turn = a muted thud
  (`CongklakBoard` `onInvalid`, at most one per 180 ms); instant speed, reduced motion and "Lewati animasi" play the move
  compressed (`summary`: rattle, the last ≤ 8 toks 45 ms apart, then its cues). Music: 63 bpm slendro balungan on the
  gambang, the low bonang every 4 beats, the gong each cycle. At most 8 voices.
- **Gasing**: the rope creak follows the wind-up's power (one loop, `setTargetAtTime`, ≤ every 50 ms); a whoosh by power
  (the computer's from its flight time, `powerFromFlight`); landing thud + dust tick; ONE hum per spinning top (rate and
  gain from the spin, a wobble from tilt × precession, panned by x on desktop, mono on touch screens, updated ≤ every
  50 ms, never a node per frame); wood hits by impact, a crowd "ooh" on strong hits (≥ 1.6) at most once per 4 s with
  the music ducked; stop = the hum fades + a clatter; out = the hum fades + a scrape and a thud; each round starts with a
  kentongan (two bamboo knocks; the game has no countdown); a round's result = one note (won saron, lost / draw bonang);
  the match end = the Phase 43 gong and phrase. Music: 104 bpm, saron every second beat, the gong each cycle, the
  kendang by intensity (0 nobody spinning, 1 one top / a top in the air, 2 both tops or a hit within 3 s). At most 10
  voices, hums stolen last. The arena gets the controller from `GasingGame` (`sound` prop; it outlives a restart) and
  calls `stopAll()` when a match's arena unmounts.
- **Toggle rule**: `SoundControls` (`variant="site"`, 🔊/🔇, `aria-label` "Suara", `aria-pressed`, 44 px, a real
  button) FIRST in the play toolbar's `ml-auto` tools, like Egrang, Dapur Rasa, Galasin, Engklek and Lagu Daerah; the
  global mute key `np_sound_muted_v1`. Sound follows the saved choice: the first `pointerdown` / `keydown` on the page
  only UNLOCKS audio (`session.wake()`, which never turns a muted choice on) and never on the sound button itself; a
  tap on 🔊 while the session is still "starting" mutes (`session.toggle()` since Phase 45; it used to turn sound on).
- **Phone rules** (Phase 43, kept): the shared context, wake in the gesture, resume on `visibilitychange` / `pageshow` /
  an "interrupted" or unexpected "suspended" state while visible, touch voice cap 12 (oldest short voice stolen first).
  The pause sheet, the rules / about sheets and Gasing's tutorial `setPaused(true)` = the context suspended at once
  (every voice, hums included, stops where it is); a hidden tab or page show never resumes a paused game; leaving =
  `dispose()` (every voice faded, the session closed). Reduced motion changes visuals only.
- **Debug**: `?debug=1` records every player call (`calls`) and exposes `window.__nlCongklakAudio` /
  `window.__nlGasingAudio` (`status()`, `calls()`, `renderWav()` = the game so far replayed on an OfflineAudioContext
  through `lib/audio/replay.ts`: base64 16-bit 48 kHz WAV + seconds, calls, cues, peak voices, peak and RMS dBFS,
  clipped samples). The replay runs the same player code with the recorded context times, so the WAV is what was heard.
- **Tests**: `tests/games/congklak-sound.test.ts`, `gasing-sound.test.ts`, `game-sound.test.ts` (cue sheets, voices per
  burst over whole games, hums cleaned up after a top stops, silence when muted, the pause sheet suspending every voice,
  the toolbar placement), `tests/audio/engine.test.ts` (loops), `tests/games/end-sound.test.ts`.
- **Measured** (Phase 45, production builds, headless Chrome; phone 390x844 touch CPU 6x and desktop 1440x900): the
  context is suspended at load and running after the first tap; the pause sheet = suspended, 0 sources started in 1 s;
  muted in Congklak → Gasing creates no AudioContext. Offline WAVs of whole matches: Congklak 76 to 92 s, 810 to 978
  cues, peak −5.5 to −5.9 dBFS, RMS −21 dBFS, ≤ 8 voices; Gasing (Pangkah) 25 s, 67 to 69 cues, peak −7.0 to −9.4 dBFS,
  ≤ 9 voices; 0 clipped samples. axe 0 on start, play and end screens (3 viewports × 2 themes). Interleaved A/B against
  `main` (3 rounds): frame time while sowing phone +7.6 % (steady state; +12 % in the first seconds after load while
  the sounds render), desktop +3.7 %; during a 2-top spin phone +5.1 %, desktop +2.0 %; muted, the branch equals `main`
  within noise (the cost is the audio itself). JS: `/main/congklak` +4.8 KB at load, `/main/gasing` +18.6 KB at load (the
  shared audio runtime now loads on the start screen) and +6.5 KB once a match runs. Real phones not measured yet.

## Gasing (Phase 20)

The second hosted game, built like congklak: public, no login, records nothing (shared section item 11), 2D canvas
(no three.js, no image files, no new dependency). Two modes against the computer (Mudah, Sedang, Sulit): **Uri**
(both throw once per round, the longer spin wins) and **Pangkah** (the target spins first, the other side throws to hit
it; roles swap each round). Best of 3; a drawn round is replayed (at most `maxRounds` 5).

- **Archive basis**: the rules text and "Tentang permainan ini" paraphrase and credit the published PROT record "Gasing"
  (Kepulauan Riau, Kabupaten Natuna, id `5ed247fd-e45b-4308-bfbe-74c49fbb6557`, fetched read-only in Phase 20), with a
  link to `/prot/<id>`. The text is stored in `texts.ts` (games may not call the network). Nothing beyond the record is
  claimed; the simplifications (both tops identical, fixed turn order) are stated in the rules sheet.
- **Files**: `lib/games/gasing/` (pure, no React/DOM): `rules.ts` (THE curator file: "Aturan dasar", `roundsToWin` 2,
  `maxRounds` 5, `arenaRadius` 1, `outIsLoss`), `texts.ts` (EVERY Indonesian string: UI, modes, tutorial, rules generated
  from `rules.ts`, curator note, archive credit), `types.ts`, `random.ts` (mulberry32), `physics.ts`, `throw.ts`,
  `outcome.ts`, `ai.ts`, `match.ts`, `settings.ts`, `from-link.ts` (re-exports congklak's allowlisted `backLinkFor`),
  `sound.ts` (since Phase 45 THE cue sheet of the game's sound, see "Congklak and Gasing sound (Phase 45)"; was a
  silent `cueSound()` hook), `sound-player.ts`. `components/games/gasing/`: `GasingGame.tsx`
  (start and play, toolbar, sheets, `?from=`, `?debug=1`), `GasingArena.tsx` (canvas loop, input, HUD, overlays),
  `render.ts` (all drawing), `StartScreen.tsx`, `InfoSheets.tsx` (rules + about, `DemoDialog`), `Tutorial.tsx`.
  `app/main/gasing/page.tsx` (static, metadata `Gasing · ${SITE_NAME}`).
- **Physics** (`physics.ts`, tests `tests/games/gasing-physics.test.ts`): fixed step 1/120 s, seeded RNG kept in the
  world, no Date/Math.random. Top-down 2D; arena radius 1, top radius 0.085. A throw flies from its side of the ring
  (power → landing distance 0.3 to 1.95 and part of the spin; quality → the rest of the spin, the starting tilt and the
  landing scatter); on the ground: rolling friction + drag, spin decay (faster when tilted), tilt grows below the
  critical spin, precession wander paid for with spin energy, fall at tilt 1 or spin ≤ 3 rad/s (spin 0 = stopped),
  centre outside the ring = out. Collisions: disc impulse (restitution 0.55), Coulomb rim friction, spin loss and tilt
  kick per top proportional to its own speed change; a top landing on the other hits it from the first contact point
  ("Pangkah tepat!"). `simulate(world, inputs, steps)` is the pure headless runner. Invariants tested: determinism,
  energy never increases without a throw, zero spin = stopped, ring exit, collision symmetry (mirror and swap).
- **Round rule** (`outcome.ts`): out = loses at once; otherwise the shorter spin (measured from its own landing) loses,
  decided as soon as it is certain; within 0.05 s = draw. The HUD timers freeze at the decided times.
- **Throw input** (`throw.ts`, tests `gasing-throw.test.ts`): pointer slingshot (press anywhere in the arena, drag back,
  aim = opposite of the drag with the arena tilt undone, power = length / max drag, release in the dead zone = cancel)
  and keyboard (← → aim, ↑ ↓ power, hold Space, release) share ONE rule, `evaluateRelease`: steadiness (pointer spread
  in the last 150 ms; keyboard 0.5 if an arrow was pressed then), winding (steady hold, full after 450 ms), the perfect
  window for 450 ms after that (bonus spin ×1.07, half the bad tilt, a third of the scatter, "Lemparan mantap!"), then
  the string slips (quality down to ×0.85).
- **AI** (`ai.ts`, tests `gasing-match-ai.test.ts`): plans like the player (spin: land short of the centre, away from
  the other top; strike: land on the target with drift lead), executed with per-level noise (`AI_PROFILES`); the Sulit
  striker simulates 12 candidates for 300 steps (about 1.5 ms median on a desktop) on the main thread, no worker.
  Calibration test: the documented `TYPICAL_HUMAN` (±0.05 rad aim, ±0.06 power, quality 0.5 to 0.92, perfect 1 in 3)
  plays 300 seeded matches per mode and level; measured player win rates: Uri 75.3 / 51.3 / 27.0 %, Pangkah
  76.7 / 55.7 / 32.0 % (targets 75 / 50 / 30 ± 10).
- **Page**: canvas loop = fixed-step accumulator with interpolated drawing, at most 12 steps per frame, dpr capped at 2,
  paused while the tab is hidden or the tutorial or a dialog is open. The static arena is its own canvas, drawn on
  resize only; the shake is a CSS transform of the canvas layer; spin meters use `scaleX` (no layout per frame). Do NOT
  use `desynchronized: true` on the canvas (it bypassed the compositor: the tops were missing from screenshots).
  Colour-blind safe sides: player warm (red/amber) with dots and a round knob, computer cool (blue/teal) with stripes
  and a flat knob; the HUD swatches match. Reduced motion: no shake, fewer particles, no haptics (`navigator.vibrate`
  on hits otherwise). Landscape phones (height ≤ 500 px) get the HUD in a side column and compact cards. Tutorial:
  3 steps (Tarik, Arahkan, Lepas), skippable, `localStorage['games.gasing.tutorialSeen.v1']`; settings
  `localStorage['games.gasing.settings.v1']` (mode, level); every access in try/catch.
- **Debug**: `?debug=1` shows fps (2 s average, dpr, canvas size) and exposes `window.__nlGasing` (`stage`, `round`,
  `wins`, `results`, `world`, `throw(t)`, `fps`); `&canvas=cpu` switches to a CPU-backed 2D canvas for comparison.
- **Links**: the `/main` card sits next to Congklak (registry order), game links have `prefetch={false}`;
  `?from=jelajah` gives "Kembali ke peta"; since Phase 22 the Kepulauan Riau village's gasing arena opens
  `/main/gasing?from=jelajah-kepulauan-riau` and only gasing's own provinces get "Kembali ke desa"
  (`lib/games/links.ts`). Since Phase 23 the bumper has a "Main Gasing" button too.
- **Measured** (Phase 20, production build, headless Chrome with software rendering): the game's own JS 28.0 KB gzip
  (81.7 KB raw, 2 chunks; budget 60 KB); `/main/gasing` all JS 276 KB gzip. Pangkah collision, 2.5 s after the throw:
  phone 390x844 39.7 fps (CPU ×1) / 40.6 fps (×4); desktop 1440x900 21.1 / 21.5 fps (the large canvas is slow to
  composite in software rendering; a CPU-backed canvas gave desktop 40 / 27, phone 52 / 39). Real devices not measured
  yet: use `?debug=1`.

### Gasing players (Phase 40)

The two players are the Phase 38 flat 2D characters (`components/games/gasing/players.ts`); rules, physics, AI and
timing are untouched (the match never reads them). Player = the user's choice (`useCharacterChoice()` in `GasingGame`,
read through a ref so a late choice rebuilds only the characters, never the match) in Kepulauan Riau's costume (the
record's province, provisional); computer = another province, gender and tone seeded per match (`opponentFor`), the
"alt" headwear. Beside the ring on wide screens, next to its own top in hand on portrait phones (`playerSpots`, pure,
inside the canvas). Poses: idle with a side shift in whole pixels (a rotated `drawImage` cost frame time), the wind-up
by the winding while aiming or charging, the throw in 6 frames started by the engine's `throw` event (synced to the
launch), a short happy / tired reaction after a round, a cheer or disappointment at the end. The tops' "Kamu" /
"Komputer" tags moved above the heads, placed with Egrang's `placeTag` off the banner and the flash, drawn from cached
bitmaps. Tests `tests/games/phase40-characters.test.tsx`. Phase 41: opened from a village (`provinsi=` / `from=jelajah-<slug>`) the player wears that village's costume, the computer another province's ("Costume loading and the visited village (Phase 41)"). Measured: (Phase 40, A/B against `main`, CPU 4×, 3 rounds) frame time while the tops spin +3.2 % portrait, +3.9 % landscape, +3.1 % desktop; while aiming −2.5 / +2.0 / +6.4 % (the first version with a rotated sway and live-text tags was up to +10 %). JS +17.6 KB gzip (the shared flat-character library is 14.1 KB of it; budget was +15 KB, see the Phase 40 report). Also fixed (axe, existing on `main`): the round dots are `role="img"`, the player's turn banner is #A8321F (white text 6:1).

## Egrang (Phase 23)

The third hosted game, built like congklak and gasing: public, no login, records nothing (shared section item 11), 2D
canvas drawn in code (no three.js, no image or audio files, no new dependency). A race against the computer (Mudah,
Sedang, Sulit) on a short side-view track, in two variants chosen on the start screen (`?varian=bambu|batok`
preselects): **Bambu** (tall bamboo stilts: keep the swaying body balanced, a bad step can make you fall) and **Batok**
(coconut-shell stilts: step on the kendang beat, out of rhythm the shell slips off). One race per game, "Main lagi".

- **Archive basis**: each variant is based on its own published record (fetched read-only in Phase 23), paraphrased,
  credited and linked in "Tentang permainan ini": Bambu → "Egrang Bambu" (Jawa Tengah, Kabupaten Magelang,
  `e32ed727-4455-434e-b1b1-b984413e9f24`), Batok → "Egrang Batok" (Sulawesi Selatan, Kabupaten Soppeng,
  `a6ce0739-bcb5-43ae-9e13-0ea74d7b8f3f`). Text stored in `texts.ts` (games may not call the network). The rules sheet
  states the simplifications (the race against the computer is an addition of the digital version for Bambu).
- **Files**: `lib/games/egrang/` (pure, no React/DOM): `rules.ts` (THE curator file: "Aturan dasar", `races` 1,
  `countdownSeconds` 3, `slope`, `timeLimitSeconds` 180 (safety), per variant `trackLength` (Bambu 64 m, Batok 52 m),
  `penaltySeconds` (fall 1.7 s, slip 0.8 s), `obstacles` 4), `texts.ts` (EVERY Indonesian string, the rules generated
  from `rules.ts` per variant, tutorial per variant, archive credit per record), `types.ts`, `random.ts` (gasing's
  mulberry32 re-exported), `engine.ts` (`TUNING` = the feel of walking), `input.ts`, `ai.ts`, `sound.ts`, `settings.ts`,
  `from-link.ts`. `components/games/egrang/`: `EgrangGame.tsx` (start / race, toolbar with `SoundControls`, sheets,
  `?from=`, `?varian=`, `?debug=1`), `EgrangRace.tsx` (canvas loop, input, HUD, countdown, flashes, end screen, sound
  scheduling, debug hook), `render.ts` (all drawing), `use-egrang-sound.ts`, `StartScreen.tsx`, `InfoSheets.tsx`,
  `Tutorial.tsx`. `app/main/egrang/page.tsx` (static, metadata `Egrang · ${SITE_NAME}`).
- **Engine** (`engine.ts`, tests `tests/games/egrang-engine.test.ts`): fixed step 1/120 s, seeded track (4 stones or
  puddles spread over 15 to 90 % of the track, a cosine hill: shorter steps uphill), no Date/Math.random/DOM.
  `stepWorld(world, inputs)` is THE step: the steps taken during that 1/120 s, then sway, penalties, the glide over the
  stride, finish detection (interpolated inside the step, exactly once) and the result (first across the line; the
  other racer gets 3 s more so both times show). Both variants share everything except how a step is judged:
  Bambu `tilt = amp · sin(phase)` (1.0 s swing; left foot ideal at the left extreme, right foot at the right; the first
  step of a walk starts the swing on that foot; good steps settle the amplitude and nudge the phase, bad or same-foot
  steps kick it; it also grows by itself while walking; |tilt| ≥ 1 = fall: 35 % tipping over, 65 % climbing back up);
  Batok beats every 0.42 s (each beat carries one step, ±130 ms window, ±45 ms "perfect", ±100 ms on an obstacle
  (Phase 36; was ±75); out of the window, a used beat or the same foot twice = slip, which costs exactly one beat
  since Phase 36, see "Egrang Batok timing (Phase 36)"). A perfect step gives a ×1.12 stride ("Langkah mantap!").
  `simulate` / `playRace(variant, seed, [controller, controller])` are the headless runners. Invariants tested:
  determinism (also after cloning mid-race), no progress without steps, steps ignored during the countdown and the
  penalties, a fall / slip always costs its penalty time, finish once, end once, shared input and race code.
- **Input** (`input.ts`, tests `egrang-input.test.ts`): taps (left / right half of the play area, every pointerdown is
  one step, multitouch-safe, `touch-action: none`) and keys (← / → and A / L, key repeat ignored) map to a foot and go
  through ONE `queueStep(queue, foot, simTime)` stamped with the event's own time (`event.timeStamp` → simulation time,
  pauses taken out); the loop drains the queue per fixed step and (Phase 36) the engine judges every step at its OWN
  moment inside that step (`StepInput.at`); a second input within 80 ms is dropped (one tap never counts twice).
  Tested: taps, arrow keys and A/L give identical races; 60 fps, 15 fps and uneven frames too.
- **AI** (`ai.ts`, tests `egrang-ai.test.ts`): the same model; it plans each step for the alternate foot's ideal moment
  (the needle's gold mark / the next beat) and executes it with timing noise. `TYPICAL_HUMAN` (documented: ±75 ms
  Bambu / ±55 ms Batok, slightly late, a hesitation every 16 to 20 steps, the same foot twice 1 in 50, ~0.35 to 0.4 s
  reaction) and each level = that model with its errors scaled by `LEVEL_SCALE` (Bambu 1.15 / 1 / 0.92, Batok
  1.12 / 1 / 0.92). Calibration (300 seeded races per level): player wins Bambu 78.0 / 47.3 / 28.3 %, Batok
  77.0 / 47.7 / 29.7 % since Phase 36 (Phase 23: 76.7 / 48.0 / 29.7; targets 75 / 50 / 30 ± 10); the typical player's
  race takes about 43 s with about 3 falls (Bambu) or 3.7 slips (Batok).
- **Look** (`render.ts`): backdrops matching the Jelajah villages (Bambu: volcano, rice terraces, bamboo, a hut; Batok:
  sea, islands, a pinisi-like boat, palms), day in the light theme and dusk in the dark one (MutationObserver on the
  `dark` class). The sky and far landmark are a static canvas; the middle band is a parallax tile (one drawImage per
  copy); each lane's surface, obstacles and lines are pre-rendered strips (`buildLaneCaches`, at most 8192 device px
  wide). Lanes are STACKED: the computer's path lies further back, higher and smaller (scale 0.56) with its feet above
  the player's head, so the racers never hide each other. Racers: the flat 2D characters since Phase 38 (see "Egrang
  racers (Phase 38)"). Particles batched per colour.
  Balance arc (Bambu) at the bottom centre above the tap pads (needle, gold marks at the swing's ends, the next foot's
  glows, red ends = fall); Batok: the beat track over the pads (Phase 36, replaced the rhythm ring; the player stands
  in the middle of the screen so the lanes never cross it). Reduced motion: no camera shake, a third of the particles. Portrait zooms in (w / 4.6 px per m); landscape
  phones (≤ 500 px high) get a slimmer HUD, smaller pads and the message over the track.
- **Sound** (`lib/games/egrang/sound.ts`, `use-egrang-sound.ts`): the Phase 21 engine, loaded with
  `import('@/lib/audio/runtime')` on /main/egrang only, same mute key, same autoplay rule and `SoundControls` in the game
  toolbar ("Nyalakan suara" when blocked; "Mulai main" and a tap on the track also unlock it unless muted). New sounds in
  `lib/audio/core.ts`: `bamboo` (hollow knock), `batok` (coconut-shell tok), `thud` (fall / lighter slip). Batok: a
  kendang on every beat (dang odd, tak even), since Phase 36 scheduled to be HEARD on the beat (≤ 0.5 s ahead) and
  counting in during the countdown instead of the per-second taks; Bambu: a soft dang at
  each of the player's sway extremes (follows the needle); countdown taks, start signal (dang + bonang), finish gong
  for the player, end phrase (rising saron = win, two falling bonang notes otherwise). The computer's sounds are quieter
  and panned. Paused with dialogs / the tutorial, suspended when the tab is hidden.
- **Page**: fixed-step accumulator, interpolated drawing, at most 60 steps per frame (Phase 36; was 12), DPR capped at 2, paused while the
  tab is hidden or the tutorial or a dialog is open (the simulation clock pauses too). No `backdrop-blur` over the canvas
  (it made every frame re-blur the scene). Tutorial: 3 steps per variant, skippable,
  `localStorage['games.egrang.tutorialSeen.v1']` (comma-separated variants); settings
  `localStorage['games.egrang.settings.v1']` (variant, level); every access in try/catch.
- **Debug**: `?debug=1` shows fps (2 s average, dpr, canvas size) and exposes `window.__nlEgrang` (`stage`, `world`,
  `step(foot)`, `autoplay(level | null)` = the AI plays the player's side, `fps`, `renderWav()` = the race so far as a
  base64 48 kHz WAV, time 0 = countdown start; Phase 36: `timing()` = the Batok timing log); `&canvas=cpu` switches to
  a CPU-backed canvas for comparison.
- **Links**: `/main` card after Gasing (registry order), `prefetch={false}`; `?from=jelajah` → "Kembali ke peta";
  Jawa Tengah's practice track opens `/main/egrang?varian=bambu&from=jelajah-jawa-tengah`, Sulawesi Selatan's
  `?varian=batok&from=jelajah-sulawesi-selatan` (both "Kembali ke desa"); the intro bumper has a "Main Egrang" button.
- **Measured** (Phase 23, production build, headless Chrome with software rendering): the game's own chunk 24.8 KB gzip
  (69.9 KB raw); everything only /main/egrang loads compared with /main/gasing 46.1 KB gzip (including the shared audio
  runtime 10.3 KB and a shared UI chunk 11.0 KB); /main/egrang all JS 291 KB gzip (gasing 274). Mid-race fps with
  autoplay, 4x CPU: Bambu phone 390x844 dpr 2 18.2, landscape 844x390 23.9, desktop 1440x900 17.4; Batok 29.2 /
  22.7 / 17.9 (CPU x1 phone: Bambu 17.6, Batok 27.6, i.e. not CPU bound). The main thread is ~70 % idle; an empty
  canvas reaches 54 fps here, the CPU-backed canvas and dpr 1 do not help: this environment's raster/composite
  limit (Phase 22's 3D scenes measured 13 to 17). Real phones not measured yet: use `?debug=1`. Offline race WAVs
  (53 s, ≤ 8 voices): peak −3.2 dBFS (Bambu) / −4.4 dBFS (Batok), no clipping.

### Egrang Batok timing (Phase 36)

Boss review: "missed steps with correct tempo", getting stuck, an unclear timing indicator. Root causes measured with
the timing log (Phase 36 report, step 0) and fixed; the windows did not need to change except the obstacle's.

- **One clock**: the judging clock is the simulation clock (`simAt`); the kendang is scheduled to be HEARD at each
  beat's moment on it (`lib/games/egrang/audio-clock.ts` `whenHeardAt`: `getOutputTimestamp`, else `currentTime` minus
  the full `outputLatency`/`baseLatency`; `use-egrang-sound.ts` `atHeard`). The Phase 21 `outputLead` (latency − one
  frame, at most 80 ms) is no longer used by the game; it was heard 27 to 35 ms late here. The beat track is drawn for
  the moment the frame reaches the screen (`simAt(now)` + a smoothed frame interval), so markers touch the line when
  the beat is heard. Count-in: the kendang plays on the beat grid during the countdown (`firstCountInBeat`, beats k < 0;
  beat 0 = the start signal), steps still count only from beat 1.
- **Each step at its own moment**: `queueStep` keeps the event's time (`event.timeStamp` → simulation time minus the
  calibrated offset), `takeInputs` returns it, `stepWorld` judges at `StepInput.at` (kept inside the fixed step);
  Bambu judges the sway phase at that moment too. Without `at` (AI, headless runners) nothing changed, so the AI
  calibration is unchanged. One physical tap never counts twice (`DUPLICATE_WINDOW` 80 ms, any foot: two fingers, a
  touch and a key). Stalls up to `MAX_LAG_SECONDS` 0.5 s are caught up (`MAX_STEPS_PER_FRAME` 60) instead of
  shifting the beat grid; a longer stall is skipped like a pause.
- **Windows** (`TUNING.batok`): step ±130 ms, perfect ±45 ms, obstacle ±100 ms (was ±75 ms). **Slip** (`rules.ts`
  `batok.penaltyBeats` 1): the beat after the slipped one is skipped (inputs on it are `ignored` with feedback
  "Tunggu…"), the shell is back when the next beat's window opens (`RacerState.resumeBeat`), whatever the slip's
  timing (was 0.8 s from the tap: 1 or 2 beats lost). Slip events carry `reason` ('early' | 'late' | 'sameFoot' |
  'beatUsed'), `err`, `beat` and `foot`.
- **Indicator** (`lib/games/egrang/beat-track.ts` `beatTrackState` = the data, pure and tested; `render.ts`
  `drawBeatTrack`, thin lane guides and cached marker sprites, no filled lanes: they cost frame time where the canvas is
  rasterised in software): two lanes over the "Kiri" / "Kanan" pads (positions measured from the pads), one marker per beat
  travelling down to the hit line over three beats, labelled "← Kiri" / "Kanan →" (amber / light blue, text and arrow
  are the cue, never colour alone); "either foot" (first step, after a slip) = an outlined marker in both lanes;
  count-in dots; after a slip the lanes dim, skipped beats are grey "—", the resume beat says "Mulai lagi". The pad of
  the next foot gets an amber border and the word "Berikutnya" (colour and opacity only: no layout change per step).
  After every step a chip (one always-mounted element written from the frame loop) "✓ Tepat!",
  "« Terlalu cepat", "» Terlalu lambat", "✕ Kaki salah" (or "⋯ Tunggu…") and the same symbol at the hit line in the
  foot's lane. Reduced motion: markers still move (they carry the timing), no shake, no pad press scale. Batok keeps the
  player in the middle of the screen (`computeView`). Tutorial step 2 and 3, the race hint and the rules text describe it.
- **Kalibrasi ketukan** (optional; `lib/games/egrang/calibration.ts`, `components/games/egrang/CalibrationSheet.tsx`,
  start screen, Batok only): 4 beats to listen, 8 to tap along; the median tap − heard-beat offset (5 matched taps at
  least, spread ≤ 90 ms, clamped −120 to +250 ms) is stored in `localStorage['games.egrang.beatOffset.v1']` (try/catch)
  and taken off every Batok tap. Why: the touchscreen's own latency and under-reported Bluetooth latency are invisible
  to the page, so no fixed compensation fits every phone. **Phase 37 (owner)**: while nothing is stored, touch taps
  (`pointerType` "touch") get `TOUCH_DEFAULT_OFFSET_MS` +30 ms, mouse and keyboard 0 (`tapOffsetMs`); a stored result
  replaces it for every input (`readStoredBeatOffset` tells "none" from a stored 0). The AI never uses offsets, so its
  calibration is unchanged.
- **Debug**: `?debug=1` shows the timing panel (inputs, steps, slips, judged error mean ± sd, audio and visual offset,
  the last five inputs) and `window.__nlEgrang.timing()` returns the log (`lib/games/egrang/timing-log.ts`: per input
  the event time, handler time, applied step and frame, judged time, beat, heard / shown beat, verdict and reason; raw
  pointerdown / touchstart / mousedown / click counts).
- **Tests**: `tests/games/egrang-timing.test.ts` (timestamp judging, slip recovery, heard-time scheduling, calibration,
  indicator states, timing log), `egrang-input.test.ts` (duplicates, 15 fps / uneven frames, a 300 ms stall),
  `egrang-juara.test.ts`.
- **Finish label** (owner): the banner reads "JUARA" (`FINISH_LABEL`) in #D3AF37 with a #2A1A0E outline
  (`drawJuaraLabel`; gold on the outline 7.95:1, the outline on the banner's red 3.40:1 and white 16.77:1); the
  "JUARA!" flash appears only when the player crossed first, on an 85 % dark-brown pill (5.0:1 or more on any backdrop).
  "garis finis" in sentences is unchanged.
- **Measured** (Phase 36, production builds, `main` and the branch interleaved in one session, headless Chrome +
  SwiftShader, CPU 4x, debug overlays hidden on both): mid-race fps with the computer playing the player's side, Batok
  portrait 390x844 20.3 → 15.6, landscape 844x390 15.6 → 14.1, desktop 1440x900 9.9 → 9.3; Bambu 17.5 / 17.3 / 10.3 →
  18.0 / 17.4 / 10.5 (unchanged). The main thread is LESS busy than on `main`; the cost is software raster: the track,
  the feedback and the pads about 2 to 3 fps after the cheaper drawing (thin lane guides, cached marker sprites, the
  feedback written from the frame loop, pads without layout changes), about 2 fps not attributed; the `?debug=1`
  timing panel alone costs about 2 fps (debug only). JS +6.7 KB gzip. Timing (headless, sound on): the beat is heard
  0 ms from the judging clock (was +27 to +35 ms); taps on the heard beat are judged at +3.7 ms (phone) / +8.5 ms
  (desktop) (was +37 / +31); a whole race tapped on the heard beat: 77 steps, 0 slips, 4.7 ± 5.9 ms. Real phones not
  measured yet: use `?debug=1` (fps and the timing panel).

### Egrang racers (Phase 38)

The racers are the flat 2D characters (Canva "Tampilan Baru Egrang Bambu / Batok": "Pake karakter baru"); only their
look and props changed: rules, timings, the AI and its calibration, the Phase 36 Batok timing, the touch default, the
JUARA banner, the sounds and the layout are untouched (the engine never imports the racers; `figureHeight` unchanged).

- `components/games/egrang/racers.ts`: player = the user's gender and skin tone (`useCharacterChoice()` in
  `EgrangGame`) in the variant's costume (`VARIANT_PROVINCE`: Bambu = Jawa Tengah, Batok = Sulawesi Selatan); computer =
  the other gender, a skin tone two steps away (`otherTone`), `headwearTint: 'alt'`. Never colour alone: the
  "Komputer" / "Kamu" tags, the lane markers under the racers (`LANE_MARKERS`: player red with dots, computer blue with
  stripes; the HUD chips and the rules legend use the same) and the different headwear. 1 model unit = `UNIT_M` 0.016 m
  (1.6 m tall, as the old racers). Built when the choice or the variant changes, never restarting a race.
- Animation: the visual foot animation (`RacerAnim`, moved here from `render.ts`) places the feet by IK on the stilts'
  foot rests (Bambu: poles stand on the feet's ground points, the hands hold them by IK; the sway is the whole-figure
  rotation) or on the shells (Batok: short quick steps on the beat, the hands hold the strings, rising with the foot;
  on a slip the shell slides away). Faces: neutral, a short smile after a perfect step, surprised in a fall or a slip,
  tired while climbing back; after the finish a cheer for the racer who crossed first ("JUARA"; Bambu keeps one hand
  on a stilt) and disappointment for the other. Blinking throughout (real time, also while paused).
- Props drawn by the game as flat fills (poles with nodes and foot rests, two-tone shells, the strings as thin lines).
- Tests: `tests/games/egrang-racers.test.ts`; the Phase 23 look test now checks the lane markers.
- **Measured** (Phase 38, production builds, `main` and the branch interleaved in one session, headless Chrome +
  SwiftShader, CPU 4x, 3 rounds, the computer model playing the player's side, debug overlays hidden): mid-race frame
  time Batok +1.3 % (portrait 390x844), +2.8 % (landscape 844x390), +3.0 % (desktop 1440x900); Bambu +3.6 / +3.6 /
  +0.0 % (mean +2.4 %, target ≤ +10 %). The first version without the figure cache cost +27 % (Batok portrait).
  `/main/egrang` JS +16.5 KB gzip (293.2 → 309.8 KB portrait). The village (Jawa Tengah) is unchanged within noise
  (same draw calls and triangles). Real phones not measured yet: use `?debug=1`.
- **Name tags** (Phase 39 fix of a Phase 38 observation): `drawTag` places each tag through `placeTag`
  (`components/games/egrang/tag-place.ts`, pure, `tests/games/egrang-tags.test.ts`): above the head as before, but off
  both finish banners (`finishBannerRect`, the numbers of `drawFinishGate`) and off the HUD chips (measured from the
  DOM with the pads): just below the obstacle, else beside it.

## Dapur Rasa (Phase 39)

The fourth hosted game (boss's concept, Canva "Variasi Mini Games" p. 7 to 10; owner's design): a regional cooking and
serving game, public, no login, records nothing (shared section item 11), 2D canvas drawn in code (no image or audio
files, no new dependency). One warung per enterable province, each with its own four dishes. In 3 minutes orders keep
coming; serve as many as possible; 3 lives, a wrong dish costs one; points for every correct dish. ALL menus, facts and
rules are "Aturan dasar, menunggu tinjauan kurator".

- **Files**: `lib/games/dapur-rasa/` (pure, no React/DOM): `types.ts`; `rules.ts` (THE numbers: `ROUND_SECONDS` 180,
  `LIVES` 3, `SEATS` 3, `PLATE_MAX` 4, `JAM_SIBUK_SECONDS` 45, per difficulty patience / arrival gaps / seats /
  cook time / ready window / star thresholds, `SCORING` (30 per component, +20 per cooked one, speed bonus up to 50,
  combo ×1 / 1.5 / 2 / 3 from 1 / 3 / 5 / 8 fast serves, special customer 8 % + tip 150), `COMPLEXITY_WEIGHTS`);
  `texts.ts` (EVERY Indonesian string, the five `MENUS`, the facts, the rules sheet generated from rules.ts, the
  live-region sentences); `engine.ts`; `sim-player.ts` (the documented `TYPICAL_PLAYER`); `layout.ts` (the screen
  rectangles); `sound.ts`; `settings.ts`; `from-link.ts`; `random.ts`. `components/games/dapur-rasa/`:
  `DapurRasaGame.tsx` (page: start / round, `?provinsi=`, `?from=`, `?debug=1`), `DapurRasaPlay.tsx` (loop, canvases,
  DOM buttons, HUD, keys, pause, end screen), `render.ts` (live layer), `warung-art.ts` (static layer),
  `food-art.ts`, `DishPicture.tsx`, `StartScreen.tsx`, `InfoSheets.tsx`, `Tutorial.tsx`, `use-dapur-sound.ts`.
  `app/main/dapur-rasa/page.tsx`.
- **Engine** (`engine.ts`, tests `tests/games/dapur-rasa-engine.test.ts`): fixed step 1/60 s, the mulberry32 STATE in
  the game state (cloneable, replayable), no Date / Math.random / DOM. `stepGame(state, inputs)` mutates and returns
  events (`arrive`, `add`, `refused` (full / baseFirst / stationBusy / notReady / empty), `cookStart`, `cooked`,
  `burnt`, `binned`, `trash`, `serveOk` (with the score parts), `serveWrong`, `leave`, `vacated`, `jamSibuk`,
  `over`); `simulate(state, controller)` is the headless runner. Rules: a dish is a MULTISET of 2 to 4 components (base
  first: a base onto a non-empty plate is refused, "Alas dulu"); a cooking tray puts its raw item on a free stove of its
  method (goreng / rebus / bakar / kukus) → cooking → "Matang!" window → "Gosong!" (only the bin takes it); serving the
  wrong plate: −1 life, the plate is cleared, the customer keeps waiting (surprised); out of patience: leaves tired, no
  life lost, the combo breaks. Pacing: 2 then 3 seats, arrival gaps shrinking, the last 45 s × 0.7 ("Jam Sibuk!"),
  patience × 1 → × 0.75 / 0.8, dish weights moving to complex dishes. About 15 % of customers wear another province's
  costume ("Tamu"). Invariants tested: determinism (also after cloning), the clock ends once at 3:00, lives, combo,
  cooking states, plate rules, every dish of every province cookable and servable.
- **Tuning** (`sim-player.ts`, `tests/games/dapur-rasa-engine.test.ts` keeps the medians in range): the typical player
  taps every 0.55 ± 0.12 s (≥ 0.3), thinks 0.6 s per new order, works the most impatient order the plate still fits,
  cooks first, slips on 3 % of items (notices 60 %), pre-cooks for the next order half the time, looks away 2 % of taps.
  Targets: served 12 to 18 / 20 to 28 / 28 to 40 (Mudah / Sedang / Sulit; Phase 43: Sulit 34 to 40 with the two-plate
  player, see below), all lives lost rarely on Mudah. Measured
  numbers: Phase 39 report (300 rounds per province and difficulty).
- **Menus** (`texts.ts` `MENUS`, tests `tests/games/dapur-rasa-texts.test.ts`): per province ≤ 7 trays (keys 1..7),
  ≤ 2 stations (the next keys), exactly 4 dishes; components with a role (base, main, side, sauce, garnish) and a
  `FoodArt` (rice, bowl, sauce, noodles, piece shapes, parcel, pile, ketupat, egg; colours as data). The table for the
  curator: Phase 39 report. **Add a province's menu**: (1) a `MenuDef` in `MENUS` (components with art, trays, stations,
  4 dishes with a short factual line) and the slug in `PROVINCES`; (2) a warung look in `WARUNG_LOOKS`
  (`warung-art.ts`: awning colours, house style, landscape) and the same awning in `WARUNG_AWNINGS`
  (`lib/jelajah/engine/warung.ts`); (3) a `gameSpots` warung in the village's scene file and the slug in
  `GAME_LINK_PROVINCES['dapur-rasa']`; (4) `pnpm test` (menu invariants, every dish drawn, cooked and served, the
  tuning medians); (5) look at the province at 390x844, 844x390 and 1440x900.
- **Look** (`food-art.ts`, `warung-art.ts`, `render.ts`; tests `tests/games/dapur-rasa-art.test.ts`): flat fills only
  (no stroke: tested on every component, tray, dish and warung), food from data, a dish = its components on their
  vessel (a bowl base holds the rest; rice / noodles on an enamel plate with a blue rim; else a plate). Static layer
  (redrawn on resize, theme, province): sky + landscape (hills, river, sea + islands, volcano + terraces, sea + boat),
  the province's rumah adat silhouette (the 2d tier's shapes), posts, glass cases with gorengan, the striped awning with
  the warung's name, the counter, the shelf with the trays (food, label, key number, a flame for cooking trays), the
  stoves; a generic fallback look for any other slug; light theme = day, dark = dusk. Live layer: customers (the Phase
  38 flat characters, one canvas cache each, clipped above the counter, walking in / out, faces neutral → tired as
  patience drops, happy when served, surprised after a wrong dish, blinking), order tickets cached as images (name, the
  dish, the component icons with ×2 and flames, a "Tamu" / ★ badge), patience bars, the plate cached per content
  (drawn at the pointer while dragged), stoves with a progress ring and a state word, steam / sparks / embers /
  smoke, a pop on the plate, coins to the score, floating points; reduced motion: no shake, a third of the particles,
  no flying coins. The cook in the HUD is the user's character (`useCharacterChoice()`) in the province's costume.
- **Layout** (`layout.ts`, pure; tests: 44 px targets, no overlaps, on screen at 390x680, 360x600, 844x300,
  1440x760): portrait = customers on top, counter (stove | plate | stove), trays in two rows with the bin in the free
  slot; landscape and desktop = one tray row, stoves left of the plate, the bin right of it; when the back area is low
  (landscape phones) the tickets stand BESIDE the customers. On short screens (`short:`) the toolbar joins the HUD row.
- **Controls and accessibility**: every tray, stove, the plate, the bin and each customer is a real `<button>` placed
  over the canvas from the same layout (labels with the dish, recipe and patience; `aria-keyshortcuts`); tap or click a
  customer to serve, or drag the plate onto one; keys 1..9 trays then stoves, arrows choose a customer (focus moves to
  its button), Enter serves, Backspace empties the plate, Space / Esc / P pause; a hidden tab pauses; a polite live
  region announces orders (with the recipe), cooking, serves, lives, leaving customers and Jam Sibuk. Colour is never
  the only cue (words on stoves and tickets, flame and ×2 marks, badges, hearts + "n dari 3 nyawa").
- **Screens**: start (five warung cards with their dishes, difficulty, "Mulai main", "Cara bermain", "Tentang
  hidangan"), tutorial (3 steps, `localStorage['games.dapur-rasa.tutorialSeen.v1']`), pause, end (title by reason,
  1 to 3 stars with text, score, served, best combo, the local best `localStorage['games.dapur-rasa.best.v1']`, "Main
  lagi", "Ganti provinsi", "Kenali hidangan" cards of the dishes served). Settings
  `localStorage['games.dapur-rasa.settings.v1']` (province, difficulty). Every storage access in try/catch.
- **Sound** (`lib/games/dapur-rasa/sound.ts`, `use-dapur-sound.ts`, tests `tests/games/dapur-rasa-sound.test.ts`): the
  Phase 21 engine through `import('@/lib/audio/runtime')` on this page only, the shared mute key, autoplay rule and
  `SoundControls`. New sounds in `lib/audio/core.ts`: `sizzle`, `bubble`, `crackle` (the stoves, one group per stove,
  faded when the item leaves), `clink`, `coin`, `buzz`, `puff`, `murmur` (ambience). A correct dish = a bell (chime) +
  coins; wrong = a soft buzz; music = kendang + saron in pelog bem at 120 bpm, 158 bpm in Jam Sibuk (+ the gong and
  the bonang doubling), scheduled ahead on the GAME clock (pauses stop it). `?debug=1` `renderWav()`.
- **Links**: `/main` card after Egrang; `GAME_LINK_PROVINCES['dapur-rasa']` = all five villages, `gameHref(game, from,
  variant, province)` adds `provinsi=` for Dapur Rasa; `?provinsi=` preselects (else the last chosen, else Jawa
  Tengah); `?from=` gives "Kembali ke desa" / "Kembali ke peta". The intro bumper shows "Main Dapur Rasa" (four game
  buttons in the dense scene).
- **Villages: several game spots** (`SceneDefinition.gameSpots`, style `warung`, `lib/jelajah/engine/warung.ts`
  `WARUNG_STALL` / `WARUNG_AWNINGS`): `gameSpots(scene)` = the Phase 17/23 spot first, then these; `nearestTarget`
  reports `spot`; the prompt, the 2d-tier cards and the screen-reader list are per spot ("Warung Dapur Rasa" / "Paviliun
  permainan", `gameSpotTitle`). The stall (floor, back wall with a shelf, counter with a wok, a pot, a glass case and
  plates, four posts, a striped awning sloping to the front with a valance, a name board) is appended LAST to the
  village mesh, the colliders and the camera solids, so everything else keeps its fingerprints
  (`withoutGameSpots` in `tests/jelajah/fingerprint-helpers.ts`; Aceh's sign is put back at its key position for the
  scene-data hash); every vertex is inside the stall collider below the awning and inside the awning solid above it
  (`tests/jelajah/warung-spots.test.ts`). Small collider-less decor under a stall is not drawn (`decorUnderGameSpot`).
  Aceh's "Game segera hadir" sign is replaced by its warung (the sign and `GameSoonCard` stay in the engine for a later
  village without a game).
- **Debug**: `?debug=1` shows fps and exposes `window.__nlDapur` (`state()`, `autoplay(on)` = the typical player,
  `input(i)`, `skipTo(t)`, `fps()`, `layout()`, `renderWav()`).
- **Measured** (Phase 39, production builds, headless Chrome + SwiftShader, one session; debug overlays hidden): Jam
  Sibuk on Sulit with 3 customers and both stoves busy, CPU 4x: portrait 390x844 dpr 2 22.5 fps, landscape 844x390
  19.8, desktop 1440x900 11.7 (CPU 1x 24.8 / 21.2 / 12.1: raster bound, like Egrang here; long tasks rare). JS: the
  page 317.3 KB gzip (Egrang 316.9), 71.3 KB beyond `/main` in 5 files (+ the shared audio runtime while sound is on).
  Villages A/B (`main` vs branch interleaved, CPU 4x): first views equal within noise (−10.3 % to +4.7 % frame time),
  the same draw calls, +0.3k to +0.5k triangles; looking straight at a warung −9.6 % to +16.5 % frame time (mean
  +8.1 %) against `main`'s empty ground at the same spot. The villages' game links are no longer prefetched (the
  2d tier was +24 to 32 KB with the new card; now −5.8 KB (Aceh) and −50.3 KB (Jawa Tengah) against `main`). Egrang
  after the tag fix: −4.3 % to +1.6 % frame time. Offline round WAV (Sedang, 186.6 s): peak −4.3 dBFS, no clipping,
  ≤ 19 voices. Real phones not measured yet: use `?debug=1`.

### Dapur Rasa follow-ups (Phase 40)

- The start screen shows the local best of the selected warung and difficulty (`dapur-start-best`; Phase 39 open
  question 4).
- The villages' warung name board says "Warung Dapur Rasa" (a canvas sign, see "Spot signs" in the Galasin section).
- The live canvas's backing store is capped at `LIVE_CANVAS_MAX_MP` 1.6 MP (CSS size kept; `liveRatio`;
  `?debug=1&cap=<MP>` overrides for measurements). It changes nothing on phones or at 1440x900 dpr 1 (0.82 MP) and limits
  HiDPI laptops and large screens. Why the desktop is slower here: a bare page with two canvases of the same CSS size and no app code shows the same gap (29 to 30 fps at 1120x731 CSS dpr 1 against 43 at 374x675 dpr 2, CPU 4×): in headless Chrome + SwiftShader a canvas's on-screen size costs more than its backing pixels; capping the backing to 1.0 / 0.6 / 0.4 MP gave desktop +0 to +3 % only (10.4 fps either way, Phase 40 report).
- The sky, landscape and rumah adat silhouettes moved to `components/games/shared/province-backdrop.ts` (shared with
  Galasin; `WARUNG_LOOKS` = `PROVINCE_LOOKS` + the warung's own colours; the drawing is unchanged).

### Dapur Rasa Sulit and the time-up moment (Phase 43)

Boss's playtest: Sulit felt like Sedang; the round ends without a moment. Mudah and Sedang are unchanged.

- **Rules** (`rules.ts` `DifficultyRules`): `plates` (Sulit 2), `stoves` (Sulit 3), `lifeBack` (Sulit 5: five correct
  serves in a row, no wrong dish between, give a lost heart back, never above 3; event `lifeBack`). Sulit's arrivals
  5.5 → 3.8 s (were 6 → 4.2), stars 8,000 / 12,000 (were 8,500 / 12,000). Each menu names its third stove,
  `MenuDef.extraStation` (the method its cooked items need most: Aceh goreng, Sumatera Selatan rebus, Kepulauan Riau
  bakar, Jawa Tengah goreng, Sulawesi Selatan bakar); `stationMethods(menu, difficulty)` gives a round's stoves.
- **Engine**: `GameState.plates: string[][]` + `active` (was `plate`); `activePlate(s)`. Trays and stoves fill the active
  plate; input `{ type: 'plate', index }` chooses one (event `plate`); `serve` and `trash` take an optional `plate`
  (default: the active one). `add`, `trash`, `serveOk`, `serveWrong` events carry their plate.
- **UI**: "Piring 1" / "Piring 2" side by side (a DOM label chip on each plate, "▸" and a gold mat on the chosen one:
  never colour alone; `aria-pressed`). Tap a plate (or Q / Tab) to choose; trays and stoves fill it; a tap on a customer
  (or Enter) serves the chosen plate, a drag serves the dragged one; the bin empties the chosen one. Stoves on keys 8, 9
  and **0** (`stationKey`). **Tab** switches plates only without Shift: Shift+Tab always moves focus, so the keyboard can
  leave the kitchen (and Esc pauses). Layout (`computeLayout(w, h, trays, stoves, plates)`): portrait = two stoves left of
  the plates, one right; landscape / desktop = three stoves left (shrunk when short, never under 44 px), the bin right;
  every target ≥ 44 px and nothing overlaps at 390x680, 360x600, 844x300 and 1440x760 (tested for 1 and 2 plates).
- **Two-plate player** (`sim-player.ts` `createTwoPlatePlayer`, `createSimPlayer(seed, model, plates)`,
  `createRoundPlayer` for `?debug=1` autoplay): the same hands and eyes; each plate works on its own order; cooking is
  started for both; a switch is one tap; a finished plate on the other side is dragged (+0.25 s); 1.5 % of needed
  switches are forgotten (the item lands on the wrong plate; noticed like a slip, 60 %). Measured (4,500 rounds, 3 seed
  sets): served median 36 (p10 30, p90 39; was 32 with one plate and two stoves), all lives lost 1.7 to 2.7 % (was
  3.7 %), Jam Sibuk median 10 served (was 8), 2+ stars 61 to 63 %, 3 stars 11 to 12 %. The test keeps the median at 34
  to 40 and lives lost under 3 % (300 rounds).
- **Time up**: when the clock reaches 0:00, "Waktu habis!" (`dapur-timeup`, `role="status"`) shows for `TIME_UP_SECONDS`
  1.2 s with a pop-in (reduced motion: a fade only) over the frozen kitchen, with a kentongan (three bamboo knocks, the
  last higher) and the gong (`timeUpSounds()`); then the end screen and the end phrase without a second gong
  (`endPhrase(stars, false)`). A round lost on lives ends at once as before.
- **The other games' end moments** (Phase 43 inventory; only Dapur Rasa has a round clock): Congklak = the result card
  over the board, the players cheer / are disappointed (since the Phase 43 addendum the gong + end phrase); Gasing = the
  end overlay with cheer / disappointment (the same sound since the addendum); Egrang = the "JUARA" banner, the finish gong for the player, the end phrase 1.3 s later (a 180 s safety
  limit, never reached by play); Galasin = "Mati!" (long whistle + thud), then the end phrase; Engklek = the gong and a
  phrase (last Meleset, or the sawah after box 9); Lagu Daerah = the song's last gong, then a cheer or two falling bonang
  notes ("Coba lagi").

## Galasin (Phase 40)

The fifth hosted game (boss's rules, Canva "Variasi Mini Games": get past the guards who move left and right along
their lines, the guards speed up as the game goes on, ONE input moves forward, touched = "mati", a timing game; the rest
is the owner's design). Public, no login, records nothing (shared section item 11), 2D canvas drawn in code (no image
or audio files, no new dependency). ALL rules and texts are "Aturan dasar, menunggu tinjauan kurator".

- **Archive basis: none.** The Phase 40 search (local dev database read-only, `lib/prot`, the phase reports) found no
  PROT record of galasin / gobak sodor / hadang (only the local DEMO seed "DEMO Gobak Sodor"). "Tentang permainan"
  states only the general shape of the game; the other names ("gobak sodor", "galah asin", "hadang") are listed as NOT
  verified, with no region attributed. Change texts only in `lib/games/galasin/texts.ts`.
- **Files**: `lib/games/galasin/` (pure, no React/DOM): `types.ts`; `rules.ts` (EVERY number: 120 Hz step, zone depth,
  hop 180 ms, bodies and the 70 % hitbox, near-miss 0.025 court widths ≈ 8 px, lines 4 / 5 / 6, per difficulty start
  speed, speed step per lap, speed cap, line spread, the lap each pattern starts, pattern share, feint and reverse
  chances, stars; scoring 10 per line, 100 × lap number per lap, 25 per near-miss, up to 10 per line × semangat;
  semangat drain 0.1 / s and +0.12 per hop; assist × 0.6); `guards.ts` (guard motion); `engine.ts`; `sim-player.ts`
  (the documented `TYPICAL_PLAYER`); `layout.ts`; `texts.ts`; `settings.ts`; `sound.ts`; `from-link.ts`; `random.ts`.
  `components/games/galasin/`: `GalasinGame.tsx` (page: start / run, `?provinsi=`, `?from=`, `?debug=1`),
  `GalasinPlay.tsx` (loop, canvases, the court button, HUD, keys, pause, end screen), `court-art.ts` (static layer),
  `render.ts` (live layer), `figures.ts` (the characters), `StartScreen.tsx`, `InfoSheets.tsx`, `Tutorial.tsx`,
  `use-galasin-sound.ts`. `app/main/galasin/page.tsx`. The province backdrops (sky, landscape, rumah adat silhouette)
  are shared with Dapur Rasa in `components/games/shared/province-backdrop.ts` (moved from `warung-art.ts`).
- **Engine** (tests `tests/games/galasin-engine.test.ts`): fixed step 1/120 s, mulberry32 STATE in the game state
  (cloneable, replayable), no Date / Math.random / DOM. The court is 1 wide; the player stands on the middle axis in
  zone 0 (home) … L (beyond the last line); guard line k lies between zone k − 1 and k. One input = one hop (smoothstep,
  180 ms) to the next zone; an input during a hop is buffered ONCE. Zone L → "Balik!" (the way flips); back at zone 0
  → "Pulang!" (a lap: bonus, speed level + 1, the lines' new patterns). A touch (inner 70 % boxes overlap, checked every
  step, hopping or standing) ends the run. Guards (`guards.ts`) walk at constant speed with a 60 ms plant at each end;
  patterns per line and lap: `sweep`; `feint` (stops 0.25 to 0.5 s somewhere outside the middle band, then goes on);
  `pair` (a wide line with two guards walking the whole line in opposite directions, crossing each other, × 0.7 speed);
  `reverse` (turns back early on the far side, after standing and stamping for 250 ms: the telegraph). Patterns start
  at a difficulty's lap (Mudah 3 / 4 / 5, Sedang 2 / 3 / 3, Sulit 1 / 2 / 2 for feint / pair / reverse), at most one
  pair line per lap, each announced once. Events `hop`, `land`, `cross`, `nearMiss`, `turn`, `lap`, `speedUp`,
  `pattern`, `stamp`, `out`, `over`. Proven by simulation in the tests: every line of every difficulty and pattern, at
  the speed cap (with and without the assist), has a safe hop start within 3 s and ≥ 15 % of the time; a hop started
  when a stamp begins is never touched by that guard.
- **Tuning** (`sim-player.ts`; the test keeps Sedang's median at 50 to 95 s and 2 to 4 laps): the typical player
  looks every 60 ms after a 0.15 to 0.4 s settle, sees a guard's place ± 0.02, predicts its walk (a stopped guard is
  assumed to walk on), notices a stamp 75 % of the time, hops when the predicted clearance is ≥ 0.07 for the touch
  window plus a 0.5 s buffer (both shrink 12 % per second of waiting, down to 35 %), a rash hop 1 % per look after 3 s,
  presses 0.1 ± 0.045 s after deciding. Measured (300 runs per difficulty and province): Mudah median 84 to 90 s, 6 to 7
  laps; Sedang 63 to 66 s, 3 laps (p10 to p90: 2 to 5); Sulit 46 to 53 s, 2 laps. Stars Mudah 800 / 3,500 / 6,000,
  Sedang 400 / 1,300 / 2,300, Sulit 250 / 700 / 1,200 points.
- **Look**: a top-down gobak sodor court in chalk (hand-wobbled strips; a pair line is drawn double) on packed earth in
  the province's colours (`GROUND_LOOKS`, the same earth as the villages' court), "AWAL" / "UJUNG" in chalk; the backdrop
  band with the province's landscape and rumah adat; trees, bushes, a second house and props on wide screens; light =
  day, dark = dusk; static layer redrawn on resize, theme and each lap. Characters (the Phase 38 flat characters, no new
  textures): the player = the user's choice (`useCharacterChoice()`, default when none) in the province's costume, a red
  dotted ring and the "Kamu" tag; guards = the province's costume, genders alternating, the five skin tones, the "alt"
  headwear, arms held out, a side-step cycle (`WALK_FRAMES` 6), the stamp (knee up, surprised); two teammates at the home
  line with the team's ring, cheering on "Pulang!". Each figure has a SPRITE BANK (one bitmap `FlatCanvasCache` per
  quantised pose), so walking guards are drawn as cached images. Juice: hop arc and landing squash, dust puffs, "+points"
  and "Nyaris!", a camera nudge on "Balik!" and a shake on "Mati!" (CSS transforms; none with reduced motion, which also
  thins the particles).
- **Controls and accessibility**: the WHOLE play area is one labelled `<button>` ("Lapangan galasin. Di kotak 2 dari 4.
  Arah: keluar. Tekan untuk melompat…"): pointerdown hops (the press is the timing), Space / Enter hop from anywhere
  except another button or link (key repeat ignored), a screen reader's activation (click with `detail` 0) hops too.
  P / Esc pause; a hidden tab pauses; the tutorial and the sheets pause. A polite live region announces the start, every
  line crossed, near-misses, "Balik!", "Pulang!", speed-ups, new patterns and "Mati!". **"Bantuan waktu"** (start
  screen checkbox): every guard 40 % slower, for keyboard and screen-reader players; the badge shows in the HUD, the run
  is never stored as a best and the end screen says so.
- **Screens**: start (five provinces with a court swatch, Jawa Tengah first, difficulty, Bantuan waktu, the local best
  of the selection, "Mulai main", "Cara bermain", "Tentang permainan"); tutorial (Lompat, Tunggu celah, Pulang,
  `localStorage['games.galasin.tutorialSeen.v1']`); HUD (bust, Skor, Putaran, the Semangat meter `role="meter"`, speed
  ×n, pause); pause; end (stars, score, laps, lines, best near-miss streak, time, the local best
  `localStorage['games.galasin.best.v1']`, "Main lagi", "Ganti provinsi", the "Tentang permainan" card). Settings
  `localStorage['games.galasin.settings.v1']` (province, difficulty, assist). Every storage access in try/catch.
- **Sound** (`lib/games/galasin/sound.ts`, `use-galasin-sound.ts`, tests `tests/games/galasin-ui.test.ts`): the Phase 21
  engine through `import('@/lib/audio/runtime')`, the shared mute key, autoplay rule and `SoundControls`. New sounds in
  `lib/audio/core.ts`: `step` (a foot on hard earth), `whistle` (a pea whistle), `cheer` (a small group's "yeay" with
  claps). A hop = a short whoosh, a landing = a step, near-miss = whoosh + sparkle, the stamp = `stamp` panned to the
  guard, "Balik!" = a bonang note, "Pulang!" = cheer + chime, speed-up = a short whistle, "Mati!" = the long whistle and a
  thud, then the end phrase. A kendang loop (dang / tak) whose tempo follows the guards' speed (92 to 150 bpm), scheduled
  on the game clock. `?debug=1` `renderWav()`.
- **Links**: `/main` card after Dapur Rasa; `GAME_LINK_PROVINCES.galasin` = all five villages; `gameHref` adds
  `provinsi=` for `PROVINCE_GAMES` (Dapur Rasa, Galasin); `?provinsi=` preselects; `?from=` gives "Kembali ke desa" /
  "Kembali ke peta". The intro bumper has five game buttons (one row from `lg`, wrapping rows on tablets, two columns on
  phones with the last spanning both).
- **Villages: "Lapangan Galasin"** (`style: 'lapangan'`, `lib/jelajah/engine/court.ts`, `addCourt` in
  `village-geometry.ts`): a 2.6 × 4.0 m chalk court with 5 lines on an earth patch (flat: y 0.02 / 0.03, above the paths
  at 0.016) and a sign on a post centred 0.45 m in front of the home line. The court has NO collider (the player walks
  over it); the sign's footprint is the spot's only collider and its camera solid. The court's area is the interaction
  target and the "no decor under it" area (`pavilionCollider` → `courtArea`; `gameSpotColliders`). Appended LAST
  (after the warung) to the mesh, colliders and camera solids: everything else keeps its fingerprints. Spots (searched by
  script, validated in `tests/jelajah/court-spots.test.ts`: inside the walkable area, ≥ 0.7 m from every other collider,
  ≥ 0.25 m off the paths, off the plaza, reachable from the spawn on ≥ 2 sides): Aceh (−3.3, 13.6), Sumatera Selatan
  (−8.5, 13), Kepulauan Riau (−7.1, 13), Jawa Tengah (10.7, 0.6, rotated 90°), Sulawesi Selatan (−8.3, 2).
- **Spot signs** (`lib/jelajah/engine/spot-sign.ts`, `lib/jelajah/three/spot-sign.ts`, `createSpotSignTexture`): the
  court's board says "Lapangan Galasin" (light, like a stand sign) and, since Phase 40, the warung's dark name board
  says "Warung Dapur Rasa"; one mesh per sign (a front and a back quad, one draw call), see-through like the rest, not
  in the merged mesh (fingerprints unchanged). Titles from `GAME_SPOT_TITLES` (`lib/games/links.ts`).
- **Debug**: `?debug=1` shows fps and exposes `window.__nlGalasin` (`state()`, `autoplay(on)` = the typical player,
  `hop()`, `freeze()`, `placeGuard(id, x)`, `fps()`, `layout()`, `renderWav()`).
- **Measured** (Phase 40, production builds, headless Chrome + SwiftShader, CPU 4×, overlays hidden): mid-run with the typical player on Sedang, 24.8 fps portrait 390x844 dpr 2, 24.0 landscape 844x390, 12.9 desktop 1440x900 (Dapur Rasa in the same session 13.2 desktop; Egrang 9.6 to 17.6). JS: `/main/galasin` 307.4 KB gzip, 61.4 KB beyond `/main` (+ the shared audio runtime while sound is on). Offline run WAV (Sedang, 120.5 s, 286 cues): peak −4.9 dBFS, no clipping, ≤ 5 voices. Villages with the court (A/B against `main`, CPU 4×, 2 rounds): first views −2.3 % to +7.0 % frame time, looking at the court −3.7 % to +15.6 % (`main` sees empty ground there), +2 draw calls (the two signs), triangles unchanged within 0.2k; `/jelajah/<slug>` JS +6.6 to +7.9 KB. Real phones not measured yet: use `?debug=1`.

## Engklek (Phase 41)

The sixth hosted game (boss's rules, Canva: a 9-box engklek layout; the stone (gacuk) thrown by drag, aim and release;
the two buttons "1 KAKI" and "2 KAKI"; the HUD words "Skor" and "Meleset"; the rest is the owner's design). Public, no
login, records nothing (shared section item 11), 2D canvas drawn in code (no image or audio files, no new dependency).
ALL rules and texts are "Aturan dasar, menunggu tinjauan kurator".

- **Archive basis: none.** The Phase 41 search (local dev database read-only, `lib/prot`, the docs) found no PROT record
  of engklek / sondah / dengklek or another hopscotch game. "Tentang permainan" states only the general shape of the game;
  the other names ("sondah", "dengklek", "sunda manda", "ingkling") are listed as NOT verified, with no region. Change
  texts only in `lib/games/engklek/texts.ts`.
- **Files**: `lib/games/engklek/` (pure, no React/DOM): `types.ts`; `court.ts` (the rows and boxes, where a point lies
  and how far from a line, the trip's path: `rowNeed`, `nextRow`, `topRow`, `pickupRow`, `standPoint`); `rules.ts`
  (EVERY number: 120 Hz step, hop 0.26 s / 0.34 s over the gacuk, turn 0.4 s, bend 0.45 s, the gacuk's radius 0.09 and
  the line's half width 0.035, the throw's flight 0.3 to 6.6 court units and the slide per surface (tanah 15 % ± 25 %,
  pasir 7 % ± 20 %), the provinces' surfaces, BALANCE (early press +0.3, Ambil on one foot +0.3, clean below 0.55,
  rest limit 1.2 s), per difficulty the hold window, its tightening up to box 9, the settle, the aim guide's share, the
  scatter and the stars; "Bantuan waktu" ×1.6 hold, ×0.6 settle, guide ≥ 0.45; sawah 100 + 25 × box; scoring);
  `engine.ts`; `sim-player.ts` (the documented `TYPICAL_PLAYER`); `layout.ts`; `texts.ts`; `settings.ts`; `sound.ts`;
  `from-link.ts`; `random.ts`. `components/games/engklek/`: `EngklekGame.tsx` (page: start / game, `?provinsi=`,
  `?from=`, `?debug=1`), `EngklekPlay.tsx` (loop, canvases, the throw by drag and keys, the two big buttons and
  "Ambil", HUD, pause, end screen), `court-art.ts` (static layer), `render.ts` (live layer), `figures.ts` (the
  characters), `StartScreen.tsx`, `InfoSheets.tsx`, `Tutorial.tsx`, `use-engklek-sound.ts`. `app/main/engklek/page.tsx`.
  The chalk line (`components/games/shared/chalk.ts`, moved from Galasin's court-art, unchanged) and the province
  backdrops are shared.
- **Court** (court units, a box is 1 × 1): rows 1, 2, 3 single (boxes 1, 2, 3), row 4 double (4 left, 5 right), row 5
  single (6), row 6 double (7, 8), row 7 the head ("gunung", box 9, a half disc of radius 1). Home is behind the base line.
- **Engine** (tests `tests/games/engklek-engine.test.ts`): fixed step 1/120 s, mulberry32 STATE in the game state
  (cloneable, replayable), no Date / Math.random / DOM. A turn: the `throw` input (angle from straight up, power 0 … 1)
  flies 0.55 s, lands, slides 0.35 s (seeded slide and scatter); the gacuk must REST fully inside the target box (its
  radius plus the line's half width from every line), else Meleset (`line`, `box`, `out`). Then the trip: each "1
  KAKI" / "2 KAKI" hops one row; a single box needs 1 KAKI, a double row and the head 2 KAKI, home 2 KAKI; the gacuk's
  single box or the head is jumped over (a longer hop); a double row holding the gacuk takes ONE foot in the free box
  (2 KAKI there = stepping on the gacuk). The player turns at the top (the head; row 7-8 when the gacuk lies in the
  head), and on the way back "Ambil" at the row before the gacuk (above it; below it for the head) picks it up; a hop
  instead steps on it (`gacuk`) or leaves it behind (`wrong`). Home with the gacuk = the box is cleared, the target moves
  up. Balance on one foot: wobble = penalty + (stance / (settle + hold))², a press inside the settle is too early (not
  executed, +0.3), 1 = the foot goes down (`balance`); on two feet the penalty drains and the player may rest (longer
  than 1.2 s loses the no-rest bonus). A Meleset ends the turn (the target stays); 3 end the game. After box 9 the bonus
  "Sawah": one throw (no guide, scatter 0.3); the box it rests in fully becomes the player's sawah (a flag). Events
  `throw`, `gacukLand`, `gacukRest`, `hop`, `land`, `early`, `turn`, `ready`, `ambil`, `picked`, `meleset`, `clear`,
  `target`, `sawahStart`, `sawah`, `over`.
- **Tuning** (`sim-player.ts`; the test keeps Sedang's median at 2.4 to 4 min and 5 to 7 boxes, Mudah's "all 9" at 30
  to 70 %, Sulit's under 10 %): the typical player aims 3 to 7 s at the box's centre with an angle error of 0.045 rad and
  a distance error of 6 % (a full guide makes them 80 % / 40 % smaller), does not know the slide at first and learns 60 %
  of it per throw; presses 0.32 ± 0.13 s after the settle, 2 % too early, 1.2 % lapses (0.4 to 1.4 s), rests on two feet
  30 % of the time (0.6 to 2.2 s), 0.6 % wrong buttons (3 % on the tricky hops: one foot next to the gacuk, after a jump
  over it), forgets Ambil 2 %. Measured (300 games per difficulty and province): Mudah median 2.9 to 3.0 min and 8 to 9 boxes, all 9 in 47 to 56 % of games; Sedang 2.6 to 2.7 min and 6 to 7 boxes (p10 to p90: 3 to 9), all 9 in 19 to 31 %; Sulit 2.1 to 2.2 min and 4 to 5 boxes, all 9 in 2 to 5 %. Stars Mudah 900 / 2,100 /
  2,600, Sedang 700 / 1,550 / 2,300, Sulit 550 / 1,150 / 1,650 points.
- **Look**: the court drawn by hand in chalk ("kapur") on the packed earth of the province (Aceh, Sumatera Selatan,
  Jawa Tengah) or in charcoal ("arang") on the light sand (Kepulauan Riau, Sulawesi Selatan), the box numbers in the
  same chalk, the province's backdrop band and rumah adat, props; light = day, dark = dusk. Portrait phones, tablets
  and desktop: the court upright (`up`); landscape phones: the court lies sideways (`right`, base line on the left), so a
  box stays ≥ 44 px. The gacuk is a terracotta tile shard (shadow while flying). The target box glows softly while
  aiming. Characters (the Phase 38 flat characters, no textures): the player = the user's choice in the province's
  costume with the red dotted ring; three friends of the same province watch at the side, cheer on a cleared box and
  gasp (hands to the cheeks) at a Meleset. New poses in `lib/character/flat/poses.ts` on the existing IK: `oneFootPose`
  (the lifted foot out to the side so it shows beside a sarong; the wobble tips the figure and sways the arms),
  `landPose`, `hopPose`, `bendPose`, `throwPose`, `footDownPose`, `gaspPose`; the turn mirrors the figure. Sprite banks
  as in Galasin (one cached bitmap per quantised pose; the one-foot sway has 10 frames a cycle). The wobble meter over the
  player on one foot: green, amber, red AND its length with a cream tick at the clean limit (not colour alone). Juice:
  the landing squash, chalk (or sand) dust, "+points", banners, a shake on Meleset; reduced motion: no shake, no squash,
  a third of the particles.
- **Controls and accessibility**: while aiming, the whole court is a focusable `role="application"` area: drag back
  anywhere (slingshot: the pull's direction and length) and release; keys: ← → aim (± 0.025 rad), hold Space (the
  power runs up and down over 2.4 s), release throws; since Phase 42 also ↑ ↓ change the power in steps of 0.05
  (`KEY_POWER_STEP`, shown by the aim guide) and Enter throws with it (the Space cycle stays). The two big buttons "1 KAKI" / "2 KAKI" are always at the bottom
  (disabled outside the trip); "Ambil" appears between them when needed. Keys A / 1 = 1 KAKI, S / 2 = 2 KAKI, Space =
  Ambil; P / Esc pause; a hidden tab, the tutorial and the sheets pause. The polite live region announces the target,
  the throw's result, every row with what the next row needs ("Di kotak 2. Berikutnya: 1 KAKI."), the turn, Ambil, each
  Meleset with its cause and count, the cleared boxes and the sawah. **"Bantuan waktu"**: a wider balance window and the
  aim guide on every difficulty; never stored as a best, the end screen says so.
- **Screens**: start (five provinces with a court swatch and the surface, Jawa Tengah first, difficulty, Bantuan waktu,
  the local best, "Mulai main", "Cara bermain", "Tentang permainan"); tutorial (Lempar gacuk, 1 KAKI / 2 KAKI, Ambil
  gacuk; `localStorage['games.engklek.tutorialSeen.v1']`); HUD (bust, "Skor", "Meleset n/3" with three marks, the
  target box, pause); pause; end (title by reason, stars, Skor, boxes cleared, sawah, best streak, time, the local best
  `localStorage['games.engklek.best.v1']`, "Main lagi", "Ganti provinsi", the "Tentang permainan" card). Settings
  `localStorage['games.engklek.settings.v1']` (province, difficulty, assist). Every storage access in try/catch.
- **Sound** (`lib/games/engklek/sound.ts`, `use-engklek-sound.ts`): the Phase 21 engine through
  `import('@/lib/audio/runtime')`, the shared mute key, autoplay rule and `SoundControls`. New sounds in
  `lib/audio/core.ts`: `gacuk` (the stone's click; `v` 1 picked up), `slide` (a scrape, shorter on sand), `plok` (a soft
  landing; `v` 1 two feet), `aduh` (two gentle falling notes, no voice). A throw = a whoosh, the landing click and slide,
  a hop = a tiny whoosh, the landing = plok, too early = a soft tak, the turn = a bonang note, a clear = the friends'
  cheer and a chime, Meleset = aduh (and a thud when the foot goes down), the sawah = a sparkle and a cheer, the end =
  the gong and a phrase. Music: a light gamelan loop (saron in pelog bem over kendang dang / tak, 100 bpm) on the game
  clock. `?debug=1` `renderWav()`.
- **Links**: `/main` card after Galasin; `GAME_LINK_PROVINCES.engklek` = all five villages; `gameHref` adds `provinsi=`
  (`PROVINCE_GAMES`); `?provinsi=` preselects; `?from=` gives "Kembali ke desa" / "Kembali ke peta". The intro bumper has
  six game buttons (one row at 1440x900, three tidy rows of two on phones).
- **Villages: "Lapangan Engklek"** (`style: 'engklek'`, `lib/jelajah/engine/engklek-court.ts`, `addEngklekCourt` in
  `village-geometry.ts`): the court in chalk (boxes 0.55 m: 1.1 × 3.85 m) on an earth patch, flat (y 0.02 / 0.03), and the
  Galasin court's sign 0.45 m in front of the base line ("Lapangan Engklek", `spotSignFrame`). No collider except the
  sign (also its camera solid); the area is the interaction target and the "no decor" area. Appended LAST (after the
  Galasin court) to the mesh, colliders and camera solids: everything else keeps its fingerprints. Spots (searched by
  script, validated in `tests/jelajah/engklek-spots.test.ts` like the Galasin court, plus ≥ 0.7 m from every other game
  spot's area): Aceh (2.6, 13.1), Sumatera Selatan (−2.8, 13.7), Kepulauan Riau (2.6, 13.1), Jawa Tengah (−9.8, 9.3),
  Sulawesi Selatan (−8, 13.1, rotated −90°).
- **Debug**: `?debug=1` shows fps and exposes `window.__nlEngklek` (`state()`, `autoplay(on)` = the typical player,
  `input(i)`, `throwAt(box, offset)`, `setTarget(box)`, `toSawah()`, `fps()`, `layout()`, `renderWav()`).
- **Measured** (Phase 41, production builds, headless Chrome + SwiftShader, CPU 4×, overlays hidden): a trip by the typical player on Sedang, 29.0 fps portrait 390x844 dpr 2, 24.9 landscape 844x390, 13.7 desktop 1440x900 (Galasin in the same session 24.6 / 24.4 / 12.9). JS: `/main/engklek` 313.6 KB gzip, 67.6 KB beyond `/main` (+ the shared audio runtime while sound is on). Offline game WAV (Sedang, 198.4 s, 656 cues): peak −5.2 dBFS, no clipping, ≤ 8 voices. Villages with the court (A/B against `main`, CPU 4×, 2 rounds): first views −3.4 % to +3.3 % frame time, looking at the court −5.1 % to +11.2 % (`main` sees empty ground there), +1 draw call (the sign), triangles within ± 0.3k; `/jelajah/<slug>` JS −1.0 to −3.0 KB (the light character entries). Real phones not measured yet: use `?debug=1`.

### Engklek onboarding and retune (Phase 43)

Boss's playtest: first-time players did not understand the throw and which button to press; Mudah was too hard.

- **Guided first turn** (`NewGame.guided`, `GameState.practice`): the first game in a browser starts with a coach
  (`Coach` in `EngklekPlay.tsx`): an animated hand pulls back from the gacuk ("Tarik ke belakang, lalu lepas"; static with
  reduced motion), then "Tekan tombol yang menyala" during the trip (in portrait a narrow card in the top-left grass so
  boxes 7 to 9 stay visible). A "Latihan" badge; a Meleset in practice is explained ("Latihan: tidak dihitung. Coba
  lagi!"), not counted, and the same box is retried; clearing box 1 ends practice (event `practiceDone`). "Lewati panduan"
  (44 px) skips it. Remembered in `localStorage['games.engklek.guidedSeen.v1']` (the reset clears it); "Main dengan
  panduan" in "Cara bermain" replays it. The three tutorial cards show only when the guided turn does not.
- **Hints**: a line above the buttons always says what comes next (`HINT`: where to throw, "Berikutnya: 1 KAKI ke kotak
  …", the sawah, the flight); the needed button glows (a static gold ring and shadow, `data-glow`) at once on Mudah,
  after 2 s on Sedang, never on Sulit (`DifficultyRules.hint` 0 / 2 / null).
- **Easier Mudah and Sedang** (`rules.ts`): Meleset 5 / 4 / 3 (`meleset`, `melesetLimit(d)`; the HUD shows that many
  marks, the end title "Lima / Empat / Tiga kali meleset"); Mudah picks the gacuk up by itself (`autoAmbil`, event
  `ambil` with `auto`); balance window Mudah 1.92 s (+20 %), Sedang 1.21 s (+10 %); aim guide Mudah full (was 0.7), Sedang 0.6 (was 0.3);
  Sedang tightens more towards box 9 (`tighten` 0.3 → 0.55) so its median stays 8 boxes. Sulit unchanged. The rules sheet follows each difficulty.
- **Tuning** (300 games per difficulty and province): Mudah all nine boxes in 94 % of games (was 52 %; the spec's ~75 %
  is not reachable with all the requested helps: Meleset 5 alone gives 84 %, see the Phase 43 report), Sedang median 8
  boxes (p10 to p90: 5 to 9; all nine 38.5 %, 3.2 min), Sulit identical (median 5, all nine 2.9 %). Star thresholds
  unchanged (Mudah stars now 0 / 3 / 42 / 55 %, Sedang 2 / 16 / 43 / 38 %).

### Costume loading and the visited village (Phase 41)

- **Per-province costumes** (`lib/character/flat/costumes/index.ts`): only `plain` is in the core (the avatars' outfit,
  the fallback and the neutral placeholder); each province's costume is its own chunk (`FLAT_COSTUME_LOADERS`,
  `loadFlatCostume(s)`). A character built before its costume arrived wears the plain outfit and is marked `placeholder`
  (same parts box, no layout shift); `refreshFlatCharacter` builds it again once the costume is there. The canvas games
  call it per frame in their blink step (Engklek, Galasin, Gasing, Egrang, Dapur Rasa; the figure caches are emptied);
  `FlatCharacter` (SVG) uses `useFlatCostumes()` (`components/character/use-flat-costumes.ts`, `useSyncExternalStore`):
  the server and the hydrating render show plain unless the costume was registered at import time
  (`costumes/all.ts`: ONLY tests and the dev gallery; a test forbids it anywhere else and forbids static imports of a
  province's costume module). Games preload what they need (the start screen's bust loads the province; Gasing and
  Egrang load both players' costumes when they build them; Dapur Rasa a guest's on arrival).
- **The costume follows the village**: `villageProvince(provinsi, from)` (`lib/games/links.ts`): `provinsi=<slug>` or
  `from=jelajah-<slug>` of one of the five villages, else null. Gasing (player; default Kepulauan Riau), Congklak (player
  1; default Sumatera Selatan) and Egrang (the player's racer; default the variant's province) wear that village's
  costume; from `/main` the defaults stay. Opponents: Gasing's and Congklak's are seeded from the OTHER provinces;
  Egrang's computer keeps the variant's costume. Engklek, Galasin and Dapur Rasa are set in the chosen province anyway.
  Tests `tests/character/flat-costume-loading.test.ts`.
- **Light entries** (Phase 41): games and pages import `@/lib/character/flat/canvas` (canvas games: building, IK, the
  ready poses, the canvas renderer, the costume store) or `@/lib/character/flat/svg` (`FlatCharacter`: building, the SVG
  model, the boxes, the poses, the store); the Engklek poses are `@/lib/character/flat/hop-poses`; the full
  `@/lib/character/flat` index is for tests and the dev gallery. Importing the full index pulled every renderer into
  every game's shared chunk.
- **JS** (Phase 41, gzip transfer with the game started, `main` → branch): Gasing 292.7 → 293.7 KB, Congklak 285.5 →
  285.1, Galasin 307.4 → 307.8, Dapur Rasa 317.4 → 317.6, Egrang 316.5 → 316.3. The flat library chunk went from 14.1 KB
  (all costumes) to 7.9 KB (canvas) / 8.4 KB (svg), but a game that shows two provinces loads two costume chunks (about
  4 to 5 KB) that compressed better together, so Gasing and Congklak stay +18.6 / +17.4 KB over their pre-Phase-40 size
  (target +15 KB: Phase 41 report, deviations). **Accepted (owner, Phase 42): the JS budget for Gasing and Congklak is
  now +19 KB gzip over their pre-Phase-40 size**, because both show two provinces (the opponent from another province).

## Lagu Daerah (Phase 42)

The seventh hosted game: a rhythm game on regional songs, data-driven (a song is a data file in not angka). Public, no
login, records nothing (shared section item 11), 2D canvas drawn in code, sound synthesized (no image, audio or song
files, no new dependency). Rules and texts are "Aturan dasar, menunggu tinjauan kurator".

- **SONG RIGHTS RULE (owner, fixed)**: only songs the project has cleared go into the game. Phase 42 has exactly ONE:
  "Cublak-Cublak Suweng" (Jawa Tengah; traditional, often attributed to Sunan Giri, no living author). Never add another
  song, not even as a placeholder melody or lyric; the other provinces show "Lagu segera hadir" (no title, no melody).
  Every song carries title, province, origin, meaning, "Tradisional / NN" (or a living author only with written
  permission), an attribution only as "sering dikaitkan …" (never stated as certain), the melody's source, who checked
  it, the rights and a curator status (`menunggu tinjauan` | `sedang ditinjau` | `disetujui`). Cublak-Cublak Suweng's
  melody was written from memory (no recording, arrangement or songbook) and is marked **"Melodi perlu dicek oleh
  pemusik/kurator"** in the data, on "Tentang lagu" and in the report. `tests/games/lagu-daerah-songs.test.ts` fails when
  the catalogue holds anything else.
- **Format for the content team**: `docs/lagu-daerah/FORMAT.md` (Indonesian): the text submission (header lines, `[Bait]`,
  `not:` / `lirik:` pairs), not angka (1–7, `.5` lower / `1.` or `1'` higher octave, `.` rest, `-` hold, `[3 5]` notes
  sharing one beat, `|` bar lines checked against the time signature, a short pickup / last bar only where the line has
  no bar line), lyrics (syllables split by `-`, `_` = melisma, one syllable per sounding note), a worked example, the
  error messages, and the checklist (rights, origin, who checked the melody, lyrics, meaning, tests). A submission text
  is turned into a song file's data with `parseSubmission()` (`lib/games/lagu-daerah/submission.ts`, errors with the
  text's line numbers); the game itself never parses submissions.
- **Files** `lib/games/lagu-daerah/` (pure, no React / DOM): `types.ts`; `notangka.ts` (tokenizer, `parseNotLine`,
  `parseLyricLine`, `alignLyrics`, `parseKey`, `noteHz`: equal temperament, do from C4); `schema.ts` (`validateSong`,
  `compileSong`: notes with absolute time, karaoke lines, sections); `submission.ts`; `songs/` (`cublak-cublak-suweng.ts`,
  `index.ts` the catalogue); `chart.ts`; `rules.ts` (EVERY number); `engine.ts`; `clock.ts`; `calibration.ts`;
  `sim-player.ts`; `sound.ts`; `layout.ts`; `texts.ts`; `settings.ts`; `from-link.ts`; `random.ts`.
  `components/games/lagu-daerah/`: `LaguDaerahGame.tsx` (page: select / song, `?provinsi=`, `?from=`, `?debug=1`),
  `SongSelect.tsx`, `LaguPlay.tsx` (loop, three canvases, HUD, karaoke, pads, keys, pause, end screen), `stage-art.ts`
  (static: backdrop, pendopo, gong stand, highway, the instruments), `render.ts` (the stage layer, redrawn only when a
  pose changes; the highway layer every frame), `figures.ts`, `CalibrationSheet.tsx`, `InfoSheets.tsx`, `Tutorial.tsx`,
  `use-lagu-sound.ts`. `app/main/lagu-daerah/page.tsx`.
- **Song "Cublak-Cublak Suweng"**: 4/4, 96 bpm, Do = C, one verse (7 lines, 49 sung notes) played three times (Bait,
  Ulang 1, Ulang 2). Phase 42: 9 bars, 108 beats, 67.5 s; **since Phase 43 the content team's submission** (A4, see
  "Lagu Daerah on phones (Phase 43)"): one note per beat, each line's pickup completing the previous line's last bar,
  14 bars, 168 beats, 105 s after a 4-beat count-in.
- **Charts** (`chart.ts`, deterministic): Mudah 2 lanes, notes on strong beats (1 and 3) or of 2 beats and more, ≥ 0.55 s
  apart (48 hits; Phase 43 melody 75); Sedang 3 lanes, every note except an off-beat note repeating the previous pitch
  and (Phase 43 addendum, `ModeRules.weakDrop` 0.5) half of the weak-beat notes (beats 2 and 4), deterministic, never two
  dropped notes in a row and never a lyric line's first note (129; Phase 43: 117 = 79.6 % of Sulit, `mostNotes`); Sulit 4 lanes, all notes, notes of ≥ 1.5 beats are holds
  (147, 6 holds; Phase 43: 147, 12 holds); Mode dengar 1 lane, every strong beat (54; Phase 43: 84). Lanes follow the
  contour: the pitch's place in the charted range picks the lane (higher → right), a step up / down moves at least one
  lane when it would stay, a repeat stays, a hold keeps its lane free; `laneOverrides[mode][note index]` places notes by
  hand.
- **Judging** (`engine.ts`, `rules.ts`): a tap takes the earliest pending note of its lane within ±150 ms: ±50 ms "Pas!"
  (100), ±100 ms "Bagus" (60), else "Meleset"; a note not tapped by +150 ms is missed; a stray tap costs nothing (the
  lane still sounds, softly). Holds: let go within 120 ms of the end = "tahan" (+40), earlier = "lepas". Combo bonus
  +10 % per 10, at most +50 %. Accuracy: Pas 1, Bagus 0.7, Meleset 0 (a hold's end is one more item). "Semangat" (the
  audience) starts at 0.7, rises on good taps, falls on misses (Sedang and Sulit −0.085, an early let-go −0.05); on Sedang
  and Sulit an empty meter ends the song ("Coba lagi"), Mudah and Mode dengar never go below 0.08. Stars by accuracy:
  Mudah / Mode dengar 50 / 75 / 94 %, Sedang 64 / 83 / 93 %, Sulit 58 / 74 / 85 % (Phase 43 addendum, for the submitted
  melody and Sedang's 117 notes; Phase 42: 60 / 82 / 91, 55 / 72 / 83).
- **Timing** (`clock.ts`, `use-lagu-sound.ts`, `LaguPlay.tsx`): ONE song clock. Its source is the AudioContext's time AS
  HEARD (`getOutputTimestamp`, smoothed; else `currentTime` − output latency) while sound is on, performance.now() while
  it is off (`rebaseClock` keeps the song position when that changes). Backing and guide are scheduled 0.25 s ahead at
  `timeAt(clock, songTime)`; a frame draws the song time of the moment it reaches the screen; a tap is judged at its own
  event timestamp mapped to song time minus the device offset (`tapOffsetMs`: the stored calibration, else touch +30 ms,
  mouse / keyboard 0, as Egrang Batok) and its sound plays at once. The engine trails the real song time by 30 ms, so a
  tap whose event arrives a frame late still finds its note. Pause: the clock stops, everything scheduled is cancelled
  (`cancelPending`) and a held lane is let go; resume: three kendang taps of countdown (the clock stands still before its
  new anchor) and the song goes on exactly where it stopped. A hidden tab pauses.
- **Kalibrasi** (`calibration.ts`, `CalibrationSheet.tsx`): 4 beats to listen, 8 to tap (100 bpm), median tap − heard beat
  (≥ 5 matched, spread ≤ 90 ms, clamped −120 … +250 ms), stored in the settings (`offsetMs`), replaces the touch default
  for every input; "Hapus kalibrasi".
- **Tuning** (`sim-player.ts`, the documented `TYPICAL_PLAYER` and `INPUT_PROFILES`: timing bias / spread per input type
  after the default compensation (touch 12 ± 31 ms, mouse 10 ± 28, keyboard 6 ± 26), × 1.15 / 1.35 on crowded passages,
  × 1.1 / 1.4 with three / four lanes, 2 % single lapses, 0.6 % per note a lapse streak of 4 to 12 notes, a wrong lane 0.6
  / 1.4 / 4.5 % with 2 / 3 / 4 lanes, 10 % of holds let go early). Measured (300 songs, touch): Sedang accuracy median
  87.4 % (p10 to p90: 76 to 92), 87 % of songs finished; Sulit median 78.8 %; Mudah 92.1 %. The tests keep Sedang at 85
  to 92 % and 75 to 95 % finished, Sulit at 70 to 80 %. Phase 43 (the submitted melody, 300 songs): Sedang 88.6 % (76.5
  to 92.6), 82 % finished; Sulit 80.6 %; Mudah 92.0 %; the Sulit band is 72 to 82 % (owner question, Phase 43 report).
  Phase 43 addendum (Sedang 117 notes): Sedang 88.3 % (78.1 to 93.1), 87 % finished, stars 0 / 1 / 2 / 3 = 2 / 21 / 56 /
  21 %; Sulit unchanged.
- **Look**: the province's shared backdrop (sky, landscape, rumah adat) and a pendopo in code (raised floor, four posts, a
  stepped roof), a gong on its stand that swings and shimmers at every section's end; the player (the user's flat
  character in the province's costume) sings and nods on the beat, strikes with the hand on the hit lane's side, is
  surprised after a miss, cheers or is disappointed at the end; four audience members clap on the beat (the hands meet on
  every beat). Portrait: the stage on top, the highway below; landscape phones: stage left, highway right; wide: the
  stage fills the background, the highway in front. The highway: lanes with the instruments drawn in code at the bottom
  (gambang, bonang, saron, siter; the kendang in Mode dengar), notes labelled with their not angka digit and octave dots
  (colour is never the only cue), hold tails, beat and bar lines, lane flashes, sparkles, the judgement word, "n kombo!".
  Reduced motion: no swing, no pop growth, no clapping cycle, a third of the sparkles. Light = day, dark = dusk.
- **Controls and accessibility**: lane pads (DOM buttons over the instruments, ≥ 48 px wide and 52 px tall) with the
  instrument and key on a dark label; keys D F J K and 1–4 (3 lanes: D, F or J, K; 2 lanes: F, J); Space, P or Esc
  pause. The canvases are decorative (`aria-hidden`); the HUD (Skor, Kombo, Ketepatan, the "Semangat" `role="meter"` with
  a low mark), the karaoke line (the current syllable highlighted AND underlined; lyrics on / off) and a polite live
  region (start, sections, combo milestones 10 / 25 / 50 / 75 / 100 / 150, "Semangat menurun!", pause, the end) carry the
  information. **Mode dengar**: one big button (also Enter), tap on the strong beats with the kendang; the suling carries
  the melody louder; never ends early.
- **Screens**: select (provinces: Jawa Tengah with its song, four "Lagu segera hadir" cards that are not controls;
  `?provinsi=` of a province without a song shows a note; the difficulty; "Tampilkan lirik"; "Mode dengar"; the
  calibration; the local best; "Mulai main", "Cara bermain", "Tentang lagu"); tutorial (Lihat jalur, Ketuk saat pas,
  Kalibrasi; `localStorage['games.lagu-daerah.tutorialSeen.v1']`); HUD; pause (with "Pilih lagu"); the countdown; end
  (stars, Skor, Ketepatan, Kombo terbaik, Pas / Bagus / Meleset, the local best `localStorage['games.lagu-daerah.best.v1']`
  per song and mode, never for a failed song; "Main lagi", "Pilih lagu", "Tentang lagu" and the "Tentang lagu" card with
  the curator mark). Settings `localStorage['games.lagu-daerah.settings.v1']` (province, song, difficulty, lyrics, Mode
  dengar, `offsetMs`). Every storage access in try/catch.
- **Sound** (`sound.ts`, `use-lagu-sound.ts`, the Phase 21 engine): a tap plays the note's pitch in its lane's instrument
  (the player plays the melody); a soft suling guide plays every sung note and fades out when the player hits it (a
  missed note is still heard); kendang dang / tak on beats 1 / 3, soft claps on 2 and 4, four taks of count-in, a gong at
  every section's end, a cheer (finished) or two falling bonang notes ("Coba lagi"). New sounds in `lib/audio/core.ts`:
  `gambang` (a wooden bar: partials 1, 3.93, 9.2, a padded knock), `suling` (a bamboo flute: sine with 2nd / 3rd
  harmonic, breath noise, a chiff, a late vibrato), `clap`. `planSounds` is the one planner for live scheduling and the
  offline cue sheet (`roundCueSheet`).
- **Links**: `/main` card after Engklek; `lagu-daerah` in `JELAJAH_GAMES` (`GAME_LINK_PROVINCES` empty: no village spot)
  and `PROVINCE_GAMES` (`provinsi=`); `LINK_ONLY_PROVINCES['lagu-daerah'] = ['jawa-tengah']`: the Jawa Tengah village's
  2d tier and its screen-reader list carry "Lagu Daerah: Main Lagu Daerah" (`<Link prefetch={false}>`, no prefetch;
  `from=jelajah-jawa-tengah` gives "Kembali ke desa"); the 3D scene has no spot or prompt. The intro bumper shows seven
  game buttons (two columns on phones with the last spanning both, three columns from `md` with the last spanning the
  row, one row from `xl`); the game scene uses `SceneLayout quick` and settles within about 0.45 s (`QUICK_SETTLE_S`).
- **Debug**: `?debug=1` shows fps and the clock source and exposes `window.__nlLagu` (`state()`, `chart()`,
  `autoplay(on, 'touch' | 'mouse' | 'keyboard' | 'perfect')`, `tap(lane)`, `clock()`, `fps()`, `layout()`, `hits()`,
  `renderWav('hits'?)`).
- **Measured** (Phase 42, production builds, headless Chrome + SwiftShader, CPU 4×, overlays hidden): a Sedang song by
  the typical player 21.5 fps portrait 390x844 dpr 2, 19.6 landscape 844x390, 10.7 desktop 1440x900 (Engklek in the same
  session 21.4 / 19.3 / 10.5; with full-size stage and highway layers it was 18.2 / 15.8 / 8.7). JS: `/main/lagu-daerah`
  317.4 KB gzip, 71.4 KB beyond `/main` (+ the shared audio runtime while sound is on); the other pages +0.1 to +1.2 KB.
  Offline round WAV (77.8 s, 266 cues): peak −4.5 dBFS, 0 clipped samples, at most 10 voices (cap 24); a perfect Sulit
  round's 147 hit onsets all found, mean +8.5 ms and at most +19.8 ms after the chart times (the onset detector's own
  bias on single notes is +0.3 to +8.5 ms; the cues sit exactly on the chart times). The bumper's game scene settles in
  377 to 577 ms (`main`: about 1,030 ms). Real phones not measured yet: use `?debug=1`.

### Lagu Daerah on phones (Phase 43)

Boss's playtest on a phone: "Lagu selesai!" right after "Mulai main" without the song playing, "Main lagi" did nothing,
no sound on Sedang and Sulit, and the timing felt off. Reproduced in mobile emulation with a phone-audio shim (a context
that starts suspended, says "running" while its time stands still, stale or zero output timestamps; Phase 43 report).
Root cause: the Phase 42 clock anchored a new song on audio time while it believed it ran on performance time, and the
next rebase moved the song forward by the time the page had been open, so it ended at once; the song's sounds were
requested only when the engine was already live (never on a phone, whose context starts inside the first tap), so the
first song was silent (`prepare()` now always requests them); a stale output timestamp read seconds ahead.

- **Audio timeline guard** (`lib/games/lagu-daerah/audio-clock.ts`, pure): fed samples of the context (state,
  currentTime, output timestamp, latencies) with their performance.now() moment. `ready()` = "running" AND the time
  advanced over `AUDIO_GUARD.READY_MS` 100 ms at ≥ half the wall rate; `healthy()` = it moved within 250 ms; the heard
  time comes from the output timestamp only when it agrees with currentTime − latency within 0.15 s and is younger than
  400 ms (`stampUsable`), else currentTime − base − output latency; smoothed (snap above 30 ms).
- **Conductor** (`conductor.ts`, pure; tests `tests/games/lagu-daerah-audio-clock.test.ts`, `lagu-daerah-phone.test.ts`):
  owns the song clock. Phases `waiting` → `running` → (`stalled`) → `over`. Audio time while the player wants sound (on,
  starting or blocked), performance time when muted or unsupported. Starts on audio only when `ready()`; after
  `PROMPT_AFTER_MS` 350 ms of waiting the page shows **"Ketuk untuk mulai suara"** (`data-testid=lagu-sound-prompt`,
  `data-prompt="start"`, the whole play area; a tap calls `session.wake()`). A source that jumps forward (more than
  0.25 s faster than real time) or back is absorbed, so the song never jumps; the engine is never stepped past the real
  progress. No progress for 500 ms while playing → `stalled`: **"Suara terhenti — ketuk untuk lanjut"**; it goes on after
  a tap AND a ready context, with the three-beat resume countdown. The end needs real progress. "Main lagi", "Main
  ulang" and "Pilih lagu" build a new conductor (a full reset).
- **Audio** (`lib/audio/`): `session.wake()` inside a tap (pointerdown) turns a blocked or starting session on, resumes
  a suspended or iOS "interrupted" context, replaces a closed one (`getEngine` recreates it); visibilitychange and
  pageshow re-resume. `MAX_VOICES_TOUCH` 12 on `(pointer: coarse)` devices (`voiceCapForDevice`, 24 elsewhere, the
  oldest stolen first); every node of a finished voice is disconnected (panner, reverb send, the bend connection), so
  the graph does not grow over a song; on low-end devices (`isLowTier`: `deviceMemory` ≤ 4 or ≤ 4 cores; `?lite=1` / `0`
  forces it) the backing plays only its minimal layers (count-in, the dang on each bar, the guide, the gongs; no claps,
  no tak on beat 3: `planSounds(..., { lite })`).
- **Input**: pointerdown only (no click, no touchstart double count), `touch-action: none`, the event's timeStamp mapped
  to the audio clock. **Calibration suggestion**: on a touch device that never calibrated, the select screen offers it
  once ("Main di layar sentuh?", "Kalibrasi sekarang" / "Nanti saja";
  `localStorage['games.lagu-daerah.touchCalSuggested.v1']`, `shouldSuggestCalibration`).
- **Fewer long tasks**: a spark pool (no allocation per hit), memoised poses, the figure sprites prewarmed at idle, and
  `bakeFirst` in the flat-character canvas cache (the first draw of a pose is baked at once).
- **Diagnostics** (`?debug=1` only; `diagnostics.ts` pure, `components/games/lagu-daerah/Diagnostics.tsx`): "Info suara
  (debug)" = context state, sample rate, base / output latency, the timestamp in use, active voices and the cap, long
  tasks, tap → sound, the clock phase and the last 20 audio and clock events. **"Salin info"** copies it all as plain
  text (no personal data: the user agent's platform part and the numbers); where the clipboard is refused the text is
  shown selected for a manual copy. For a tester on a real phone: open `/main/lagu-daerah?debug=1`, play, tap "Salin
  info", paste it into a message.
- **Melody (A4)**: the content team's submission `docs/lagu-daerah/submissions/cublak-cublak-suweng.txt` (a published
  pianika not angka, Tribun Jateng 2023, checked against Portal Pati; rewritten into the format by the team) was imported
  with `parseSubmission()`: melody, lyrics, `melodySource` and the variants (they name the new lyrics) from the file; the
  other metadata kept. A test parses the file and requires the song to equal it (never "corrected" by the developers).
  "Dicek oleh" is empty, so "Melodi perlu dicek oleh pemusik/kurator" and "menunggu tinjauan" stay. Charts regenerated;
  Sedang and Sulit stars moved to keep the Phase 42 star shares (Sedang 60 / 83 / 92, Sulit 58 / 74 / 85). The new
  melody has no off-beat notes, so Sedang and Sulit charted the same 147 notes; the addendum (owner) drops half of
  Sedang's weak-beat notes: 117 notes, stars 64 / 83 / 93 (Sulit: 147 notes, 4 lanes and 12 holds).
- **Measured** (Phase 43, production builds, `main` and the branch interleaved, headless Chrome, 390x844 dpr 3, touch,
  CPU 6×, the phone-audio shim, 20 s per scenario, no taps): with a context suspended until the first tap, `main`
  started 1 buffer source (the silent unlock) in every scenario, the branch 70 to 92 (Mudah; also with stalled, zero or
  missing output timestamps, an iOS interruption, a hidden tab); 75 s on the select screen then "Main ulang": `main`
  jumped 70.3 s and ended "Lagu selesai!" at once, the branch played on from 0; "Main lagi" after "Coba lagi" starts a
  full new song on both. Long tasks while the typical player plays (4 rounds each, the same session): Sedang 15.7 →
  16.8 per 5 s, Mudah 12.3 → 13.1 (the branch plays every sound, `main` too in this run: no gain from the long-task
  work in emulation; the target was not met). Real phones not measured yet: use `?debug=1` and "Salin info".

## Brand, navbar and the Jelajah login gate (Phase 18)

- **Brand**: `lib/brand.ts` has `SITE_NAME` ("Nusantara Legacy"), `SITE_TAGLINE`, `SITE_DESCRIPTION` and
  `SITE_NAME_WORDS` (the landing hero's two lines). Navbars, footer, landing page, auth layout and forms, admin
  header and sidebar, calendar, the old `/landing-page/1` and `/2` (removed in Phase 33), metadata (title, description, Open Graph) and
  the bumper all read it. `<html lang="id">`. `tests/config/brand.test.ts` fails if "Nusantara Virtual" appears in
  `app/`, `components/`, `lib/` or `public/`. "Tur Virtual" is a feature name, not the brand. Since Phase 27 the name is
  shown as the logotype (see "Visual identity (Phase 27)").
- **Navbar links** (`components/ui/nav-links.ts`, one list for every menu): app navbar Menu, Kalender, Jelajah, Game, Profil (Phase 38, owner: as in the profile design; `/profile`, current on `/profile` and
  `/profile/karakter`, not prefetched)
  (desktop from `md`; below `md` a menu button next to the theme toggle opens the same links, closes on a link, Esc
  or an outside click); landing navbar "Tur Virtual" and "Game" from `md` (section anchors from `xl`) and in a
  second row below the bar on phones (`main` starts at 7.5rem there). `prefetch={false}` for `/jelajah`,
  `/calendar`, `/menu` (`NO_PREFETCH_ROUTES`, tested), also for the landing hero links to `/menu` and `/jelajah`
  and the carousel slide. The active link gets `aria-current="page"` (`isActiveLink`: the page or a sub-page).
- **Login gate**: `proxy.ts` (formerly `middleware.ts`) `routeDecision(loggedIn, pathname, search)` (pure, tested). `loggedIn` is whatever
  the frontend's login says today (Supabase `updateSession`); when the frontend switches to the self-hosted login,
  only the caller changes (and the Google flow below). Logged out on `/jelajah` or `/jelajah/*` →
  `/login?redirectTo=<path+query>&reason=jelajah`; other protected pages → `/login?redirectTo=…`; logged in on
  `/login`/`/signup` → the valid `redirectTo`, else `/profile`. `/main` and `/main/*` stay public.
- **redirectTo rules** (`components/auth/login-redirect.ts`, `safeRedirectPath`): a same-site path only. Starts with
  exactly one `/`, no `\`, no control characters or whitespace, at most 2048 characters, resolves to the same origin,
  not `/login` or `/signup`; anything else falls back to `/menu`. Attack strings (`//evil.com`, `https://evil.com`,
  `/\evil.com`, `javascript:`, `@evil.com`) are tested.
- **Login paths**: the login and signup pages read `redirectTo`, `reason` (and `error`) from `searchParams` (dynamic
  pages) and pass them to the forms. Email/password → `loginAndRedirect()` → `router.push(target)`. Google → the
  button stores the target in the cookie `np_post_login` (10 minutes, SameSite=Lax) and keeps the Supabase redirect
  URL exactly `/auth/callback` (allowlist unchanged); the callback takes a valid `next` query, else the cookie, else
  `/menu`, clears the cookie, and on failure goes back to `/login?error=auth_callback_error` with the target and the
  notice. (Before Phase 18 the callback followed `next` unvalidated: an open redirect.) The signup page shows the same
  notice and keeps `redirectTo`/`reason` on its links. Signup by email still confirms through Supabase's own link
  (lands on the Supabase Site URL; unchanged).
- **Notice**: `components/auth/LoginNotice.tsx` (`role="status"`) for `reason=jelajah`: "Masuk dulu untuk memulai Tur
  Virtual. Setelah masuk, kamu langsung diarahkan ke peta." Since Phase 19 the login form shows no "Masuk sebagai Tamu"
  for `reason=jelajah`, but "Peta Jelajah memerlukan akun. Game di menu Game tetap bisa dimainkan tanpa akun." with
  "menu Game" linking to `/main` (`JELAJAH_GUEST_NOTE` in `login-redirect.ts`); without the reason it is unchanged. The landing "Mulai Tur Virtual" button still links to
  `/jelajah`; logged-out visitors see "Perlu masuk akun" under it (`aria-describedby`).
- **Landing statistics** (`components/landing/published-stats.ts`): PROT and provinces from published PROT only, with
  the map's own code (`fetchPublicProt` + `shapeProvinceSummaries` over `KNOWN_PROVINCES`, server-side, no login
  token, 60 s cache); events and members from `/stats/landing`. Tiles that are 0 or unknown are hidden; with no tile
  the section is hidden. Production on 2026-11-19: 5 Permainan, 5 Provinsi, 1 Events, 53 Anggota. Since Phase 19 the
  featured PROT cards request `status=ARSIP_NASIONAL` too and filter the result again
  (`components/landing/featured-prot.ts`), so a curator's or admin's token never shows unpublished PROT on `/`.
- **Congklak store totals** (`components/games/congklak/store-label.ts`): a solid pill (#FFF4DF, dark outline, 26 px
  bold) at one end of the store and the owner's name at the other, outside the seed cluster in both orientations
  (tested against the seed spiral's reach for every possible total).

## Public page images (Phase 14)

- **Remote photos** (S3 uploads): `ProtPhoto` only, two display sizes (`cover` 400 px → 640 / 828, `thumb` 80 px →
  96 / 256). Only `https://nusantara-play-storage.s3.ap-southeast-2.amazonaws.com/prot/**` without a query is
  optimized (`images.remotePatterns`, one entry, synced by `tests/prot/prot-photo.test.tsx`); anything else is shown
  unoptimized. Before optimizing another bucket folder (for example NFT images under `/images/nfts/`), generalize
  `ProtPhoto` into a small `RemotePhoto` and add that exact prefix (https, `search: ''`), still at most two sizes.
  Events and NFT pages load no remote images in production today (Phase 14), so they still use plain `<img>`.
- **Cache**: `images.minimumCacheTTL` 31 days (`IMAGE_MINIMUM_CACHE_TTL_SECONDS` in `next.config.ts`). It relies on
  the backend never reusing an S3 key (`<folder>/<uuid>.<ext>`); lower it if that changes.
- **Static images that are not always visible**: use `getImageProps` from `next/image` with a static import inside
  `<picture>`, the optimized srcset on a `<source media=...>` and a data-URI `<img>` fallback, so hidden viewports
  download nothing (`components/ui/HeroCarousel.tsx`, `tests/landing/landing-images.test.tsx`). The slide visible on
  load is eager with `fetchPriority="high"`; others are lazy. File names in `public/images/` use only `a-z0-9.-`
  (tested for `public/images/landing/`).
- **Other landing images** (Phase 18): `nusantara-legacy.webp`, `arsip.webp`, `komunitas.webp`, `sertifikasi.webp` are
  static imports through `next/image` (`fill`, lazy, `sizes` in `components/landing/image-sizes.ts`, computed from
  their boxes); `blockchain.webp` (`hidden lg:block`) goes through `components/landing/DesktopOnlyImage.tsx`
  (`getImageProps` + `<picture>`/`<source media="(min-width: 1024px)">`, data-URI `<img>`), so phones never
  download it. No plain `<img>` is left on `/` (tested). Phone `/` cold load 674 → 433 KB (939 → 765 KB after
  scrolling to the bottom), desktop 801 → 600 KB (production API read-only, headless Chrome, cache off).
- **Measured** (production API read-only, production build, headless Chrome, cache off; phone 390x844 dpr 3):
  `/` phone 1597 → 666 KB cold (893 KB after scrolling to the bottom), desktop 1594 → 754 KB; `/prot` 616 KB;
  `/events` 334 KB, event detail 348 KB, `/nfts` 334 KB, NFT detail 370 KB (unchanged, no images);
  `/jelajah` 669 to 694 KB, `/jelajah/sumatera-selatan` 729 to 761 KB; three.js only on the two /jelajah routes.
- **Fonts**: Plus Jakarta Sans (body, `font-sans`) and Geist Mono (`font-mono`) were really displayed since Phase 14
  (`@theme inline` in `app/globals.css`); before, every page used the system font stack. Phase 27 replaced Plus Jakarta
  Sans with Poppins and added Cinzel Decorative (see "Visual identity (Phase 27)").

## Hidden media and documents (Phase 25)

Privacy hotfix. Published PROT media cannot be removed through the UI and the backend fix is not deployed yet, so the
frontend hides problem files itself. **Display filter only**: hidden files stay in the public S3 bucket and in the API
response until an admin removes them (shared "Pending deployment" item 12).

- **One helper, `lib/prot/hidden-media.ts`**: `HIDDEN_MEDIA` (exact URLs, compared without query string or fragment,
  host case-insensitive; each with a reason that contains no personal data and points to the phase report) and
  `HIDDEN_FIELDS` (a whole field of one record, optionally of one equipment item, e.g. every purchase link of
  SEPANGKAL's "Biji Pinang"). `visibleMedia(urls, ctx)` drops hidden URLs, non-strings and empty strings;
  `publicProtMedia(prot, { showDocuments })` filters every field of a record; `firstVisiblePhoto(prot)` for cards.
- **Every renderer goes through it**: `/prot/[id]` (gallery, videos, equipment photos and purchase links, documents),
  `ProtCard` (`/prot`), the landing page's featured cards, `lib/jelajah/data.ts` (`firstPhoto()` skips hidden URLs and
  `shapeProvinceSummaries()` uses `visibleMedia`: hub card, bumper strip) and `lib/jelajah/engine/scene-prot.ts` (stand
  panel, 2d cards); the bumper's `pickProtPhotos()` filters again, and `ProtPhoto` renders nothing for a hidden URL (last
  guard). Hidden items disappear silently (the existing "no photo" placeholder shows when nothing is left). The concept
  film shows names only; there are no Open Graph images of PROT. The edit form (`ProtForm`, owner/admin, DRAFT/REVISI)
  still shows every file, so it can be removed there.
- **Documents (`dokumenKurikulum`) are off on public pages** unless the build-time flag
  `NEXT_PUBLIC_SHOW_PROT_DOCUMENTS=true` (`.env.example`; read as the literal `process.env.…` so Next inlines it).
  `canSeeProtDocuments(role)`: reviewer roles (`kurator_daerah`, `pakar`, `admin_kpoti`, the existing role check) still
  see the non-hidden documents on `/prot/[id]`, because the review page links there.
- **Add an entry**: copy the exact URL from `GET /api/prot/<id>`, add `{ url, reason }` (reason = record, field and TYPE
  of problem, never the data itself) with a comment naming the report, run `pnpm test` (`tests/prot/hidden-media.test.tsx`
  also checks that reasons hold no long numbers or `@`), merge; Vercel publishes it. Remove an entry once the backend
  removal is done, or (children's faces) once the curator confirms consent.
- **Entries (Phase 25)**: 13 URLs + 1 field rule: the SEPANGKAL PDF (names and national ID numbers), its trophy photo and
  cake link (Phase 24), and from the Phase 25 audit of all 5 published records: SEPANGKAL's two activity photos and two
  "Lapangan" photos (unrelated; children's faces), one activity photo each of Egrang Batok (2), Egrang Bambu (1) and
  Gasing (1) with recognisable children's faces (consent unknown), and the test record's two photos (a residential house).
- Tests: `tests/prot/hidden-media.test.tsx` (the helper once, then each renderer).

## PROT form and review (Phase 26)

Fixes from the Phase 25 findings. Every change works against the backend deployed today (evidence: Phase 26 report,
step 0); what needs the new backend is behind a flag.

- **Pure helpers in `lib/prot/`** (unit-tested in `tests/prot/`): `form-fields.ts` (`deskripsi` counter against the
  280-character stand panel, `parseJumlahPemain`, the Jelajah-recommended fields, help texts, and
  `toProtWritePayload(data, 'create' | 'update')`, THE request body of `POST /prot` and `PATCH /prot/:id`: only
  `CreatePROTDto` / `PeralatanDto` keys, empty purchase links dropped, `jumlahPemain` null clears it on update),
  `upload-rules.ts` (per field: photos JPG/PNG/WEBP 10 MB, videos MP4/MOV 50 MB, documents PDF 20 MB, 10 files per save;
  `checkFiles` with Indonesian errors), `submission.ts` (DRAFT → `submit-kurasi`, REVISI → `resubmit`; only the creator
  with role kurator_daerah/admin_kpoti may submit; note = own text or "Diajukan oleh pengguna"; `latestRevisionNote`),
  `submit-checklist.ts` (five points from the guide, not stored), `review-media.ts` (every media item for the review page,
  denylisted files kept as "hidden" entries, link domains; `selfReviewState`), `backend-features.ts` (the two flags).
- **Components**: `ProtForm` (new fields, `JelajahBadge`, `UploadErrors`, accept lists and limits from `UPLOAD_RULES`),
  `FormHints.tsx`, `SubmitDialog.tsx` (on `DemoDialog`: checklist + `SubmissionNoteField`; the button stays off until
  all points are ticked), `RevisionNotice.tsx` (the newest REVISION_NEEDED entry of `GET /verifikasi/:id/history`, on
  `/prot/[id]` and the edit page of REVISI records), `ReviewMediaPanel.tsx` (+ `SelfReviewWarning`).
- **Pages**: `/prot/[id]` shows "Ringkasan" (`deskripsi`) and "Jumlah Pemain", opens the dialog ("Ajukan Ulang" for
  REVISI) and warns an admin publishing their own record; `/prot/verifikasi/[id]/review` shows every text in full and
  every media item, and the self-review warning.
- **Flags** (off by default; turn on only after Pending deployment item 13): `NEXT_PUBLIC_PROT_RESUBMIT_NOTE` (the
  resubmit sends `{ catatan }`; without it the note field is disabled for REVISI with an explanation, and `resubmit` posts
  no body) and `NEXT_PUBLIC_PROT_SELF_REVIEW_RULE` (review: non-admin creators blocked, admins send
  `selfReviewOverrideReason`; publish: admins are asked for the reason). Without it the frontend never sends that field.
- **Browser check** (Phase 26): local production build + the Phase 19 fake Supabase session carrying a real LOCAL backend
  access token (the local backend authenticates it), backend on the local dev DB; scripts in `D:/dev-cache/tmp/phase-26/pw/`
  (scratch, not in the repo); screenshots `D:/dev-cache/screens/phase-26/`.

## Visual identity (Phase 27)

Source of truth: the design team's "Konsep Visual" in `docs/design/` (`Konsep Visual.pdf`, 4 pages; `Palet Warna Nusantara
Legacy.png`; `Referensi Peta Indonesia.png`, the 3D low-poly map for the NEXT phase). The boss wants "Indonesia banget".

- **Tokens, one place**: `app/globals.css`. Values are `--nl-*` variables on `:root` (light) and `:root.dark` (dark; the
  theme toggle's `dark` class on `<html>`), exposed to Tailwind with `@theme inline` (`bg-background`, `bg-surface`,
  `bg-surface-raised`, `bg-muted`, `text-foreground` / `text-text`, `text-muted-foreground` / `text-text-muted`,
  `bg-primary` + `text-primary-foreground`, `hover:bg-primary-hover`, `text-primary-text`, `bg-primary-soft` +
  `text-primary-soft-foreground`, `bg-secondary`, `bg-accent`, `border-border`, `border-input`, `ring-focus-ring`,
  `text-ornament`, `text-success|warning|danger`, `bg-*-soft`). `lib/theme/tokens.ts` mirrors the values and lists
  every text/background pair; `tests/theme/tokens.test.ts` fails when CSS and TS differ or a pair misses WCAG AA.
  Change a colour in BOTH places. Older names (`card`, `muted-foreground`, `ring`, `warm-*`, `surface-container-*`,
  `primary-fixed`, `on-surface`, `outline-variant`) point at the new tokens.
- **Brand colours** (exact, `bg-brand-cream|amber|terracotta|brown`): #FEF3E2, #F4AE52, #D4621A, #2A1A0E. For fills,
  large text and decoration only. **Never** #D4621A or #F4AE52 as small text on cream (3.44 / 1.74:1), never white or
  cream body text on #D4621A (3.78 / 3.44:1), never an amber focus ring on cream. Derived shades: `brand-terracotta-600`
  #B4500F (light `primary`, button fills, cream text 4.67:1), `brand-terracotta-700` #9A4310 (light `primary-text`,
  links and small terracotta text, hover), `brand-amber-700` #A3600C (light `focus-ring`), `brand-amber-300` #F7C27A
  (dark hover). Light theme = cream background, brown text, terracotta primary, amber accents; dark = brown background
  (#2A1A0E, surfaces #36241A / #42301F / #4A3524), cream text, amber primary. Contrast table: Phase 27 report 8.4.
- **Tailwind ramps**: `gray`, `stone`, `slate`, `zinc`, `neutral` are a warm brown ramp and `blue` / `indigo` a terracotta
  ramp (each step keeps Tailwind's OKLCH lightness). `red`, `green`, `yellow`, `amber`, `emerald`, `purple` are
  Tailwind's (they carry meaning). New code uses the semantic tokens, not raw ramps or hex.
- **Fonts** (`app/layout.tsx`, `next/font/local`, files + OFL + sources in `app/fonts/README.md`): Poppins 400/500/600/700
  (`font-sans`, body and UI), Cinzel Decorative Bold (`font-display`, the logotype and a few large display headings:
  hero, section and page titles, large stat figures; never body text, buttons, labels or forms;
  `tests/config/fonts.test.ts`), Geist Mono (`font-mono`). Cinzel Decorative is shipped unsubsetted (its OFL has a
  Reserved Font Name). Phase 38: plain Cinzel Bold (latin subset, its OFL has no Reserved Font Name) only for the
  character page's province name, declared in `components/character/cinzel.ts` (not the root layout, so no other
  page preloads it). No `next/font/google`.
- **Logotype**: `components/brand/Logotype.tsx`, `<Logotype variant="gradient|dark|light|cream|auto" as=... />`, `SITE_NAME`
  as live text in Cinzel Decorative. `gradient` = vertical #D4621A (top) → #F4AE52 (bottom), per line
  (`box-decoration-break: clone`), dark backgrounds only, solid amber without `background-clip: text`; `dark` =
  #2A1A0E on light; `light` = white on black; `cream` = solid #FEF3E2 (Phase 34, the concept film's scene 8 only); `auto`
  (default) = dark in the light theme, gradient in the dark theme.
  Used by both navbars, the landing hero, `AppFooter`, the auth pages, the admin sidebar, the bumper brand scene and
  the concept film (scene 8; scene 3 animates the letters in the same font and gradient). Styles `.nl-logotype*` in
  `globals.css`. Links around it carry `aria-label={SITE_NAME}`.
- **Batik ornaments** (ORIGINAL drawing in the spirit of the cover, not traced): geometry in `lib/brand/batik.ts` (one
  48-unit tile: scalloped quatrefoil frame, lens-petal flower, small flowers where four frames meet, dots), components
  in `components/brand/Batik.tsx`: `BatikCorner` (whole motifs cut along 45°, `corner` mirrors it), `BatikBand` (CSS
  mask band between two lines), `BatikMotif` (one framed flower; `fill` covers its positioned parent). Background
  texture: class `.nl-batik-texture` (mask at 6 % light / 7 % dark; tested so text, text-muted and primary-text stay
  AA on the darkest blend). All `aria-hidden`, `currentColor` / `--nl-ornament` (terracotta on cream, amber on brown);
  the CSS tile equals `batikTileDataUri()` (tested); ornament assets ≤ 15 KB gzip (tested; 3.1 KB).
  **Rules**: with restraint: hero corners, section dividers, footer, empty states, loading screens, Paspor / stamp
  frames. Corners stay in the corners, sized so they never sit behind text (check 360, 390, 844x390, 1440). Nothing
  but the tested texture goes behind body text.
- **Icons and Open Graph** (`pnpm brand:assets`, `scripts/build-brand-assets.mjs` with the sharp that Next depends on;
  glyph outlines in `scripts/brand/outlines.json`): `app/icon.png` (48), `app/apple-icon.png` (180), `public/favicon.ico`
  (16 + 32), `app/opengraph-image.png` (1200x630, cover-like) + `.alt.txt`; `metadataBase` https://nusantaralegacy.org.
  The "NL" monogram is **PROVISIONAL** until the design team delivers an icon. When `SITE_NAME` or `SITE_TAGLINE`
  changes, regenerate the outlines (fontTools + uharfbuzz on D:, Phase 27 report) and run `pnpm brand:assets`
  (it refuses stale outlines).
- **Landing**: the hero is the cover in both themes (brand brown, amber corners, gradient logotype, italic tracked
  eyebrow, amber and outline buttons); the blockchain band is brand brown; the landing uses the shared `AppFooter`.
- **Intros**: the bumper uses tokens; the concept film keeps its own fixed colours, now on the palette (night = brand
  brown, golds = #F4AE52, terracotta = #D4621A / #B4500F; river and sea art keep their blues). Timings and sound unchanged.
- **Not in Phase 27**: the maps (done in Phase 28, see "Paper map (Phase 28)"). The 3D villages and game canvases keep
  their own art colours.

## Paper map (Phase 28)

The Jelajah hub map in the style of the design team's reference (`docs/design/Referensi Peta Indonesia.png`, Konsep Visual
page 4): islands as thick slabs with dark-brown earth sides and faceted green tops, low-poly mountains and smoking
volcanoes, thin rivers and lakes, small pinisi-like ships on a cream paper "sea" (no blue ocean), soft drop shadows, a
tilted camera. The reference image is a style reference only: it is not shipped, traced or used as a texture (its rights
are unclear). Everything is procedural: no new dependency, no new binary asset.

- **Pure parts (no three.js; the 2D map, the bumper and the tests use them)**: `lib/jelajah/paper-map.ts`
  (`lowPolyShapes`: Douglas-Peucker 0.035° with borders shared by two provinces simplified ONCE in a canonical direction,
  so neighbours never overlap; islets < 0.006 deg² dropped but every province keeps its largest polygon; 13,228 → 3,089
  vertices; seeded `hash32` / `rand01`; `patchVariant` = jittered-grid Voronoi patches of the facet greens;
  `heightNoise`), `lib/jelajah/map-nature.ts` (THE data file with sources: 13 mountain ranges, 18 volcanoes from the
  Smithsonian GVP database, Puncak Jaya as a peak (not a volcano), 7 rivers and 5 lakes traced coarsely after
  OpenStreetMap, 6 invented ship routes; `placeNature` seeded placement, volcanoes nudged inland up to 0.32° when the
  coast is too close, small-island volcanoes left out when the outline drops their island; `ambientMode`; `loopPoint`;
  `smokePuff`), `lib/jelajah/paper-camera.ts` (40° tilt, `frameMap` = the whole archipelago centred with a 6 % margin on
  every viewport, `zoomLimits`, a pure `project()` the tests use), `lib/jelajah/map-model.ts` `provinceCues`.
- **3D** (`lib/jelajah/three/map-geometry.ts` `buildMapGeometry(shapes, heights, PAPER_SLAB, nature)`; the default
  `PLAIN_SLAB` is the old plain extrusion): outlines densified to 0.85°, tops triangulated and subdivided (edge splits
  decided per edge, so no cracks), seeded height noise; mountains (5 to 7 sides, two-tone faces), volcano cones with a
  dark crater, rivers and lakes are merged into the SAME mesh, in their province's vertex range (0 extra draw calls; they
  lift and recolour with it). Lighting is baked into the vertex colours (fixed light from the north-west, the camera never
  rotates), so the islands use MeshBasicMaterial; `paintShape` recolours one province, `liftShape` raises one. Paper
  (`lib/jelajah/three/paper.ts`): one plane with a canvas texture (seeded grain, vignette to `paperEdge` = the
  background). Shadows, exactly one kind per tier (`shadowMode`): full = one PCF shadow map with `autoUpdate` off,
  rendered again only when the islands change; lite = the blurred shadow painted into the paper texture
  (`shadowBlur`, works in Safari too). Ships (one InstancedMesh, `lib/jelajah/three/ships.ts`) and smoke puffs (one
  InstancedMesh) in `components/jelajah/three/MapLife.tsx`.
- **Tiers and motion** (counts since Phase 30; Phase 28: 37 / 18 range mountains): full = 29 range mountains, 14
  volcanoes (7 smoking) + Krakatau's islet, rivers and lakes, 6 ships; ships sail and
  smoke rises only on the full tier without reduced motion, and the map then asks for ~30 frames per second
  (`AmbientTicker`; it renders on demand otherwise). Reduced motion: ships docked, smoke still. Lite: 13 range mountains,
  no rivers or lakes, no ships, still smoke, texture 1024 px. 2d: no three.js (Map2D: the lite mountain set as SVG).
- **States (both maps, `provinceCues`; each pair of situations differs in a cue that is not colour, tested)**: provinces
  that open a card (PROT or enterable) stand taller (0.63 vs 0.39 since Phase 30; Phase 28: 0.42 / 0.26); hover = lift
  0.15 + amber (#F4AE52) rim; selected = lift 0.27 + rim + terracotta (#D4621A) tint; more PROT = deeper green; enterable = a terracotta flag pin (#B4500F,
  cream text 4.67:1) with "★ <province name>" on a pole (Phase 43; was "★ Pilot" / "★ Desa"; DOM buttons on the 3D map,
  `data-marker`, `aria-pressed`).
- **Flag labels (Phase 43 addendum, boss)**: `markerLabel(kode, form)` = "★ " + the province's display name from
  `ENTERABLE_PROVINCES` (`short` forms in the same data: Sumsel, Kepri, Jateng, Sulsel; Aceh has none);
  `markerAriaLabel(kode)` = "Desa <name>, bisa dimasuki". `lib/jelajah/marker-layout.ts` `layoutMarkers` (pure, tests
  `tests/jelajah/marker-layout.test.ts`) keeps every flag clear of the other flags, the other poles and the HUD
  (`[data-toast-avoid]` rects on the 3D map): first the short form only for a flag that collides, then a pole lift for
  what still overlaps; a label is never hidden. Map3D measures both forms once (an invisible measurer, re-measured on
  resize and font load) and lays out every frame (`TrackScreenPoints`, `data-form`, `--pole-lift`); Map2D runs the same
  resolver in map units. Measured (390x844, 844x390, 1440x900, light and dark, full, lite and 2d): only the phone's 3D
  map (full and lite) shows "★ Jateng" (it covered Sulawesi Selatan's pole), no lifts, no overlaps, axe 0. The legend
  reads "Bendera ★ dengan nama provinsi: desa virtual, bisa dimasuki". "Pilot" stays only in the hub's province list
  badge and the card's "Provinsi pilot".
  The legend documents every state with its cue. `?debug=1` also exposes `window.__nlMap.point(kode)` (client pixels
  of a province anchor) for screenshots and recordings.
- **Map2D**: low-poly outline, paper + grain as a static CSS background (never re-rasterised while panning), layers =
  soft shadow, earth edges, tops; a lifted province is drawn again on top as an aria-hidden copy, the province buttons
  keep a STABLE DOM order (moving a node on hover retargeted the click to the `<svg>` and deselected; found in Phase 28).
- **Intros**: concept film scene 3 (the lit map) and scene 7 use `PaperIslands` (`concept/art/MapArt.tsx`: earth edge +
  green tops, still painted once); the bumper's map scene uses the theme's map palette, provinces with PROT rise with
  the amber rim. Timings, BEATS and sound cues unchanged.
- **Measured** (Phase 28, production build, headless Chrome with SwiftShader, CPU 4x, `?debug=1`): A/B against `main`
  interleaved in the same session: frame time full phone 390x844 dpr 2 +3.5 %, desktop 1440x900 +2.4 % (budget +20 %);
  lite −8.4 % / −9.5 % (faster than `main`). Draw calls full 5 / lite 4 (was 3), triangles 12.4k / 11.9k (was 39.3k).
  `/jelajah` JS +11.6 KB gzip on full/lite, +6.0 KB on 2d (budget +15 KB). Film scenes 3 and 7 equal to `main` within
  noise. Real phones not measured yet: use `?debug=1`.

### Paper map tuning, Krakatau, film scene 5, landscape phones (Phase 30)

Owner decisions from the Phase 28/29 reviews: closer to the reference, whole-archipelago first view kept.

- **Proportions** (A/B against `main` in one session: frame time full -2.0 % / -0.4 %, lite equal, `/jelajah` JS +1.7 KB
  gzip; Phase 30 report): slabs 1.5x (`HEIGHT_ACTIVE` 0.63, `HEIGHT_MUTED` 0.39 in `Map3D.tsx`), lifts 1.5x (`LIFT`
  0.15 / 0.27), `MAP_TOP` 2.3 (framing height incl. the tallest peak and lift). **Small islands are thinner**:
  `islandScales(shapes)` (`lib/jelajah/paper-map.ts`) groups polygons that share outline vertices into islands (so Java's
  six provinces are one island and keep one height) and scales each polygon's top by `slabScale(area)` = full from
  `ISLAND_SCALE.FULL_AREA` 1 deg², square root below, at least `MIN` 0.45 (readable, not pillars). `buildMapGeometry(...,
  scales)` puts mountains, water, rims and markers (`anchorTops`) on their polygon's own top; `polygonAt` finds it.
  Mountains and volcano cones 1.3x (`MOUNTAIN_SCALE` in `map-nature.ts`: radii, heights, range spacing and free space
  scale together, smaller fallbacks where a big cone does not fit); seams fainter (`SEAM_OPACITY` 0.22 in 3D, 0.25 in
  2D and the bumper). Map2D edges 1.5x (0.42 / 0.255) per island (`scaledPaths`), bumper `EDGE` 0.39, film
  `ISLAND_EDGE` 9.
- **Krakatau** (`krakatauIslet()` in `map-nature.ts`; its `VOLCANOES` entry has `ownIslet`, so `placeNature` skips it): a
  seeded islet of `ISLET_RADIUS` 0.16° (enlarged to be seen) at the GVP summit 6.102° S 105.423° E, with a smoking cone,
  appended AFTER the provinces in the same merged mesh (`decor` in `Map3D.tsx`; 0 extra draw calls; its vent belongs to
  no province, so it never lifts). Full and lite (smoke still on lite and with reduced motion); since Phase 31 also on
  the 2d tier (`Map2D.tsx`: a muted slab with shadow, edge and cone in one `aria-hidden` `data-islet2d` group).
  Never pickable (the picker, markers, rims, lists and the debug hook only get `shapes`), no DOM node. Karangetang,
  Gamalama and Banda Api stay out (owner). Tests: `tests/jelajah/krakatau.test.ts`.
- **Film scene 5** (`JelajahScene.tsx`): cream paper (the light map palette), `PaperIslands` with the faceted
  `cv-island-facets` pattern (`scene-kit.tsx`), earth edges and a soft shadow, the pilot lifted in terracotta with the
  amber rim. Still one static layer painted once; dive, `BEATS`, timings and cues unchanged (cue fingerprint recorded on
  `main`, `tests/jelajah/concept-scene5.test.tsx`). `PaperIslands` gained optional `shadow` and `seamOpacity`.
- **Landscape phones** (`lib/jelajah/map-layout.ts`; CSS variant `short:` = `@media (max-height: 500px)` in
  `app/globals.css`, the same number as `SHORT_VIEWPORT_MAX_HEIGHT`): the title card and a compact one-row HUD
  (`RewardHud compactOnShort`, hub only; the Paspor count is left out there) share the top row (`data-map-overlay`); the
  hub measures it (`frameTopShare`, ResizeObserver) and passes `frameTop` (a share of the map height) through
  `MapViewProps`: `frameMap(bounds, aspect, reservedTop)` frames and centres the archipelago below it, Map2D grows its
  viewBox upwards by the same share. The section has no min-height there and is 1 px shorter (the sticky header is
  65 px). The legend is behind a "Legenda" toggle (`aria-expanded`, `aria-controls="jelajah-legend"`; the legend is no
  longer `aria-hidden`). Tests: `tests/jelajah/landscape-layout.test.tsx`.
- **2d tier on desktop** (Phase 31): `reservesFrameTop()` (`map-layout.ts`) also keeps the overlay height free on the 2d
  tier from `DESKTOP_MIN_WIDTH` 768 px, so the stacked title card + reward HUD no longer cover the Aceh flag (1440x900).
  The 2D map is width-limited there and only moves down (same scale up to a 300 px overlay). The hub re-measures when
  the tier changes. 3D tiers and phones unchanged. Tests: `tests/jelajah/hud-aceh-2d.test.tsx`.

## Self-hosted login in the frontend (Phase 29)

The frontend can sign in with the backend's own login (Phases 07 to 09) instead of Supabase, switched at BUILD time
by `NEXT_PUBLIC_AUTH_MODE`: `supabase` (default when unset or anything else; the site behaves exactly as before)
or `local`. Google sign-in for the local login is the next phase (local mode hides the Google buttons).

- **One facade, `lib/auth/`**: `types.ts` (`AuthClient`: getSession, getAccessToken, hasSession, currentUser,
  signIn, signUp, signOut, signOutEverywhere, signInWithGoogle, requestPasswordReset, resetPassword, verifyEmail,
  resendVerification, onChange, handleUnauthorized; `AuthError` codes), `client.ts` / `server.ts` (what the app
  imports), `mode.ts`. Implementations: `lib/auth/supabase/` (today's calls, moved unchanged) and
  `lib/auth/local/` (never imports `@supabase/*` or `lib/supabase`, tested). **Four switch points**
  `@/lib/auth/impl/{client,server,middleware,ui}`: the files in `lib/auth/impl/` are the supabase versions; in
  local mode `next.config.ts` aliases each to `lib/auth/local/impl-*` (`LOCAL_AUTH_ALIASES`, Turbopack
  `resolveAlias` + webpack). Always import them through `@/lib/auth/...`, never relatively. `next.config.ts` also
  always DEFINES `NEXT_PUBLIC_AUTH_MODE` (`env`): Next inlines a public variable only when it is set, and an unset
  one left every local-mode branch in the supabase bundle. Local-only UI that other pages mount (site notices,
  /menu name, profile panel, password rules) goes through `impl/ui` (nothing in supabase mode).
- **Local session** (`lib/auth/local/session.ts`, browser parts injected, unit-tested): access token in tab memory
  only; on start, if `np_logged_in=1`, ONE refresh (single-flight per tab); `handleUnauthorized()` after a 401 =
  one refresh, the caller retries once; 409 `refresh_conflict` → wait 400 ms, retry once, never sign out; 401 on
  refresh = session over → signed out, other tabs told, a protected page goes to `/login?redirectTo=…` (Phase 18
  rules; also for a stale hint at start-up and a sign-out in another tab); network errors and 5xx never sign out;
  proactive refresh `min(60 s, half the token lifetime)` before expiry while visible (a hidden tab refreshes when
  visible again); tabs talk through BroadcastChannel `np-auth-v1` (storage-event fallback `np_auth_event_v1`),
  event type only. Every auth call: same-origin `/backend-api/auth/*`, `credentials: "include"`,
  `X-Requested-With: nusantara-play`, `cache: no-store`. In local mode the browser uses `/backend-api` for ALL
  calls, also in development (`getBackendApiUrl()`), so `BACKEND_ORIGIN` is required outside Vercel
  (`assertLocalAuthBackend`: a build or dev server would otherwise send logins to the production API).
- **Proxy (formerly middleware) and server**: local mode decides redirects on the `np_logged_in` hint only (no network);
  `routeDecision()` (Phase 18) is unchanged. Server components get NO token in local mode: the landing page's
  featured PROT and `/stats/landing` fetches are public (they were the only server fetches with the visitor's token),
  logged-in buttons use the hint, `/menu` shows the name from the client (`WelcomeName`). Roles come from
  `GET /users/me` in both modes (`useCurrentUser` → `authClient.currentUser()`), so every role check
  (`canSeeProtDocuments`, `selfReviewState`, ProtTabBar, admin layout) is unchanged.
- **Pages** (local mode only; 404 in supabase mode; public in `lib/auth/public-routes.ts` only in local mode):
  `/forgot-password` (since Phase 31 the plain page also says "Punya akun dari sistem lama? Langkah ini juga berlaku
  untukmu."; `?legacy=1` still explains the one-time step for old links), `/reset-password?token=`,
  `/verify-email?token=` (success / used / expired / invalid; verifies once on arrival), `/cek-email` after sign-up.
  Token pages send no referrer and remove the token from the address bar. Login: no Google, "Lupa kata sandi?",
  "Email atau kata sandi salah." + the hint "Lupa kata sandi atau punya akun lama? Atur kata sandi baru lewat email."
  (Phase 30 wording; Phase 29: "Akun lama? Atur kata sandi baru sekali lewat email"; since Phase 31 the link opens the
  plain `/forgot-password`, `LEGACY_ACCOUNT_HINT_HREF`) with EVERY
  invalid-credentials error (the backend never reveals legacy accounts), "Terlalu banyak percobaan. Coba lagi dalam
  N menit." from 429 `login_locked`. Sign-up asks for the name (`full_name`) and shows the password rules before
  submit (`lib/auth/password-policy.ts` = backend policy). The email between pages travels in sessionStorage
  (`np_auth_email_prefill_v1`), never in a URL. Resend buttons: 60 s apart, 3 per hour
  (`lib/auth/resend-limit.ts`, send times only). Profile: email status + resend and "Keluar dari semua perangkat"
  (`POST /auth/logout-all`). A 403 `EMAIL_NOT_VERIFIED` from any API call shows a notice with resend. Logout goes
  to `/` (supabase mode: `/login`, unchanged).
- **Tests**: `tests/auth/` (facades, API client in both modes, local session, pages, routing, import isolation).
  End-to-end: `tests/e2e-local/` (start scripts + Playwright script, not part of `pnpm test`), scenarios in its
  README; screenshots `D:/dev-cache/screens/phase-29/`.
- **Measured** (Phase 29, production builds, gzip JS a page loads, against `main`): supabase mode `/` +0.4 KB,
  `/login` +0.7, `/signup` +0.8, `/prot` −0.05, `/main` and `/menu` −0.6; local mode has no Supabase code in any
  client chunk, server bundle or the middleware and loads about 46 KB less per page.

**Go-live checklist (switching production to the local login)** (expanded step by step in
`nusantara-play-be/docs/deploy/RUNBOOK.md` part C, Phase 31):
1. Backend deployed with everything in "Pending deployment" items 4 to 6, 8, 9 and 14 (migrations BEFORE the code;
   the Phase 07 and Phase 09 migrations), keys generated on the server.
2. Server env: `JWT_*` (item 5), `AUTH_COOKIE_PATH=/backend-api/auth` (default), `AUTH_COOKIE_SECURE` true,
   `FRONTEND_URLS=https://nusantaralegacy.org`, `APP_PUBLIC_URL=https://nusantaralegacy.org`, real SMTP
   (`SMTP_*`, sender of the production domain), `AUTH_ACCEPT_SUPABASE_TOKENS=true` (open Supabase sessions keep
   working during the switch).
3. Check on a Vercel preview with `NEXT_PUBLIC_AUTH_MODE=local` (needs `FRONTEND_ORIGIN_PATTERNS` for the preview
   host): the rewrite forwards `Origin`, `Cookie`, `X-Requested-With` and returns `Set-Cookie` unchanged;
   register → email arrives → verify → login → refresh after 15 minutes → logout.
4. Vercel (Production): set `NEXT_PUBLIC_AUTH_MODE=local` and redeploy (build-time variable). `BACKEND_ORIGIN` may
   stay unset (Vercel builds use the production default).
5. **Rollback**: set `NEXT_PUBLIC_AUTH_MODE=supabase` (or remove it) and redeploy; nothing in the database changes.
6. Existing users: accounts created with the old login have no local password. They sign in ONCE through "Lupa
   kata sandi" / the "Lupa kata sandi atau punya akun lama?" link (reset email), which creates their local password and marks the email
   verified; Google-only users wait for the Google phase. Accounts with a local password are unaffected.
7. After the switch: `AUTH_ACCEPT_SUPABASE_TOKENS=false` once no Supabase session is in use any more (later phase).

## Uploads (Phase 32)

One upload helper for every form; the path is chosen at BUILD time by `NEXT_PUBLIC_UPLOAD_MODE` (`legacy` default,
`presigned`), always defined by `next.config.ts` (`resolveUploadMode`, same rule as `lib/uploads/mode.ts`). Backend side,
bucket setup and the flip order: backend CLAUDE.md "Uploads (Phase 32)", `nusantara-play-be/docs/deploy/RUNBOOK.md` D.2.

- **`lib/uploads/`**: `upload.ts` `uploadFile(deps, target, file, { onProgress, signal })`, one file per request.
  Presigned: `POST /uploads/presign` (JSON, the login token, one retry after a 401) → the file to the storage URL as a
  multipart POST with the signed fields (no token, no cookies) → `POST /uploads/confirm`. Legacy: one multipart request
  per file to the existing route (`/prot/:id/foto-kegiatan` …, `/nfts/upload/image`). `transport.ts` = XMLHttpRequest
  (upload progress, abort). `errors.ts` = typed failures (API `code`, storage XML `<Code>`, network, cancel) →
  Indonesian sentences. `queue.ts` = pure queue (one file at a time, client checks first, cancel stops the rest, retry
  re-runs failed / cancelled only), `use-upload-queue.ts` = its React state, `prot-jobs.ts` = the form's files → jobs,
  `default-deps.ts` = the build's login and `getBackendApiUrl()`.
- **`components/uploads/UploadPanel.tsx`**: one row per file (name, field, size, progress bar with `role="progressbar"`,
  state, reason), "Batalkan" while running, "Coba lagi (n)" and "<label> tanpa file yang gagal" afterwards.
- **Pages**: `/prot/create` and `/prot/[id]/edit` save the record, then upload; the form is replaced by the panel (a
  second save would create a second record) and the detail page opens when everything is up. The NFT admin pages upload
  the images first and save the catalog record only when every image arrived.
- **Private files in the UI**: owners and reviewers get presigned URLs (with a query string) for unpublished records, so
  `ProtPhoto` shows them unoptimized automatically; public pages never receive them. Published files keep the public
  URL format, so `remotePatterns`, the 31-day cache and the hidden-media denylist are unchanged. The edit page still
  deletes by index; PATCH may send view URLs back (the backend maps them to keys).
- **Tests**: `tests/uploads/` (both modes with a fake transport, messages, queue, jobs, panel, the one-helper guard).
  Browser: `tests/e2e-local/uploads-local.e2e.mjs` (both start scripts take `-UploadMode`); screenshots
  `D:/dev-cache/screens/phase-32/`.

## Env Vars

See `.env.example` (copy to `.env.local`). `.env*` files are git-ignored except `.env.example`.

```
NEXT_PUBLIC_BACKEND_API_URL    # Backend base URL incl. /api. Required in development (http://localhost:3000/api); in production used only server-side (the browser uses /backend-api).
BACKEND_ORIGIN                 # Optional, build time. Origin behind the /backend-api rewrite (default https://api.nusantaralegacy.org); https only (http for localhost), no path, no trailing slash.
NEXT_PUBLIC_AUTH_MODE          # Optional, build time (Phase 29). "local" = the backend's self-hosted login (needs BACKEND_ORIGIN outside Vercel); anything else = Supabase (default).
NEXT_PUBLIC_SUPABASE_URL       # Supabase mode only.
NEXT_PUBLIC_SUPABASE_ANON_KEY  # Supabase mode only.
NEXT_PUBLIC_SHOW_PROT_DOCUMENTS # Optional, build time (Phase 25). "true" shows PROT documents on public pages; default off.
NEXT_PUBLIC_PROT_RESUBMIT_NOTE  # Optional, build time (Phase 26). "true" only after the backend deploy (Pending deployment item 13): the resubmit sends the note.
NEXT_PUBLIC_PROT_SELF_REVIEW_RULE # Optional, build time (Phase 26). "true" only after the same deploy: self-review blocked / admin override reason sent.
NEXT_PUBLIC_UPLOAD_MODE        # Optional, build time (Phase 32). "presigned" = files go straight to S3 and stay private until published (only after the backend runs UPLOAD_MODE=presigned and the bucket is set up, RUNBOOK D.2); anything else = legacy (default).
NEXT_PUBLIC_CHARACTER_SYNC     # Optional, build time (Phase 37). "true" only after the backend deploy (Pending deployment): the character choice is also kept on the account (GET/PUT /api/users/me/character); anything else = this browser only.
NP_PROXY_SECRET                # Phase 31, SERVER-ONLY (never NEXT_PUBLIC), read by the proxy (`proxy.ts`) at runtime on Vercel: the shared secret that makes the backend trust x-np-client-ip. Same value as the backend's NP_PROXY_SECRET, >= 32 characters; unset = no client-IP headers.
```

## Current direction

1. We are building "Jelajah Nusantara": a lightweight 3D virtual world inside Nusantara Play. Users pick a province on a map of Indonesia, walk around a small village scene, interact with PROT objects (only PROT with status ARSIP_NASIONAL), meet other players (multiplayer), and earn rewards.
2. Rewards come in two currencies. XP gives levels and leaderboard rank and is never redeemable. Points will later be redeemable for in-platform rewards (marketplace vouchers, NFT badges). Points can never be cashed out to money and never transferred between accounts.
3. Golden rule for rewards: the browser is never trusted. The client only reports actions; the backend validates them and decides every reward. Every point change goes through an append-only ledger with server-built idempotency keys.
4. Authentication is being migrated away from Supabase to a self-hosted auth module in the NestJS backend (Phase 07 = foundation, Phase 08 = login/register/refresh endpoints and cookies, later Google OAuth). Until the migration is done, do not add any NEW dependency on Supabase. Design (Phase 07):
   - Passwords: Argon2id via `@node-rs/argon2` (prebuilt binaries, no install scripts; works on Windows and node:alpine), memoryCost 19456 KiB, timeCost 2, parallelism 1. Legacy bcrypt hashes from Supabase are verified with `bcryptjs` and rehashed to Argon2id on the next successful login (Phase 08). Unknown emails are verified against a dummy Argon2 hash (`PasswordService.verifyDummy()`) so timing does not reveal accounts. Policy: 8 to 128 characters, not equal to the email (case-insensitive).
   - Access tokens: JWT, RS256, signed with `jose` (5.x, the CJS build that Jest can load), 15 minutes (`ACCESS_TOKEN_TTL_SECONDS`, default 900). Claims `sub` (users.id), `role`, `iss`, `aud`, `iat`, `exp`, `jti`; header `kid`. Public key at `GET /api/auth/jwks.json` (404 while local auth is disabled).
   - Refresh tokens: 32 random bytes, base64url; only the SHA-256 hex hash is stored (`refresh_tokens.token_hash`); 30 days (`REFRESH_TOKEN_TTL_DAYS`); rotated on every use (conditional UPDATE `revoked_at IS NULL` in a transaction). Reuse of a revoked token revokes the whole family (`reuse_detected`) and returns 401, EXCEPT when the token was rotated less than `REFRESH_REUSE_GRACE_SECONDS` (default 20) ago: then 409 `refresh_conflict` without revoking (two tabs refreshing at once; the client retries once with the newer cookie).
   - Browser path: the frontend calls the backend through the same-origin Vercel rewrite `/backend-api/*`, so cookies set by the backend belong to the FRONTEND domain, and the browser-visible path of the auth endpoints is `/backend-api/auth/*` (cookie Path/Domain must be chosen for that; implemented in Phase 08).
   - Transition: `AUTH_ACCEPT_SUPABASE_TOKENS` (default true) keeps accepting Supabase tokens through the legacy strategy (`src/modules/auth/legacy/`). `JwtAuthGuard` tries our `local-jwt` strategy first, then `supabase-jwt`.
   - Safe without config: if any of `JWT_PRIVATE_KEY`, `JWT_PUBLIC_KEY`, `JWT_KEY_ID`, `JWT_ISSUER`, `JWT_AUDIENCE` is missing (or the keys are invalid), local auth is disabled with one startup warning and the backend behaves exactly as before.
   - Endpoints (Phase 08, backend only; the frontend still signs in through Supabase until a later phase): `POST /api/auth/register`, `/login`, `/refresh`, `/logout`, `/logout-all`, and `/change-password` (local accounts locally, Supabase accounts through the unchanged legacy flow). Browser paths: `/backend-api/auth/*` in production, `/api/auth/*` locally. Login returns `{ accessToken, expiresIn, user }` (`user` = `GET /api/users/me`); the refresh token travels ONLY in a cookie. Register always answers 201 with the same body and never touches an existing account. Generic errors never reveal whether an email exists. Backend CLAUDE.md "Architecture" has the details.
   - Cookies (Phase 08): `np_refresh` = raw refresh token, httpOnly, Secure in production (`AUTH_COOKIE_SECURE`), SameSite=Lax, Path=`AUTH_COOKIE_PATH` (`/backend-api/auth` in production, `/api/auth` locally), host-only (no Domain: each frontend domain has its own session), Max-Age 30 days. `np_logged_in=1` = readable marker, same flags, Path=/, no secret; the frontend proxy (`proxy.ts`, the middleware until Phase 33) may use it ONLY to decide redirects, never as proof of a session. Both are cleared with the same attributes.
   - CSRF (Phase 08): the cookie-based endpoints (`/refresh`, `/logout`, `/logout-all`, and `/change-password` when it reads the cookie) require `X-Requested-With: nusantara-play` and an `Origin` that is in `FRONTEND_URLS` or fully matches a regex in `FRONTEND_ORIGIN_PATTERNS` (Vercel previews); otherwise 403. The frontend must send that header on these calls.
   - Email flows (Phase 09): email verification (24 h link) and password reset (1 h link) with one-time tokens in `auth_tokens` (hash only, single use, a new link invalidates the older one), endpoints `POST /api/auth/verify-email`, `/resend-verification`, `/forgot-password`, `/reset-password`; generic answers that never reveal an account; at most 3 emails per address per hour per purpose; Indonesian emails with links to `{APP_PUBLIC_URL}/verify-email?token=...` and `{APP_PUBLIC_URL}/reset-password?token=...` (the frontend pages are built in a later phase). Users may log in without a verified email; `emailVerified` is on `GET /api/users/me` and `@RequireVerifiedEmail()` (403 `EMAIL_NOT_VERIFIED`) is ready for Points. "Verified" lives in `user_credentials.email_verified_at` for accounts with a password and in `email_verifications` for accounts without one (Supabase-only now; Google-only accounts in Phase 10 write a row with method `google`). A password reset clears the lockout, revokes all refresh tokens and makes every access token issued more than 5 s before it invalid (also after change-password; the own session continues through its next refresh).
   - Self-service migration (Phase 09, owner decision): forgot-password works for EVERY account with that email, including Supabase-only accounts without local credentials; completing the reset creates their `user_credentials` (and marks the email verified), so the user can sign in with the self-hosted login from then on. The reset link proves ownership of the address.
   - Brute force (Phase 08): per-account lockout (`LOGIN_MAX_FAILED` 5 wrong passwords → locked `LOGIN_LOCK_MINUTES` 15, atomic counter in SQL), per-email limit (10 login attempts / 15 min, in memory), generous per-IP limits (login and register 30 / min, refresh 60 / min). See Risks.
   - Frontend on the self-hosted login (Phase 29): the frontend signs in with these endpoints when it is built with
     `NEXT_PUBLIC_AUTH_MODE=local`; the default `supabase` keeps today's Supabase login unchanged. One auth facade
     (`nusantara-play-fe/lib/auth/`), the build contains only one implementation (no Supabase code in local mode).
     Email/password only; Google for the local login is the next phase. **Production still runs Supabase mode**:
     switching needs the backend deployment first (frontend CLAUDE.md "Self-hosted login in the frontend (Phase 29)",
     go-live checklist; rollback = flip the variable back). Backend additions (additive, pending deployment item 14):
     429 `{code: "login_locked", retryAfterSeconds}` + `Retry-After` from the 5th failed login per email for 15
     minutes, given for known AND unknown emails alike (in-memory `LoginFailureTracker`, mirrors the database
     lockout, so no account is revealed), and `reason: "used" | "expired" | "invalid"` next to
     `invalid_or_expired_token`. No code tells a Supabase-only account apart (it would reveal accounts); the frontend
     shows the "Lupa kata sandi atau punya akun lama?" hint (Phase 30 wording) with every invalid-credentials error
     instead.
5. Multiplayer will run on a separate realtime server (Colyseus, Node.js, TypeScript) in nusantara-play-be/realtime/, with one room per province.
6. Hardware target: a mid-range Android phone (4 GB RAM, Chrome). Performance budget: at least 30 fps, initial 3D download max 5 MB, max 8 MB per province, max 100k triangles and 100 draw calls per scene, textures max 1024x1024 and compressed, max 20 visible avatars per room. A 2D fallback must exist for weak devices.
7. Out of scope: open world, vehicles, combat, heavy physics, AI NPCs, day-night cycle, realtime shadows, detailed avatar editors, realistic graphics.
8. Blockchain anchoring is not a priority. Do not change blockchain/ or src/modules/blockchain/ unless a phase asks for it.
9. Visual track first (owner decision, Phase 10): the boss needs something visual soon, so the frontend-only visual phases
   (V1 hub map, V2 province scene, ...) come before the remaining backend work (Google login, deployment), which continues
   afterwards. Visual phases reach users through Vercel only.
   - Pilot province: **Sumatera Selatan** (kode `16`, slug `sumatera-selatan`). It has **0 public PROT** in production
     (Phase 10), so V2 needs PROT content there first.
   - Rewards and multiplayer shown in demo phases are SIMULATED until the backend exists: clearly labelled in the UI
     ("Demo"; simulated rewards "Simulasi · tidak disimpan" since Phase 12) and never sent to or saved on the backend.
   - Demos are built on phase branches and shown to the boss through the Vercel preview link before anything is merged
     to production. Navbar links to /jelajah and /main exist since Phase 18 (owner decision).
   - Jelajah Nusantara V1 (Phase 10): `/jelajah` hub map of Indonesia (3D with three.js / @react-three/fiber /
     @react-three/drei, plus an SVG 2D fallback) and `/jelajah/sumatera-selatan` ("Segera hadir" placeholder). Frontend
     code lives only in `app/jelajah/`, `components/jelajah/`, `lib/jelajah/`, `public/jelajah/`; details in the frontend
     CLAUDE.md "Jelajah Nusantara". Province counts are computed on the client from `GET /prot?status=ARSIP_NASIONAL`
     (all pages); a backend endpoint `GET /api/jelajah/provinces` should replace that later.
   - Jelajah Nusantara V2 (Phase 11): `/jelajah/sumatera-selatan` is a walkable riverside village (procedural raised houses
     "terinspirasi rumah limas", CC0 low-poly nature and player character, 6 procedural PROT stands around a plaza, joystick
     or WASD/arrows, no bots). Stands fill automatically from the province's public PROT; production still has 0 there, so
     every stand shows "Segera hadir". Local development uses the labelled DEMO PROT. The scene is generic: later provinces
     add a scene data file (frontend CLAUDE.md "Province scene engine"). 3D assets are CC0 only, recorded in
     `public/jelajah/assets/ASSET_LICENSES.md`; `pnpm check:jelajah` enforces 8 MB per province and textures <= 1024 px.
   - Jelajah Nusantara V3 (Phase 12, polish): framed follow camera (player in the lower third, closer and wider on
     phones, 1.5 s entry glide), the hidden player's silhouette in the site's primary colour with a light edge, a neutral
     open pavilion in the plaza, larger fitted stand signs, light ambient motion (full tier only, never with reduced
     motion), a banner when the province has no public PROT yet, and a SIMULATED reward HUD (XP, level, Paspor with
     the 35 provinces, Misi). **Simulation only:** the rewards live in `lib/jelajah/demo-rewards.ts`, only in the
     browser tab's sessionStorage, labelled "Simulasi · tidak disimpan", and never reach the backend (a test guards the
     imports). Real rewards still follow item 3. Details in the frontend CLAUDE.md "Camera, polish and simulated rewards".
   - Jelajah Nusantara V4 (Phase 13, finishing the visual track before the backend work resumes): simulated levels start
     at 1 (level L needs 50 × (L − 1) × L total XP; the future backend uses the same curve), site-wide toasts at the top
     centre (kept clear of the Jelajah title bar, HUD and panel close button), a short "Segera hadir" phone stand prompt,
     a `?debug=1` stats overlay for measuring real phones, an automatic full → lite → 2d fallback when the frame rate
     stays low (never over a manual choice), and PROT photos through Vercel Image Optimization (`/prot` phone cold load
     2983 KB → 617 KB). Still no navbar link to /jelajah and no brand rename (both wait for the boss). Details in the
     frontend CLAUDE.md "Finish, real-device measurement and PROT photos".
   - Public page images (Phase 14): the landing page uses the same optimized photo approach as /prot (featured PROT
     through `ProtPhoto`; the desktop-only hero carousel through next/image and never downloaded on phones), so `/` on a
     phone cold load went from 1597 KB to 666 KB. Optimized images stay cached 31 days (`images.minimumCacheTTL`),
     which is safe only because every upload gets a new UUID object key (backend `StorageService.uploadFile()`). The
     site now really displays Plus Jakarta Sans and Geist Mono (separate commit, revertible). Details in the frontend
     CLAUDE.md "Public page images (Phase 14)".
   - Jelajah intro bumper (Phase 16, owner decision): opening `/jelajah` first plays a short animated tour of the
     whole site (6 scenes, 19 s: brand, Arsip PROT with the real public PROT count and photos, the province map with
     the provinces that have PROT, "Segera hadir" traditional games, events and members from `GET /stats/landing`,
     simulated XP and Paspor with "Mulai Jelajah"). Built in React + CSS + framer-motion (no video, no sound, no
     three.js), once per browser session (`sessionStorage`), always skippable ("Lewati", Esc), replayable from
     "Putar intro" in the hub's "Tampilan" menu, never on a province deep link. The hub loads its data and the 3D chunk
     behind it. Only real data or neutral text. The site name it shows is one constant, `SITE_NAME` in
     `nusantara-play-fe/lib/brand.ts` (since Phase 18 "Nusantara Legacy", shared by the whole site). Details in the frontend
     CLAUDE.md "Intro bumper (Phase 16)". Since Phase 17 it plays once per DAY per browser (local date in
     `localStorage['jelajah.bumperLastPlayed.v1']`, falling back to once per session when localStorage is
     unavailable), and its scene 4 has a "Main Congklak" button instead of "Segera hadir".
   - Hosted games (Phase 17, owner decision): the site hosts its own traditional games instead of linking to external
     sites (no files of the old external games exist, so games are built from scratch). The first is congklak in 2D
     (SVG + CSS, no three.js) at the public page `/main/congklak`, listed on `/main`: against the computer (Mudah,
     Sedang, Sulit; the AI runs in a Web Worker) or two players on one device. ONE common ruleset, "Aturan dasar",
     described in the game exactly as implemented and never claimed to be the only correct version; every rule switch
     lives in one config file, `nusantara-play-fe/lib/games/congklak/rules.ts`, for a curator to adjust. The Sumatera
     Selatan scene's plaza pavilion opens the game ("Main Congklak", neutral wording, no claim about where congklak
     comes from); the game page links back ("Kembali ke desa"). The landing page's "Mulai Tur Virtual" button and the
     carousel slide that pointed to external tour sites now open `/jelajah`. No navbar link yet. Details in the
     frontend CLAUDE.md "Games (Phase 17)".
   - Brand, navbar and login gate (Phase 18, owner decisions): the brand is "Nusantara Legacy" everywhere users see
     it, from one constant (`nusantara-play-fe/lib/brand.ts`, `SITE_NAME`); the navbar links to the Jelajah map
     ("Jelajah"; "Tur Virtual" on the landing page) and the games ("Game", `/main`), on phones too. **The Jelajah map
     requires login**: a logged-out visitor of `/jelajah` or `/jelajah/*` is sent to
     `/login?redirectTo=…&reason=jelajah`, sees "Masuk dulu untuk memulai Tur Virtual. …", and after logging in
     (email/password or Google) lands on the page they wanted; `redirectTo` is always a validated same-site path.
     The games under `/main` stay public. The gate uses the frontend's current login (Supabase today) and must move
     with it when the frontend switches to the self-hosted login. Landing statistics count only published content
     (ARSIP_NASIONAL PROT and their provinces), like the map and the bumper; numbers that are 0 are hidden. Details
     in the frontend CLAUDE.md "Brand, navbar and the Jelajah login gate (Phase 18)".
   - Concept video (Phase 19, owner decision): on the first `/jelajah` visit per browser a ≈48 s animated film ("Kenali"
     + the brand; 8 scenes: games in the courtyard, forgotten, Indonesia lights up, the archive, a province village,
     congklak with XP and a Paspor stamp, the community, start) plays after the intro bumper and before the map. Skippable
     ("Lewati", Esc), replayable ("Tonton pengenalan"), still frames with reduced motion, real data only
     (published PROT names and counts; no Points, prizes or multiplayer promised). Code-driven (React, framer-motion, SVG,
     a particle canvas on the 3D tiers), lazy-loaded, about 38 KB gzip. Every text and timing is in ONE file,
     `nusantara-play-fe/lib/jelajah/concept/script.ts`. The Jelajah login page no longer offers "Masuk sebagai Tamu"
     (the map needs an account; the games stay open) and the landing page's featured PROT are published only. Details
     in the frontend CLAUDE.md "Concept video (Phase 19)".
   - Gasing (Phase 20): the second self-hosted game, `/main/gasing` (public, listed on `/main` next to Congklak), 2D
     canvas, against the computer (Mudah, Sedang, Sulit) in two modes based on the published archive record "Gasing"
     (Kepulauan Riau): Uri (longest spin wins) and Pangkah (strike the opponent's spinning top; roles swap). Slingshot
     throw by touch/mouse or keyboard, best of 3, records nothing (item 11). ONE ruleset "Aturan dasar" in
     `nusantara-play-fe/lib/games/gasing/rules.ts` and every text in `texts.ts`, awaiting curator review. Not yet linked
     from the Jelajah pavilion or the bumper (they support one game only). Details in the frontend CLAUDE.md
     "Gasing (Phase 20)".
   - More provinces (Phase 22): four more provinces are enterable, each a distinct low-poly village built from data
     with the same engine and the same shared CC0 assets, with its published PROT on a stand: Aceh (dry-season timber
     stilt houses, an open hall), Kepulauan Riau (a coastal kampung with stilt houses in the sea, a jetty and a Gasing
     arena that opens `/main/gasing`), Jawa Tengah (a stepped-roof pendopo, rice terraces, a volcano in the haze, bamboo)
     and Sulawesi Selatan (a pinisi-like boat on the beach, raised houses with tiered gables). Buildings are loose hints
     ("terinspirasi"), never named in the UI. Provinces without a playable game show a "Game segera hadir" sign (no
     button). Sumatera Selatan stays the unchanged pilot. Every enterable province is marked on the map ("★ Desa"; since
     Phase 43 "★" + its province name) and has
     its own simulated Paspor stamp design. Jawa Barat has no scene (its only published record is a test record).
     Details in the frontend CLAUDE.md "More provinces (Phase 22)".
   - Sound (Phase 21): the concept film and the intro bumper have a gamelan-inspired score and synced sound effects,
     synthesized in code with the Web Audio API (no audio files or samples, no licences, no new dependency). Sound starts
     by itself only when the browser allows it (arriving by an in-app click); otherwise the film plays muted with a
     "Nyalakan suara" button. A sound toggle ("Suara") next to "Lewati", remembered per browser
     (`localStorage['np_sound_muted_v1']`) for both intros. Reduced motion keeps the sound. A voice-over can be added per
     scene later (none exist). The audio code loads only with the intros. Details in the frontend CLAUDE.md
     "Sound (Phase 21)".
   - Egrang (Phase 23): the third self-hosted game, `/main/egrang` (public, listed on `/main` next to Congklak and
     Gasing), a 2D canvas race against the computer (Mudah, Sedang, Sulit) in two variants, each based on its own
     published archive record: Bambu ("Egrang Bambu", Jawa Tengah: keep the swaying body balanced on tall stilts, a bad
     step can make you fall) and Batok ("Egrang Batok", Sulawesi Selatan: step on the kendang beat, out of rhythm the
     coconut shell slips off). Taps on the left / right half or ← / → keys; ONE ruleset "Aturan dasar" in
     `nusantara-play-fe/lib/games/egrang/rules.ts` and every text in `texts.ts`, awaiting curator review; synthesized
     sound on the Phase 21 engine; records nothing (item 11). Jawa Tengah and Sulawesi Selatan now have an egrang practice
     track instead of the "Game segera hadir" sign (it opens the game with their variant and leads back to the village);
     the intro bumper shows one button per game. Details in the frontend CLAUDE.md "Egrang (Phase 23)".
   - Privacy hotfix (Phase 25, urgent): published media cannot be removed in the UI, so the frontend hides problem files
     with ONE denylist, `nusantara-play-fe/lib/prot/hidden-media.ts`, applied by every renderer of PROT media (`/prot`,
     `/prot/[id]`, landing cards, Jelajah hub card, stand panels, 2d cards, bumper strip); PROT documents are not shown on
     public pages unless `NEXT_PUBLIC_SHOW_PROT_DOCUMENTS=true` (reviewer roles still see them). 13 files are hidden
     (personal data, children's faces without known consent, unrelated photos). Display filter only: the files stay in
     S3 and in the API until an admin removes them with the Phase 25 backend routes (Pending deployment item 12). Pavilion
     labels "Main Egrang Bambu" / "Main Egrang Batok"; every bumper scene uses the dense short-screen layout. Staff guide:
     `nusantara-play-be/docs/panduan-input-prot.md`. Details in the frontend CLAUDE.md "Hidden media and documents
     (Phase 25)".
   - PROT form and review (Phase 26, from the Phase 25 findings): the form has "Deskripsi Singkat" (shown in the Jelajah
     stand panel, about 280 characters, and on `/prot/[id]`) and "Jumlah Pemain" (integer >= 1), marks the fields
     recommended for Jelajah, offers only the upload types and sizes the server accepts (no DOC/DOCX) with Indonesian
     errors, and sends only the DTO's keys. "Ajukan Verifikasi" / "Ajukan Ulang" opens a dialog with a five-point
     checklist (not stored) and the contributor's own note; REVISI records use the resubmit route and show the reviewer's
     notes. The review page shows every text and media item and warns a reviewer who created the record. Works with the
     deployed backend; the backend half (no self-review, resubmit note) is Pending deployment item 13, and the frontend
     flags `NEXT_PUBLIC_PROT_RESUBMIT_NOTE` / `NEXT_PUBLIC_PROT_SELF_REVIEW_RULE` stay off until then. Details in the
     frontend CLAUDE.md "PROT form and review (Phase 26)".
   - Visual identity (Phase 27, from the design team's "Konsep Visual" in `nusantara-play-fe/docs/design/`; the boss
     wants the site to feel "Indonesia banget"): the warm palette #FEF3E2 cream, #F4AE52 amber, #D4621A terracotta,
     #2A1A0E dark brown ("kayu dan cokelat seperti rumah adat"), with darker derived shades wherever the brand colours
     fail WCAG AA for small text (every pair tested); light theme = cream / brown / terracotta, dark theme = brown /
     cream / amber. Poppins for body and UI, Cinzel Decorative for the logotype "Nusantara Legacy" (live text, a
     vertical terracotta-to-amber gradient on dark, solid dark brown on light) and a few large headings; both
     self-hosted. Original batik ornaments (a ceplok / kawung-like amber lattice) on the hero corners, dividers,
     footer, empty states, loading screens and the Paspor. Landing hero, navbars, footer, auth, app pages, game and
     Jelajah chrome, the intro bumper and the concept film follow it; the icons and the Open Graph image use a
     PROVISIONAL "NL" monogram until the design team delivers an icon. The 3D low-poly map (PDF page 4) is the next
     phase; the maps were not touched. Details in the frontend CLAUDE.md "Visual identity (Phase 27)".
   - Paper map (Phase 28, visual identity part 2, from the design reference on Konsep Visual page 4): the Jelajah map is a
     low-poly "paper" map of Indonesia: green faceted islands on thick dark-brown earth slabs, low-poly mountains and
     smoking volcanoes at real coordinates (data with sources in `nusantara-play-fe/lib/jelajah/map-nature.ts`), thin
     rivers and lakes, small pinisi-like ships sailing on a cream paper "sea" (brown paper in the dark theme), soft
     shadows, a tilted camera that frames the whole archipelago on every screen. All procedural (no new dependency, no
     image files; the reference image is never shipped). Every behaviour of the map is kept (cards, enterable provinces,
     tiers, fallback, `?debug=1`, intros, login gate); states read without colour alone (height, lift, amber rim,
     terracotta flag). Lite tier: fewer mountains, no rivers, no ships; 2d tier: the same look in SVG. The concept film's
     map scenes and the bumper's map follow it. Phase 27 cleanup items fixed (form hint overlap, Indonesian-only login
     and signup, accessible names, the 3:1 `border-input` token on every form control, egrang start buttons). Details
     in the frontend CLAUDE.md "Paper map (Phase 28)".
   - Visual polish (Phase 30, owner decisions from the Phase 28/29 reviews): the paper map is closer to the design
     reference (1.5x thicker slabs, thinner on small islands; 1.3x mountains and volcano cones; fainter province
     seams; hover, selected and PROT states keep their lift, rim and flag), Krakatau stands on its own small decorative
     islet in the Sunda Strait with a smoking cone (not a province, not clickable), the concept film's scene 5 uses the
     paper look, landscape phones show the whole archipelago below one compact title + HUD row (the map fits the screen;
     the legend is collapsible), and the login hint reads "Lupa kata sandi atau punya akun lama? Atur kata sandi baru
     lewat email." (local mode). Performance equal to Phase 28 (A/B). Details in the frontend CLAUDE.md "Paper map
     tuning, Krakatau, film scene 5, landscape phones (Phase 30)".
   - Deploy preparation (Phase 31; nothing deployed): one runbook for whoever gets server access
     (`nusantara-play-be/docs/deploy/RUNBOOK.md`, a one-page Indonesian summary for the boss next to it), a production
     container setup, deploy/backup/restore scripts rehearsed end to end on a local copy of the production baseline,
     and the visitor's IP behind Vercel (section "Deployment (Phase 31)"). Small frontend fixes: the login hint opens
     the plain `/forgot-password`, which now says "Punya akun dari sistem lama? Langkah ini juga berlaku untukmu."
     (`?legacy=1` still works), Krakatau's islet also on the 2d tier (decorative), the 2d tier on desktop keeps the
     reward HUD off the Aceh flag (`frameTop`), and a test in both repos that every source file is valid UTF-8.
   - Uploads (Phase 32; nothing deployed, both switches off): browsers can upload PROT files straight to S3 with
     short-lived presigned requests issued by the API (the API never holds the bytes), and new files stay PRIVATE until
     the record is published (ARSIP_NASIONAL): owners and reviewers see them through 15-minute presigned URLs, public
     pages never get them, publishing copies them to the public prefix, the Phase 25 REVISI route makes them private
     again. Behind `UPLOAD_MODE` (backend) and `NEXT_PUBLIC_UPLOAD_MODE` (Vercel), both `legacy` by default; switch only
     after the bucket's policy, CORS and IAM are set (`nusantara-play-be/docs/deploy/RUNBOOK.md` D.2). Legacy uploads
     keep working with bounded memory (disk spooling, at most 2 videos or 100 MB per request). Existing public files are
     not migrated. One upload helper in the frontend (progress, cancel, retry, Indonesian errors). Local S3 = MinIO
     (`npm run storage:up`). The local login e2e scenario 6 was a test race, fixed. Details in the backend CLAUDE.md
     "Uploads (Phase 32)" and the frontend CLAUDE.md "Uploads (Phase 32)".
   - Village camera (Phase 34, village revision part 1 of 3, owner): in every province the camera orbits the player freely
     (360° drag on the screen, pinch or wheel to zoom, Q/E and comma/period, R or the "Reset kamera" button; one-time
     hint "Geser layar untuk melihat sekeliling"), movement follows the camera, the camera never goes into a building or
     below the ground. E interacts while a "Lihat" / "Main ..." prompt is shown and otherwise turns the camera (owner
     decision). Every village looks finished from every side: roofs closed from below, a natural boundary of shrubs and
     trees all around (water or a landmark where it already bounds the village), hills on the horizon, a sky (the same in
     both site themes, owner decision), a two-sided "Game segera hadir" board; the first view is unchanged. The concept
     film's final scene shows the wordmark in solid cream #FEF3E2 (with a soft halo for contrast). Parts 2 (new rumah
     adat) and 3 (a new character) must respect the camera parameters in the frontend CLAUDE.md "Village camera
     (Phase 34)".
   - Rumah adat (Phase 35, village revision part 2 of 3, owner): the houses of Aceh (Krong Bade), Sumatera Selatan
     (Rumah Limas), Jawa Tengah (Joglo) and Kepulauan Riau (Belah Bubung) are built in code, low-poly, after the design
     team's 2D reference renders (`nusantara-play-fe/docs/design/rumah-adat/`; never shipped as images): one large rumah
     utama per village closely after the reference and smaller variants of the same style, modelled on every side,
     colliders and camera solids that respect the Phase 34 camera contract, fewer ornament pieces on the lite tier, the
     new silhouettes on the 2d tier. Every village has a gate (gapura) in its houses' style where the entrance path
     leaves through the southern boundary (Sulawesi Selatan, without a reference yet, keeps its houses and gets a gate in
     their style). Fixes: no standing inside a collider at the village edge, site-wide toast colours meet WCAG AA, the
     "PROT … sedang dalam proses kurasi" banner is one compact line on landscape phones. Performance within budget
     (A/B). Riau's reference is committed, Riau has no village yet. Details in the frontend CLAUDE.md "Rumah adat
     (Phase 35)".
   - Quick fixes from the boss's review (Phase 36): (1) the village camera never moves by itself any more (the Phase 34
     camera collision "suddenly adjusts itself when there is an object; users get confused and dizzy"): it moves only
     with the user's input and the walking player, never below the ground; whatever stands between the camera and the
     player (walls, roofs, trees) fades in a soft see-through circle around the player instead, and a camera inside a
     building sees through it. (2) Egrang Batok: steps on the correct tempo no longer miss: the kendang is heard exactly
     on the beat that judges the steps, every tap is judged at its own moment, one tap never counts twice, a slip costs
     exactly one beat; a rhythm-game beat track ("Kiri" / "Kanan" markers reaching a line over the pads, "Berikutnya" on
     the next pad, "Tepat!" / "Terlalu cepat" / "Terlalu lambat" / "Kaki salah" after every step) and an optional
     "Kalibrasi ketukan". (3) The Egrang finish banner reads "JUARA" in gold #D3AF37 with a dark-brown outline. Details
     in the frontend CLAUDE.md "Village camera (Phase 34)" (contract updated) and "Egrang Batok timing (Phase 36)".
   - Characters (Phase 37, village revision part 3 of 3, owner): the village player is a chibi art-toy character built
     in code after the design team's renders (`nusantara-play-fe/docs/design/karakter/`; never shipped as images), in
     the visited province's costume (Aceh, Sumatera Selatan, Jawa Tengah, Sulawesi Selatan after the renders; Kepulauan
     Riau a PROVISIONAL neutral outfit until its design arrives), in the user's gender and one of the design team's
     five skin tones, with idle (breathing, weight shift, head), walk and run blended by speed, a turn lean and
     blinking. A "Karakter" page under Profil (`/profile/karakter`) chooses gender and skin tone and previews each
     province's costume in 3D (a still picture on the 2d tier). The choice is kept per browser; an account copy
     (`GET/PUT /api/users/me/character`, table `user_character_preferences`) waits for the deploy behind
     `NEXT_PUBLIC_CHARACTER_SYNC`. The village lights are more neutral and brighter (Neutral tone mapping), so creams,
     light blues and skin tones read as in the references. Addendum: Egrang Batok touch taps get +30 ms until a
     calibration is stored; walls and roofs in the see-through circle stay about 25 % visible. Details in the frontend
     CLAUDE.md "Characters (Phase 37)".
   - 2D characters and the new Egrang look (Phase 38, owner): the player characters also exist as flat 2D vector
     characters for the mini games (`nusantara-play-fe/lib/character/flat/`; flat solid colours, no outlines, after the
     design team's 2D references, never shipped as images): a small 2D skeleton whose poses games animate, a face with
     blinking and four expressions, the five skin tones, every province's costume (Kepulauan Riau provisional), drawn on
     a canvas at any size or as a static SVG; a dev-only gallery `/dev/karakter-2d`. Egrang's racers are these
     characters (the player = the user's gender and skin tone in the variant's costume, Bambu = Jawa Tengah, Batok =
     Sulawesi Selatan; the computer = the other gender with another skin tone and headwear, its own tag and lane marker),
     walking on stilts or coconut shells, falling, cheering at "JUARA", disappointed when losing; rules, timing and AI
     unchanged. Small fixes: "Profil" in the navbar, the village keyboard walks by default and Shift runs, the character
     page's province name in plain Cinzel, the unused `player.glb` removed. Details in the frontend CLAUDE.md "2D
     characters (Phase 38)" and "Egrang racers (Phase 38)".
   - Dapur Rasa (Phase 39, the boss's concept with the owner's design): the fourth self-hosted game, `/main/dapur-rasa`
     (public, listed on `/main`), a regional cooking and serving game in a warung of the chosen province (Aceh,
     Sumatera Selatan, Kepulauan Riau, Jawa Tengah, Sulawesi Selatan; four dishes each, flat food drawn in code). In 3
     minutes orders keep coming: build each dish on the plate from the trays, cook what needs cooking at up to two
     stoves (it burns if left), serve it to the right customer; 3 lives, a wrong dish costs one, an impatient customer
     leaves without costing one; points by complexity, speed and combo, a special customer tips, the last 45 s are
     "Jam Sibuk!". Customers are the Phase 38 flat characters in the province's costume (some guests from other
     provinces), the cook is the user's character. Mudah / Sedang / Sulit tuned with a documented simulated player;
     synthesized sound; touch, mouse, keyboard and screen readers. Every village has a "Warung Dapur Rasa" that opens it
     with that province (Aceh's "Game segera hadir" sign is replaced; the scene engine has several game spots per
     village), the intro bumper a "Main Dapur Rasa" button. ALL menus, facts and rules await curator review
     (`nusantara-play-fe/lib/games/dapur-rasa/texts.ts`, `rules.ts`). Records nothing (item 11). Fix: Egrang name tags
     keep off the finish banner and the HUD chips. Details in the frontend CLAUDE.md "Dapur Rasa (Phase 39)".
   - Galasin (Phase 40, the boss's rules with the owner's design): the fifth self-hosted game, `/main/galasin` (public,
     listed on `/main`), a timing game on a gobak sodor court drawn in chalk: one tap (Space / Enter / click) hops one
     box forward past guards who walk left and right along their lines; touched = "Mati!" (the run ends); the far end is
     "Balik!", home again "Pulang!" (a lap), after which the guards speed up and new moves appear (feints, a wide line
     with two guards, early turns telegraphed by a foot-stamp). The player is the user's flat 2D character in the chosen
     province's costume (five provinces), the guards and teammates the province's characters. Mudah / Sedang / Sulit
     tuned with a documented simulated player; "Bantuan waktu" slows the guards 40 % for keyboard and screen-reader
     players (no best score then). No archive record of galasin exists yet: the "Tentang permainan" card and every rule
     await curator review (`nusantara-play-fe/lib/games/galasin/texts.ts`, `rules.ts`). Every village has a "Lapangan
     Galasin" (a flat chalk court with a sign) that opens it with that province; the warung's board now reads "Warung
     Dapur Rasa"; the intro bumper shows five game buttons. Gasing and Congklak show their players as flat 2D characters
     too (reactions, the turn by pose and text), and Dapur Rasa's start screen shows the local best. Records nothing
     (item 11). Details in the frontend CLAUDE.md "Galasin (Phase 40)".
   - Engklek (Phase 41, the boss's rules with the owner's design): the sixth self-hosted game, `/main/engklek` (public,
     listed on `/main`), on a 9-box engklek court drawn in chalk (single boxes 1, 2, 3, 6; side by side 4-5 and 7-8; the
     head 9). Each turn the player throws the gacuk (a tile shard) into the target box by dragging back and releasing (or
     arrows + holding Space); it must stop fully inside the box, off the lines. Then the player hops with the two big
     buttons "1 KAKI" (single boxes) and "2 KAKI" (double rows, the head, home), jumps over the gacuk's box, turns at the
     top, picks the gacuk up with "Ambil" on the way back and hops home: the box is cleared. A wrong button, stepping on
     the gacuk's box, losing balance on one foot (a wobble meter) or a throw onto a line is a "Meleset"; three end the
     game; after all nine a bonus "Sawah" throw. HUD "Skor" and "Meleset n/3" (the boss's words). Mudah / Sedang / Sulit
     tuned with a documented simulated player; "Bantuan waktu" (wider balance window, the aim guide everywhere, no best
     score). No archive record of engklek exists: "Tentang permainan" and every rule await curator review
     (`nusantara-play-fe/lib/games/engklek/texts.ts`, `rules.ts`). Every village has a "Lapangan Engklek" (a flat chalk
     court with a sign) that opens it in that province; the intro bumper shows six game buttons. The flat character
     costumes now load per province (each game downloads only the costumes it shows), and in Gasing, Congklak and Egrang
     the player wears the costume of the village the game was opened from. Records nothing (item 11). Details in the
     frontend CLAUDE.md "Engklek (Phase 41)".
   - Lagu Daerah (Phase 42): the seventh self-hosted game, `/main/lagu-daerah` (public, listed on `/main`), a rhythm game
     on regional songs played with gamelan: notes fall down lanes themed as instruments (gambang, bonang, saron, siter)
     and the player taps them on the hit line ("Pas!" / "Bagus" / "Meleset"); each tap plays the note in its lane's
     instrument, so the player plays the melody, and a soft suling sings every note the player misses. Mudah (2 lanes),
     Sedang (3), Sulit (4 lanes and held notes), and "Mode dengar" (one big button, tap on the beat, a live region for
     screen readers); a "Semangat" meter (the audience) ends Sedang and Sulit when it empties ("Coba lagi"); a karaoke
     line; a tap-along calibration per device (touch +30 ms until calibrated, as Egrang Batok). Songs are DATA: a song
     file in not angka (`nusantara-play-fe/lib/games/lagu-daerah/songs/`), validated by a schema; the content team
     submits songs as text following `nusantara-play-fe/docs/lagu-daerah/FORMAT.md` (Indonesian, with a rights / origin /
     melody-check checklist). **Song rights rule (owner)**: only songs the project has cleared go into the game; Phase 42
     has exactly one, "Cublak-Cublak Suweng" (Jawa Tengah, traditional, often attributed to Sunan Giri: stated as an
     attribution, never as a fact), whose melody was written from memory and is marked "melodi perlu dicek oleh
     pemusik/kurator", curator status "menunggu tinjauan". The other four provinces show "Lagu segera hadir" (no title, no
     melody). No village spot; the Jawa Tengah village lists "Lagu Daerah" as a link on its 2d tier and in its
     screen-reader list. The intro bumper shows seven game buttons. Engklek's keyboard power also steps with ↑ / ↓ (Enter
     throws). Records nothing (item 11). Details in the frontend CLAUDE.md "Lagu Daerah (Phase 42)".
   - Playtest fixes (Phase 43, the boss's notes): every game has one back control ("← Semua game", or "Kembali ke desa" /
     "Kembali ke peta" when opened from Jelajah); during a round it pauses the game and asks first ("Permainan dijeda":
     Lanjut, Main ulang, Keluar), and the browser's or Android's back gesture opens the same sheet (one guard history
     entry, never one per round). Engklek: a guided first turn (an animated hand for the throw, "Tekan tombol yang
     menyala"; a practice Meleset is not counted), a hint line and a glowing button (Mudah at once, Sedang after 2 s,
     Sulit never), Meleset 5 / 4 / 3 and an easier Mudah and Sedang. Dapur Rasa Sulit: two plates, three stoves, faster
     arrivals and a heart back after five correct dishes in a row; every round that runs out of time ends with
     "Waktu habis!", a kentongan and the gong. Lagu Daerah on phones: the song clock starts only once the phone's audio
     really plays ("Ketuk untuk mulai suara"; "Suara terhenti — ketuk untuk lanjut" if it stops), never ends at once,
     "Main lagi" resets fully, fewer voices on touch screens, a one-time calibration suggestion, and a `?debug=1` panel
     with "Salin info" for testers; Cublak-Cublak Suweng's melody and lyrics now come from the content team's submission
     (a published not angka; still "melodi perlu dicek"). Addendum: the map's flags read the province name ("★ Jawa
     Tengah"; a short form such as "★ Jateng" only where flags would collide; never hidden); Lagu Daerah Sedang charts
     about 80 % of Sulit's notes again (half of the weak-beat notes dropped, stars 64 / 83 / 93); Gasing and Congklak
     play the gong and the end phrase at the end of a match. Details in the frontend CLAUDE.md sections marked Phase 43.
   - Floor stripes fix (Phase 44, user report: dense white stripes on the Joglo veranda floor in Jawa Tengah on one PC,
     clean on another): two surfaces lay in exactly the same plane (the Joglo plinth's cream body and its dark top band),
     so the GPU's rounding decided which one showed. The band is now a frame round the body (the floor is cream as in the
     design reference), every other coplanar pair in the five villages was separated or removed, the blob shadows sit
     4 mm or more from every ground layer, and a test scans every village for coplanar surfaces. Rule: "Depth and
     coplanar surfaces (Phase 44)" under Engineering rules.
   - Congklak and Gasing sound (Phase 45): both games have full in-game sound and music, synthesized in code like the
     other games (no recordings, no samples): Congklak a wooden tok per seed on a slendro-like pitch walk, rattles,
     the store, capture, extra-turn and turn cues and a calm gamelan loop; Gasing a rope creak while winding up, the
     throw, the landing, one hum per spinning top that drops and wobbles as it slows, wood hits with a crowd "ooh" on
     strong ones, the clatter and the scrape, a kentongan at each round and a livelier loop whose kendang follows the
     action. Both have the 🔊/🔇 toggle in the same place as the other games (the saved choice is shared by all games;
     the first tap only unlocks audio, it never turns sound on against the choice); the pause sheet, a hidden tab or
     leaving silence everything at once. The cue sheets are in `nusantara-play-be/docs/phase-reports/phase-45.md`.
     Details in the frontend CLAUDE.md "Congklak and Gasing sound (Phase 45)".
10. Real rewards, part 1 (Phase 15, backend only): `nusantara-play-be/src/modules/rewards/`. `RewardsService` is the
    ONLY code that changes XP and Points. Every change is one transaction: `pg_advisory_xact_lock` per user, server-built
    idempotency keys (`PROVINCE_ENTER:{userId}:{provinsiKode}`, `PROT_VIEW:{userId}:{protId}`,
    `PASPOR_STAMP:{userId}:{provinsiKode}`; a repeated request is answered with `duplicate: true` and no error), rows in the
    append-only `reward_ledger` (a database trigger refuses UPDATE, DELETE and TRUNCATE; corrections are new compensating
    rows), and atomic increments of `reward_balances` (XP, Points, level) in the same transaction.
    - Two currencies: XP (levels, leaderboard, never redeemable) and Points (redeemable later for in-platform rewards;
      never cashed out, never transferable).
    - **Browser-reported actions give XP only, never Points** (a script can fake them). Points will come only from
      server-verified actions (server-graded quizzes, organizer-confirmed event check-ins, realtime-verified mini-games).
      Phase 15 has no rule that grants Points; only `ADMIN_ADJUST` can change them. Points need a verified email (otherwise
      only the XP part is granted) and stay on hold for `POINTS_HOLD_DAYS` (default 7) before they become redeemable.
    - Rules and every reward number live in ONE file, `src/modules/rewards/rewards.rules.ts` (same numbers as the Jelajah
      simulation): PROVINCE_ENTER +25 XP once per province; PROT_VIEW +10 XP once per PROT, ARSIP_NASIONAL only;
      PASPOR_STAMP +50 XP once per province, granted automatically when the user has viewed min(3, the province's
      ARSIP_NASIONAL PROT count) PROT there and the province has at least one. Levels: level L needs 50 × (L − 1) × L
      total XP (`levelForXp()` in `level.ts`).
    - Endpoints (login required, local and legacy Supabase tokens): `POST /api/rewards/activities {type, refId}` (only
      PROVINCE_ENTER and PROT_VIEW; the PROT's province comes from the database; 60 / min per user), `GET /api/rewards/me`,
      `/me/ledger`, `/me/paspor`, `/leaderboard?scope=national|province&provinsiKode=` (top 50 + own rank, public user
      shape, 60 s in-memory cache), `POST /api/admin/rewards/adjust` (admin_kpoti, audited, reason >= 5 characters).
    - Reconciliation: `npm run rewards:reconcile` recomputes balances and levels from the ledger and reports differences;
      `-- --fix` rewrites them. Manual walk-through: `nusantara-play-be/docs/rewards-local-testing.md`.
    - The Jelajah HUD keeps its SIMULATION (item 9) until the frontend switches to the self-hosted login in a later phase;
      only then may it call these endpoints.
11. Games record nothing yet (owner decision, Phase 17): games are played without logging in, and nothing about a game
    (moves, results, scores, XP) is recorded or sent to the backend. Only local settings (difficulty, animation speed,
    last mode) are kept in `localStorage['games.congklak.settings.v1']` (try/catch). A test fails if a game file calls
    the network or imports API code. Gasing (Phase 20) follows the same rule: `localStorage['games.gasing.settings.v1']`
    (mode, level) and `localStorage['games.gasing.tutorialSeen.v1']` only; Egrang (Phase 23) `localStorage['games.egrang.settings.v1']`
    (variant, level) and `localStorage['games.egrang.tutorialSeen.v1']` only (plus the shared sound choice `np_sound_muted_v1`).
    Dapur Rasa (Phase 39): `localStorage['games.dapur-rasa.settings.v1']` (province, difficulty),
    `['games.dapur-rasa.tutorialSeen.v1']` and `['games.dapur-rasa.best.v1']` (the best score per province and difficulty,
    shown on the end screen of this browser only, never sent anywhere). Galasin (Phase 40):
    `localStorage['games.galasin.settings.v1']` (province, difficulty, the "Bantuan waktu" assist),
    `['games.galasin.tutorialSeen.v1']` and `['games.galasin.best.v1']` (best per province and difficulty, never for a
    run with the assist; start and end screens). Dapur Rasa's best also shows on its start screen since Phase 40.
    Engklek (Phase 41): `localStorage['games.engklek.settings.v1']` (province, difficulty, the "Bantuan waktu" assist),
    `['games.engklek.tutorialSeen.v1']` and `['games.engklek.best.v1']` (best per province and difficulty, never for a
    game with the assist).
    Lagu Daerah (Phase 42): `localStorage['games.lagu-daerah.settings.v1']` (province, song, difficulty, lyrics on / off,
    Mode dengar, this device's calibration offset), `['games.lagu-daerah.tutorialSeen.v1']` and
    `['games.lagu-daerah.best.v1']` (best per song and mode, never for a song that ended early).
    Phase 43: `localStorage['games.engklek.guidedSeen.v1']` (the guided first turn was seen) and
    `['games.lagu-daerah.touchCalSuggested.v1']` (the calibration was suggested once on this touch device).
    A later phase may add rewards for games, but only through server-verified results
    (item 10: browser-reported results never give Points, and a game result reported by the browser is not proof).

## Deployment (Phase 31)

Nothing is deployed yet; nobody has server, database, AWS or DNS access. When access arrives, follow
**`nusantara-play-be/docs/deploy/RUNBOOK.md`** (English, for whoever deploys: access checklist, deploy day with a check
and a rollback per step, login cutover, optional database move, operations) and give the boss
`nusantara-play-be/docs/deploy/RINGKASAN-UNTUK-BOS.md`. `docs/deploy/INVENTORY.md` has every pending item, migration and
env var in tables. The old team's `docs/deployment-vps.md` was deleted in Phase 33 (the runbook replaces it).

- **Image and stack**: `Dockerfile` (node 24 bookworm-slim, non-root `node`, production dependencies only, HEALTHCHECK;
  `docker/entrypoint.sh` commands `serve`, `migrate`, `migrate-show`, `migrate-revert`, `reconcile`, `generate-keys`),
  `docker-compose.prod.yml` (tagged image `nusantara-api:<UTC time>-<sha>`, read-only filesystem, no capabilities,
  limits for a 2 vCPU / 4 GB VPS, log rotation, port on 127.0.0.1 only, optional PostgreSQL behind the profile
  `selfhosted-db`). Secrets only in `/etc/nusantara/api.env` on the server (template `.env.production.example`).
- **Health**: `GET /api/health` = 200 `{"status":"ok","db":"ok"}` only when `SELECT 1` answers within 2 s, else 503;
  no versions, no hosts, `Cache-Control: no-store`.
- **Scripts** (`nusantara-play-be/scripts/deploy/`, bash, `set -euo pipefail`, `--dry-run`, shellcheck clean):
  `deploy.sh` (lock → build → backup → read-only `migrate-check.sh` → migrations with the new image while the old API
  serves → switch → health → automatic rollback to the previous tag; migrations are never reverted automatically),
  `backup.sh` (pg_dump -Fc of `public` with the client version of the server, row counts, sha256, optional GPG,
  retention), `restore.sh` (one transaction, refuses the production database without `--allow-production` and a typed
  confirmation, compares row counts), `migrate-check.sh` (exit 2 = unknown schema, stop), `smoke.sh` (read-only checks
  from outside), `server-bootstrap.sh` (Ubuntu 24.04: Docker, ufw 22/80/443, unattended upgrades, `deploy` user,
  key-only SSH with a lockout guard), `disk-check.sh`. Timers, cron, logrotate and `deploy.env.example` in `deploy/`;
  nginx templates in `nginx/` (`api.conf.template`, `api-http-only.conf.template`; the old `nginx/nginx.conf` for the
  dead kpoti.id host was removed); least-privilege S3 policy `docs/deploy/iam-policy-s3.json`.
- **Rehearsal** (Phase 31 report, section 8): a local database at the production baseline (the four post-baseline
  migrations reverted from a `db:setup` database), `deploy.sh` end to end (4 migrations, healthy), `smoke.sh` 16/16,
  automatic rollback after a crashing release, backup → restore into fresh databases (plain and GPG) with identical row
  counts, the nginx template with TLS in front, and next start → nginx → API for the client IP. The production schema
  itself is still unknown: `migrate-check.sh` decides on the day.
- **Client IP behind Vercel**: the frontend proxy (`proxy.ts`; `middleware.ts` until Phase 33) runs for `/backend-api` too (no session check, no redirect),
  always removes incoming `x-np-client-ip` / `x-np-proxy-secret` and, on Vercel with `NP_PROXY_SECRET` (server-only,
  ≥ 32 characters), sets them (`x-np-client-ip` from Vercel's `x-real-ip`; `lib/http/backend-proxy-headers.ts`). The
  backend (`src/common/http/client-ip.ts`, installed in `main.ts`) uses `x-np-client-ip` only when the secret matches
  (constant-time, single plain IP), else `req.ip` (TRUST_PROXY), and removes both headers; the throttler tracker,
  audit rows, refresh-token metadata, register and the email flows use `clientIpOf()`. nginx passes both headers on
  purpose (it cannot tell Vercel from a direct caller; the secret makes a forged header harmless).

## Deployment facts

- Frontend: Vercel. **The product uses only https://nusantaralegacy.org** (owner decision, Phase 10). `nusantaravirtual.org` is
  retired: `next.config.ts` `redirects()` sends every request whose Host is `nusantaravirtual.org` or
  `www.nusantaravirtual.org` to `https://nusantaralegacy.org` with a 308, same path and query, `/backend-api` included.
  `www.nusantaralegacy.org` is redirected by Vercel itself (307 to the apex, Phase 10 check), so the app has no rule
  for it; never add one for the apex (loop risk). Phase 10 finding: the TLS certificate covers only the apex, so
  `https://www.nusantaralegacy.org` and `https://www.nusantaravirtual.org` fail with a certificate error in browsers
  (fix in the Vercel domain settings). All domains point to the same Vercel IP.
- Production database: PostgreSQL, most likely on Supabase. Never connect to it from a dev machine.
- Production backend: **confirmed** (Phase 01) at `https://api.nusantaralegacy.org` (API under `/api`; IP 103.235.72.203, nginx/1.24.0 on Ubuntu in front of the NestJS app). The live frontend bundle has `NEXT_PUBLIC_BACKEND_API_URL=https://api.nusantaralegacy.org/api` baked in. Hosting provider of that server is unknown. The repo's old `nginx/nginx.conf` (`server_name api-nusantaraplay.kpoti.id`, which no longer resolves) was removed in Phase 31; `nginx/api.conf.template` is the new site, and production's real nginx config is still unknown (RUNBOOK A.4 records it read-only first).
- Production backend CORS: its allowlist contains `https://nusantaravirtual.org` but **not** `nusantaralegacy.org` (Phase 03: `Access-Control-Allow-Origin` is returned only for `Origin: https://nusantaravirtual.org`). **Nobody currently has access to that server**, so its CORS config, nginx config and env cannot be changed or inspected.
- Browser → backend: browser calls go to the same-origin path `/backend-api/*`, which a Vercel rewrite (frontend `next.config.ts`) proxies to `https://api.nusantaralegacy.org/api/*` (Phase 03). Server-side calls (server components, route handlers) go directly to `NEXT_PUBLIC_BACKEND_API_URL`.
- Local development database: PostgreSQL 15 in Docker (`nusantara-play-be/docker-compose.dev.yml`, container `nusantara-dev-db`, `127.0.0.1:5432`), databases `nusantara_play_dev` and `nusantara_play_test` (Phase 05). See "Local development".

### Pending deployment (backend, not yet on the production server)

Nobody has access to the production backend server yet. Frontend changes reach production through Vercel and are not
listed here unless they wait for the backend. **Do them in this order, following `docs/deploy/RUNBOOK.md`** (section in
brackets); `docs/deploy/INVENTORY.md` section 1 has the same list as a table with the verification of each item.
`deploy.sh` runs the migrations (steps 3 to 6c) before the new code starts; 3 to 6a and 6c only add objects
(`IF NOT EXISTS`), 6b only rewrites string-encoded media values into the same data as real arrays; the old code reads
both, every `down()` was tested (Phase 31 rehearsal, 6a and 6b in Phases 32 and 33).

1. **Read-only inspection and a full database backup** before anything else [A.4, B.2 step 6]. `migrate-check.sh` must
   show the `migrations` table ending at `EnableRlsOnPublicTables1776051967117` (the baseline); exit 2 = stop and compare.
2. **Server env** `/etc/nusantara/api.env` [B.2]: `TRUST_PROXY=loopback, uniquelocal` (API in Docker behind the host
   nginx; Phase 06 item), `NP_PROXY_SECRET` (Phase 31), `JWT_PRIVATE_KEY` / `JWT_PUBLIC_KEY` / `JWT_KEY_ID` generated ON
   the server (`generate-keys`; never dev keys), `JWT_ISSUER=https://api.nusantaralegacy.org`, `JWT_AUDIENCE=nusantara-play`,
   `AUTH_ACCEPT_SUPABASE_TOKENS=true`, `AUTH_COOKIE_PATH=/backend-api/auth`, `AUTH_COOKIE_SECURE` empty (NODE_ENV is
   production in the image), **`FRONTEND_URLS=https://nusantaralegacy.org`** (the CSRF check and CORS; the old server lacks
   it), `FRONTEND_ORIGIN_PATTERNS` empty, `APP_PUBLIC_URL=https://nusantaralegacy.org`, real `SMTP_*` with a sender of the
   production domain (never Mailpit), `AWS_REGION=ap-southeast-2` and a least-privilege key, optional TTLs,
   `POINTS_HOLD_DAYS`.
3. Migration `1795000000000-AddCatatanKuratorToVerifikasiQueue` (Phase 06, B7): nullable `verifikasi_queue.catatan_kurator`.
4. Migration `1795100000000-CreateSelfHostedAuthTables` (Phase 07): `users.supabase_user_id` nullable (unique kept),
   `user_credentials`, `refresh_tokens`, `auth_identities`.
5. Migration `1795200000000-CreateEmailAuthTokens` (Phase 09): `auth_tokens`, `email_verifications`.
6. Migration `1795300000000-CreateRewardsLedger` (Phase 15): four reward tables, `reward_ledger_append_only()` and its
   two triggers. Needs `uuid_generate_v4()` (checked by `migrate-check.sh`).
6a. Migration `1795400000000-CreateMediaUploads` (Phase 32): table `media_uploads` (direct uploads; unused while
   `UPLOAD_MODE=legacy`).
6b. Migration `1795500000000-NormalizeProtMediaJsonb` (Phase 33), the only DATA migration: PROT media stored as a JSON
   string inside the jsonb columns (`fotoKegiatan`, `videoKegiatan`, `dokumen_kurikulum`, `peralatan` and its `fotoAlat`)
   become the real array they hold; correct rows untouched, idempotent, `down()` a documented no-op (the app reads both
   shapes). **Needs the pre-deploy backup** (`deploy.sh` takes it; never `--skip-backup` here). Verify: the count query in
   [B.4] (string-typed values) = 0.
6c. Migration `1795600000000-CreateUserCharacterPreferences` (Phase 37): table `user_character_preferences` (user, gender,
   skin tone 1..5; additive, the old code never reads it).
7. **The new code** [B.4] (one release, `deploy.sh`; `npm ci` in the image adds cookie-parser): Phase 06 fixes (B1
   media ownership and audit, B7 `catatan`, B4/B5 race-safe stock and queue claims, P1 public user shape, P2 no personal
   data in logs, P3 per-user throttling, P4 `avatar_url` rule); Phase 07 to 09 self-hosted auth, cookies, CSRF, lockout,
   email verification and reset (`emailVerified`, daily token cleanup, access tokens older than a password change
   rejected); Phase 15 rewards endpoints; Phase 18 published-only landing statistics; Phase 25 admin routes
   (`/api/admin/prot/:id/media/remove`, `/revisi`); Phase 26 no self-review and the resubmit note; Phase 29
   `login_locked` 429 and `reason` on token errors; Phase 31 health with database and the client IP; Phase 32 legacy
   uploads on disk with lower limits (the compose file adds the volume `nusantara-api-upload-spool`), the upload routes
   (off: `UPLOAD_MODE` unset = legacy), PROT media views and the publish/REVISI moves (no effect until files are
   uploaded privately); Phase 33: the generic `/api/upload/*` routes are gone (404), PROT media index deletes remove only
   the record's own files, PROT media written as real jsonb arrays, query logs without parameters, nginx template body
   limit 110 MB. Verify with `smoke.sh`, `reconcile` (exit 0), the 5-failure check [B.4], one legacy photo upload, the
   item 6b count query (0) and `POST /api/upload/image` → 404. Phase 37: `GET / PUT /api/users/me/character` (the
   user's character choice).
8. **`NP_PROXY_SECRET` in Vercel** (Production, server-only, same value) and redeploy [B.5 step 1]; check with an audited
   admin action that `audit_logs.ip_address` is the admin's own IP.
9. **`audit_logs` password redaction** (Phase 06 finding; CLAUDE.md used to call the table `audit_log`) with the SQL in
   [B.5 step 2] after the backup; until then the admin audit page hides secret-looking values on display.
10. **Remove the SEPANGKAL files** (record `752aeea4-a9c4-455b-a216-71f508bcfe3c`, Phase 24/25; URLs in
    `nusantara-play-fe/lib/prot/hidden-media.ts`) through the Phase 25 admin route, and check that each S3 URL answers
    403/404 [B.5 step 3]. The other denylist entries wait for the curator (Phase 25 report, section 8).
11. **Phase 26 Vercel flags** `NEXT_PUBLIC_PROT_RESUBMIT_NOTE=true`, `NEXT_PUBLIC_PROT_SELF_REVIEW_RULE=true` and redeploy
    [B.5 step 4]; never before step 7 (the old DTO rejects `selfReviewOverrideReason`).
11a. **Phase 37 Vercel flag** `NEXT_PUBLIC_CHARACTER_SYNC=true` and redeploy, never before step 7 (the old backend answers
   404 for `/users/me/character`; the page then keeps the choice in the browser only, which also is the rollback).
12. Phase 18 statistics check [B.5 step 5]; daily backup and disk timers [B.5 step 6].
13. New VPS only: DNS switch of `api.nusantaralegacy.org` with the TTL lowered to 300 the day before [B.6]. Any case: the
    `www` certificate fix in Vercel's domain settings [B.7].
14. **Login cutover**, a separate day [C]: SMTP check with a real mailbox, a Vercel preview with
    `NEXT_PUBLIC_AUTH_MODE=local` and a temporary, tight `FRONTEND_ORIGIN_PATTERNS` (this project's preview hosts only),
    then `NEXT_PUBLIC_AUTH_MODE=local` on Production (rollback: flip it back), the boss-approved announcement email
    (draft in C.8, not sent), `AUTH_ACCEPT_SUPABASE_TOKENS=false` two weeks later. Never set `NEXT_PUBLIC_AUTH_MODE=local`
    before steps 2 to 7.
15. **Upload switch** (Phase 32), its own day after step 7 [D.2]: bucket policy (`docs/deploy/s3-bucket-policy.json`),
    Block Public Access as in the runbook table, CORS (`docs/deploy/s3-cors.json`), the updated IAM policy; then
    `UPLOAD_MODE=presigned` on the server, a Vercel preview with `NEXT_PUBLIC_UPLOAD_MODE=presigned`, then Production.
    Rollback: flip both back (private files keep working). Before it (and since Phase 33 needed with the frontend's
    Node-runtime `proxy.ts`): check whether Vercel caps request bodies on `/backend-api` [D.2 step 3]. Optional after
    it: `media-make-private` (dry run first, backup) makes the files of unpublished records private [D.2 step 4].

## Local development

Both repos run fully locally against a disposable PostgreSQL (Phase 05). **Since Phase 29 the frontend can log in
locally** with `NEXT_PUBLIC_AUTH_MODE=local` and `BACKEND_ORIGIN=http://localhost:3000` (everything through the
`/backend-api` rewrite, backend with `AUTH_COOKIE_PATH=/backend-api/auth`, `FRONTEND_URLS=http://localhost:3001`,
`APP_PUBLIC_URL=http://localhost:3001`, Mailpit): `nusantara-play-fe/tests/e2e-local/start-backend.ps1` and
`start-frontend.ps1` set exactly that, README next to them. In the default supabase mode the frontend still cannot
log in locally (fake Supabase values, `https://supabase-placeholder.invalid`). The backend's own login also works
directly (register, login, refresh, logout under `http://localhost:3000/api/auth/`; walk-through with curl in
`nusantara-play-be/docs/auth-local-testing.md`) once a dev key pair is in `.env.local`. Public pages and
public endpoints work.

1. Database (in `nusantara-play-be`): `npm run db:up` starts `postgres:15-alpine` (container
   `nusantara-dev-db`, port bound to `127.0.0.1:5432`, volume `nusantara-dev-db-data`, local-only
   password `localdev`) and creates `nusantara_play_dev` and `nusantara_play_test` on first start. Since Phase 09
   it also starts Mailpit (`axllent/mailpit:v1.33.1`, container `nusantara-dev-mailpit`, SMTP `127.0.0.1:1025`,
   web UI http://localhost:8025, no volume): every email the backend sends locally lands there; nothing is
   delivered. `.env.local.example` has the matching `SMTP_*` lines and `APP_PUBLIC_URL=http://localhost:3001`.
   Walk-through: `nusantara-play-be/docs/auth-local-testing.md`. Tests never use Mailpit (capturing double,
   `SMTP_HOST` forced empty in `test/test-env.ts`).
2. Backend env: `cp .env.local.example .env.local` (fake placeholders only; never put real secrets there).
   Then run `npm run auth:generate-keys` and paste the printed `JWT_PRIVATE_KEY`, `JWT_PUBLIC_KEY`, `JWT_KEY_ID`
   lines into `.env.local` (DEV-ONLY keys; `.env.local` is git-ignored). Without them local auth stays disabled.
   Phase 08: also copy the cookie lines (`AUTH_COOKIE_PATH=/api/auth`, `AUTH_COOKIE_SECURE=false`) from
   `.env.local.example`; with the default `/backend-api/auth` the refresh cookie is never sent to `/api/auth/refresh`.
   Set them in `.env.local`, not with a Git Bash `export` (Git Bash turns `/api/auth` into a Windows path).
3. Schema and seed: `npm run db:setup` (`src/scripts/db-local-setup.ts`; `npm run seed` is an alias).
   Refuses unless the host is `localhost`/`127.0.0.1` and the database name ends with `_dev` or `_test`.
   Builds the schema from the entities, records all `src/migrations/` as applied, seeds daerah (34 provinsi,
   416 kabupaten, 98 kota, 7230 kecamatan, 74952 desa, 8487 kelurahan) and DEMO data (user
   `demo-kurator@example.test`, 3 PROT with status ARSIP_NASIONAL, 1 published event; names start with
   "DEMO"; since Phase 11 also `DEMO PROT Sumsel 1` to `4` in Sumatera Selatan (provinsi 16, ARSIP_NASIONAL, fixed UUIDs
   `…de31` to `…de34`, neutral placeholder text) for the Jelajah scene; since Phase 13 "DEMO PROT Sumsel 1" has one photo,
   `http://localhost:3001/jelajah/demo/foto-contoh.svg`, a neutral placeholder served by the local frontend). Idempotent. Flags: `-- --database=<name>`, `-- --no-demo`.
   Since Phase 15 it also installs the reward ledger trigger and the `(user_id, created_at DESC)` index after
   `synchronize()` (which cannot create them), through the migration's static
   `CreateRewardsLedger1795300000000.installDbObjects()`.
4. Backend: `npm run start:dev` → http://localhost:3000/api. Blockchain vars stay empty, so
   BlockchainService logs a warning and is inactive.
5. Frontend (in `nusantara-play-fe`): `.env.local` with `NEXT_PUBLIC_BACKEND_API_URL=http://localhost:3000/api`
   and placeholder Supabase values (see `.env.example`), then `pnpm dev` → http://localhost:3001
   (`/prot` shows the DEMO PROT).
6. Tests (backend): `npm test` (unit, no database), `npm run test:int` (`*.int-spec.ts`, real
   `nusantara_play_test`), `npm run test:e2e` (full AppModule on `nusantara_play_test`). Integration and
   e2e run the same setup logic as `db:setup` in a Jest global setup and force every env var to local test
   values (`test/test-env.ts`, which also generates a fresh RS256 key pair per test process, in memory only).
   E2E tests that need a session register and log in through the real endpoints; `test/e2e-app.ts` builds the
   app like `main.ts` (cookie parser, trust proxy, pipes, filter). Two events e2e tests stay skipped for
   reasons unrelated to login (see the comment in `test/events.e2e-spec.ts`).
7. Reset: `npm run db:reset -- --yes` deletes the volume and starts an empty database; then `npm run db:setup`.
   `npm run db:down` stops the container and keeps the data; `npm run db:logs` follows the logs.
8. Local S3 (Phase 32): `npm run storage:up` starts MinIO (container `nusantara-dev-minio`, S3 API `127.0.0.1:9000`,
   console http://localhost:9001, volume `nusantara-dev-minio-data`, local-only credentials in
   `docker-compose.dev.yml`) and creates the buckets `nusantara-play-dev` and `nusantara-play-test` (private, anonymous
   GET only on `prot/` and `images/`). `.env.local.example` points the backend at it (`S3_ENDPOINT`,
   `S3_FORCE_PATH_STYLE`); the integration and e2e upload tests need it. Without it the app boots, uploads fail.

## Risks

- `/backend-api` proxy (Phase 03): Vercel runs external rewrites in its CDN/router, not in a Function. The proxied request timeout is **120 s** (`ROUTER_EXTERNAL_TARGET_ERROR` after that). Vercel documents **no request body limit** for external rewrites (the documented 4.5 MB limit is for Functions). Uploads above 4.5 MB through the proxy are therefore unverified on Vercel until a large upload is tested on a preview deployment. Locally `next start` proxied a 6 MB multipart body intact. The backend (repo nginx) allows 50 MB and has `proxy_read_timeout 60s`, so a slow large upload can still fail on that side.
- All browser API traffic now reaches the backend from Vercel's IP addresses. Since Phase 06 (not yet deployed) the NestJS throttler limits logged-in users per user id; anonymous requests are limited per client IP. Phase 31 (not yet deployed) passes the visitor's IP from the Vercel middleware with a shared secret (`x-np-client-ip` + `x-np-proxy-secret`, section "Deployment (Phase 31)"), verified locally with `next start` → nginx → API; on Vercel itself it is verified only after the deploy (RUNBOOK B.5 step 1). Until both sides have the same `NP_PROXY_SECRET`, anonymous requests share Vercel's egress IPs. The new nginx template keeps only a coarse flood limit per connecting address (50 r/s, burst 200). The frontend proxy runs for every `/backend-api` call. Since Phase 33 it is `proxy.ts`, which Next 16 always runs on the Node.js runtime (the middleware ran on the Edge runtime), so on Vercel each `/backend-api` call passes a Node function before the rewrite: headers and the rewrite are verified locally with `next start`, but whether Vercel applies a Function request-body limit (4.5 MB documented for Functions) to requests that only pass the proxy is NOT verified; check it on the first preview with RUNBOOK D.2 step 3 (legacy uploads up to 50 MB go through `/backend-api`; presigned mode avoids it).
- Large uploads (Phase 31 finding, Phase 32 fix, pending deployment): the legacy routes now spool to a disk volume and stream to S3, at most 2 videos or 100 MB per request (measured: 4 concurrent 2 × 50 MB requests +68 MB RSS, was +513 MB); the frontend sends one file per request. In presigned mode the bytes never reach the API or Vercel. The nginx template accepts at most 110 MB bodies since Phase 33 (was 512 MB).
- Uploads (Phase 32): a presigned view URL works for anyone who has it until it expires (≤ 15 minutes): reviewers
  should not share them. Legacy-mode uploads and every file uploaded before the switch are public at once, as before
  (the denylist is still the only filter for old files; RUNBOOK D.2 step 4 has the Phase 33 command `media-make-private` for the files of unpublished records, not run anywhere yet). The
  first-bytes check proves the type, not the content (a PDF with personal data passes). Published file names are kept
  when a record goes back to REVISI and is published again (the same public URL, the same bytes), so the 31-day image
  cache stays correct.
- Vercel CDN caching of proxied responses: projects created on or after 2026-04-06 honor upstream cache headers on external rewrites by default. `next.config.ts` sends `x-vercel-enable-rewrite-caching: 0` for `/backend-api/:path*` to turn that off. The backend currently sends no `Cache-Control` header.
- Login throttling (Phase 08): behind Vercel, anonymous requests may all share a few Vercel egress IPs, so the
  per-IP limits are deliberately generous (login and register 30 / min, refresh 60 / min per tracker) and can
  still hit many visitors at once if `req.ip` turns out to be a Vercel IP in production. The real brute-force
  protection is per account: (1) the database lockout (5 wrong passwords → 15 minutes, shared by every backend
  instance) and (2) the per-email limit of 10 login attempts per 15 minutes. The per-email limit lives in the
  process memory (the throttler's in-memory storage): with N backend instances an attacker gets up to N × 10
  attempts per window, and a restart resets it. **Trade-off:** anyone who knows an email address can lock that
  account for 15 minutes (5 wrong passwords) and keep it locked by repeating; the per-email 429 also blocks the
  real owner for up to 15 minutes. Accepted for now; a later phase could add CAPTCHA or email-based unlock.
- Access tokens (15 minutes) stay valid after logout and logout-all until they expire; only refresh tokens are
  revoked. Since Phase 09 a password change or reset rejects every access token issued more than 5 s before it
  (clock skew allowance; a token issued in those 5 s stays valid until it expires). A suspended or inactive user
  is rejected at once (the `local-jwt` strategy checks the status on every request). Legacy Supabase tokens of a
  Supabase-only account stay valid after that account resets its password through the self-hosted flow (the
  legacy strategy does not look at `password_changed_at`) until `AUTH_ACCEPT_SUPABASE_TOKENS` is turned off.
- Email limits (Phase 09): the 3-emails-per-address-per-hour limit lives in process memory like the login limit
  (N instances → N × 3, a restart resets it). Anyone can make the backend send up to 3 verification / "akun sudah
  ada" and 3 reset emails per hour to any address (generous per-IP limit only). The emails contain no account data
  and the links only work for the mailbox owner. A later phase could add CAPTCHA.
- Email delivery (Phase 09): production has no SMTP credentials yet; until they are set, verification and reset
  emails are not delivered (logged as failures) while the endpoints still answer 200.
- Same-origin cookies (including Supabase `sb-*` auth cookies) are now forwarded to the backend with every browser API call. Large cookie headers could exceed nginx header buffer limits (unknown production config).
- Local login in the frontend (Phase 29): the proxy (formerly middleware) trusts the readable `np_logged_in` cookie for REDIRECTS only.
  A forged cookie gets a protected page's HTML, whose first refresh fails (401) and sends the visitor to the login;
  data still needs a valid access token. If that refresh cannot reach the backend (offline, 5xx, a 429 of the shared
  per-IP refresh limit behind Vercel) the visitor stays on the page signed out until the next refresh. The
  `login_locked` answer lives in each backend instance's memory like the other login limits (N instances or a restart
  → the database lock still holds but answers the generic 401).
- Rewards (Phase 15): browser-reported XP can still be earned by a script with a valid login, but only up to the rule
  caps (each province and each public PROT counts once per account, 60 activity requests / min per user), and it is XP
  only, never Points. The leaderboard cache (60 s) lives in each backend instance's memory, so N instances can show
  slightly different boards for up to a minute.

## Cleanup list (known, not fixed yet)

Small known problems that a later phase should fix. Do not fix them in passing.

Phase 33 fixed every earlier item except the first one below (table with outcomes: Phase 33 report, section 8).

- (Phase 31) The backend image contains `typescript` (about 20 MB): `typeorm` depends on `ts-node` at runtime. Harmless;
  not fixed in Phase 33 (removing it means changing how typeorm is installed in the image: risk without gain before
  the deploy).
- (Phase 33) `produk.images` and `nft_catalog.gallery_urls` use their own copies of the old `JsonArrayTransformer`, so
  they store a JSON string inside jsonb like the PROT media did; the app reads both shapes. Fixing them needs the same
  kind of data migration (owner decision: Part A.2 covered PROT media only).
- (Phase 33) `restore.sh --clean` cannot restore a backup over a database that has newer tables depending on restored
  ones (pre-deploy backup after the Phase 31 to 33 migrations: `media_uploads` FK to `users`); it fails safely (one
  transaction, exit 3). RUNBOOK E.3 says to restore into an empty database instead; a scripted way needs a decision.
- (Phase 33) `docs/deploy/iam-policy-s3.json` still allows writes to `documents/*` and `videos/*`, which only the
  removed generic upload routes used (old files may exist there); narrowing it is a deploy-day decision.
- (Phase 33) `src/database/migrations/002_replace_daerah_data.sql` starts with a UTF-8 BOM (read by `db:setup`, which
  copes; `.sql` is not among the encoding test's extensions).
- (Phase 33) axe best-practice findings (not WCAG; 0 WCAG 2.1 A/AA violations): `heading-order` on `/`, `/prot` and
  `/prot/[id]`, a nested `<main>` on `/prot/[id]` (`landmark-*`), no `<h1>` on `/login` and `/signup`.
- (Phase 33) The proxy's session helper module is still named `@/lib/auth/impl/middleware` (renaming it touches the
  local-mode alias table in `next.config.ts`).

## Engineering rules

- Before writing code, show a short plan and the list of files you will touch.
- Every phase ends with passing tests and a successful build. Add or update unit tests for every service you change.
- Lint rule: a phase must not add new lint errors in the files it touches.
- Ownership and permission checks live in the service layer and throw ForbiddenException.
- Any multi-table write that must be atomic uses a TypeORM transaction.
- Any read-then-write on a shared counter or claim (stock, queue claims, points) must be race-safe: use a conditional UPDATE or a pessimistic lock.
- XP and Points change ONLY through `RewardsService` (Phase 15): never write `reward_ledger` or `reward_balances` anywhere
  else, never edit or delete ledger rows (insert a compensating row), never build an idempotency key from client input,
  and never give Points for a browser-reported action.
- Never log secrets, tokens, or passwords. Never log personal data either (email, phone, user ids next to them, request bodies with personal data); log through the Nest `Logger`, not `console`.
- Public endpoints only return the public user shape: a `@Public()` route returns other users ONLY as `{ id, full_name, avatar_url, institution }` (`toPublicUser()` in `src/common/serializers/user-shape.ts`). Logged-in endpoints that return OTHER users' records never include `supabase_user_id` or `last_login_at` (`stripPrivateUserFields()`); admin_kpoti user management keeps `last_login_at`. Add a test for every new endpoint that returns users.
- If a requirement is ambiguous or conflicts with existing code, stop and ask instead of guessing.

### Migration rules (Phase 06)

The local schema is built from the entities and differs from production (enum type names,
constraints, extra legacy tables), so migrations must not assume anything about existing objects.

- New migrations are hand-written raw SQL in `src/migrations/<timestamp>-<Name>.ts`. Never use
  `migration:generate`, and never run `synchronize` against anything except a local `_dev` or `_test` database.
- Migrations only ADD things (new tables, new nullable columns or columns with defaults, new indexes)
  and use `IF NOT EXISTS` where PostgreSQL allows it. They must not depend on the names of existing
  enum types or constraints, and must not alter or drop existing columns, types or constraints
  unless a phase explicitly asks for it.
- Every migration has a working `down()`.
- Every migration is tested locally: run it with `npm run migration:run` on the dev database after
  `npm run db:setup`, and revert it with `npm run migration:revert`. Note: `db:setup` records every
  migration in `src/migrations/` as already applied (and `synchronize()` has already created the
  column), so test in this order: `migration:revert` (down), `migration:run` (up), `migration:revert`,
  `migration:run`, checking the schema after each step.
- The entity is updated in the same commit, so local `synchronize()` and the migration produce the same column.

### Depth and coplanar surfaces (Phase 44)

Applies to every 3D mesh the frontend builds (villages, houses, gates, game spots, the map). Two surfaces that face the
same way in the same plane z-fight at ANY depth precision: which one shows depends on the GPU's rounding, so it looks
fine on one PC and striped on another (Phase 44: the Joglo floor). Depth precision cannot fix that; geometry must.

- **Never coplanar**: two overlapping surfaces facing the same way are at least 1.5 mm apart, whatever they are.
- **Hidden face underneath: remove it** (preferred): a slab under a floor, a band through a body, a wall end inside a
  post. Build trims as frames round a body, not as slabs over it; let one part stop where the other starts (opposite
  faces touching are fine: back faces are culled).
- **Stacked flat surfaces** (floors on plinths, mats, courts, paths on the ground) are at least 2 cm apart; an
  intentional decal (chalk lines, paths, water streaks, sign text on its board) at least 4 mm (`MIN_LAYER_OFFSET`),
  listed in the `DECALS` allowlist of `nusantara-play-fe/tests/jelajah/coplanar-surfaces.test.ts` with its offset and
  a reason. Sideways trims proud of a wall need only the 1.5 mm.
- **Ends of pieces that overlap** (posts against walls, rails against panels, overlapping stripes or logs) get
  different lengths, widths or heights (a few millimetres to 2 cm), never the same.
- **polygonOffset** only for an intentional decal that cannot be lifted (none in the villages today).
- **Transparent layers** without depth write (blob shadows: `BLOB_SHADOW_Y`) keep 4 mm from every ground layer.
- **Camera**: near 0.5 m (`CAMERA_NEAR`, `nusantara-play-fe/lib/jelajah/engine/depth-layers.ts`), far max(140 m, fog
  end + 30 m), 24-bit depth: about 0.24 mm per depth step at 45 m and 0.76 mm at the fog's end (80 m). Do not lower
  near; it cannot rise much either (the camera can be 0.5 m above the ground at a 12° pitch).
- **Test**: `pnpm test` runs `tests/jelajah/coplanar-surfaces.test.ts` over every village (full and lite tiers, the
  merged village mesh, surroundings, water, sign planes): it fails with the part names (`Builder.part()` labels in
  `village-geometry.ts`) and the plane. A new building or game spot must pass it; a new decal goes in `DECALS`.

## Lint baseline (after Phase 02)

Phases must not add lint errors in the files they touch. Counts below are the whole-repo baseline.

- Backend `npm run lint`: 406 errors, 30 warnings; `prettier/prettier` 0. Per rule: no-unsafe-member-access 174, no-unsafe-call 88, no-unsafe-assignment 84, no-unused-vars 29, no-unsafe-argument 27 (warn), unbound-method 13, no-unsafe-return 10, require-await 4, no-floating-promises 3 (warn), no-unsafe-enum-comparison 2, no-unnecessary-type-assertion 2 (all `@typescript-eslint/`).
- Backend after Phase 05: 240 errors, 30 warnings (`test/events.e2e-spec.ts` went from 214 to 48 errors; all new files are clean).
- Backend after Phase 06: 237 errors, 30 warnings (no touched file gained errors; all new files are clean).
- Frontend after Phase 06: unchanged, 44 errors, 87 warnings.
- Backend after Phase 07: 221 errors, 29 warnings (`jwt-auth.guard.ts` went from 17 errors + 1 warning to 0; the moved legacy strategy is clean; no touched file gained errors; all new files are clean).
- Frontend after Phase 07: unchanged, 44 errors, 87 warnings (touched files clean).
- Backend after Phase 08: 220 errors, 29 warnings (`auth.module.ts` went from 1 error to 0; no touched file gained errors; all new files are clean).
- Frontend after Phase 08: unchanged (only CLAUDE.md changed).
- Backend after Phase 09: unchanged, 220 errors, 29 warnings (every touched and new file is clean; `users.controller.spec.ts` and the
  rewritten `local-jwt.strategy.spec.ts` have 0 problems).
- Frontend after Phase 09: unchanged (only CLAUDE.md changed).
- Frontend after Phase 10: unchanged, 44 errors, 87 warnings (every new and touched file is clean).
- Backend after Phase 10: unchanged (only CLAUDE.md and the phase report changed).
- Frontend after Phase 11: unchanged, 44 errors, 87 warnings (every new and touched file is clean).
- Backend after Phase 11: unchanged, 220 errors, 29 warnings (`src/scripts/db-local-setup.ts` is clean).
- Frontend after Phase 12: unchanged, 44 errors, 87 warnings (every new and touched file is clean, including `app/layout.tsx`
  and `components/ui/AnimatedThemeToggler.tsx`).
- Backend after Phase 12: unchanged (only CLAUDE.md and the phase report changed).
- Frontend after Phase 13: 44 errors, 82 warnings (@next/next/no-img-element 26 → 21: the five warnings in the touched PROT
  photo files are gone; every new and touched file is clean). Per rule: no-unused-vars 47 (warn), no-explicit-any 39,
  no-img-element 21 (warn), exhaustive-deps 14 (warn), no-empty-object-type 4, set-state-in-effect 1.
- Backend after Phase 13: unchanged, 220 errors, 29 warnings (`src/scripts/db-local-setup.ts` is clean).
- Frontend after Phase 14: unchanged, 44 errors, 82 warnings (every new and touched file is clean except the existing
  unused `LandingStats` import warning in `app/page.tsx`, also on main; no-img-element stays 21: the replaced `<img>`
  elements already had disable comments).
- Backend after Phase 14: unchanged (only CLAUDE.md and the phase report changed).
- Backend after Phase 15: unchanged, 220 errors, 29 warnings (every new and touched file is clean).
- Frontend after Phase 15: unchanged (only CLAUDE.md changed).
- Frontend after Phase 16: unchanged, 44 errors, 82 warnings (every new and touched file is clean).
- Backend after Phase 16: unchanged (only CLAUDE.md and the phase report changed).
- Frontend after Phase 17: unchanged, 44 errors, 82 warnings (every new and touched file is clean except the existing
  unused `LandingStats` import warning in `app/page.tsx`).
- Backend after Phase 17: unchanged (only CLAUDE.md and the phase report changed).
- Frontend after Phase 18: 44 errors, 80 warnings (two warnings fewer in touched files: the unused `LandingStats`
  import in `app/page.tsx` and the unused `router` in `components/auth/SignupForm.tsx`; every new and touched file
  has 0 errors; the remaining warnings in touched files existed before: `UserNav.tsx` and `AdminHeader.tsx`
  no-img-element, two unused imports in the admin dashboard page).
- Backend after Phase 18: unchanged, 220 errors, 29 warnings (`src/modules/stats/` is clean).
- Frontend after Phase 19: unchanged, 44 errors, 80 warnings (all 42 new and touched source files are clean).
- Backend after Phase 19: unchanged (only CLAUDE.md and the phase report changed).
- Frontend after Phase 20: unchanged, 44 errors, 80 warnings (every new and touched source file is clean).
- Backend after Phase 20: unchanged (only CLAUDE.md and the phase report changed).
- Frontend after Phase 21: unchanged, 44 errors, 80 warnings (all 38 new and touched source files are clean).
- Backend after Phase 21: unchanged (only CLAUDE.md and the phase report changed).
- Frontend after Phase 22: unchanged, 44 errors, 80 warnings (all 41 new and touched source files are clean).
- Backend after Phase 22: unchanged (only CLAUDE.md and the phase report changed).
- Frontend after Phase 23: unchanged, 44 errors, 80 warnings (all 49 new and touched source files are clean).
- Backend after Phase 23: unchanged (only CLAUDE.md and the phase report changed).
- Frontend after Phase 25: unchanged, 44 errors, 80 warnings (all 21 new and touched source files are clean).
- Backend after Phase 25: unchanged, 220 errors, 29 warnings (every new and touched file is clean).
- Frontend after Phase 26: 43 errors, 64 warnings (the review page lost its `no-explicit-any` error and a warning, the
  edit page 15 unused-variable warnings; every new file is clean; `ProtForm.tsx` and the create page keep their old
  problems).
- Backend after Phase 26: 219 errors, 29 warnings (every new file is clean; touched files unchanged or better).
- Frontend after Phase 27: unchanged, 43 errors, 64 warnings (106 touched source files; every new file is clean; the
  problems left in touched files are the ones they had before).
- Backend after Phase 27: unchanged (only CLAUDE.md and the phase report changed).
- Frontend after Phase 28: unchanged, 43 errors, 64 warnings (64 new and touched files; every new file is clean; the 16
  touched files with existing problems have exactly the counts they had on `main`).
- Backend after Phase 28: unchanged (only CLAUDE.md and the phase report changed).
- Frontend after Phase 29: unchanged, 43 errors, 64 warnings (every new file is clean; touched files keep the problems
  they had: `AdminHeader.tsx` and `UserNav.tsx` no-img-element warnings).
- Backend after Phase 29: unchanged, 219 errors, 29 warnings (every new and touched file is clean).
- Frontend after Phase 30: unchanged, 43 errors, 64 warnings (24 new and touched source and test files, all with 0
  problems before and after).
- Backend after Phase 30: unchanged (only CLAUDE.md and the phase report changed).
- Frontend after Phase 31: unchanged, 43 errors, 64 warnings (every new and touched file has 0 problems).
- Backend after Phase 31: 218 errors, 29 warnings (`audit.interceptor.ts` 26 → 25 problems; every new and touched file
  is clean otherwise).
- Frontend after Phase 32: 32 errors, 61 warnings (the PROT create and edit pages and both NFT admin pages lost 11 errors
  and 3 warnings; every new file is clean; per-file comparison with `main` in the Phase 32 report).
- Backend after Phase 32: unchanged, 218 errors, 29 warnings (every new and touched file is clean).
- Frontend after Phase 33: unchanged, 32 errors, 61 warnings (every touched file has the counts it had on `main`, all 0;
  the removed `/landing-page` drafts had none).
- Backend after Phase 33: unchanged, 218 errors, 29 warnings (every new file is clean; touched files unchanged, the
  removed `upload.controller.ts` had none).
- Frontend after Phase 34: unchanged, 32 errors, 61 warnings (all 34 new and touched source and test files have 0 problems).
- Backend after Phase 34: unchanged (only CLAUDE.md and the phase report changed).
- Frontend after Phase 35: unchanged, 32 errors, 61 warnings (all 43 new and touched source and test files have 0 problems).
- Backend after Phase 35: unchanged (only CLAUDE.md and the phase report changed).
- Frontend after Phase 36: unchanged, 32 errors, 61 warnings (all new and touched source and test files have 0 problems).
- Backend after Phase 36: unchanged (only CLAUDE.md and the phase report changed).
- Frontend after Phase 37: unchanged, 32 errors, 61 warnings (every new file is clean; the touched `components/ui/UserNav.tsx`
  keeps its no-img-element warning).
- Backend after Phase 37: unchanged, 218 errors, 29 warnings (every new file is clean; the touched users controller,
  module and spec keep their counts).
- Frontend after Phase 38: unchanged, 32 errors, 61 warnings (all new and touched source and test files have 0 problems;
  the removed `CharacterBadge.tsx` had none).
- Backend after Phase 38: unchanged (only CLAUDE.md and the phase report changed).
- Frontend after Phase 39: unchanged, 32 errors, 61 warnings (all 67 new and touched source and test files have 0
  problems; the same files as on `main`).
- Backend after Phase 39: unchanged (only CLAUDE.md and the phase report changed).
- Frontend after Phase 40: unchanged, 32 errors, 61 warnings (all 65 new and touched source and test files, all with 0
  problems; the same 50 files as on `main` have problems).
- Backend after Phase 40: unchanged (only CLAUDE.md and the phase report changed).
- Frontend after Phase 41: unchanged, 32 errors, 61 warnings (none of the 73 new and touched source and test files has a
  problem; the same 50 files as on `main` have problems).
- Backend after Phase 41: unchanged (only CLAUDE.md and the phase report changed).
- Frontend after Phase 42: unchanged, 32 errors, 61 warnings (none of the new and touched source and test files has a
  problem; the same 50 files as on `main` have problems).
- Backend after Phase 42: unchanged (only CLAUDE.md and the phase report changed).
- Frontend after Phase 43: unchanged, 32 errors, 61 warnings (none of the new and touched source and test files has a
  problem; the same files as on `main` have problems, compared by file name).
- Backend after Phase 43: unchanged (only CLAUDE.md and the phase report changed).
- Frontend after Phase 44: unchanged, 32 errors, 61 warnings (none of the new and touched source and test files has a
  problem; the same 49 files as on `main` have problems, compared by file name).
- Backend after Phase 44: unchanged (only CLAUDE.md and the phase report changed).
- Frontend after Phase 45: unchanged, 32 errors, 61 warnings (none of the 25 new and touched source and test files has
  a problem; the same 49 files as on `main` have problems, compared by file name).
- Backend after Phase 45: unchanged (only CLAUDE.md and the phase report changed).
- Frontend `pnpm lint`: 44 errors, 87 warnings. Per rule: @typescript-eslint/no-unused-vars 47 (warn), @typescript-eslint/no-explicit-any 39, @next/next/no-img-element 26 (warn), react-hooks/exhaustive-deps 14 (warn), @typescript-eslint/no-empty-object-type 4, react-hooks/set-state-in-effect 1.

## Decisions log

- 2026-11-17: Blockchain work is deprioritized.
- 2026-11-17: Line endings are LF in both repos, enforced by `.gitattributes` (`* text=auto eol=lf`, common binary types marked `binary`). The working tree is LF even with a global `core.autocrlf=true` (Phase 02).
- 2026-11-17: Prettier was applied once to the backend (`src/`, `test/`) in Phase 02. Backend `npm run lint` is read-only; `npm run lint:fix` fixes. The frontend has no Prettier setup.
- 2026-11-17: The app and the migration CLI build their DB connection from one function, `src/config/data-source-options.ts` (DATABASE_* names, `.env.local` then `.env`). Deprecated `DB_*` names are a CLI-only fallback with a warning, so the app's behavior did not change (Phase 02, finding B9).
- 2026-11-17: pnpm build scripts (frontend): `pnpm-workspace.yaml` allows sharp and unrs-resolver with both `allowBuilds` (pnpm >= 10.26, 11, 12) and `onlyBuiltDependencies` (pnpm 10.x), plus `packages: ['.']` so pnpm 9 accepts the file. Verified `pnpm install --frozen-lockfile` with pnpm 9.15.9, 10.25.0, 10.34.9 and 12.14.0. Lockfile stays `lockfileVersion: '9.0'` (Vercel uses pnpm 9 or 10 for it). No `packageManager` field for now (Phase 02).
- 2026-11-17: Frontend tests use Vitest 5 (`pnpm test` = `vitest run`, config `vitest.config.ts` with the `@/` alias, tests in `tests/**/*.test.ts`) (Phase 02).
- 2026-11-17: .superpowers/ and .claude/settings.local.json are no longer tracked and are git-ignored in both repos (Phase 02).
- 2026-11-17: Frontend dev server runs on port 3001 (`next dev -p 3001`), matching the backend's default CORS origin; the backend uses 3000 (Phase 02).
- 2026-11-17: Browser API calls in production go through the same-origin Vercel rewrite `/backend-api/:path*` → `<BACKEND_ORIGIN>/api/:path*` (default `https://api.nusantaralegacy.org`), because the production backend's CORS allowlist lacks nusantaralegacy.org and nobody has server access. This replaces the `https://api.<hostname>/api` derivation (finding F3). Keep the proxy even after the server's CORS is fixed, unless a later phase decides otherwise (Phase 03).
- 2026-11-17: `/api/proxy-image` (finding F1) was hardened in Phase 04 (allowlist, DNS pinning, no redirects, size and type limits; details in the Phase 04 report). Removed in Phase 06 together with its only caller `components/dashboard/ProfileCard.tsx`, `lib/security/image-proxy.ts` and its tests, because nothing used them any more.
- 2026-11-17: NFT `about` is rendered as plain text (`whitespace-pre-line`), never as HTML (finding F2). Do not reintroduce `dangerouslySetInnerHTML` for API data; the only allowed use is the static theme script in `app/layout.tsx` (Phase 04).
- 2026-11-17: `/about` is no longer a public route in `middleware.ts` (finding F5): no such page exists, so logged-out visitors are redirected to `/login` like any other unknown path. `isPublicPath` is exported for tests (Phase 04).
- 2026-11-17: Until a production schema dump is available, the TypeORM entities are the source of truth for the LOCAL schema (dev and test databases): `npm run db:setup` builds it with `DataSource.synchronize()`. A later phase compares a production dump with the entities. The production database is never touched (Phase 05).
- 2026-11-17: Migration baseline for local databases: after `synchronize()`, every migration in `src/migrations/` is inserted into the TypeORM `migrations` table as already applied (without running it), so `npm run migration:run` reports nothing pending and only NEW migrations run on top (Phase 05).
- 2026-11-17: Local PostgreSQL is pinned to `postgres:15-alpine` (README says PostgreSQL 15) until the production version is known (Phase 05).
- 2026-11-18: Migration rules (see "Migration rules"): hand-written, additive-only raw SQL with `IF NOT EXISTS`, a working `down()`, tested locally with run/revert, entity updated in the same commit. Never `migration:generate`; `synchronize` only on local `_dev`/`_test` (Phase 06).
- 2026-11-18: The kurator's submission note (`POST /prot/:id/submit-kurasi`, `catatan`) is stored on the queue entry as `verifikasi_queue.catatan_kurator` (no existing column fit: `verifikasi.catatan` is the pakar's review note) (Phase 06, B7).
- 2026-11-18: Media edit rules for a PROT live in one helper, `PROTService.assertCanEditMedia()`, which `update()` also uses: owner or admin_kpoti (403), status DRAFT or REVISI (400). S3 objects are deleted only after the DB save; a failed S3 delete is logged (error name only) and the request still succeeds (Phase 06, B1).
- 2026-11-18: Shared counters and claims use conditional UPDATEs: stock (`stok >= :qty`), order cancel (`status IN (...)`), queue claim (`assigned_pakar_id IS NULL`), queue release (`assigned_pakar_id = :pakarId`). Order lines are merged per produk and processed in produk id order to avoid deadlocks (Phase 06, B4/B5).
- 2026-11-18: `assigned_at` on a queue claim is the app clock (a JS `Date` parameter), not SQL `now()`, to keep the existing `timestamp without time zone` convention (Phase 06, B5).
- 2026-11-18: Public user shape = `{ id, full_name, avatar_url, institution }`. Admin user management (GET/POST /users, GET /users/:id, PATCH role/status) hides `supabase_user_id` but keeps `last_login_at` for admin_kpoti (the admin user table shows it); kurator_daerah on GET /users/:id sees neither (owner decision, Phase 06, P1).
- 2026-11-18: Rate limiting: `UserThrottlerGuard` (global, after `JwtAuthGuard`) tracks `user:<id>` or `ip:<req.ip>`; Express `trust proxy` comes from `TRUST_PROXY` (default `loopback`) (Phase 06, P3).
- 2026-11-18: `audit_log.changes` stores the request body with secret-looking keys (password, token, secret, api key, authorization) replaced by `[REDACTED]` (Phase 06, P2).
- 2026-11-18: B2, B3, B6, B8 and B10 are deferred: blockchain is deprioritized, and B6/B10 are replaced by the self-hosted auth phase (Phase 06).
- 2026-11-18: Self-hosted auth lives in a new module `src/modules/auth-core/` (passwords, keys/tokens, refresh tokens, JWKS, `local-jwt` strategy, entities) with no Supabase dependency. The Supabase strategy moved to `src/modules/auth/legacy/supabase-jwt.strategy.ts` (passport name `supabase-jwt`, registered only while `AUTH_ACCEPT_SUPABASE_TOKENS` is true), so a later phase can delete the legacy path in one step (Phase 07).
- 2026-11-18: `JwtAuthGuard` no longer extends `AuthGuard('jwt')`; it calls passport with `['local-jwt', 'supabase-jwt']` (or only `local-jwt`) and keeps the old semantics: protected routes get 401 "Authentication required" or the strategy's error rethrown; `@Public()` routes set `req.user` to the user or `false`, and leave it unset on a strategy error (Phase 07).
- 2026-11-18: The `local-jwt` strategy does one read-only `users` lookup per request (status must be `active`), never calls Supabase and never writes (no `last_login_at` update; Phase 08 sets it on login). The role comes from the database, not from the token (Phase 07).
- 2026-11-18: Auth config is a pure parser `readAuthConfig()` in `src/config/auth.config.ts` (same pattern as `data-source-options.ts`). `KeyService` loads the keys once at startup and cross-checks them (RSA >= 2048 bits, public key matches private key); invalid keys disable local auth like missing ones (Phase 07).
- 2026-11-18: `jose` is pinned to 5.x because jose 6 is ESM-only and Jest (ts-jest, CommonJS) cannot load it without extra transform config (Phase 07).
- 2026-11-18: New auth tables use `timestamptz` (as specified), unlike the older `timestamp without time zone` columns. Every constraint and index has an explicit name shared by the entity and the migration, so a migrated database and a `synchronize()`d one are identical (verified with `pg_dump`) (Phase 07).
- 2026-11-18: The admin audit page redacts secret-looking keys (password, token, secret, apikey/api_key/api-key, authorization; case-insensitive, any depth) on display with `components/audit/redact-secrets.ts` (Phase 07).
- 2026-11-18: Owner decisions for Phase 08: production `JWT_ISSUER=https://api.nusantaralegacy.org`, `JWT_AUDIENCE=nusantara-play`; the refresh cookie is host-only (no Domain attribute), so each frontend domain has its own session; `last_login_at` is updated on successful login AND on successful refresh (Phase 08).
- 2026-11-18: The self-hosted endpoints live in `auth-core` (`LocalAuthController`, `LocalAuthService`, no Supabase dependency). `POST /auth/change-password` stays in `AuthController` (one route for both kinds of account) and branches on "has `user_credentials`": local change → 204; otherwise the legacy Supabase flow unchanged (201 `{success, message}`, old validation incl. required `confirmPassword` and the upper/lower/digit rule, applied with `LegacyChangePasswordDto`). The shared DTO makes `confirmPassword` optional (the current frontend still sends it; when sent it must match) (Phase 08).
- 2026-11-18: Generic answers (Phase 08): register always 201 `{success, message}` (new account, existing account, Supabase-only account, lost race); login 401 "Invalid email or password" for unknown email, wrong password, locked account, no password and several matching users; 403 "This account cannot sign in" only after a correct password on a suspended/inactive account; register hashes the password in every branch so timing does not depend on the branch.
- 2026-11-18: Lockout counter (Phase 08): one conditional SQL UPDATE (`failed_login_count + 1`, `locked_until = now() + LOGIN_LOCK_MINUTES` when the new count reaches `LOGIN_MAX_FAILED`). The count is reset only by a correct password, so after a lock expires the next wrong password locks again at once. A locked account is refused before the password is verified. Change-password uses the same counter.
- 2026-11-18: Per-email login limit (Phase 08): `LoginEmailLimiter` uses the existing in-memory `ThrottlerStorage` (no new store, entries already expire), key = SHA-256 of the normalized email, counts EVERY attempt (known or unknown email, success or failure), 429 after 10 per 15 minutes. Per-IP limits use `@Throttle` overrides of the default throttler on the auth routes (they replace the global 100 / min there).
- 2026-11-18: CSRF (Phase 08): custom header `X-Requested-With: nusantara-play` plus Origin allowlist; a missing Origin fails. `FRONTEND_ORIGIN_PATTERNS` entries are compiled as `^(?:pattern)$`, case-insensitive; invalid ones are skipped with a warning (index only). Change-password checks CSRF only when the request carries `np_refresh` (otherwise it is a plain bearer-token call).
- 2026-11-18: Refresh errors keep their machine-readable code: `AuthErrorFilter` (scoped to `LocalAuthController`) answers `{statusCode, error, message, timestamp, path, method}` for `refresh_conflict` and `invalid_refresh_token`; the global `HttpExceptionFilter` would drop `error` (Phase 08).
- 2026-11-18: Login and refresh answer 503 while local auth is disabled; register still works without keys (it needs none). Refresh also revokes the family and answers 401 when the user is gone, suspended or inactive. Login and refresh responses send `Cache-Control: no-store` (Phase 08).
- 2026-11-18: `JwtAuthGuard` marks the request (a symbol) after authenticating; a second run in the same request reuses `req.user` instead of running the strategies again. A `req.user` set by anything else is not trusted (Phase 08).
- 2026-11-18: The unused `JwtModule` (configured with `SUPABASE_JWT_SECRET`) was removed from `auth.module.ts`; nothing injected `JwtService`. The `@nestjs/jwt` package stays in package.json for now (Phase 08).
- 2026-11-18: No migration in Phase 08: `user_credentials` (Phase 07) already has `failed_login_count`, `locked_until`, `password_changed_at`.
- 2026-11-18: Owner decisions for Phase 09: users may log in without a verified email (earning Points, a later phase, will require one; Phase 09 only provides `emailVerified` and `@RequireVerifiedEmail()`); a successful password reset also clears the login lockout; access tokens issued before the last password change are rejected; password reset works for every account with that email, Supabase-only accounts included, and completing it creates their local credentials (self-service migration; the link proves ownership of the address).
- 2026-11-18: Where "email verified" lives (Phase 09): `user_credentials.email_verified_at` for accounts with a password; a new table `email_verifications` (user_id PK, method `email_link` | `google`, verified_at) for accounts WITHOUT one, because `user_credentials.password_hash` is NOT NULL and the `users` entity was outside the phase's allowed files. `emailVerified = credentials.email_verified_at IS NOT NULL OR an email_verifications row`. Phase 10: a Google-only account whose Google `email_verified` is true writes a row with method `google`; when such an account later gets a password (reset), the reset also sets `email_verified_at`. Both tables are created by the one Phase 09 migration.
- 2026-11-18: Email work runs in the background (Phase 09): registration hooks, resend-verification, forgot-password and the "password changed" email are queued after the response, so neither body nor timing depends on whether an account exists. Failures are logged with the error name only. `EmailFlowsService.whenIdle()` (also called on shutdown) waits for queued tasks.
- 2026-11-18: Per-address email limit (Phase 09): `EmailSendLimiter`, same in-memory throttler storage and SHA-256 keys as the login limit, 3 per hour per address and purpose (`verification` = registration emails + resend-verification; `password_reset` = forgot-password). Counted for every request (known or unknown address); over the limit the email is silently skipped and the endpoint still answers 200 ("always 200" wins over a 429). verify-email and reset-password only have the per-tracker limit (30 / min).
- 2026-11-18: Email tokens (Phase 09): consuming includes the token `type`, so a verification link never resets a password. A new token DELETES the user's older unused tokens of that type, serialized with `pg_advisory_xact_lock` per (user, type). reset-password checks the length policy, then the token read-only, then "not the email" (needs the user), hashes, and only then consumes the token inside the write transaction, so a policy error or a failed write never burns the link. `password_changed_at` uses the app clock (like change-password), compared with the token's `iat` (also app clock) with a 5 s skew.
- 2026-11-18: After a local change-password the own session continues through its next refresh (the kept refresh family issues a new access token); the change-password response stays 204 (Phase 09). The "password telah diubah" email is sent after a reset and after a LOCAL change-password, not after the legacy Supabase change-password (unchanged).
- 2026-11-18: `emailVerified` is added to the `user` object of login and refresh as well, so it stays the same object as `GET /api/users/me` (Phase 08 contract) (Phase 09).
- 2026-11-18: Without `APP_PUBLIC_URL` (or with an invalid one) no email with a link is sent (warning per attempt, without the address) instead of falling back to a guessed URL; the "akun sudah ada" email is still sent, without the login link (Phase 09).
- 2026-11-18: Visual track first; pilot province Sumatera Selatan; demo rewards and multiplayer are simulated, labelled
  "Demo" and never sent to the backend; demos are reviewed on the Vercel preview before merging (owner decisions, Phase 10).
- 2026-11-18: Single product domain https://nusantaralegacy.org. `next.config.ts` redirects (308, same path and query,
  `/backend-api` included) every request whose Host is `nusantaravirtual.org` or `www.nusantaravirtual.org`. No rule for
  `www.nusantaralegacy.org` (Vercel already redirects it, 307) and never one for the apex (Phase 10).
- 2026-11-18: 3D stack for Jelajah: three 0.187.0, @react-three/fiber 9.8.2, @react-three/drei 10.7.9 (React 19 peers),
  dev: @types/three 0.187.0. No other 3D, physics or animation libraries. three.js is loaded only through `next/dynamic`
  with `ssr: false` from the /jelajah hub; a test guards the import graph (Phase 10).
- 2026-11-18: Province boundaries: geoBoundaries gbHumanitarian IDN ADM1 (OCHA ROAP/HDX, 2019, CC BY 3.0 IGO) instead of
  gbOpen (ODbL), simplified with mapshaper 0.6.18 (last release without native build scripts) to 225 KB in
  `public/jelajah/geo/`. The 2019 data has 34 provinces; Papua Selatan (93) has no own shape (accepted by the owner, Phase 10).
- 2026-11-18: The pilot province is always clickable on the hub map (own soft colour, card with "no PROT yet" and the
  Masuk button) even without public PROT; every other province without public PROT is muted and not clickable
  (accepted deviation, Phase 10).
- 2026-11-18: Device tiers for 3D pages: full (antialias, pixel ratio up to 2), lite (no antialias, pixel ratio up to
  1.5), 2d (SVG, no three.js). Automatic choice from WebGL2, deviceMemory, hardwareConcurrency and a short fps probe,
  cached; the user's override is stored in localStorage (`jelajah.tier`). Budgets live in `lib/jelajah/budget.ts` (Phase 10).
- 2026-11-18: Everything that uses disk space goes to D:, never C:; Docker Desktop data moved to D:\DockerData\wsl by the
  owner (see "Local machine").
- 2026-11-18: Owner decisions for Phase 11 (visual track V2): 3D assets come from free CC0 low-poly packs (Kenney Nature
  Kit 2.1 and Mini Characters 2.0 chosen); traditional buildings are built procedurally in code because no free pack has
  Indonesian architecture, and are described only as "terinspirasi rumah limas"; no simulated other players (bots); the
  scene must look good on phones (first test device iPhone 11; target stays a 4 GB mid-range Android); production has 0 public
  PROT in Sumatera Selatan, so the scene must look intentional when empty ("Segera hadir" stands) and fill itself when real
  PROT are published; local development uses clearly labelled DEMO data; no invented cultural facts (scene text comes only
  from PROT data or neutral UI text).
- 2026-11-18: Asset licence rule: only CC0 assets in `public/jelajah/assets/`, each pack recorded in `ASSET_LICENSES.md` (name,
  author, source URL, licence as checked in the pack, files used). Raw packs are downloaded to D: and never committed; the
  committed files are built by `scripts/optimize-jelajah-assets.mjs` (meshopt, WebP <= 1024 px, no KTX2). Dev dependency
  `@gltf-transform/cli` 4.5.1 (its core/extensions/functions packages are resolved through it; lockfile stays 9.0, no new
  build scripts) (Phase 11).
- 2026-11-18: Province scenes are data files (`lib/jelajah/scenes/<slug>.ts`) rendered by one engine; collision is circles and
  turned boxes with push-out (no physics library); stands get PROT in name order, the last stand turns into a notice board when
  a province has more PROT than stands; signs are canvas sprites (not drei `<Html>`); no realtime shadows (blob shadows), one
  directional + one ambient light; the player stays visible behind roofs through a silhouette pass (Phase 11).
- 2026-11-18: Phase 11 was interrupted by a usage limit after the verification run and resumed; the resume finished the
  player-silhouette fix, the dev-overlay measurements, fresh screenshots and the docs (Phase 11 report, "Deviations").
- 2026-11-18: Owner decisions for Phase 12 (visual track V3, from the Phase 11 screenshots): the phone camera was too far
  behind the player (empty grass below, side stands cut off); the hidden player's silhouette must read as the character in
  the site's primary colour; the plaza gets one neutral centrepiece; stand signs must be larger and never cut off; rewards
  stay SIMULATED (frontend only, labelled "Simulasi, tidak disimpan", never sent to the backend, only for the current
  browser tab via sessionStorage in try/catch); no simulated other players yet; no invented cultural facts (new objects are
  neutral or worded "terinspirasi").
- 2026-11-18: Camera (Phase 12): fixed 40° pitch, no rotation; the player's chest sits at 40 % below the screen centre
  (lower third); the field of view goes from 62° (portrait phone) to 44° (landscape); the distance is the smallest one at
  which the player, the two stands nearest to the spawn point and every sign top fit inside 92 % of the screen; follow
  with a critically damped spring (0.16 s); 1.5 s entry glide only on the full tier and never with reduced motion, skipped
  by any key, pointer, wheel or touch. Pure math in `lib/jelajah/engine/camera.ts`.
- 2026-11-18: Silhouette (Phase 12): primary colour #9E3C24 (light-theme `--color-primary`; the 3D scene keeps one look in
  both site themes) at a fixed 0.82 opacity, blended in the opaque pass (CustomBlending, stencil so every pixel blends
  once), plus a light #FFF1DC edge from the same skinned meshes pushed out 5.5 cm along their normals. The canvas now
  requests a stencil buffer. +2 draw calls.
- 2026-11-18: Plaza centrepiece (Phase 12): a procedural open pavilion (two-tier pyramid roof on four posts, low
  platform), merged into the village mesh (0 extra draw calls), box collider; the UI never names it.
- 2026-11-18: Demo reward rules (Phase 12): entering a province scene +25 XP once per tab; opening the panel of a PROT
  +10 XP once per PROT (stand or notice-board entry, 3D and 2d); 3 different PROT of a province (all of them when it has
  fewer, at least 1) = that province's Paspor stamp +50 XP; level n needs 50 × n × (n + 1) total XP, read literally: the
  simulation starts at level 0 and reaches level 1 at 100 XP. Constants in `DEMO_REWARD_RULES`. Key
  `sessionStorage['jelajah.demoRewards.v1']`; anything unexpected in it means an empty simulation. The Paspor has an
  "Atur ulang simulasi" button for repeated demos.
- 2026-11-18: Theme (Phase 12, Phase 10 finding #418): the inline script in `app/layout.tsx` only sets the `dark` class on
  `<html>` (try/catch, still the only allowed `dangerouslySetInnerHTML`); components read the theme after mount with
  `useSyncExternalStore` and a light server snapshot (`AnimatedThemeToggler`, `lib/jelajah/use-theme-mode.ts`). Never read
  `localStorage` or the `dark` class during the first render.
- 2026-11-18: Icons (Phase 12): `app/favicon.ico` (258 KB, 9 sizes) replaced by `app/icon.png` (48 px), `app/apple-icon.png`
  (180 px, 128-colour palette) and `public/favicon.ico` (16 and 32 px PNG entries): 11.6 KB in total, generated with the sharp
  already in node_modules from the logo's own 256 px PNG (same design).
- 2026-11-18: C: fell to 2.9 GB during the Phase 12 verification (builds, `next dev` and headless Chrome at the same time):
  Windows grew `C:\pagefile.sys` to 11 GB. Run one heavy process at a time and check C: again after each.
- 2026-11-19: Owner decisions for Phase 13 (visual track V4): the boss approved continuing; this phase finishes the visual
  track before the backend work resumes. Levels start at 1: level L needs 50 × (L − 1) × L total XP (L1 = 0, L2 = 100,
  L3 = 300); the future backend uses the same curve (replaces the Phase 12 "level 0" reading). Site-wide toasts appear
  at the top centre. No navbar link to /jelajah and no brand rename yet (both still wait for the boss).
- 2026-11-19: Toast placement (Phase 13): one global sonner Toaster, `top-center`, 72 px from the top (below the 64 px
  navbar) through `--toast-top`; Jelajah pages move it below the overlays marked `data-toast-avoid` (title bar,
  "Tampilan", HUD, stand panel close button). Messages such as the empty-province banner and the help hint are not
  avoided: a toast may cover them for its 2 to 4 seconds.
- 2026-11-19: Simulated reward state key `sessionStorage['jelajah.demoRewards.v2']` (version 2) for the level-1 curve;
  v1 state is ignored (Phase 13).
- 2026-11-19: Real-device measurement (Phase 13): `?debug=1` overlay with the 2 s average fps, draw calls, triangles,
  tier, devicePixelRatio and canvas size; nothing is mounted without the flag. Automatic fallback in the province scene
  only (the hub map renders on demand): full → lite below 24 fps for 5 s, lite → 2d below 20 fps for another 5 s, after
  the intro, paused while the tab is hidden, cached like the measured automatic tier, never over a manual choice.
- 2026-11-19: PROT photos (Phase 13): option (a), next/image + Vercel Image Optimization, because plain lazy `<img>`
  (option b) cannot meet the `/prot` < 1 MB target (the 2.1 MB PNG is the second card on phones, inside the lazy-load
  distance) and leaves the detail page at 4.6 MB. Kept inside the Hobby limits (5K transformations, 300K cache reads,
  100K cache writes per month; over the limit new images answer 402): only the PROT bucket under `/prot/**` (https, no
  query) in `images.remotePatterns`, two display sizes (two variants per photo and size), Next 16 defaults otherwise
  (webp only, quality 75, `minimumCacheTTL` 4 h), and the original URL as fallback when optimization fails. No
  third-party image service. Real fix for the source sizes: resize at upload time in the backend (later phase).
- 2026-11-19: Jelajah photo rule (Phase 13): https only; an http URL on a loopback host is accepted only while the page
  itself runs on a loopback host (local `next dev` or `next start`), so the local DEMO placeholder also shows in a local
  production build while the deployed site stays https-only.
- 2026-11-19: Page file (owner, before Phase 13): `D:\pagefile.sys` system managed; a fixed 2 GB page file remains on C:.
- 2026-11-19: Fonts are self-hosted (Phase 13, after the PR #12 Vercel preview failed): `app/layout.tsx` loads Plus Jakarta
  Sans (variable, weights 300–800) and Geist Mono (variable, 100–900) with `next/font/local` from
  `app/fonts/*-latin.woff2` (latin subset, downloaded once from the Google Fonts CSS API, OFL files next to them, sources
  and SHA-256 in `app/fonts/README.md`); same CSS variables `--font-jakarta-sans` / `--font-geist-mono`, swap, preload. No
  build downloads fonts any more; `tests/config/fonts.test.ts` fails on a `next/font/google` import. Finding, not changed:
  `globals.css` sets `--font-sans: var(--font-jakarta-sans)` in a plain `@theme` block (emitted on `:root`, where the
  next/font variable does not exist), so the site actually renders in Tailwind's system font stack, before and after.
  Fixed in Phase 14 (see below).
- 2026-11-19: Owner decisions for Phase 14: the landing page `/` uses the same optimized photo approach as /prot;
  `images.minimumCacheTTL` may be raised to 31 days only if every upload gets a new file name; the Phase 13 http-photo
  rule (http only when both the photo and the page are on a loopback host) is accepted.
- 2026-11-19: Image cache TTL (Phase 14): `images.minimumCacheTTL` = 2678400 (31 days). Checked in the backend: every
  upload path (PROT foto/video/dokumen/peralatan, NFT image, `/upload/image|avatar|document|video`) goes through
  `StorageService.uploadFile()`, which builds the key `<folder>/<randomUUID()>.<ext>` (unchanged since the first
  commit); `getPresignedUrl(key)` takes a caller key but has no caller; nothing else writes to S3. A replaced photo is
  a new upload with a new URL, so no cache entry can go stale. Rule: S3 object keys are never reused; if that ever
  changes, lower the TTL again. Effect: each variant (source URL × width) is transformed at most about once per
  31 days instead of once per 4 hours of being requested.
- 2026-11-19: Landing carousel (Phase 14): shown only from `lg` (1024 px), so its photos are static imports passed
  through `getImageProps` into a `<picture>` whose `<source media="(min-width: 1024px)">` carries the optimized srcset;
  below `lg` the `<img>` shows a 1x1 data URI and downloads nothing. The first slide (the one visible on load,
  `hero.webp`) is eager with high fetch priority; `nusland.webp` (renamed from `nusland (1).webp`) is the second slide
  and lazy. The featured PROT on `/` use `ProtPhoto` `cover` (the /prot variants, no extra transformations).
- 2026-11-19: Events and NFT pages (Phase 14): no `RemotePhoto` and no new `remotePatterns`, because in production the
  only event has no banner and the only NFT has no image or gallery, so these pages load no remote images. Revisit when
  they get images (likely prefixes `/images/nfts/` for NFT uploads; event banners are a free-text URL).
- 2026-11-19: Fonts displayed (Phase 14, own commit so it can be reverted alone): the two font lines moved to
  `@theme inline` in `app/globals.css` and the `body` rule uses `var(--font-jakarta-sans)` directly (with the
  Arial/Helvetica fallbacks), so Plus Jakarta Sans and Geist Mono are used as intended
  (`tests/config/fonts.test.ts`). Jakarta is wider: the landing navbar's right-hand group got tighter spacing below
  `sm` (it overflowed by 1 px at 390 px); nothing else overflowed on `/`, `/prot`, a PROT detail and the Jelajah pages.
- 2026-11-19: Owner decisions for Phase 15 (real rewards, part 1): two currencies, XP (levels, leaderboard, never
  redeemable) and Points (redeemable later for in-platform rewards; never cashed out, never transferable). Actions
  reported by the browser give XP only, never Points; Points come only from server-verified actions (server-graded
  quizzes, organizer-confirmed event check-ins, later realtime-verified mini-games), and Phase 15 has no rule that grants
  them except admin adjustments. Levels: L needs 50 × (L − 1) × L XP. First rules PROVINCE_ENTER +25, PROT_VIEW +10
  (ARSIP_NASIONAL only), PASPOR_STAMP +50 at min(3, province PROT count) views, constants in one file. Points need a
  verified email when granted. No frontend changes until the frontend switches to the new auth.
- 2026-11-19: Local databases get the ledger trigger from `db:setup` (owner decision, Phase 15): `synchronize()` cannot
  create triggers or DESC indexes and the migration baseline only records migrations as applied, so `db-local-setup.ts`
  calls the migration's idempotent static `installDbObjects()` after `synchronize()`. It is a static method, not a second
  export, because TypeORM loads every exported function of a migration file as a migration ("someClass is not a
  constructor"). The migrated and the synchronized schema were compared with `pg_dump` and are identical.
- 2026-11-19: Leaderboard `scope=province` ranks by the XP a user earned IN that province (ledger rows tagged with its
  `provinsi_kode`: PROVINCE_ENTER, PROT_VIEW, PASPOR_STAMP), not by a home province (owner decision, Phase 15). The
  national board uses `reward_balances.xp_total`. Both list only `active` users with more than 0 XP, ranked with
  `RANK()` (ties share a rank, then user id order), show the user's overall level, and return users only as
  `toPublicUser()`. Only the top 50 is cached (60 s, per scope, in memory); the caller's own rank is computed live.
- 2026-11-19: Ledger design details (Phase 15): `currency` is text + CHECK; the XP row of a grant uses the base key, a
  Points row `{base}:POINTS`; a grant is a duplicate when any of its keys exists, so Points withheld for an unverified
  email are not granted later by repeating the action (the XP row records `points_withheld`). `created_at` is
  `clock_timestamp()` so the rows of one transaction keep their order (a PROT_VIEW before the stamp it earns). The
  append-only trigger allows exactly one kind of DELETE: the cascade from a deleted `users` row (the user row is already
  gone), otherwise accounts could never be deleted. `user_prot_views` has no foreign key to `prot` (a recorded view
  survives unpublishing). The Paspor counts only views of PROT that are ARSIP_NASIONAL now, and a repeated PROT_VIEW
  re-checks the stamp (a province whose PROT count dropped may have become complete).
- 2026-11-19: Grant response (Phase 15): `{ granted: {xp, points}, balance: {xp, points, pointsAvailable}, level, levelUp,
  stamp, duplicate, pointsWithheld }`. `granted` is what THIS request added (a PROT_VIEW that earns the stamp reports
  60 XP, `stamp.xp` 50); a duplicate returns `granted` 0 and the current balance with HTTP 200. Invalid references (a
  province code that is not a two-digit province in `daerah`, a PROT that does not exist or is not ARSIP_NASIONAL,
  including drafts) all answer 400 with the same message per type, so drafts cannot be probed.
- 2026-11-19: Admin adjustments (Phase 15): one ADMIN_ADJUST row per request (key `ADMIN_ADJUST:{userId}:{random uuid}`,
  `source_id` = admin id, reason in `metadata`), refused when the balance would go below 0; added Points need a verified
  email and are held like any Points, removed Points count at once. The response carries the new row `id`, which
  `AuditInterceptor` stores as `entity_id`. `points_available_cache` is refreshed on every grant; the endpoints compute
  the live value from the ledger, and the reconciliation reports a stale cache separately (not an error). Exit codes of
  `rewards:reconcile`: 0 clean or fixed, 1 differences without `--fix`, 2 failure.
- 2026-11-19: Existing e2e failure found in Phase 15, not changed: `test/email-flows.e2e-spec.ts` "registering an
  existing email" expects the emails in the order verification, account_exists, but the background queue sometimes
  delivers them the other way round (failed 2 of 2 full runs on main, about half of the full runs on the Phase 15 branch).
- 2026-11-19: Owner decisions for Phase 16 (Jelajah intro bumper): a short animated intro on `/jelajah` that shows
  what the whole site offers before the map; built in code (React + CSS + the existing framer-motion), not a video;
  plays automatically once per browser session (sessionStorage, try/catch), always skippable, replayable from
  "Putar intro"; the hub data and the 3D chunk load behind it; no sound; only real data or neutral text; the site
  name comes from one constant (default: the navbar's "Nusantara Virtual"), so a rename is a one-line change.
- 2026-11-19: Bumper details (Phase 16): 6 scenes of 3 s (the last 4 s), 19 s in total; "Lewati" and Esc skip;
  tap, click or Enter go to the next scene (Enter always means "next", so Lewati is pressed with Space, a click or
  Esc); the bumper is a full-screen `role="dialog"` above the navbar with focus on "Lewati", Tab kept inside, page
  scrolling locked and the hub `inert` behind it; focus goes to the hub's "Tampilan" button afterwards. The
  "session" is the browser tab (sessionStorage); when storage is unavailable an in-memory flag limits it to once
  per page load. Opening a province page also marks the intro as seen, so a visitor who arrived through a deep link
  does not get it on "Kembali ke peta". Number tiles of the community scene show only numbers above 0 (a 0 says
  nothing); while a number is unknown (loading, error) the scene shows its text without it.
- 2026-11-19: Bumper and the tier probe (Phase 16): the first-visit automatic tier probe (0.7 s of frame timing,
  cached in localStorage) measured the bumper's animations and chose lower tiers (headless check: 6 of 6 runs lower,
  3 of them 2d). The auto-played bumper therefore waits on its plain cover until the automatic tier is known (at most
  3 s); afterwards 6 of 6 runs chose full, as without the bumper. On later visits the tier is cached and the bumper
  starts right after hydration.
- 2026-11-19: Bumper logo (Phase 16): the site icon `app/apple-icon.png` (180 px, 6 KB, served at
  `/apple-icon.png`), shown unoptimized next to the accent diamond of the navbar mark; no new image files.
- 2026-11-19: Owner decisions for Phase 17 (first self-hosted game): the website hosts its own games instead of
  linking to external sites; no files of the old external games exist, so games are built from scratch; the first is
  congklak in 2D, light enough for mid-range phones. Games are played without logging in and record nothing (no XP,
  no scores, nothing sent to the backend); only local settings are kept in localStorage (try/catch). Congklak rules
  differ between regions: ONE common ruleset ("Aturan dasar") is implemented and described exactly as implemented,
  without claiming it is the only correct version, with every rule switch in one config file. The landing page's
  external "virtual tour" links are replaced with `/jelajah`. The Jelajah bumper now plays once per day per browser
  (local date in localStorage, versioned key; once per session as the fallback when localStorage is unavailable);
  "Putar intro" and the deep-link rule are unchanged.
- 2026-11-19: Congklak "Aturan dasar" (Phase 17): 2 rows of 7 holes, 7 seeds each (98), one store per player;
  sowing anticlockwise towards the own store, skipping the opponent's store; last seed in the own store = move
  again; in a non-empty small hole (either side) = pick up and keep sowing; in an empty own hole = capture the opposite
  hole plus that seed when the opposite has seeds (switch `captureRequiresLap`, default off), turn ends; in an empty
  opponent hole = turn ends; the game ends when the player to move has no seeds in their small holes, and the
  opponent sweeps their own side into their own store; more seeds wins, equal is a draw. Safety limit 10,000 seeds
  sown per move (never reached in 1,000 random games; longest move 272 seeds).
- 2026-11-19: Congklak AI worker (Phase 17): Next 16.1's Turbopack copies `new Worker(new URL('./x.ts',
  import.meta.url))` files as raw `.ts` assets instead of bundling them (found in the production build; in development
  the worker failed silently and the AI ran on the main thread). The engine and AI therefore live in one
  self-contained function (`lib/games/congklak/core.ts`, type-only imports, no classes, async code or generators) and
  the worker is started from a Blob of its source plus a small handler; a test runs that source in isolation. Without
  Blob workers (old browser, strict CSP) the move is computed on the main thread with a 40 ms limit. Revisit when
  Turbopack bundles worker files (then a plain `ai.worker.ts` can replace the Blob).
- 2026-11-19: Congklak page details (Phase 17): the board is horizontal on landscape and desktop and vertical on
  portrait phones up to 767 px wide ("Kamu" / "Pemain 1" on the right with their store at the top); hole numbers 1 to 7
  follow the sowing order; reduced motion and "Tanpa animasi" show the move at once with a short highlight (no hand,
  no movement); the computer waits at least 250 to 550 ms (by speed) before playing so its moves are readable;
  `from=` on the game page is allowlisted (`jelajah` → "Kembali ke peta", `jelajah-<enterable slug>` → "Kembali ke
  desa"), never an open redirect. The bumper's "Main Congklak" opens `/main/congklak?from=jelajah`.
- 2026-11-19: Owner decisions for Phase 18: the brand is renamed from "Nusantara Virtual" to "Nusantara Legacy"
  everywhere users see it; navbar links to the Jelajah map and the games are shown now; the Jelajah map requires login
  (a logged-out visitor of `/jelajah` or `/jelajah/*` sees a notice, logs in and lands on the page they wanted);
  the games under `/main` stay public; "Mulai Tur Virtual" goes straight to the map for logged-in users (the daily
  bumper rules still apply); landing statistics count only published content (ARSIP_NASIONAL PROT and their
  provinces); the gate uses whatever the frontend uses to know a user is logged in (Supabase today) and moves with it
  when the frontend switches to the self-hosted login.
- 2026-11-19: Login gate details (Phase 18): the static files under `public/jelajah/geo|assets|demo/` stay public (data,
  not pages); `redirectTo` keeps the query (`/jelajah?debug=1`), is a validated same-site path, never `/login` or
  `/signup`, and falls back to `/menu` (the old default); a logged-in visitor on `/login` with a valid `redirectTo`
  goes there instead of `/profile`. Google sign-in carries the target in a 10-minute `np_post_login` cookie instead of
  a query on the Supabase redirect URL, so the Supabase redirect allowlist needs no change. The OAuth callback's
  `next` parameter is validated (it was an open redirect, e.g. `next=@evil.com`). Existing `/login?redirectTo=…`
  links (events, menu) now work too.
- 2026-11-19: Navbar on phones (Phase 18): app navbar = a menu button (below `md`) with the same four links, the brand
  one size smaller and the account chevron hidden below `sm` (fits 360 px with 16 px to spare); landing navbar = a
  second row with "Tur Virtual" and "Game" below `md`, because its bar (brand, theme, Masuk, Daftar) is already full.
- 2026-11-19: Landing statistics (Phase 18): computed in the frontend from the public PROT list with the Jelajah map's
  own code, so they agree with the map and the bumper before the backend change is deployed; the backend
  `/stats/landing` change (published-only PROT and province counts) waits in "Pending deployment". A province
  counts when a published PROT has its code and the code is one of the 35 known provinces (the map's rule).
- 2026-11-19: Concept video (Phase 19, owner decision): a code-driven film, not an mp4 in the app. It plays by itself
  only on the first `/jelajah` visit per browser (`localStorage['np_concept_seen_v1']`), after the intro bumper's daily
  play; `?concept=1` forces it; "Tonton pengenalan" replays it. It counts as seen after 1 s of playing or when it ends, so a
  navigation away in the first second (for example the bumper's "Main Congklak") does not use it up; province pages do not
  mark it (open question in the Phase 19 report). All copy and timings live in `lib/jelajah/concept/script.ts`, except the
  map button's label, which lives in `gate.ts` so the captions stay out of `/jelajah`'s initial JS.
- 2026-11-19: Concept video performance (Phase 19): the first version ran at 3 to 15 fps in headless Chrome (software
  rendering) because moving SVG elements repainted full-screen backgrounds and SVG camera moves re-rasterised the map
  every frame. Rules since then: static backgrounds and moving parts on separate compositor layers (`will-change`), camera
  moves as CSS transforms, the lit map painted once and revealed by a transform-only wipe (the provinces still light west
  to east), the hub not painted under the film. The particles are dropped only when the 2 s average stays below 30 fps for
  3 s (a single first-paint stall had dropped them for the whole film). The dive into Sumatera Selatan stops at 6x (a
  compositor layer keeps its first raster scale, so deeper zooms turn blurry).
- 2026-11-19: Local checks of login-gated pages (Phase 19): the frontend cannot log in locally, so the Phase 19 browser
  checks used a fake Supabase auth endpoint on localhost (`/auth/v1/user` answering a test user) and a matching session
  cookie, in scratch files on D: only (never committed); requests to `/backend-api` had their Authorization header removed,
  so production saw only plain public read-only GETs.
- 2026-11-19: Gasing (Phase 20): the published archive record "Gasing" (Kepulauan Riau) describes Gasing Uri and Gasing
  Pangkah, so the game implements both, paraphrasing and crediting the record (linked to its `/prot` page). Decisions:
  both tops are identical (a heavier "pemangkah" striker made the striker win ~90 % of rounds); the Pangkah round is
  decided like Uri, by spin time measured from each top's own landing, plus out = loss (so a waiting striker gains
  nothing and a hit pays off by shortening the target's spin); a shaky release scatters the landing point so release
  quality also means accuracy; the computer's Sulit search is cheap enough for the main thread (no worker).
- 2026-11-19: Gasing canvas (Phase 20): the browser's default (GPU-backed) 2D canvas, static arena on its own canvas,
  compositor-only shake and meters. `desynchronized: true` is forbidden (frames bypassed the compositor and the tops
  were missing from screenshots, while the fps looked high).
- 2026-11-20: Concept film sound (Phase 21): everything synthesized with the Web Audio API in plain JS (instrument
  buffers rendered once in a Web Worker from a self-contained core, not with OfflineAudioContext: identical in every
  browser and in Node tests, never blocks the film); one shared ConvolverNode reverb instead of reverb baked into each
  buffer (render cost); pelog-inspired pitch set in `lib/audio/pitch.ts`. Sound plays automatically only when the
  browser allows it; otherwise "Nyalakan suara". The scheduler follows the film's own clock and the audio output
  timestamp. Cue times come only from `CONCEPT_SCENES`/`BEATS`; the scene components now read the stamp drop, seed
  roll, ring pulse and arc travel timings from `BEATS` too (the passport stamp's drop changed from 160 to 150 ms to
  match its shake). Both players load the engine through `lib/audio/runtime.ts` (one shared chunk).
- 2026-11-20: More provinces (Phase 22): Aceh, Kepulauan Riau, Jawa Tengah and Sulawesi Selatan are enterable,
  one scene data file each, no new asset files (the four new scenes reuse `v1/nature.glb` and `v1/player.glb`); every
  engine extension is an optional field whose default is the old behaviour, so Sumatera Selatan is unchanged (geometry
  fingerprints recorded on `main`, before/after screenshots differ only in the animated player). Three stands per new
  province, the published PROT on the one nearest to the spawn point; the others say "Segera hadir" until more PROT
  are published. Jawa Barat gets no scene (its only published record is "Test Permainan Jawa Barat"); no record is
  filtered by name in code.
- 2026-11-20: Multi-game pavilions (Phase 22): `PavilionDef.game` is a union (`congklak` | `gasing`), labels and links
  from one map (`lib/games/links.ts`), and `from=jelajah-<slug>` is allowlisted per game, so a province's "Kembali ke
  desa" only appears on the game its pavilion opens. Kepulauan Riau's Gasing arena opens Gasing; provinces without a
  game show a "Game segera hadir" sign and card (no button). The bumper keeps its single congklak button.
- 2026-11-20: Distant landmarks (Phase 22): the fixed 40 degree camera never shows the horizon, so islands, hills and
  the Jawa Tengah volcano stand within about 50 to 95 m of the camera and inside the fog's middle range; they show at
  the top of portrait views and when walking to the north edge, not on desktop at the spawn point.
- 2026-11-20: Egrang (Phase 23): one race against the computer per game, two variants from the two published egrang
  records (Bambu = balance with falls, Batok = rhythm with slips), both sharing one pure engine and input path
  (`stepWorld`; taps and keys stamped with their own time and judged at the 1/120 s step they happened in). The AI is
  the documented typical-player model with its errors scaled per level (calibrated 75 / 50 / 30 % ± 10 per variant).
  The computer's lane is drawn further back and higher (stacked lanes) so the racers never hide each other.
  `backdrop-blur` over the canvas was removed (re-blurring every frame); lane surfaces are pre-rendered strips. The game
  pavilion of Jawa Tengah and Sulawesi Selatan is a separate `gamePavilion` (a practice track next to stand 1) instead of
  the plaza centrepiece, so the Jawa Tengah pendopo stays as it was; new engine parts are appended so the other scenes'
  meshes and colliders are byte-identical (fingerprint tests). Phase 22's toast-over-panel observation fixed: the PROT
  panel's whole header is an avoided overlay and the panel re-measures when it opens.
- 2026-11-20: Paspor stamps (Phase 22): one code-drawn SVG stamp per enterable province (own colour and motif), shown in
  the Paspor and as the icon of the simulated stamp toast; other provinces keep the generic icon.
- 2026-11-19: Phase 18 follow-ups (owner answers): the Supabase redirect allowlist needs no query variants; removing
  `/landing-page/1` and `/2` waits for the cleanup phase. Phase 19: the Jelajah login page shows a note and a link to the
  games instead of "Masuk sebagai Tamu"; the landing page's featured PROT are requested with `status=ARSIP_NASIONAL` and
  filtered again.
- 2026-11-17: Local daerah seed reuses `src/database/migrations/002_replace_daerah_data.sql` (34 provinsi + 514 kab/kota, Kemendagri codes) and the `up()` of `src/migrations/1740500100000-SeedKecamatanKelurahanDesa.ts`; `1738826000000-SeedDaerahBPS.ts` is not used (12 provinces only, codes that do not match the kecamatan CSV) (Phase 05).
- 2026-11-20: Hidden PROT media (Phase 25): until published media can be removed on the backend, the frontend hides
  files with one denylist (`lib/prot/hidden-media.ts`, exact URLs + per-record field rules) applied by every renderer;
  PROT documents are hidden on public pages by default (`NEXT_PUBLIC_SHOW_PROT_DOCUMENTS`), reviewer roles still see
  them. Recognisable children's faces without known consent count as personal data and are hidden too, even when the
  photo matches the game (reversible per entry once the curator confirms consent).
- 2026-11-20: Admin corrections of PROT in any status (Phase 25, pending deploy): `POST /api/admin/prot/:id/media/remove`
  (by exact URL; row lock, save and an `audit_logs` row in one transaction, then the S3 delete; idempotent) and
  `POST /api/admin/prot/:id/revisi` (ARSIP_NASIONAL / DIVERIFIKASI → REVISI, audited). The contributor rule (owner or
  admin, DRAFT / REVISI only) is unchanged. These write their own audit row instead of using `AuditInterceptor`.
- 2026-11-20: Frontend changes that need an undeployed backend feature sit behind a build-time flag that is off by
  default (`lib/prot/backend-features.ts`), because the production DTOs reject unknown keys (Phase 26). Production
  evidence comes from read-only GETs and git history only.
- 2026-11-20: The PROT create and edit pages build their request body from a whitelist of the DTO keys
  (`toProtWritePayload`), not by removing known read-only keys (Phase 26): the edit page sent `kecamatanName` /
  `desaName` from the API, which the DTO rejects.
- 2026-11-20: No self-review (Phase 26, pending deploy): the creator cannot claim, decide on or publish a PROT; an admin
  creator may claim, and decides or publishes only with `selfReviewOverrideReason`, audited before the decision. No
  minimum review time (not requested). Personal-data scanning of uploads is NOT implemented; options and trade-offs are
  in the Phase 26 report.
- 2026-11-20: The PROT form's upload limits are lower than the server's 100 MB (photos 10 MB, videos 50 MB, PDF 20 MB),
  because large uploads through the Vercel rewrite and the production nginx are unverified (Phase 26).
- 2026-11-24: Owner decisions for Phase 27 (visual identity from the design team's "Konsep Visual"): Poppins (400, 500,
  600, 700) for body and UI replaces Plus Jakarta Sans; Cinzel Decorative only for the logotype and a few large display
  headings; Geist Mono stays; fonts self-hosted with next/font/local from the google/fonts repository; every
  text/background pair meets WCAG AA, so accessible shades are derived from the palette and every token is documented
  with its contrast; light = cream / brown text / terracotta primary / amber accents, dark = brown / cream text / amber
  primary, same theme toggle; batik ornaments are ORIGINAL SVG in the spirit of the PDF, decorative, currentColor,
  ≤ 15 KB gzip, never behind body text at a hurtful contrast; the 3D map is a separate next phase.
- 2026-11-24: Visual identity details (Phase 27): the logotype gradient is used only on dark backgrounds (the PDF also
  shows it on cream, where its amber end has 1.74:1); light `primary` is #B4500F, not #D4621A, because #D4621A carries
  neither white (3.78:1) nor cream (3.44:1) nor brown (4.44:1) button text at AA; Tailwind's neutral and blue / indigo
  ramps were remapped at the same OKLCH lightness instead of editing ~870 classes by hand, the semantic colours red /
  green / yellow / amber / purple stay; the landing hero is dark brown in both themes (the cover); Cinzel Decorative is
  shipped as a plain woff2 conversion, not a subset, because of its Reserved Font Name; the "NL" icon is provisional.
- 2026-11-25: Paper map (Phase 28): the Jelajah map follows the design reference (Konsep Visual page 4) in code only; the
  reference image is a style reference, never shipped, traced or used as a texture. The camera frames the WHOLE
  archipelago on every viewport (portrait phones included; before: the western part), tilted 40°. Province borders
  are simplified once per shared border (no overlaps); picking uses the same low-poly outline. Island lighting is baked
  into vertex colours (fixed camera), so the islands use the cheapest material; exactly one island shadow per tier (full:
  a shadow map rendered only when the islands change; lite: painted into the paper texture). Mountains, volcanoes,
  rivers and lakes live in their province's vertex range, so they lift with it at no extra draw call. Ships and moving
  smoke only on the full tier without reduced motion, at ~30 rendered frames per second; reduced motion = docked ships,
  still smoke. Puncak Jaya is shown as a peak, not a volcano. Performance is judged A/B against `main` in the same
  session (machine load changes absolute fps a lot).
- 2026-11-25: Form controls (Phase 28): every text input, select and textarea uses the `border-input` token (3:1 boundary,
  WCAG 1.4.11); `bg-input` (the border token used as a fill since Phase 27) became `bg-background`; borderless fields got
  a border. Login and signup show only Indonesian headings; the Google buttons say "Masuk dengan Google" / "Daftar dengan
  Google".

- 2026-11-27: Frontend on the self-hosted login (Phase 29): build-time switch `NEXT_PUBLIC_AUTH_MODE` (`supabase`
  default, `local`), one facade in `lib/auth/`, the implementation chosen by aliasing four switch-point modules in
  `next.config.ts` (not by runtime checks), so local builds contain no Supabase code and supabase builds no local-login
  code; `next.config.ts` always defines the variable (an unset NEXT_PUBLIC variable is not inlined).
- 2026-11-27: No error code that tells a Supabase-only account apart (Phase 29): it would reveal that an account exists
  (Phase 08 rule). The frontend shows "Akun lama? Atur kata sandi baru sekali lewat email" with every invalid-credentials
  error; the reset flow (Phase 09) migrates the account.
- 2026-11-27: Lockout message (Phase 29): `LoginFailureTracker` counts generic login failures per normalized email for
  known and unknown emails alike and answers 429 `login_locked` with the remaining time from the 5th, mirroring the
  database lockout (count reset only by a success, the next failure after a lock locks again). The database lock stays
  the real protection.
- 2026-11-27: Email-link answers carry `reason` (used / expired / invalid, Phase 29): only the holder of the 32-byte
  token can ask, so it reveals nothing about other accounts.
- 2026-11-27: No route uses `@RequireVerifiedEmail()` yet; Phase 29 added none (a route without a feature). The frontend
  handles 403 `EMAIL_NOT_VERIFIED` globally (notice + resend); the end-to-end run answers one request in that shape.
- 2026-11-27: Local session rules (Phase 29): access token in memory only; one refresh at start when `np_logged_in` is
  present; 401 → one refresh, one retry; 409 → wait 400 ms, retry once, never sign out; network errors and 5xx never
  sign out; proactive refresh `min(60 s, half the TTL)` before expiry while visible; tabs share sign-in and sign-out
  over BroadcastChannel (event type only); a session that ends by itself sends a protected page to the login with
  `redirectTo`; logout goes to `/`. In local mode server components get no token: the landing page's two token
  fetches became public.
- 2026-11-27: Vitest `testTimeout` 15 s (Phase 29): the source-scanning and simulation tests stay green under load.
- 2026-11-27: Paper map proportions (Phase 30, owner): slabs 1.5x, mountains and volcano cones 1.3x, fainter seams, the
  whole-archipelago first view kept. The hover / selected lifts grew 1.5x with the slabs. Small islands are thinner by
  the area of their ISLAND (polygons sharing outline vertices), not of their province polygon, so a small province on a
  big island (DKI Jakarta, DIY) is not a hole; minimum 0.45 of the slab, because the reference keeps even islets thick.
  Fewer, larger range mountains (spacing scales with size). Budgets judged A/B in one session against `main`.
- 2026-11-27: Krakatau (Phase 30, owner): its own decorative islet at the GVP position, enlarged to 0.16° so it can be
  seen, smoking cone, full and lite tiers, never pickable, merged into the islands mesh after the provinces (no extra
  draw call); Karangetang, Gamalama and Banda Api stay out. The 2d tier has no islet (the prompt named full and lite).
- 2026-11-27: Landscape phones (Phase 30): "short" = at most 500 px high (one number for CSS and JS). The overlays move
  into one compact row and the maps frame the archipelago in the free area below it (camera target and distance for
  3D, a taller viewBox for 2D) instead of hiding the title card; the legend becomes a toggle there. The other layouts
  are unchanged.
- 2026-11-27: Login hint wording (Phase 30, owner): "Lupa kata sandi atau punya akun lama? Atur kata sandi baru lewat
  email." with every invalid-credentials error (local mode); the link still opens `/forgot-password?legacy=1`, whose
  explanation is unchanged.
- 2026-11-30: Deploy preparation (Phase 31): ONE runbook (`nusantara-play-be/docs/deploy/RUNBOOK.md`) and scripts in
  `scripts/deploy/`; the API runs as a Docker image (node 24 LTS, Debian slim because argon2 ships glibc binaries) with
  migrations in the same image (`entrypoint.sh migrate`, compiled `dist/migrations`), behind the host nginx; the
  database stays where it is (Supabase) unless the owner decides otherwise (RUNBOOK D).
- 2026-11-30: `deploy.sh` reverts the CONTAINER automatically when the health check fails, never a migration (all are
  additive and the previous code ignores them; reverting one is a person's decision). Every deploy takes a backup first.
- 2026-11-30: Backups stream through a throwaway `postgres:<server major>-alpine` client container (stdin/stdout, so no
  host path or secret on a command line); only the `public` schema (application data; Supabase's own schemas are not
  ours); restores run in one transaction via `pg_restore -f - | psql` without `CREATE SCHEMA public`.
- 2026-11-30: Client IP behind Vercel (Phase 31): trusted only with the shared `NP_PROXY_SECRET` (≥ 32 characters,
  constant-time compare), never from client headers; nginx passes the headers and the API removes them after the
  check. Outside Vercel the middleware adds nothing (`x-real-ip` is client-controlled there).
- 2026-11-30: nginx `client_max_body_size 512m` (10 × 50 MB videos per request, Phase 26 form), 120 s timeouts (the
  Vercel rewrite gives up after 120 s), `listen 443 ssl http2` because Ubuntu 24.04 ships nginx 1.24.
- 2026-11-30: `/api/health` checks the database (`SELECT 1`, 2 s) and reveals no version (the old static
  `version: "1.0.0"` was dropped).
- 2026-11-30: The login hint opens the plain `/forgot-password`, which also addresses old accounts; `?legacy=1` keeps
  its text for links already sent (Phase 31). Krakatau's islet is on the 2d tier too (decorative). The 2d tier keeps the
  overlay height free from 768 px wide (`reservesFrameTop()`); the 3D tiers keep the Phase 28 framing.
- 2026-11-30: Every tracked ts/tsx/js/mjs/css/json/md file must be valid UTF-8 without double-encoded text (test in both
  repos, Phase 31).
- 2026-11-30: Uploads (Phase 32): public read comes from a BUCKET POLICY on `prot/*` and `images/*`, not from object ACLs
  (no `s3:PutObjectAcl` for the new flow; moving a file out of `prot/` makes it private by itself). Private files live
  under `pending/<recordType>/<recordId>/`; published files keep the existing `prot/<folder>/<uuid>.<ext>` layout and are
  stored as full URLs, so every public reader and `remotePatterns` stay unchanged; private files are stored as keys and
  resolved per viewer. A `media_uploads` table tracks every upload (replay protection, the per-user cap, the 24 h
  cleanup, and which public files the REVISI route may move). Legacy URLs are never moved.
- 2026-11-30: Publish / REVISI move order (Phase 32): copy first (DB untouched), then switch the stored values in the
  status transaction, then delete the old copies; a failed copy or transaction deletes the new copies; a repeated REVISI
  call sweeps leftover public copies. Retrying is always safe.
- 2026-11-30: One file per request in both modes (Phase 32): per-file progress, errors and retry, and small legacy
  requests. The PROT form saves the record first, then uploads; the form is replaced by the upload panel so a second
  save cannot create a second record. NFT images upload before the catalog record is saved.
- 2026-11-30: The S3 client uses `requestChecksumCalculation` / `responseChecksumValidation` `WHEN_REQUIRED` (Phase 32):
  the SDK default buffered every streamed PutObject body in memory (271 MB RSS for a 300 MB file, 68 MB with the change).
- 2026-11-30: Local S3 is Bitnami's MinIO build (`bitnamilegacy/minio`, pinned by digest, Phase 32): the official
  `minio/minio` images are no longer published on Docker Hub or quay.io.
- 2026-11-30: Local login e2e scenario 6 (Phase 32): the app was right; the helper matched the signed-out label
  "Menu akun" before tab B's sign-in pickup landed. The helper waits for "Menu akun <name>".

- 2026-11-30: Phase 33 (pre-deploy hardening): the generic `/api/upload/*` routes were removed (no caller in either repo;
  `DELETE /api/upload/file` let any kurator delete any object). The PROT media index deletes remove an S3 object only when
  it belongs to the record (`deletableProtObjectKey()`: our bucket, the record's `pending/` prefix or `prot/`) and no
  other PROT references it; otherwise only the stored value goes (a kurator could PATCH another record's public URL
  into an own draft and delete it). The `.amazonaws.com/` fallback is not used for these deletes.
- 2026-11-30: PROT media are stored as real jsonb arrays (Phase 33): the transformer passes the value through (the driver
  encodes jsonb itself), `null` → `[]` (production's `dokumen_kurikulum` is NOT NULL); migration 1795500000000 converts
  string values only when the decoded value is not a string (so what the app reads never changes), leaves unparseable
  strings alone, is idempotent, and its `down()` is a documented no-op; the pre-deploy backup is the way back.
- 2026-11-30: RUNBOOK D.2 step 4 is a command (`media-make-private`, Phase 33), dry run by default, never run anywhere
  real; it only moves values it can match to an own upload and never touches ARSIP_NASIONAL records.
- 2026-11-30: TypeORM logs go through `SafeQueryLogger` (Phase 33): SQL text without parameters, failed queries without
  pg `detail`; it extends `AbstractLogger` and gets the data source's `logging` value (`safeLogging()`), because TypeORM
  passes every call to a custom logger instance.
- 2026-11-30: `middleware.ts` → `proxy.ts` (Phase 33, Next 16): same matcher and behaviour; Next runs it on the Node.js
  runtime. `/landing-page/1` and `/2` removed without a redirect (never linked, never public). nginx
  `client_max_body_size` 110m (was 512m). `docs/deployment-vps.md` deleted (the runbook replaces it). Unused
  `@nestjs/jwt`, `@nestjs/swagger`, `ts-loader`, `@eslint/eslintrc` removed; the frontend has no unused dependency
  (`@supabase/supabase-js` is a required peer of `@supabase/ssr`).
- 2026-12-01: Village camera (Phase 34, owner decisions): E is context-sensitive (interacts while a prompt is shown,
  otherwise turns the camera; a turn started with E stays a turn); the village sky looks the same in the light and dark
  site theme (as the villages always did). The orbit camera has its own area, walled on the planted sides, so the
  camera never sits inside the boundary planting; nothing generated for the surroundings may show in the first view.
- 2026-12-01: Scene 8's cream wordmark (Phase 34) carries a soft brand-brown halo: solid cream on the backdrop's
  lightest spot (a ray over the gradient's centre) is 2.78:1; with the halo every glyph edge is 4.31:1. Removing the halo
  needs the backdrop darkened instead (open question in the Phase 34 report).
- 2026-12-01: Rumah adat (Phase 35): houses are built procedurally after the design team's references, never with the
  images as textures; one rumah utama per village (`main: true`) closely after the reference, the other houses smaller
  variants of the same style; the style data (palette sampled from the image, stairs, roof reach) lives in
  `lib/jelajah/rumah-adat/` and drives the geometry, the player colliders and the camera solids alike. Stairs are
  solid (the engine has no heights). Colours: the sampled reference colours are converted with a measured curve of the
  village lights (`albedo()`), so the houses show the reference colours where the warm light allows; light creams and
  strong blues cannot be reached (they clamp).
- 2026-12-01: Village gates (Phase 35): where the entrance path crosses the southern boundary's hedge line, behind the
  first-view camera, so the first view is unchanged and the gate shows when the camera turns round; the boundary
  planting keeps 4.6 m clear of it.
- 2026-12-01: Toasts (Phase 35): sonner's light rich colours failed AA (3.1:1 to 4.4:1); darker text colours for success,
  info, warning and error in `app/globals.css` (6.2:1 to 6.7:1). The Toaster keeps sonner's light theme in both site
  themes (unchanged). axe is run once a toast is fully shown (sonner fades toasts in over 400 ms; mid-fade text is
  measured as low contrast).
- 2026-12-03: Village camera (Phase 36, owner): the camera never corrects itself for objects (the Phase 34 collision
  is removed); the player stays visible through a dithered see-through circle on the shared village material instead,
  and a camera inside a building sees through it. Only a height clamp above the ground and the terrain remains.
- 2026-12-03: Egrang (Phase 36, owner): the finish label is "JUARA" (#D3AF37, dark-brown #2A1A0E outline; the flash only
  for the racer who crossed first). Batok: the kendang is scheduled to be heard on the judging clock's beat, every tap
  is judged at its own timestamp, a slip costs exactly one beat, the obstacle window is ±100 ms; the optional
  "Kalibrasi ketukan" exists because a phone's touch latency and Bluetooth audio latency are invisible to the page.
- 2026-12-04: Characters (Phase 37, owner): the player character is built procedurally in code after the design team's
  renders (never the images as textures), one skinned mesh per character (body + face groups, a pattern atlas drawn in
  code), the costume follows the visited province, gender and one of the five design skin tones are the user's choice;
  Kepulauan Riau wears a provisional neutral outfit until its design arrives. Village speed unchanged (4.2 m/s = run;
  Shift / a part-way joystick walk). The choice lives in localStorage; the account copy waits behind
  `NEXT_PUBLIC_CHARACTER_SYNC` for the backend deploy, then the account wins.
- 2026-12-04: Village lights (Phase 37, owner: "more neutral and slightly brighter"): Neutral tone mapping, light colours
  60 % towards white, ambient 2.6 + sun 1.9; `albedo()` from an exact display model per province instead of a measured
  curve. The first view keeps its warm background, fog and sky.
- 2026-12-04: Phase 37 addendum (owner): Egrang Batok touch taps +30 ms until a calibration is stored (mouse, keyboard 0);
  the see-through keeps walls and roofs at about 25 % outside a building; the "JUARA!" flash stays for the winner only.
- 2026-12-06: 2D characters (Phase 38, owner): the mini games use flat 2D characters built in code after the design team's
  2D references (never the images; flat solid colours, no strokes), on a 2D skeleton with IK; the user's gender and
  skin tone come from the Phase 37 choice (games may READ it through `useCharacterChoice()`; nothing about a game is
  sent, item 11 holds). Egrang: player = the user's character in the variant's costume (Bambu = Jawa Tengah, Batok =
  Sulawesi Selatan), computer = the other gender, a skin tone two steps away, the "alt" headwear (silver / indigo),
  told apart by tag, patterned lane marker and headwear, never colour alone. Canvas drawing caches the held figure as
  one image and the head / torso as images while the limbs move (Egrang A/B within +10 % frame time).
- 2026-12-06: Phase 38 review decisions (owner): "Profil" is a navbar link (current on `/profile` and
  `/profile/karakter`); the village keyboard walks by default and runs with Shift (the joystick unchanged); the
  character page's province name is plain Cinzel (self-hosted, OFL, latin subset; the logotype keeps Cinzel
  Decorative); the unused `player.glb`, `assets.player` and the Kenney Mini Characters licence entry are removed (scene
  data fingerprints updated; a test proves only that field changed). The flat 2D character also replaces the Phase 37
  SVG badge (avatars, the page's still picture, the villages' 2d tier).

- 2026-12-06: Dapur Rasa (Phase 39, the boss's rules + the owner's design): 3 minutes, orders keep coming, 3 lives,
  a wrong dish costs a life, points for every correct dish. Decisions: recipes are multisets (a component may be needed
  twice); a base (rice, a bowl of broth, noodles) must go first and is refused on a non-empty plate ("Alas dulu", no
  penalty) instead of turning into a wrong dish later; a wrong dish clears the plate and the customer keeps waiting;
  only FAST correct serves (≥ 40 % patience left) extend the combo; 1 star for any dish served, 2 and 3 stars by fixed
  score thresholds per difficulty; a local best score per province and difficulty (browser only). Steaming (`kukus`)
  is a fourth stove method for Aceh's timphan. The order ticket always shows the components (the name alone does not
  tell a player what to build). Every village gets a "Warung Dapur Rasa" game spot (Aceh's sign replaced), appended
  after everything else so the other fingerprints stay. Tuned with a documented simulated player.
- 2026-12-06: Galasin (Phase 40, the boss's fixed rules + the owner's design): one input = one hop to the next box (an
  input during a hop is buffered once); the player stays on the court's middle axis; waiting in a box is always safe
  (the "Semangat" meter drains, bonus points only); touched (inner 70 % boxes) = the run ends; a lap = out and home,
  then the guards speed up one step (capped so every box stays reachable, proven by simulation) and patterns may be
  added (feint, a crossing pair, an early reverse telegraphed by a 250 ms foot-stamp). "Bantuan waktu" (guards 40 %
  slower) is the timing assist for keyboard and screen-reader players and is excluded from the best score. No archive
  record exists: the regional names are listed as unverified, without regions. Villages get a flat "Lapangan Galasin"
  (no collider except its sign), appended last. Gasing's and Congklak's players are flat 2D characters (Gasing:
  Kepulauan Riau's costume, the record's province; Congklak: Sumatera Selatan's, the village with its pavilion; the
  opponent another province per match). The warung's sign carries its name; Dapur Rasa's start screen shows the local
  best; its live canvas is capped at 1.6 MP.
- 2026-12-07: Engklek (Phase 41, the boss's fixed rules + the owner's design): a 9-box court (1, 2, 3 single, 4-5
  double, 6 single, 7-8 double, 9 the head); the throw is a slingshot drag (the pull's direction and length) and must
  REST fully inside the target box (a seeded slide, longer on packed earth than on sand, and a small scatter); one press
  = one row: 1 KAKI on single boxes, 2 KAKI on double rows, the head and home; the gacuk's single box or the head is
  jumped over, a double row with the gacuk takes one foot in the free box; "Ambil" at the row before the gacuk on the way
  back; balance on one foot is a wobble that grows from the landing (a press inside the short settle is "too early" and
  adds wobble, the bend adds wobble); on two feet the player may rest (a short rest keeps a bonus). A Meleset ends the
  turn (the target stays), three end the game, all nine give one bonus "Sawah" throw. "Bantuan waktu" = wider balance
  window + the aim guide everywhere, no best score. No archive record: the regional names are listed as unverified,
  without regions. Villages get a flat "Lapangan Engklek" (no collider except its sign), appended last. The flat
  costumes load per province (plain stays in the core as the placeholder); in Gasing, Congklak and Egrang the player's
  costume follows the village a game was opened from (`provinsi=` or `from=jelajah-<slug>`), from `/main` the defaults
  stay; opponents stay from another province.
- 2026-12-07: Lagu Daerah (Phase 42): songs are plain data in not angka (1–7, octave dots, `.` rest, `-` hold, `[ ]` a
  shared beat, `|` bars checked) with syllable-aligned lyrics, validated by a schema; charts are generated from the
  melody (deterministic; lanes follow the contour, higher → right; per-song hand overrides). Windows ±50 / ±100 / ±150 ms
  (Pas / Bagus / Meleset); one song clock on the AudioContext's heard time (performance.now() without sound), taps judged
  at their own timestamp minus the device offset, sounds scheduled on the same clock; pause stops the clock and resume
  counts three beats and goes on where it stopped. Missed notes are still sung by a soft suling guide. Tuned with a
  documented simulated player (Sedang median 87 % accuracy, 87 % of songs finished; Sulit 79 %).
- 2026-12-07: Song rights (owner, fixed): only songs the project has cleared go into the game; Phase 42 has only
  "Cublak-Cublak Suweng" (Jawa Tengah; traditional, often attributed to Sunan Giri, no living author); no other song, not
  even as a placeholder. Every song carries title, province, origin, "pencipta: tradisional / NN", the melody's source,
  who checked it and a curator status; an attribution is never presented as certain. The melody of Cublak-Cublak Suweng
  was written from memory (no recording or arrangement fetched) and waits for a musician / curator.
- 2026-12-07: The Gasing / Congklak JS budget is now +19 KB gzip over their pre-Phase-40 size (owner, accepted: both
  games show two provinces' costumes). The intro bumper's game scene settles within about 0.45 s (seven buttons), so an
  accessibility check 600 ms in reads the final colours. Engklek's keyboard power also steps with ArrowUp / ArrowDown
  and Enter throws (the hold-Space cycle stays).
- 2026-12-08: One back control in every game (Phase 43, boss's playtest): a link outside a round, a pause sheet during
  one (Lanjut focused, Main ulang, Keluar); the browser / Android back gesture opens the same sheet through ONE guard
  history entry while a round runs (popped when it ends, never one per round). Leaving never saves anything.
- 2026-12-08: Engklek onboarding (Phase 43): a guided first turn per browser (a practice Meleset is not counted), a hint
  line, a glowing button (Mudah at once, Sedang after 2 s, Sulit never), Meleset 5 / 4 / 3, Mudah picks the gacuk up by
  itself; Sulit unchanged. Mudah now finishes all nine boxes in 94 % of simulated games, above the requested ~75 %:
  every requested help together overshoots (owner to decide; Phase 43 report).
- 2026-12-08: Dapur Rasa Sulit (Phase 43): two plates (switch with a tap, Q or Tab), three stoves (keys 8, 9, 0),
  arrivals 5.5 → 3.8 s, stars 8,000 / 12,000, and a heart back after five correct serves in a row (`lifeBack`, an
  addition to keep lives lost under 3 %: owner to confirm). Mudah and Sedang unchanged. A round that runs out of time
  shows "Waktu habis!" for 1.2 s with a kentongan and the gong before the end screen.
- 2026-12-08: Lagu Daerah on phones (Phase 43): the song clock runs on the heard audio time only once the context runs
  AND advances; until then the page asks for a tap; a stalled context pauses the song; the song never jumps and never
  ends without real progress; the output timestamp is used only when it agrees with currentTime. Touch devices get a
  12-voice cap (24 elsewhere). Cublak-Cublak Suweng's melody and lyrics now come from the content team's submission
  (`docs/lagu-daerah/submissions/`, a published not angka), imported unchanged with the Phase 42 parser; it still waits
  for a musician / curator ("Dicek oleh" empty).
- 2026-12-08: Map flags show the province name (Phase 43 addendum, boss): "★ Aceh", "★ Sumatera Selatan", … from the
  data; a short form from the data only on the tier and viewport where flags collide (measured: phone 3D "★ Jateng"),
  then a pole lift; never hidden. Accessible names "Desa <provinsi>, bisa dimasuki". "Pilot" left the map labels.
- 2026-12-08: Lagu Daerah Sedang vs Sulit (Phase 43 addendum, owner): Sulit keeps every note; Sedang drops every
  second weak-beat note (accumulator, share 0.5), never two in a row, never a line's first note: 117 of 147 (79.6 %);
  Sedang stars 64 / 83 / 93 keep the Phase 42 shares.
- 2026-12-08: Gasing and Congklak end-of-match sound (Phase 43 addendum): the gong + the end phrase (win rising saron,
  lose two falling bonang notes, draw one saron + one bonang note on the same pitch), the shared engine and mute key,
  no toggle in those games (they never had one): the sound starts only if the audio context runs after a gesture on the
  page, and a muted choice creates no AudioContext. No visual change.
- 2026-12-09: Coplanar surfaces (Phase 44): exactly coplanar faces are removed or separated in the geometry (rule
  "Depth and coplanar surfaces (Phase 44)"), never hidden with polygonOffset or a different near plane; the Joglo floor
  is cream with the dark band as an edge frame (as the design reference); camera near stays 0.5 m; blob shadows at
  0.054 m; an automated scan of every village guards it (intentional decals allowlisted with their offsets).
- 2026-12-10: Congklak and Gasing sound (Phase 45): every sound synthesized by `lib/audio`; one cue sheet file per game
  (`lib/games/<game>/sound.ts`), played by a framework-free player whose methods take the context time last, so the
  `?debug=1` offline WAV replays the recorded calls on the same code; one shared controller (`lib/games/game-sound.ts`)
  for the saved choice, unlock, pause, hidden tab and the phone rules; hums and the rope are ONE looping voice each,
  changed with setTargetAtTime at most every 50 ms; per-game voice caps (Congklak 8, Gasing 10, hums stolen last);
  Congklak in slendro, Gasing in pelog bem; no countdown in Gasing, so its kentongan marks each round's start; the
  end phrase moved from the music bus to the sfx bus at the same loudness (the music bus ducks under it); the Phase 43
  hook `use-match-end-sound.ts` is removed; a tap on 🔊 while the session is "starting" mutes (it turned sound on).

## Phase workflow

- Work happens in numbered phases. Each phase uses its own branch phase-XX-<short-slug>, created from the latest main.
- Do only what the phase prompt asks. Anything else you notice goes under "Out-of-scope observations" in the report.
- Every phase ends with a report at nusantara-play-be/docs/phase-reports/phase-XX.md that follows nusantara-play-be/docs/phase-reports/TEMPLATE.md, and the full report is printed as the final message.
- Commit after each completed step of a phase on the phase branch, so an interruption loses as little work as possible.

## Local machine

Windows 11; repos live on drive D: (`D:/Project/Nusantara Legacy/`). C: is small. **Standing rule (owner, 2026-11-18):
everything that uses disk space goes to D:, never C:.** Every cache, temp folder, build output, browser profile,
screenshot, Docker image, volume and container lives on D:; nothing new may be written to C:.

- Before heavy work, check free space on C: and D:. **Stop and tell the owner if C: has less than 3 GB free** or D:
  has less than 10 GB free. Check again after builds, test runs and browser automation.
- Detect the shell first (Git Bash: `export`, PowerShell: `$env:`, cmd: `set`) and set these **session-only** variables for every command. Use forward slashes (`D:/...`):
  - npm cache (also used by npx): `npm_config_cache=D:/dev-cache/npm`
  - Temp files: `TEMP`, `TMP` and `TMPDIR` = `D:/dev-cache/tmp`
- pnpm: always pass `--store-dir D:/.pnpm-store` and a D: cache dir, otherwise pnpm writes its metadata cache to C:. **pnpm 12 has no `--cache-dir` flag** (it fails with a misleading "unexpected argument" error); use `--config.cache-dir=D:/dev-cache/pnpm-cache` (or env `pnpm_config_cache_dir=D:/dev-cache/pnpm-cache`). Also pass `--state-dir D:/dev-cache/pnpm-state`. Example:
  `pnpm install --frozen-lockfile --store-dir D:/.pnpm-store --config.cache-dir=D:/dev-cache/pnpm-cache --state-dir D:/dev-cache/pnpm-state`
  If pnpm complains that node_modules was linked from a different store, the frontend `node_modules` folder may be deleted and reinstalled. Delete nothing else.
- Jest: `npm test -- --cacheDirectory D:/dev-cache/jest`
- Browser automation (headless Chrome): always `--user-data-dir=D:/dev-cache/tmp/<phase>/chrome-profile`; screenshots go to
  `D:/dev-cache/screens/<phase>/`. Downloads and scratch data go to `D:/dev-cache/tmp/<phase>/`.
- Git Bash rewrites arguments that start with `/` into Windows paths (`/prot` → `C:/Program Files/Git/prot`); set
  `MSYS_NO_PATHCONV=1` when passing URL paths to scripts.
- Create these folders if they do not exist.
- Do not change global settings (no `npm config set`, no `pnpm config set --global`, no edits to system or user environment variables) unless the owner asks.
- Docker Desktop's data lives on D: since 2026-11-18 (owner moved it; Docker setting `CustomWslDistroDir` =
  `D:\DockerData\wsl\DockerDesktopWSL`): images, containers and volumes are in
  `D:\DockerData\wsl\DockerDesktopWSL\disk\docker_data.vhdx` (the distro itself in `...\main\ext4.vhdx`). Nothing Docker-related
  remains under `%LOCALAPPDATA%\Docker\wsl`. Phases may pull images and start containers when the phase asks for it (for example
  `npm run db:up`); the volume `nusantara-dev-db-data` survived the move.
- Never connect to the production database. Local PostgreSQL uses port 5432 (Docker container `nusantara-dev-db`, bound to 127.0.0.1).
- Drive letter case (Phase 13 finding, Phase 33 fix): from a lower-case `d:\` working directory Node loaded the entity
  classes twice (TypeORM's glob returns `D:\...`) and the DEMO seed failed with "this.subQuery is not a function".
  `npm run db:setup` now loads the entity classes relative to itself and works from `d:\` and `D:\` (checked on a fresh
  database); one e2e suite also passed from `d:\`. Upper-case `D:\` (PowerShell
  `Set-Location 'D:\Project\Nusantara Legacy\nusantara-play-be'`) stays the safe default for the full e2e run.
