# zip-page changelog

What changed in each version, newest first, one plain line each. The full technical log, with sizes and test browsers, is kept by the maintainers.

## 1.1.1 · 2026-12-24
- A page whose title holds half an emoji (a cut-off pair) is now repaired before the page is zipped, so it no longer says "damaged" when opened.

## 1.1.0 · 2026-12-23
- Damaged, cut-off or oversized data is refused with a plain message instead of hanging or showing part of a page. Zipped pages are about 1 KB bigger.

## 1.0.0 · 2026-10-16
- Smaller download: a minified build is 3.6 KB (2.0 KB gzipped), about 33% less. The readable file is still there.

## 1.0.0 · 2026-10-12
- First release: shrinks one HTML file into a page that unzips itself when opened, with no server needed. The README's example goes from 22,219 to 15,774 bytes (about 29% smaller).
