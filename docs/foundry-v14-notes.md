# Foundry VTT 14 module development notes

Research compiled on 2026-12-07 from foundryvtt.com (release notes, API docs, development articles). "Verified" means read on an official page. "Unverified" means not found or not confirmed, and should be tested against a real Foundry install before relying on it.

## Target version

- Newest release: 14.371, Version 14 Stable 13, November 26, 2026 (verified).
- Native app: Electron 45.3.4. Node.js hosts: 24.22.3 or 26.13.1 (verified, from the 14.371 notes).
- 14.371 breaking changes touching modules (verified):
  - Creating documents with `keepId: true` when they already exist is rejected. Use `Document.createOrReplaceDocuments(data, options)` for batches that may already exist.
  - Setting documents can no longer be reassigned to a different key or user scope.
  - Script macros authored by Players need GM approval before others can run them.

## Manifest (module.json)

Verified from the V14 `ModuleManifestData` and `BasePackage` pages and the module development article:

- `id`: lowercase, no spaces or special characters, hyphens rather than underscores, and it must equal the module folder name.
- `version`: string, dot-separated numbers, no leading `v`. Foundry compares versions with `isNewerVersion`, so each release needs a higher version.
- `compatibility`: `minimum`, `verified`, `maximum`. `minimum` and `maximum` are enforced by core, `verified` only affects badges. Omit `maximum` unless there is a known break, or Foundry blocks the module on newer versions.
- `esmodules` loads ES modules, `scripts` loads classic scripts. Paths are relative to the module root.
- `languages`: array of `{ lang, name, path }`.
- `manifest` must be a stable URL to the latest manifest and is required for updates. `download` is required for installation and should point to the zip of the exact release.
- `relationships` has `requires`, `recommends`, `systems`, each an array of related packages. No `conflicts` key appears in the V14 docs.
- `packs` entries need `name`, `label`, `path`, `type`. `system` is required for Actor and Item packs, so a system-agnostic module should use Journal-type packs or similar.
- `flags`, `socket`, `library`, `documentTypes`, `persistentStorage`, `protected`, `exclusive`, `coreTranslation`, `packFolders` also exist.

Unverified:

- `styles`: the V14 schema stores it as an array of objects, and `BasePackage._migrateStyles` ("Migrate to v13-schema styles array from string array") is deprecated since v13. This module uses the plain string array shown in the official module development article. When first loading the module in Foundry, check the console for a deprecation warning. If one appears, switch to the object form once its fields are confirmed.
- Whether generation-only values such as `"14"` are accepted in `compatibility.minimum` is not stated explicitly in the V14 API docs. The package management article recommends generation form for `verified`.
- Fields of `PackageAuthorData`, `PackageLanguageData`, `PackageMediaData`, and related-package entries were not read.

## Lifecycle hooks (verified)

Order on each client: `init`, `i18nInit`, `setup`, `ready`.

- `init`: register settings, sheets, `CONFIG` entries.
- `i18nInit`: translations loaded.
- `setup`: documents and settings initialized, no UI or canvas yet.
- `ready`: fully available.

## Applications (verified)

- `ApplicationV2`, `HandlebarsApplicationMixin`, `DocumentSheetV2`, `DialogV2` live under `foundry.applications.api`. The original `Application` is deprecated and scheduled for removal in v16.
- `ApplicationV2` configuration (`DEFAULT_OPTIONS`): `actions`, `classes`, `form` (`handler`, `submitOnChange`, `closeOnSubmit`), `id`, `position`, `tag`, `window` (`title`, `icon`, `controls`, `resizable`, `minimizable`, `frame`, `positioned`).
- Lifecycle methods: `_prepareContext`, `_onFirstRender`, `_onRender`, `_getHeaderControls`, `_onClickAction`. Handlebars parts add `PARTS`, `_preparePartContext`, `_attachPartListeners`.
- Action handlers declared in `DEFAULT_OPTIONS.actions` run with `this` bound to the application and receive `(event, target)`.
- Render hooks: `renderApplicationV2(application, element, context, options)` fires for every ApplicationV2. Substituting the class name (for example `renderJournalEntrySheet`) targets one class, and each class in the inheritance chain also fires. Same pattern for `getHeaderControlsApplicationV2(application, controls)`.

Unverified: the `HandlebarsTemplatePart` keys (`template`, `id`, `classes`, `scrollable`, `forms` are the commonly used ones but were not confirmed on the V14 page).

## Journals (verified unless noted)

- Classes:
  - Documents: `foundry.documents.JournalEntry`, `foundry.documents.JournalEntryPage`, collection `game.journal`.
  - Entry sheet: `foundry.applications.sheets.journal.JournalEntrySheet`.
  - Page sheets under `foundry.applications.sheets.journal`: `JournalEntryPageSheet` (abstract), `JournalEntryPageHandlebarsSheet`, `JournalEntryPageImageSheet`, `...TextSheet`, `...ProseMirrorSheet`, `...MarkdownSheet`, `...PDFSheet`, `...VideoSheet`.
  - Sidebar: `foundry.applications.sidebar.tabs.JournalDirectory`. Category dialog: `foundry.applications.sheets.journal.JournalEntryCategoryConfig`.
- `JournalEntry` fields: `name`, `pages`, `categories`, `folder`, `ownership`, `sort`, `flags`. Methods: `show(force)`, `panToNote()`.
- `JournalEntryPage` fields: `name`, `type`, `title`, `text`, `image`, `src`, `video`, `system`, `category`, `ownership`, `sort`, `flags`.
- `JournalEntrySheet` actions include `createPage`, `editPage`, `nextPage`, `previousPage`, `showPlayers`, `toggleMode`, `toggleSidebar`, `toggleSearch`, `goToHeading`, `configCategories`. Its parts are `pages` and `sidebar`. View modes are `VIEW_MODES.SINGLE` and `VIEW_MODES.MULTIPLE`.
- Image display and sharing: `foundry.applications.apps.ImagePopout` (options `src`, `uuid`, `caption`, `window.title`), method `shareImage()`. Collection helpers `game.journal.constructor.show(doc, {force, users})` and `showImage(src, config)`.
- Sheet registration: `foundry.applications.apps.DocumentSheetConfig.registerSheet(documentClass, scope, sheetClass, options)` with options such as `types` and `makeDefault`.
- Version 14 removes TinyMCE in favor of ProseMirror (14.349 notes).

Unverified:

- No hook with "Journal" in its name appears in the official hook index. Journal sheets would be reached through the generic ApplicationV2 render hooks.
- Built-in page type names and per-type data (for example whether an image page stores its caption under `image.caption`) were not confirmed.
- How a module registers a custom JournalEntryPage subtype (`documentTypes` in the manifest, `CONFIG.JournalEntryPage.dataModels`) is not documented on the pages read.
- Whether `categories` on JournalEntry is new in V14.
- Fields of `ShareImageConfig`, `ImagePopoutConfiguration`, `SheetRegistrationOptions`.

## Settings and localization (verified)

- `game.settings.register(namespace, key, { name, hint, scope, config, type, default, onChange, requiresReload, choices })`. Scopes are `world`, `client`, `user`. `type` accepts a constructor such as `Boolean` or a data field instance.
- `game.i18n` is a `foundry.helpers.Localization`. Methods include `localize(key, data)` and `has(key)`. Placeholders use `{name}` syntax. Handlebars helper: `{{localize "KEY" name="value"}}`.

## Implementation notes (checked against the V14 type definitions, not a running Foundry)

Source: `@league-of-foundry-developers/foundry-vtt-types` 14.370 (beta). Type definitions show the shape of the API, not how it behaves at runtime.

- Audio: `game.audio.create({src, context, singleton, preload, autoplay})` returns a `foundry.audio.Sound`. `Sound#play({volume, loop, fade, offset, onended})` resolves once playback started (before the fade-in finishes). `Sound#stop({fade})` resolves after the fade-out. `game.audio.interface` is the context used for interface sounds, which the module uses for the Sound Bite. `game.audio.unlock` and `game.audio.locked` describe the browser autoplay lock.
- Time: `game.time.serverTime` is a server-synchronized clock in milliseconds. It restarts with every world launch, which is why the module stores `wallStart` next to `startedAt` and treats records whose two clocks disagree as stale.
- Users: presentation records live in `flags.foundryvtt-image-showcase.presentation` of the presenting `User`. Every client reacts to the `updateUser` hook. Whether a non-GM user may update flags on their own User is believed to be allowed but is unverified.
- Journal pages: custom subtype `foundryvtt-image-showcase.catalogue` is declared under `documentTypes` in the manifest and given a `TypeDataModel` through `CONFIG.JournalEntryPage.dataModels`. Its sheet extends `JournalEntryPageHandlebarsSheet` with `EDIT_PARTS` and `VIEW_PARTS`.
- Sheets are registered in the `i18nInit` hook so their labels can be localized.
- The IFrame API of YouTube (`https://www.youtube.com/iframe_api`) is loaded as a normal script tag. Player events used: `onReady`, `onStateChange` (ended is 0), `onError`, `onAutoplayBlocked`.

## Releases (partly verified)

- Each release needs its own manifest whose `download` points at that release's zip. Updates are detected by comparing the `version` in the manifest (verified).
- The URL `https://github.com/<owner>/<repo>/releases/latest/download/module.json` as the stable manifest is a widely used GitHub convention, not documented by Foundry (unverified).
- Listing on the Foundry package site starts at `https://foundryvtt.com/packages/submit` (verified). Which fields the version form expects (`minimumCoreVersion` and `compatibleCoreVersion` in older docs) was not confirmed.

## Tooling

- The community types package (`League-of-Foundry-Developers/foundry-vtt-types`) was last seen announcing V13 support as in progress. V14 support is unverified.
- `@foundryvtt/foundryvtt-cli` packs and unpacks compendium packs (LevelDB) to and from JSON or YAML. Only relevant if the module ships a compendium.
