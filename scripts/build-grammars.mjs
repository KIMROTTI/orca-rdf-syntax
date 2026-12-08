#!/usr/bin/env node
// Generates syntaxes/*.tmLanguage.json.
//
// The Turtle and SPARQL rules are derived from Stardog Union's stardog-rdf-grammars
// (Apache-2.0, third_party/stardog-rdf-grammars), modified as listed in NOTICE.
// The N3, RDF/XML, OWL Functional and OWL Manchester rules are original to this plugin.
//
// Every grammar is self-contained: Orca loads each syntax on its own, so nothing here
// includes another grammar's scope (the upstream SPARQL and TriG grammars include
// source.turtle; this script copies the Turtle repository into them instead).
//
// Run: node scripts/build-grammars.mjs

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'syntaxes')

// ---------------------------------------------------------------------------
// Turtle family (derived from Stardog's turtle.tmLanguage.json)
// ---------------------------------------------------------------------------

/** Repository shared by Turtle, TriG, N-Triples/N-Quads, N3 and SPARQL. `s` is the scope suffix. */
function turtleRepository(s) {
  const stringRule = (delim, kind) => ({
    name: `string.quoted.${kind}.${s}`,
    begin: delim,
    beginCaptures: { 0: { name: `punctuation.definition.string.begin.${s}` } },
    end: delim,
    endCaptures: { 0: { name: `punctuation.definition.string.end.${s}` } },
    patterns: [{ include: '#string-character-escape' }],
  })
  return {
    comment: {
      name: `comment.line.number-sign.${s}`,
      match: '#.*$',
    },
    // @prefix / @base and the SPARQL-style PREFIX / BASE (case-insensitive).
    prefix: {
      name: `keyword.other.directive.${s}`,
      match: '(?:(?<![\\w:])@(?:prefix|base)\\b|(?<![\\w:@?$])(?i:prefix|base)(?=\\s))',
    },
    iriref: {
      name: `entity.name.type.iriref.${s}`,
      match: '<[^\\x00-\\x20<>"{}|^`\\\\]*>',
    },
    // ex:Thing, :local, _:b0, my-ont:has.part, ex:with%20escape
    'prefixed-name': {
      name: `meta.prefixed-name.${s}`,
      match:
        '(?<![\\w.:?$-])((?:[\\p{L}_][\\w.-]*?)?:)((?:[\\w-]|%\\h\\h|\\\\[-_~.!$&\'()*+,;=/?#@%]|:|\\.(?=[\\w:%-]))*)',
      captures: {
        1: { name: `storage.type.namespace.PNAME_NS.${s}` },
        2: { name: `support.variable.PN_LOCAL.${s}` },
      },
    },
    'special-predicate': {
      name: `keyword.control.a.${s}`,
      match: '(?<![\\w:?$.-])a(?![\\w:.-])',
    },
    literals: {
      patterns: [{ include: '#string' }, { include: '#numeric' }, { include: '#boolean' }],
    },
    string: {
      patterns: [
        { include: '#triple-squote-string-literal' },
        { include: '#triple-dquote-string-literal' },
        { include: '#single-squote-string-literal' },
        { include: '#single-dquote-string-literal' },
      ],
    },
    'triple-squote-string-literal': stringRule("'''", 'triple'),
    'triple-dquote-string-literal': stringRule('"""', 'triple'),
    'single-squote-string-literal': stringRule("'", 'single'),
    'single-dquote-string-literal': stringRule('"', 'double'),
    'string-character-escape': {
      name: `constant.character.escape.${s}`,
      match: '\\\\(?:u\\h{4}|U\\h{8}|[tbnrf"\'\\\\])',
    },
    // Possessive quantifiers: no backtracking, so a long digit run followed by a letter stays linear (ReDoS).
    numeric: {
      name: `constant.numeric.${s}`,
      match: '(?<![\\w:.-])[+-]?(?:\\d++(?:\\.\\d*+)?|\\.\\d++)(?:[eE][+-]?\\d++)?+(?![\\w:-])',
    },
    boolean: {
      name: `constant.language.boolean.${s}`,
      match: '(?<![\\w:?$-])(?:true|false)(?![\\w:-])',
    },
    // "chat"@fr, "colour"@en-GB (the tag follows a closing quote, possibly after other text on the line)
    'language-tag': {
      name: `meta.language-tag.${s}`,
      match: '(@)([a-zA-Z]+(?:-[a-zA-Z0-9]+)*)',
      captures: {
        1: { name: `punctuation.definition.language-tag.${s}` },
        2: { name: `constant.language.language-tag.${s}` },
      },
    },
    // "42"^^xsd:integer : the ^^ is marked; the datatype is the IRI or prefixed name after it.
    datatype: {
      name: `keyword.operator.datatype.${s}`,
      match: '\\^\\^',
    },
    'blank-node': {
      name: `variable.other.blank-node.${s}`,
      match: '(?<![\\w.:-])_:[\\w-]+(?:\\.[\\w-]+)*',
    },
    'graph-keyword': {
      name: `keyword.other.graph.${s}`,
      match: '(?<![\\w:?$-])(?i:graph)(?![\\w:-])',
    },
  }
}

const turtlePatterns = [
  { include: '#comment' },
  { include: '#iriref' },
  { include: '#prefix' },
  { include: '#blank-node' },
  { include: '#prefixed-name' },
  { include: '#literals' },
  { include: '#datatype' },
  { include: '#language-tag' },
  { include: '#special-predicate' },
]

function turtleGrammar() {
  return {
    name: 'Turtle',
    scopeName: 'source.turtle',
    fileTypes: ['ttl', 'turtle', 'nt', 'nq'],
    patterns: turtlePatterns,
    repository: turtleRepository('turtle'),
  }
}

function trigGrammar() {
  return {
    name: 'TriG',
    scopeName: 'source.trig',
    fileTypes: ['trig'],
    patterns: [...turtlePatterns, { include: '#graph-keyword' }],
    repository: turtleRepository('trig'),
  }
}

function n3Grammar() {
  const repo = turtleRepository('n3')
  repo['n3-keywords'] = {
    name: 'keyword.other.n3',
    match: '(?<![\\w:])@(?:forAll|forSome|keywords|is|of|has)\\b|(?<![\\w:?$-])(?:is|of|has)(?![\\w:-])',
  }
  repo['n3-operators'] = {
    name: 'keyword.operator.n3',
    match: '=>|<=|(?<![=<>!])=(?![=>])',
  }
  repo.variable = {
    name: 'variable.parameter.n3',
    match: '(?<![\\w?])\\?[\\w-]+',
  }
  return {
    name: 'Notation3',
    scopeName: 'source.n3',
    fileTypes: ['n3'],
    patterns: [
      { include: '#comment' },
      { include: '#n3-operators' },
      { include: '#iriref' },
      { include: '#prefix' },
      { include: '#n3-keywords' },
      { include: '#variable' },
      ...turtlePatterns.slice(3),
    ],
    repository: repo,
  }
}

// ---------------------------------------------------------------------------
// SPARQL (derived from Stardog's sparql.tmLanguage.json)
// ---------------------------------------------------------------------------

function sparqlGrammar() {
  const repo = turtleRepository('sparql')
  repo['query-keyword-operators'] = {
    name: 'keyword.control.sparql',
    match:
      '(?<![\\w:?$-])(?i:select|distinct|reduced|from|named|construct|ask|describe|where|having|bind|as|filter|optional|union|order|by|group|limit|offset|values|undef|insert|delete|data|with|clear|silent|default|all|create|drop|copy|move|add|to|into|using|service|not|exists|in|minus|load|lateral)(?![\\w:-])',
  }
  repo.functions = {
    name: 'support.function.sparql',
    match:
      '(?<![\\w:?$-])(?i:concat|regex|asc|desc|bound|isiri|isuri|isblank|isliteral|isnumeric|istriple|str|lang|langdir|datatype|sameterm|langmatches|avg|count|group_concat|separator|max|min|sample|sum|iri|uri|bnode|strdt|uuid|struuid|strlang|strlen|substr|ucase|lcase|strstarts|strends|contains|strbefore|strafter|encode_for_uri|replace|abs|round|ceil|floor|rand|now|year|month|day|hours|minutes|seconds|timezone|tz|md5|sha1|sha256|sha384|sha512|coalesce|if|triple|subject|predicate|object)(?=\\s*\\()',
  }
  repo.variables = {
    name: 'variable.parameter.sparql',
    match: '(?<![\\w?$])[?$][\\w]+',
  }
  repo['expression-operators'] = {
    name: 'keyword.operator.sparql',
    match: '(?:\\|\\||&&|!=|<=|>=|=|(?<=\\s)[<>](?=\\s)|!)',
  }
  return {
    name: 'SPARQL',
    scopeName: 'source.sparql',
    fileTypes: ['rq', 'sparql', 'sq', 'ru'],
    patterns: [
      { include: '#comment' },
      { include: '#variables' },
      { include: '#iriref' },
      { include: '#prefix' },
      { include: '#blank-node' },
      { include: '#prefixed-name' },
      { include: '#literals' },
      { include: '#datatype' },
      { include: '#language-tag' },
      { include: '#functions' },
      { include: '#query-keyword-operators' },
      { include: '#graph-keyword' },
      { include: '#special-predicate' },
      { include: '#expression-operators' },
    ],
    repository: repo,
  }
}

// ---------------------------------------------------------------------------
// XML (original): enough XML to read RDF/XML and OWL/XML, with RDF attributes marked.
// ---------------------------------------------------------------------------

function xmlRepository(s) {
  const attrValue = (q) => ({
    name: `string.quoted.${q === '"' ? 'double' : 'single'}.xml.${s}`,
    begin: q,
    beginCaptures: { 0: { name: `punctuation.definition.string.begin.xml.${s}` } },
    end: q,
    endCaptures: { 0: { name: `punctuation.definition.string.end.xml.${s}` } },
    patterns: [{ include: '#entity' }],
  })
  // An IRI-valued RDF attribute (rdf:about, rdf:resource, ...): its value is coloured as an IRI.
  const iriAttr = (q) => ({
    begin: `(?<![\\w:.-])((?:rdf:)?(?:about|resource|datatype|ID|nodeID)|xml:base|xmlns(?::[\\w.-]+)?|IRI|abbreviatedIRI)\\s*(=)\\s*(${q})`,
    beginCaptures: {
      1: { name: `entity.other.attribute-name.rdf.xml.${s}` },
      2: { name: `punctuation.separator.key-value.xml.${s}` },
      3: { name: `punctuation.definition.string.begin.xml.${s}` },
    },
    end: q,
    endCaptures: { 0: { name: `punctuation.definition.string.end.xml.${s}` } },
    contentName: `entity.name.type.iriref.xml.${s}`,
    patterns: [{ include: '#entity' }],
  })
  return {
    comment: {
      name: `comment.block.xml.${s}`,
      begin: '<!--',
      end: '-->',
      captures: { 0: { name: `punctuation.definition.comment.xml.${s}` } },
    },
    cdata: {
      name: `string.unquoted.cdata.xml.${s}`,
      begin: '<!\\[CDATA\\[',
      end: '\\]\\]>',
      captures: { 0: { name: `punctuation.definition.string.xml.${s}` } },
    },
    'processing-instruction': {
      name: `meta.tag.preprocessor.xml.${s}`,
      begin: '(<\\?)([\\w.-]+)',
      beginCaptures: {
        1: { name: `punctuation.definition.tag.xml.${s}` },
        2: { name: `entity.name.tag.xml.${s}` },
      },
      end: '\\?>',
      endCaptures: { 0: { name: `punctuation.definition.tag.xml.${s}` } },
      patterns: [{ include: '#attribute' }],
    },
    doctype: {
      name: `meta.tag.sgml.doctype.xml.${s}`,
      begin: '(<!)(DOCTYPE)\\b',
      beginCaptures: {
        1: { name: `punctuation.definition.tag.xml.${s}` },
        2: { name: `keyword.other.doctype.xml.${s}` },
      },
      end: '>',
      endCaptures: { 0: { name: `punctuation.definition.tag.xml.${s}` } },
      patterns: [
        { include: '#internal-subset' },
        { include: '#attr-string-double' },
        { include: '#attr-string-single' },
      ],
    },
    'internal-subset': {
      begin: '\\[',
      end: '\\]',
      patterns: [
        { include: '#comment' },
        {
          name: `meta.tag.sgml.entity.xml.${s}`,
          begin: '(<!)(ENTITY|ELEMENT|ATTLIST|NOTATION)\\s+(%\\s+)?([\\w:.-]+)',
          beginCaptures: {
            1: { name: `punctuation.definition.tag.xml.${s}` },
            2: { name: `keyword.other.entity.xml.${s}` },
            4: { name: `variable.other.entity.xml.${s}` },
          },
          end: '>',
          endCaptures: { 0: { name: `punctuation.definition.tag.xml.${s}` } },
          patterns: [
            {
              name: `entity.name.type.iriref.xml.${s}`,
              begin: '"',
              end: '"',
              patterns: [{ include: '#entity' }],
            },
            { include: '#attr-string-single' },
          ],
        },
      ],
    },
    tag: {
      name: `meta.tag.xml.${s}`,
      begin: '(</?)(?:([\\w.-]+)(:))?([\\w.-]+)',
      beginCaptures: {
        1: { name: `punctuation.definition.tag.xml.${s}` },
        2: { name: `entity.name.tag.namespace.xml.${s}` },
        3: { name: `punctuation.separator.namespace.xml.${s}` },
        4: { name: `entity.name.tag.localname.xml.${s}` },
      },
      end: '/?>',
      endCaptures: { 0: { name: `punctuation.definition.tag.xml.${s}` } },
      patterns: [{ include: '#attribute' }],
    },
    attribute: {
      patterns: [
        iriAttr('"'),
        iriAttr("'"),
        {
          match: '(?<![\\w:.-])(?:([\\w.-]+)(:))?([\\w.-]+)\\s*(=)',
          captures: {
            1: { name: `entity.other.attribute-name.namespace.xml.${s}` },
            2: { name: `punctuation.separator.namespace.xml.${s}` },
            3: { name: `entity.other.attribute-name.localname.xml.${s}` },
            4: { name: `punctuation.separator.key-value.xml.${s}` },
          },
        },
        { include: '#attr-string-double' },
        { include: '#attr-string-single' },
      ],
    },
    'attr-string-double': attrValue('"'),
    'attr-string-single': attrValue("'"),
    entity: {
      name: `constant.character.entity.xml.${s}`,
      match: '(&)(?:[\\w:.-]+|#\\d+|#x\\h+)(;)',
    },
  }
}

const xmlPatterns = [
  { include: '#comment' },
  { include: '#cdata' },
  { include: '#processing-instruction' },
  { include: '#doctype' },
  { include: '#tag' },
  { include: '#entity' },
]

// ---------------------------------------------------------------------------
// OWL 2 Functional-Style Syntax and Manchester Syntax (original)
// ---------------------------------------------------------------------------

const OFN_KEYWORDS = [
  'Prefix', 'Ontology', 'Import', 'Declaration', 'Annotation',
  'Class', 'Datatype', 'ObjectProperty', 'DataProperty', 'AnnotationProperty', 'NamedIndividual',
  'ObjectIntersectionOf', 'ObjectUnionOf', 'ObjectComplementOf', 'ObjectOneOf',
  'ObjectSomeValuesFrom', 'ObjectAllValuesFrom', 'ObjectHasValue', 'ObjectHasSelf',
  'ObjectMinCardinality', 'ObjectMaxCardinality', 'ObjectExactCardinality',
  'DataSomeValuesFrom', 'DataAllValuesFrom', 'DataHasValue',
  'DataMinCardinality', 'DataMaxCardinality', 'DataExactCardinality',
  'DataIntersectionOf', 'DataUnionOf', 'DataComplementOf', 'DataOneOf', 'DatatypeRestriction',
  'ObjectInverseOf', 'ObjectPropertyChain',
  'SubClassOf', 'EquivalentClasses', 'DisjointClasses', 'DisjointUnion',
  'SubObjectPropertyOf', 'EquivalentObjectProperties', 'DisjointObjectProperties', 'InverseObjectProperties',
  'ObjectPropertyDomain', 'ObjectPropertyRange', 'FunctionalObjectProperty', 'InverseFunctionalObjectProperty',
  'ReflexiveObjectProperty', 'IrreflexiveObjectProperty', 'SymmetricObjectProperty', 'AsymmetricObjectProperty',
  'TransitiveObjectProperty',
  'SubDataPropertyOf', 'EquivalentDataProperties', 'DisjointDataProperties', 'DataPropertyDomain',
  'DataPropertyRange', 'FunctionalDataProperty', 'DatatypeDefinition', 'HasKey',
  'SameIndividual', 'DifferentIndividuals', 'ClassAssertion', 'ObjectPropertyAssertion',
  'NegativeObjectPropertyAssertion', 'DataPropertyAssertion', 'NegativeDataPropertyAssertion',
  'AnnotationAssertion', 'SubAnnotationPropertyOf', 'AnnotationPropertyDomain', 'AnnotationPropertyRange',
  'DLSafeRule', 'Body', 'Head', 'ClassAtom', 'DataRangeAtom', 'ObjectPropertyAtom', 'DataPropertyAtom',
  'BuiltInAtom', 'SameIndividualAtom', 'DifferentIndividualsAtom', 'Variable',
]

function ofnRepository(s) {
  const repo = turtleRepository(s)
  repo.keywords = {
    name: `keyword.other.ofn.${s}`,
    match: `(?<![\\w:-])(?:${OFN_KEYWORDS.join('|')})(?=\\s*\\()`,
  }
  return repo
}

const ofnPatterns = [
  { include: '#comment' },
  { include: '#iriref' },
  { include: '#keywords' },
  { include: '#blank-node' },
  { include: '#prefixed-name' },
  { include: '#string' },
  { include: '#numeric' },
  { include: '#datatype' },
  { include: '#language-tag' },
]

function ofnGrammar() {
  return {
    name: 'OWL Functional Syntax',
    scopeName: 'source.owl-functional',
    fileTypes: ['ofn'],
    patterns: ofnPatterns,
    repository: ofnRepository('owl-functional'),
  }
}

function omnGrammar() {
  const repo = turtleRepository('owl-manchester')
  repo.frames = {
    name: 'keyword.other.frame.owl-manchester',
    match:
      '(?<![\\w:-])(?:Prefix|Ontology|Import|Annotations|Class|ObjectProperty|DataProperty|AnnotationProperty|Individual|Datatype|SubClassOf|EquivalentTo|DisjointWith|DisjointUnionOf|HasKey|Domain|Range|Characteristics|SubPropertyOf|SubPropertyChain|InverseOf|Types|Facts|SameAs|DifferentFrom|DisjointClasses|EquivalentClasses|DisjointProperties|EquivalentProperties|SameIndividual|DifferentIndividuals|Rule):',
  }
  repo.operators = {
    name: 'keyword.operator.word.owl-manchester',
    match:
      '(?<![\\w:-])(?:some|only|value|min|max|exactly|and|or|not|that|inverse|Self|Functional|InverseFunctional|Reflexive|Irreflexive|Symmetric|Asymmetric|Transitive)(?![\\w:-])',
  }
  return {
    name: 'OWL Manchester Syntax',
    scopeName: 'source.owl-manchester',
    fileTypes: ['omn'],
    patterns: [
      { include: '#comment' },
      { include: '#iriref' },
      { include: '#frames' },
      { include: '#operators' },
      { include: '#blank-node' },
      { include: '#prefixed-name' },
      { include: '#string' },
      { include: '#numeric' },
      { include: '#datatype' },
      { include: '#language-tag' },
    ],
    repository: repo,
  }
}

// ---------------------------------------------------------------------------
// RDF/XML and .owl
// ---------------------------------------------------------------------------

function rdfXmlGrammar() {
  return {
    name: 'RDF/XML',
    scopeName: 'text.xml.rdf',
    fileTypes: ['rdf', 'owx'],
    patterns: xmlPatterns,
    repository: xmlRepository('rdf'),
  }
}

// A .owl file is usually RDF/XML, but some tools write OWL Functional Syntax (or Manchester)
// under that suffix. A syntax is chosen by suffix only, so this grammar decides from the text:
// a region opened by one of the rules below has an end that never matches, so the rest of the
// file stays in it. Functional Syntax opens on a # comment at the very start of the file (\A),
// or on a top-level line starting "Prefix(", "Ontology(", "Import(" or "Declaration(";
// Manchester on a top-level line starting "Prefix:" or "Ontology:". Until then (blank lines
// included) and in any XML file the XML rules apply. Lines inside an XML tag, comment or CDATA
// are not top level, so they never switch.
function owlGrammar() {
  const repo = xmlRepository('owl')
  const ofn = ofnRepository('owl')
  const omn = omnGrammar()
  repo['omn-frames'] = omn.repository.frames
  repo['omn-operators'] = omn.repository.operators
  const prefixed = (list, p) =>
    list.map((r) => ({ include: r.include.replace('#', `#${p}`) }))
  // Rules inside copied repositories refer to each other by name (#string-character-escape,
  // #string, ...): rewrite those references to their prefixed copies.
  const rewrite = (node) => {
    if (Array.isArray(node)) return node.map(rewrite)
    if (node && typeof node === 'object') {
      const out = {}
      for (const [k, v] of Object.entries(node)) {
        out[k] = k === 'include' && v.startsWith('#') ? `#ofn-${v.slice(1)}` : rewrite(v)
      }
      return out
    }
    return node
  }
  for (const k of Object.keys(ofn)) repo[`ofn-${k}`] = rewrite(ofn[k])
  const never = '(?!)'
  return {
    name: 'OWL (RDF/XML or Functional Syntax)',
    scopeName: 'text.xml.owl',
    fileTypes: ['owl'],
    patterns: [
      {
        name: 'meta.embedded.owl-functional',
        begin: '\\A(?=\\uFEFF?\\s*#)|^(?=\\uFEFF?\\s*(?:Prefix|Ontology|Import|Declaration)\\s*\\()',
        end: never,
        patterns: prefixed(ofnPatterns, 'ofn-'),
      },
      {
        name: 'meta.embedded.owl-manchester',
        begin: '^(?=\\uFEFF?\\s*(?:Prefix|Ontology):)',
        end: never,
        patterns: [
          { include: '#ofn-comment' },
          { include: '#ofn-iriref' },
          { include: '#omn-frames' },
          { include: '#omn-operators' },
          { include: '#ofn-blank-node' },
          { include: '#ofn-prefixed-name' },
          { include: '#ofn-string' },
          { include: '#ofn-numeric' },
          { include: '#ofn-datatype' },
          { include: '#ofn-language-tag' },
        ],
      },
      ...xmlPatterns,
    ],
    repository: repo,
  }
}

// ---------------------------------------------------------------------------

const grammars = {
  'turtle.tmLanguage.json': turtleGrammar(),
  'trig.tmLanguage.json': trigGrammar(),
  'n3.tmLanguage.json': n3Grammar(),
  'sparql.tmLanguage.json': sparqlGrammar(),
  'rdf-xml.tmLanguage.json': rdfXmlGrammar(),
  'owl.tmLanguage.json': owlGrammar(),
  'owl-functional.tmLanguage.json': ofnGrammar(),
  'owl-manchester.tmLanguage.json': omnGrammar(),
}

mkdirSync(outDir, { recursive: true })
const header =
  'Generated by scripts/build-grammars.mjs; do not edit. Turtle-family and SPARQL rules derived from Stardog Union stardog-rdf-grammars (Apache-2.0), modified; see NOTICE.'
for (const [file, g] of Object.entries(grammars)) {
  writeFileSync(join(outDir, file), JSON.stringify({ comment: header, ...g }, null, 2) + '\n')
}
console.log(`wrote ${Object.keys(grammars).length} grammars to syntaxes/`)
