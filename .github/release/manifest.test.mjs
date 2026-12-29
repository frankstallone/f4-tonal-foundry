import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { setLogger } from 'release-please'
import { productManifest } from './manifest.mjs'

const noop = () => {}
setLogger({
  trace: noop,
  debug: noop,
  info: noop,
  warn: noop,
  error: console.error,
})
const read = (path) => JSON.parse(readFileSync(path, 'utf8'))

test('squash title uses a conventional type', () => {
  if (process.env.PR_TITLE) {
    assert.match(
      process.env.PR_TITLE,
      /^(feat|fix|perf|docs|ci|test|chore|build|refactor|style)(\([^)]+\))?!?: \S/,
    )
  }
})

test('web versions agree', () => {
  const version = read('.release-please-manifest.json')['.']
  assert.equal(read('package.json').version, version)
  const lock = read('package-lock.json')
  assert.equal(lock.version, version)
  assert.equal(lock.packages[''].version, version)
})

// Stub only GitHub I/O. Feed real Release Please PRs back as squash merges.
async function plan(
  message,
  files,
  { native = true, testedSha = 'merge' } = {},
) {
  const config = read('release-please-config.json')
  const versions = { '.': '0.1.0' }
  if (native) {
    config.packages.macos = { component: 'macos', 'release-type': 'simple' }
    versions.macos = '1.2.3'
  }
  const merged = []
  const writes = []
  const github = {
    repository: { owner: 'example', repo: 'foundry', defaultBranch: 'main' },
    getFileJson: (path) =>
      path === 'release-please-config.json' ? config : versions,
    getFileContentsOnBranch: (path) => ({
      parsedContent: readFileSync(path, 'utf8'),
    }),
    releaseIterator: () => [],
    tagIterator: () => [],
    mergeCommitIterator: () => [
      { sha: '123456789', message, files },
      {
        sha: config['bootstrap-sha'],
        message: 'fix: before bootstrap',
        files: ['blood/old.blood'],
      },
    ],
    pullRequestIterator: () => merged,
    createRelease: (release, options) =>
      writes.push([release.tag.toString(), options]),
    addIssueLabels: noop,
    removeIssueLabels: noop,
    commentOnIssue: noop,
  }
  const manifest = await productManifest(github, testedSha)
  const prs = await manifest.buildPullRequests()
  for (const pr of prs) {
    merged.push({
      number: merged.length + 1,
      sha: 'merge',
      labels: pr.labels,
      headBranchName: pr.headRefName,
      title: pr.title.toString(),
      body: pr.body.toString(),
    })
  }
  const tags = (await manifest.buildReleases()).map((r) => r.tag.toString())
  assert.equal(tags.length, prs.length)
  return { manifest, prs, tags, writes }
}

test('only web is live, including for a Blood fix', async () => {
  const { tags, prs, manifest, writes } = await plan(
    'fix: correct rounding',
    ['blood/math.blood'],
    { native: false },
  )
  assert.deepEqual(tags, ['web-v0.1.1'])
  assert.match(prs[0].body.toString(), /correct rounding/)
  await manifest.createReleases()
  assert.equal(writes[0][1].prerelease, false)
})

test('shared changes reach both independent product histories', async () => {
  const { tags, prs } = await plan('feat(engine): improve mixing', [
    'blood/math.blood',
  ])
  assert.deepEqual(tags, ['web-v0.2.0', 'macos-v1.3.0'])
  assert.notEqual(prs[0].headRefName, prs[1].headRefName)
  assert.ok(prs[0].updates.some((u) => u.path === 'CHANGELOG.md'))
  assert.ok(prs[1].updates.some((u) => u.path === 'macos/CHANGELOG.md'))
})

for (const [message, files, expected] of [
  ['fix(web): improve contrast', ['app/page.tsx'], ['web-v0.1.1']],
  [
    'perf(macos): render faster',
    ['macos/Main.blood', 'README.md'],
    ['macos-v1.2.4'],
  ],
  [
    'feat!: remove old format',
    ['blood/input.blood'],
    ['web-v1.0.0', 'macos-v2.0.0'],
  ],
  [
    'fix: change input\n\nBREAKING CHANGE: remove CSS',
    ['app/page.tsx'],
    ['web-v1.0.0'],
  ],
  ['docs: document API', ['app/page.tsx'], []],
  ['fix: typo', ['README.md', 'docs/usage.txt'], []],
  ['ci: configure releases', ['.github/workflows/releases.yml'], []],
  ['feat: empty', [], []],
]) {
  test(message.split('\n')[0], async () => {
    assert.deepEqual((await plan(message, files)).tags, expected)
  })
}

test('explicit preview is a prerelease and never Latest', async () => {
  const { manifest, writes } = await plan(
    'feat: preview\n\nRelease-As: 0.2.0-rc.1',
    ['app/page.tsx'],
  )
  await manifest.createReleases()
  assert.equal(writes[0][0], 'web-v0.2.0-rc.1')
  assert.equal(writes[0][1].prerelease, true)
  assert.equal(writes[0][1].makeLatest, false)
})

test('failed or unrelated CI cannot publish the candidate', async () => {
  const { manifest, writes } = await plan('fix: color', ['app/page.tsx'], {
    testedSha: 'other',
  })
  await assert.rejects(manifest.createReleases(), /successful Color engine/)
  assert.deepEqual(writes, [])
})

test('no native tag or release before a packaging gate exists', async () => {
  const { manifest, writes } = await plan('fix: color', ['macos/Main.blood'])
  await assert.rejects(manifest.createReleases(), /Native build/)
  assert.deepEqual(writes, [])
})
