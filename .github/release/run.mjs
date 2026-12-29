import { GitHub } from 'release-please'
import { productManifest } from './manifest.mjs'

const [owner, repo] = process.env.GITHUB_REPOSITORY.split('/')
const github = await GitHub.create({
  owner,
  repo,
  token: process.env.GITHUB_TOKEN,
})
const manifest = await productManifest(github, process.env.TESTED_SHA)

if (process.argv[2] === '--apply') {
  if (!process.env.TESTED_SHA) throw new Error('Missing tested commit')
  await manifest.createReleases()
  await manifest.createPullRequests()
} else {
  for (const release of await manifest.buildReleases()) {
    console.log('Would tag', release.tag.toString(), release.sha)
  }
  for (const pr of await manifest.buildPullRequests()) {
    console.log('Would propose', pr.title.toString(), pr.body.toString())
  }
}
