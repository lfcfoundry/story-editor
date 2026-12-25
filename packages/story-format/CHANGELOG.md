# story-format changelog

What changed in each version, newest first, one plain line each. The full technical log, with sizes and test browsers, is kept by the maintainers.

## 2.0.2 · 2026-12-24
- A story can now hold up to 200,000 translated texts, each up to 200,000 letters (it was 8,000 texts and 4,000 letters, which cut or dropped longer ones without telling you).

## 2.0.1 · 2026-12-24
- Schema text now uses American spelling, and the package is rebuilt to match the editor's current find code; plain searches work as before.

## 2.0.0 · 2026-10-17
- The Twine importer moved to its own package, [twine-import](../twine-import/README.md), so this one is 59% smaller (27.1 KB to 11.5 KB gzipped). If you used `importTwine`, `twineRead`, `twineConvert` or the `twine-to-story` command, switch to the other package; they work the same there.

## 1.0.0 · 2026-10-12
- First release: create, clean and check story files, write a story as plain text, find and replace, a Markdown manuscript, counts, a Twine importer and a JSON Schema.
