# Product releases

Squash into `main` with the PR title as the first line of the commit. CI checks
the title. Check the final squash message too, including its footers. Use the
subject to describe what changed for someone using the product.

| Squash message                                                                  | Change from 0.1.0 |
| ------------------------------------------------------------------------------- | ----------------- |
| `fix(web): keep the selected swatch after editing` or `perf: speed up previews` | Patch → 0.1.1     |
| `feat(engine): accept another CSS color space`                                  | Minor → 0.2.0     |
| `feat!: remove a palette field` or a `BREAKING CHANGE: …` footer                | Major → 1.0.0     |
| Ordinary `docs`, `ci`, `test`, `chore`, `build`, `style`, `refactor`            | No release        |

## What ships

[Release Please](https://github.com/googleapis/release-please) runs in manifest
mode after **Color engine** passes on a push to main. Only web is active.
Its baseline is the existing root package version. The bootstrap SHA excludes
earlier history. Vercel still deploys independently. The npm CLI in
`packages/tonal-foundry` keeps its own version and publication process.

Paths decide which products are affected. Scope is descriptive. The root
covers the web app, including its TypeScript and WASM integration. The config
excludes native, CLI and support directories. Markdown alone never ships.
Once native is enabled, `macos/` changes affect native and `blood/` changes
affect both. The small [adapter](../.github/release/manifest.mjs) adds a native
path in memory before Release Please separates commits by product and last
tag. This keeps one engine and avoids dummy commits. Split unrelated changes
into separate PRs when they need different bumps.

1. A releasable change opens or updates a release PR. Review its notes,
   compatibility and version against the commits since the previous product
   tag. An optional AI pass may flag missing notes or suggest wording. Only a
   maintainer accepts edits. No model runs in CI or decides results or versions.
2. Keep the generated title, branch and pending label. Check the manifest,
   root package and lockfile agree. Review [web notes](../CHANGELOG.md), run
   checks, then squash the release PR. Only that merge is a release decision.
3. Successful main CI on that exact commit allows a GitHub release such as
   `web-v1.2.3`. If CI fails, nothing ships. Retry transient failures on that
   commit. If code needs fixing, retire the failed PR's pending label, fix
   the problem, and review a replacement release PR before publishing.
   Never substitute another build's SHA or move an existing tag.

For a deliberate web preview, put a standalone `Release-As: 0.2.0-rc.1`
footer on a releasable web-only squash commit. Review the exact version. A
suffix marks a GitHub prerelease and excludes it from Latest. Use another
explicit footer on the next releasable change for the next candidate or
promotion to `0.2.0`. Avoid overrides on shared commits.

## Verify without publishing

From the root, use Node 24 and the isolated release lockfile.

```sh
npm ci --prefix .github/release --ignore-scripts
node --test .github/release/manifest.test.mjs
# Optional read-only preview of remote main with authenticated GitHub CLI
GITHUB_REPOSITORY=frankstallone/f4-tonal-foundry GITHUB_TOKEN="$(gh auth token)" node .github/release/run.mjs
```

The tests use the real manifest parser, release PR generator and tag builder
with offline GitHub fixtures. The preview reads the remote config. Only the
workflow uses `--apply`. For automatic CI on generated release PRs, configure
`RELEASE_PLEASE_TOKEN` with repository contents, pull request and issue write
access. With the default Actions token, enable PR creation in Actions settings
and check that required runs are triggered or approved before merging.

## Native app activation checklist

Keep native out of the live manifest until a working app and its release gate
land together. The fixture exercises the future configuration.

- Place the native app in `macos/`. Add the `macos` package with component
  `macos`, release type `simple`, and a reviewed starting version. Initialize
  `macos/version.txt` and its manifest entry together. Use `0.0.0` and
  `initial-version` for a first release such as `0.1.0`. Set the bootstrap
  boundary to just before the native work once web has a real tag. Check
  both histories in a dry run, including shared changes between releases.
- Require the tag, manifest, `macos/CHANGELOG.md`, version file and app
  metadata to agree. Derive the numeric marketing version from SemVer and use
  a monotonically increasing build number. Retain the full prerelease suffix
  in distribution metadata and filenames.
- Keep generic publication blocked for native. On a macOS runner, test the
  shared Blood engine and native app, build from the exact release merge SHA,
  package, Developer ID sign, notarize, staple, verify Gatekeeper acceptance
  and smoke-test the installed app. Generate checksums. Isolate credentials
  to approved release jobs.
- Require a no-write rehearsal on the app PR. Check a successful package and
  a failed build or test, missing artifact and failed notarization. None may
  create tags or public assets. Only a successful verified build may feed a
  protected publication job for that SHA. Attach verified assets to a draft,
  check downloads and checksums, then publish the `macos-v…` GitHub release.
  Mark previews as prereleases and keep them out of Latest.
