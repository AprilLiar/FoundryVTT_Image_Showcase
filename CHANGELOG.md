# Changelog

All notable changes to this module are documented here.

## [0.1.1]

### Fixed
- The catalogue page was empty in the Journal view (no toolbar, no tiles) after saving. In view mode Foundry drops the top element of a root template part, which removed the element the grid was drawn into. The template now wraps it, and the sheet falls back to its own element if it is ever missing.

## [0.1.0]

First release. Built for Foundry VTT 14 (verified on 14.371), tested only outside of Foundry (see the README).

### Added
- Journal page type "Image Showcase Catalogue": a square grid with a fixed tile size, **+ New**, an edit mode (shaking tiles, delete buttons, double-click settings, drag to reorder) and a name stripe on every tile.
- Alternative Journal sheet named "FoundryVTT Image Showcase".
- Per-item settings: name, show type, fill type, fade, show duration, infinite, background color and opacity, and a Sound Bite from the playlists with volume and loop.
- Full-screen presentation overlay for all users with fade in and out, timed or infinite holds, replacement with a crossfade, local dismissal with a glowing "Picture" button, GM force close, and recovery after reconnect, reload and late join.
- Support for GIFs, video files (webm, mp4, m4v, ogv) and YouTube links.
- World and client module settings, and a small macro API.
- Release workflow that publishes a release automatically when `main` has a version without one.
