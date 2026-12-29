# Kumarism repository instructions for AI coding agents

## Repository purpose
This repository contains the Kumarism public site and browser-based editorial UI. Article content is stored in the separate repository `kumarismweb/kumarism-claud`.

## Branch and environment invariants
- `main` is production; `develop` is the test environment.
- `/kumarism/editor/` edits `kumarism-claud` branch `main`, folder `src/content/posts`.
- `/kumarism/develop/editor/` edits branch `develop`, folder `src/content/test-posts`.
- Never copy production articles into the develop environment or change production content while fixing develop.
- Unless explicitly requested otherwise, implement editor changes on `develop` first. Never silently change `main`.

## Editor feature contract
Preserve neighboring workflows when changing a feature:
- Article settings: category/area, multi-select genres, featured-image upload and media library, excerpt, URL slug, and delete for existing articles.
- Publication settings: draft, scheduled publication, publish now, and unpublish for already published articles. Never infer publication from an empty/missing date.
- Block editing: text/paragraph movement, headings, lists, tables, images, maps, HTML embeds, callouts, info boxes, links, and block move/delete/settings.
- Saving: save to the correct content branch, preserve frontmatter, update the editor list after save, and prevent stale overwrites with editor locks and SHA conflict checks.
- Sidebar tabs remain selectable. Article settings must not hide publication settings or block settings.
- Sidebars must work on desktop/mobile with independent scrolling and no clipped controls.

## Required change procedure
1. Inspect the current branch and relevant implementation before editing.
2. Identify the root cause; do not hide symptoms with unrelated CSS.
3. Make the smallest coherent change while preserving existing behavior.
4. Add regression tests for the bug and adjacent workflows.
5. Run tests/build workflows and inspect job results. A queued workflow is not a success.
6. Report commit SHA, test results, deployment status, and unverified browser behavior separately. Never claim live UI verification from unit tests alone.

## High-risk files
- `src/main.js`: editor state, branch routing, frontmatter, publication status, locks, save and sidebar rendering.
- `src/style.css`: editor grid and sidebar sizing/scrolling. A min-height alone does not constrain a flex child for independent scrolling; verify bounded height.
- `tests/editor-contract.test.mjs`: editor regression contracts.
- `.github/workflows/pages.yml`: production/develop build and deployment routing.

## Prohibited shortcuts
- Do not remove a feature to make another control visible.
- Do not silently change article publication state or production content.
- Do not treat queued workflows as successful builds or deployments.
- Do not report assumed browser results as observed.
