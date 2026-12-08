// Tokenizes the sample files with the real TextMate engine (vscode-textmate + Oniguruma)
// and checks that each kind of token gets the scope it should.
// Needs `npm install` (dev dependencies); skips with a note when they are missing.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(import.meta.url)
const manifest = JSON.parse(readFileSync(join(root, 'orca-plugin.json'), 'utf8'))

let tm = null
let onig = null
try {
  tm = require('vscode-textmate')
  onig = require('vscode-oniguruma')
} catch {
  // reported by the skip below
}
const skip = tm ? false : 'run `npm install` first (vscode-textmate, vscode-oniguruma)'

let registryPromise
function registry() {
  registryPromise ??= (async () => {
    const wasm = readFileSync(require.resolve('vscode-oniguruma/release/onig.wasm'))
    await onig.loadWASM(wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength))
    const byScope = new Map(manifest.contributes.syntaxes.map((s) => [s.scopeName, s.path]))
    return new tm.Registry({
      onigLib: Promise.resolve({
        createOnigScanner: (p) => new onig.OnigScanner(p),
        createOnigString: (s) => new onig.OnigString(s),
      }),
      loadGrammar: async (scope) => {
        const path = byScope.get(scope)
        return path ? tm.parseRawGrammar(readFileSync(join(root, path), 'utf8'), path) : null
      },
    })
  })()
  return registryPromise
}

/** Returns [{ text, scopes }] for every token of `source`. */
async function tokenize(scopeName, source) {
  const grammar = await (await registry()).loadGrammar(scopeName)
  assert.ok(grammar, `grammar ${scopeName} loads`)
  const out = []
  let state = tm.INITIAL
  for (const line of source.split(/\r?\n/)) {
    const r = grammar.tokenizeLine(line, state)
    for (const t of r.tokens) out.push({ text: line.slice(t.startIndex, t.endIndex), scopes: t.scopes })
    state = r.ruleStack
  }
  return out
}

const sample = (f) => readFileSync(join(root, 'samples', f), 'utf8')

/** Asserts that some token with exactly `text` carries a scope starting with `prefix`. */
function expectScope(tokens, text, prefix) {
  const hits = tokens.filter((t) => t.text === text)
  assert.ok(hits.length > 0, `token ${JSON.stringify(text)} exists`)
  assert.ok(
    hits.some((t) => t.scopes.some((s) => s.startsWith(prefix))),
    `${JSON.stringify(text)} has ${prefix}; got ${hits.map((t) => t.scopes.join(' ')).join(' | ')}`,
  )
}

function expectNotScope(tokens, text, prefix) {
  for (const t of tokens.filter((x) => x.text.includes(text))) {
    assert.ok(!t.scopes.some((s) => s.startsWith(prefix)), `${JSON.stringify(t.text)} must not be ${prefix}`)
  }
}

test('every grammar in the manifest parses and its scopeName matches', { skip }, async () => {
  for (const s of manifest.contributes.syntaxes) {
    const raw = JSON.parse(readFileSync(join(root, s.path), 'utf8'))
    assert.equal(raw.scopeName, s.scopeName, s.path)
    const tokens = await tokenize(s.scopeName, 'x')
    assert.ok(tokens.length > 0)
  }
})

test('Turtle', { skip }, async () => {
  const t = await tokenize('source.turtle', sample('sample.ttl'))
  expectScope(t, '# Turtle sample: prefixes, IRIs, literals, language tags, datatypes, blank nodes', 'comment.line')
  expectScope(t, '@prefix', 'keyword.other.directive')
  expectScope(t, 'PREFIX', 'keyword.other.directive')
  expectScope(t, '@base', 'keyword.other.directive')
  expectScope(t, '<http://example.org/ns#>', 'entity.name.type.iriref')
  expectScope(t, 'ex:', 'storage.type.namespace')
  expectScope(t, 'Person', 'support.variable.PN_LOCAL')
  expectScope(t, 'has-part', 'support.variable.PN_LOCAL')
  expectScope(t, 'part.one', 'support.variable.PN_LOCAL')
  expectScope(t, 'a', 'keyword.control.a')
  expectScope(t, 'Person', 'string.quoted.double') // "Person"@en
  expectScope(t, 'en', 'constant.language.language-tag')
  expectScope(t, 'fr-CA', 'constant.language.language-tag')
  expectScope(t, '^^', 'keyword.operator.datatype')
  expectScope(t, 'integer', 'support.variable.PN_LOCAL') // xsd:integer after ^^
  expectScope(t, '1.68', 'constant.numeric')
  expectScope(t, 'true', 'constant.language.boolean')
  expectScope(t, '_:bob', 'variable.other.blank-node')
  expectScope(t, 'Carol', 'string.quoted.single')
  expectScope(t, '\\"', 'constant.character.escape')
  expectScope(t, '# trailing comment', 'comment.line')
  // A # inside a multi-line string is not a comment.
  expectNotScope(t, 'Spans two lines # not a comment', 'comment')
  expectScope(t, 'Spans two lines # not a comment', 'string.quoted.triple')
})

test('SPARQL', { skip }, async () => {
  const t = await tokenize('source.sparql', sample('sample.rq'))
  expectScope(t, 'PREFIX', 'keyword.other.directive')
  for (const k of ['SELECT', 'DISTINCT', 'WHERE', 'OPTIONAL', 'FILTER', 'GROUP', 'BY', 'HAVING', 'ORDER', 'LIMIT', 'AS', 'NOT', 'EXISTS', 'FROM', 'NAMED', 'BIND']) {
    expectScope(t, k, 'keyword.control.sparql')
  }
  for (const v of ['?person', '?name', '?friend', '$len']) expectScope(t, v, 'variable.parameter.sparql')
  for (const f of ['COUNT', 'LANG', 'STRLEN', 'DESC']) expectScope(t, f, 'support.function.sparql')
  expectScope(t, 'a', 'keyword.control.a')
  expectScope(t, 'ex:', 'storage.type.namespace')
  expectScope(t, '<http://example.org/graph>', 'entity.name.type.iriref')
  expectScope(t, '^^', 'keyword.operator.datatype')
  expectScope(t, '&&', 'keyword.operator')
  expectScope(t, '>=', 'keyword.operator')
  expectScope(t, '10', 'constant.numeric')
  expectScope(t, 'true', 'constant.language.boolean')
})

test('RDF/XML .owl', { skip }, async () => {
  const t = await tokenize('text.xml.owl', sample('sample.owl'))
  expectScope(t, 'xml', 'entity.name.tag') // <?xml
  expectScope(t, 'DOCTYPE', 'keyword.other.doctype')
  expectScope(t, 'ENTITY', 'keyword.other.entity')
  expectScope(t, ' OWL ontology in RDF/XML ', 'comment.block')
  expectScope(t, 'owl', 'entity.name.tag.namespace')
  expectScope(t, 'Class', 'entity.name.tag.localname')
  expectScope(t, 'rdf:about', 'entity.other.attribute-name.rdf')
  expectScope(t, 'http://example.org/ns#Person', 'entity.name.type.iriref')
  expectScope(t, '&xsd;', 'constant.character.entity')
  expectScope(t, 'en', 'string.quoted.double') // xml:lang="en"
  expectScope(t, 'Age in <years>', 'string.unquoted.cdata')
})

test('OWL Functional Syntax saved as .owl', { skip }, async () => {
  const t = await tokenize('text.xml.owl', sample('sample-functional.owl'))
  expectScope(t, "# OWL Functional Syntax saved as .owl (first line is not '<')", 'comment.line')
  for (const k of ['Prefix', 'Ontology', 'Declaration', 'Class', 'SubClassOf', 'AnnotationAssertion', 'DataPropertyAssertion']) {
    expectScope(t, k, 'keyword.other.ofn')
  }
  expectScope(t, '<http://example.org/ns>', 'entity.name.type.iriref')
  expectScope(t, 'Student', 'support.variable.PN_LOCAL')
  expectScope(t, '^^', 'keyword.operator.datatype')
  expectScope(t, 'en', 'constant.language.language-tag')
  // Nothing in it is read as an XML tag.
  assert.ok(!t.some((x) => x.scopes.some((s) => s.startsWith('meta.tag'))), 'no XML tags')
})

test('.ofn and .omn', { skip }, async () => {
  const f = await tokenize('source.owl-functional', sample('sample-functional.owl'))
  expectScope(f, 'SubClassOf', 'keyword.other.ofn')
  const m = await tokenize('source.owl-manchester', sample('sample.omn'))
  expectScope(m, 'Class:', 'keyword.other.frame')
  expectScope(m, 'SubClassOf:', 'keyword.other.frame')
  expectScope(m, 'some', 'keyword.operator.word')
  expectScope(m, 'and', 'keyword.operator.word')
  expectScope(m, 'Student', 'string.quoted.double')
  expectScope(m, 'Prefix:', 'keyword.other.frame')
})

test('TriG and Notation3', { skip }, async () => {
  const g = await tokenize('source.trig', 'GRAPH ex:g { ex:s ex:p "o"@en . }')
  expectScope(g, 'GRAPH', 'keyword.other.graph')
  expectScope(g, 'en', 'constant.language.language-tag')
  const n = await tokenize('source.n3', sample('sample.n3'))
  expectScope(n, '@forAll', 'keyword.other.n3')
  expectScope(n, '?x', 'variable.parameter.n3')
  expectScope(n, '=>', 'keyword.operator.n3')
  expectScope(n, '=', 'keyword.operator.n3')
})

test('.owl: Functional after blank lines, Manchester, and XML stays XML', { skip }, async () => {
  const f = await tokenize('text.xml.owl', '\n\nPrefix(:=<http://e/#>)\nSubClassOf(:A :B)')
  expectScope(f, 'Prefix', 'keyword.other.ofn')
  expectScope(f, 'SubClassOf', 'keyword.other.ofn')
  assert.ok(!f.some((x) => x.scopes.some((s) => s.startsWith('meta.tag'))), 'no XML tags')
  const m = await tokenize('text.xml.owl', sample('sample.omn'))
  expectScope(m, 'Class:', 'keyword.other.frame')
  expectScope(m, 'some', 'keyword.operator.word')
  // Text that looks like OFN inside an XML comment does not switch the file.
  const x = await tokenize('text.xml.owl', '<rdf:RDF>\n<!--\nPrefix(:=<http://e/#>)\n-->\n<owl:Class rdf:about="#A"/>')
  expectScope(x, 'Class', 'entity.name.tag.localname')
})

test('numbers: forms still match, names do not', { skip }, async () => {
  for (const n of ['12', '1.5', '1.', '.5', '1e10', '-1.2E-3', '+7']) {
    expectScope(await tokenize('source.turtle', `ex:s ex:p ${n} .`), n, 'constant.numeric')
  }
  for (const w of ['1x', 'ex1']) expectNotScope(await tokenize('source.turtle', `ex:s ex:p ${w} .`), w, 'constant.numeric')
})

// The numeric rule once backtracked quadratically: a run of n digits followed by a letter,
// ":" or "-" took O(n²) per search (about 87 ms for 3,000 digits, 26 s for a 900 KB file).
test('long digit runs tokenize in linear time (no ReDoS)', { skip }, async () => {
  const line = ('1'.repeat(3000) + 'x ').repeat(20) + '1'.repeat(3000) + ': ' + '1'.repeat(3000) + '-'
  const scopes = ['source.turtle', 'source.trig', 'source.n3', 'source.sparql', 'source.owl-functional', 'source.owl-manchester', 'text.xml.owl']
  for (const scope of scopes) {
    const source = scope === 'text.xml.owl' ? 'Prefix(:=<http://e/#>)\n' + line : line
    await tokenize(scope, 'warm up')
    const start = performance.now()
    await tokenize(scope, Array(10).fill(source).join('\n'))
    const ms = performance.now() - start
    assert.ok(ms < 1000, `${scope}: ${Math.round(ms)} ms for 10 lines of long digit runs (limit 1000 ms)`)
  }
})
