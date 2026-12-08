// Checks the published identity of the plugin: kimrotti.rdf-syntax from KIMROTTI/orca-rdf-syntax.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const manifest = JSON.parse(readFileSync(join(root, 'orca-plugin.json'), 'utf8'))
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))

test('plugin key is kimrotti.rdf-syntax', () => {
  assert.equal(`${manifest.publisher}.${manifest.id}`, 'kimrotti.rdf-syntax')
  assert.equal(manifest.repository, 'https://github.com/KIMROTTI/orca-rdf-syntax')
})

test('manifest and package.json versions agree', () => {
  assert.equal(manifest.version, pkg.version)
})
