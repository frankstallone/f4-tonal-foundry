import { Manifest } from 'release-please'

// Release Please sends every commit to "." and only files below macos/
// to the native component. Add a path in memory before its per-tag split.
function productFiles(files) {
  const paths = files.filter((path) => !path.endsWith('.md'))
  if (paths.some((path) => path.startsWith('blood/'))) {
    paths.push('macos/shared-blood')
  }
  // Empty file lists would apply to every package.
  return paths.length ? paths : ['docs/ignored']
}

export async function productManifest(github, testedSha) {
  const client = Object.create(github)
  client.mergeCommitIterator = async function* (...args) {
    for await (const commit of github.mergeCommitIterator(...args)) {
      yield { ...commit, files: productFiles(commit.files) }
    }
  }

  // Only the web stream has a build gate. Never publish a native placeholder.
  client.createRelease = (release, options) => {
    if (release.path !== '.' || release.tag.component !== 'web') {
      throw new Error('Native build and packaging gate is not installed')
    }
    if (!testedSha || release.sha !== testedSha) {
      throw new Error(
        'Release requires successful Color engine CI on its merge SHA',
      )
    }
    const prerelease = Boolean(release.tag.version.preRelease)
    return github.createRelease(release, {
      ...options,
      prerelease,
      makeLatest: prerelease ? false : options.makeLatest,
    })
  }
  return Manifest.fromManifest(client, 'main')
}
