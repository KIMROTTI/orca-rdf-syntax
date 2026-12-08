# RDF, OWL & SPARQL Syntax for Orca

Syntax highlighting for ontology and RDF files in the Orca editor. Content only
(`execution: data`): it runs no code and needs no approval.

Plugin id: `kimrotti.rdf-syntax`

| Without the plugin | With the plugin |
| --- | --- |
| ![Turtle file in Orca without the plugin: plain text](docs/before.png) | ![The same Turtle file with the plugin: highlighted](docs/after.png) |

`samples/sample.ttl` in Orca's default dark theme, before and after installing.

## Install

```sh
orca plugin install KIMROTTI/orca-rdf-syntax
```

Orca installs the newest `vX.Y.Z` tag. Pin a version with
`orca plugin install KIMROTTI/orca-rdf-syntax@v0.1.2`.
Installing from a local folder copies the whole folder, `node_modules/` included: delete it first.

## Supported extensions

| Language | Extensions | Grammar |
| --- | --- | --- |
| Turtle (also N-Triples, N-Quads) | `.ttl` `.turtle` `.nt` `.nq` | Stardog, modified |
| TriG | `.trig` | Stardog, modified |
| Notation3 | `.n3` | Stardog Turtle + N3 rules |
| SPARQL (query and update) | `.rq` `.sparql` `.sq` `.ru` | Stardog, modified |
| RDF/XML, OWL/XML | `.rdf` `.owx` | original |
| OWL | `.owl` | original: RDF/XML, or Functional / Manchester syntax chosen by the first line |
| OWL Functional Syntax | `.ofn` | original |
| OWL Manchester Syntax | `.omn` | original |

Highlighted: prefixes (`ex:`) and local names, IRIs (`<...>`), strings, language tags
(`@en-GB`), datatypes (`^^xsd:integer`), numbers, booleans, comments (`#`), keywords
(`a`, `@prefix`, `PREFIX`, `SELECT`, `WHERE` ...), SPARQL/N3 variables (`?x`, `$x`),
blank nodes (`_:b0`). In RDF/XML, the values of `rdf:about`, `rdf:resource`, `xmlns`
and similar attributes are shown as IRIs.

## `.owl` files that are not XML

Orca picks a syntax by file suffix only (a manifest cannot choose by content), so
`.owl` has one grammar that decides from the text. A file that starts with a `#`
comment, or has a top-level line starting `Prefix(`, `Ontology(`, `Import(` or
`Declaration(`, is coloured as OWL Functional Syntax from there to the end; a top-level
line starting `Prefix:` or `Ontology:` switches to Manchester Syntax; everything else is
XML. Lines inside an XML tag, comment or CDATA never switch it. For files that are
always Functional or Manchester, `.ofn` / `.omn` are exact.

## Develop

In a WSL terminal managed by Orca the command is `orca-ide` instead of `orca`.

```sh
node scripts/build-grammars.mjs   # regenerate syntaxes/ after editing the script
npm install && npm test           # tokenizes samples/ with vscode-textmate + Oniguruma
orca plugin validate . && orca plugin check . && orca plugin test .
orca plugin dev load .            # try it in Orca; orca plugin dev unload . afterwards
```

## License

Apache-2.0. Parts are derived from Stardog Union's stardog-rdf-grammars; see NOTICE.
