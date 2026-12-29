// Exercise the live, web-only configuration offline with the actual tracked
// scaffold paths. Supply no GitHub write methods, credentials or release tags.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { productManifest } from '../.github/release/manifest.mjs'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const config = read('release-please-config.json')
const versions = read('.release-please-manifest.json')
const files = execFileSync(
  'git',
  ['ls-files', '-z', '--', 'macos/', '.github/workflows/native-macos.yml'],
  { encoding: 'utf8' },
)
  .split('\0')
  .filter(Boolean)

async function proposals(paths) {
  const github = {
    repository: { owner: 'example', repo: 'foundry', defaultBranch: 'main' },
    getFileJson: (path) =>
      path === 'release-please-config.json' ? config : versions,
    getFileContentsOnBranch: (path) => ({
      parsedContent: readFileSync(path, 'utf8'),
    }),
    releaseIterator: () => [],
    tagIterator: () => [],
    pullRequestIterator: () => [],
    mergeCommitIterator: () => [
      {
        sha: '123456789',
        message: 'feat(macos): Edit Prism palettes in a native Blood app',
        files: paths,
      },
      {
        sha: config['bootstrap-sha'],
        message: 'fix: before bootstrap',
        files: ['blood/old.blood'],
      },
    ],
  }
  const manifest = await productManifest(github, '123456789')
  return manifest.buildPullRequests()
}

test('the actual macOS feature and workflow do not release web', async () => {
  assert.ok(files.includes('macos/main.blood'))
  assert.ok(files.includes('.github/workflows/native-macos.yml'))
  assert.deepEqual(await proposals(files), [])
  // Same type and scope. A real shared engine change must still reach web.
  const shared = await proposals([...files, 'blood/palette.blood'])
  assert.equal(shared.length, 1)
  assert.ok(shared[0].updates.some((u) => u.path === 'CHANGELOG.md'))
})
