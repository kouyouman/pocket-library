# Third-party notices

## hirsaeki/kakuyomu-downloader

- Repository: https://github.com/hirsaeki/kakuyomu-downloader
- Reference commit: `c363c5dddaf57a1b81540df1ffdfc7ed3cf43c63` (2024-12-07)
- Upstream author/account: hirsaeki
- License designation: **MIT License**, as stated in the upstream README.

Pocket Library adapts the following portions:

| Upstream | Adapted file | Changes |
| --- | --- | --- |
| `src/adapters/kakuyomu/parser.ts` | `src/adapters/kakuyomu-parser.ts` | Chapter grouping, episode-link selectors and duplicate handling; replaces JSDOM with an inert browser template, adds work-scoped URL validation and TOC-order fallback |
| `src/lib/epub/styles.ts` | `src/lib/japanese-styles.ts` | Japanese line breaking, ruby and tate-chu-yoko CSS; retains reflowable reader settings and both writing directions |

The upstream README declares MIT but the inspected tree has no standalone LICENSE file. The standard MIT license text is reproduced below for the attributed portions; it is not presented as a verbatim upstream LICENSE file. No attribution to the original upstream author is removed. Dependencies retain their respective licenses.

### MIT License — attributed upstream portions

Copyright (c) hirsaeki

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.


## PDF.js / pdfjs-dist

PDF parsing uses Mozilla PDF.js (`pdfjs-dist` 5.6.205), licensed under Apache License 2.0.
Source: https://github.com/mozilla/pdf.js
The distribution license is copied to `dist/pdfjs/LICENSE` during build. CMap and standard-font directories are distributed with their included license notices. No PDF.js source is copied into application source files.
