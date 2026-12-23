<div align="center">

<img src="packages/web/public/mark.svg" width="96" alt="Migo, a pixel-art file wearing yellow glasses">

# Migrate

**Move your data. Keep every digit.**

Repair broken CSV and JSON, convert between them, and see every value that would change before it does.

[**Try it in your browser**](https://bizkitph.github.io/migrate/) · [Download](https://github.com/bizkitPH/migrate/releases/latest) · [How to use it](docs/how-to-use.md) · [Command line](#from-the-terminal)

[![Build](https://github.com/bizkitPH/migrate/actions/workflows/ci.yml/badge.svg)](https://github.com/bizkitPH/migrate/actions/workflows/ci.yml) [![Latest release](https://img.shields.io/github/v/release/bizkitPH/migrate?color=da1f1e)](https://github.com/bizkitPH/migrate/releases/latest) [![MIT license](https://img.shields.io/github/license/bizkitPH/migrate?color=ffc61a)](LICENSE)

![Migo renames a repeated price column, fills a short row, and shows that all 9 values survive the round trip](docs/demo.gif)

</div>

## Why

A short script converts most files. Then one of these goes through without an error:

| Your file has             | A quick script gives you       | Migrate gives you                                |
| ------------------------- | ------------------------------ | ------------------------------------------------ |
| `007`                     | `7`                            | `"007"`                                          |
| `9007199254740993`        | `9007199254740992`             | `"9007199254740993"`                             |
| Two columns named `price` | One of them, the other is gone | `price` and `price_2`                            |
| A row with a missing cell | `undefined`, or shifted values | An empty cell, and a note telling you which line |
| `{"id": 1, "id": 2}`      | `{"id": 2}`                    | A stop, because only you know which one is right |

## What it does

- **Migo repairs the file.** Choose or paste a file, and Migo fixes repeated headers, short rows, trailing commas, JSON Lines and long numbers right in the preview. Review every change, undo it, or turn it off. The original file is never touched.
- **Round Trip shows what would be lost.** Each value is converted and converted back. Anything that does not return the same is listed with its row and counted by column, so you can tell one bad column from a problem across the file.
- **Decimal scale checks individual fields.** Require exactly two places for `unit_price` while letting `weight_kg` vary. Migrate flags failures before export without rounding or adding zeros.
- **Stress Test looks for trouble early.** It tries awkward values against your mapping, then keeps the smallest failing example as a test you can replay.
- **Export takes the work with you.** Get the converted data, the mapping, a report, or a TypeScript converter that runs on its own.
- **Your data stays with you.** There is no account, upload or tracking. It works offline and handles files up to 50 MiB and 500,000 rows.

## Get it

|                   |                                                                                                                                                             |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Browser**       | Open the [live version](https://bizkitph.github.io/migrate/). It keeps working offline after the first visit, also on a phone.                              |
| **One HTML file** | Download `migrate-1.6.0.html` from the [latest release](https://github.com/bizkitPH/migrate/releases/latest) and double-click it. No install and no server. |
| **VS Code**       | Download the `.vsix`, then run `code --install-extension migrate-1.6.0.vsix`.                                                                               |
| **Command line**  | With Node 24, run the command below.                                                                                                                        |

```sh
npm install --global https://github.com/bizkitPH/migrate/releases/download/v1.6.0/migrate-1.6.0-cli.tgz
```

## From the terminal

```console
$ migrate repair orders.csv
REVIEW · 2 rows · 3 fields
✓ Name empty or repeated headers (1)
  Line 1 "Column 3" · "price" → "price_2"
✓ Keep extra columns and fill short rows with empty cells (1)
  Line 3 "Row" · "2 cells" → "3 cells"
Use --out with a new path to save the repaired copy.
```

Nothing is written until you add `--out`. Exit codes make it usable in scripts: 0 means pass, 1 means something needs attention, 2 means bad input.

```sh
migrate repair orders.csv --out fixed.csv
migrate check orders.csv -m orders.mapping.json --out orders.json
migrate round-trip orders.csv -m orders.mapping.json --json
migrate stress -m orders.mapping.json --seed 42
```

Export the mapping file from the browser. Run `migrate --help` for every option.

## Check decimal places

Choose **Add rule → Decimal scale** on a field, or add `"scale": {"mode": "exact", "places": 2}` alongside its `rules` array. The [price mapping](examples/prices.mapping.json) uses **Exactly** for prices and **At most** for weights. Try it with `migrate check examples/prices.csv -m examples/prices.mapping.json`.

| Input | Exactly 2 (Text) | At most 2 |
| --- | --- | --- |
| `12.5` | Fail | Pass |
| `12.50` | Pass | Pass |
| `12.500` | Fail | Pass |
| `12.505` | Fail | Fail |

The rule checks the source, converted and restored values. For fixed formatting, repair JSON numbers first and use **Text** in both directions. A **Number** conversion can drop a final zero. Existing mappings keep their behavior until you add a rule.

## Catch it once, keep it fixed

When a mapping loses data, save the failing case. Here an integer type makes two products collide:

```console
$ migrate replay examples/product-codes.repro.json
FAIL · replay · 2 rows · 1 cases · 1 findings
Product Code [distinct] row 2 (line 2): "00123" and "123" both became 123 in productId (integer). Expected: Distinct inputs must stay distinct
```

Change the type to text, replay, and it passes. Try it with the files in [examples](examples).

Run the same cases in GitHub Actions so a later change cannot bring the problem back:

```yaml
jobs:
  product-codes:
    uses: bizkitPH/migrate/.github/workflows/replay.yml@v1.6.0
    with:
      tool_repository: bizkitPH/migrate
      tool_ref: v1.6.0
      mapping: data/products.mapping.json
      cases: data/regressions
```

## Build from source

```sh
git clone https://github.com/bizkitPH/migrate.git
cd migrate
npm ci
npm run build
npm start
```

Then open <http://127.0.0.1:4173/>. You need Node 24. The browser app, VS Code extension, command line and exported converter share one TypeScript engine in [packages/core](packages/core).

## Contributing

Found a bug? [Open an issue](https://github.com/bizkitPH/migrate/issues/new/choose) with a small, made-up file that reproduces it.

To contribute code, [fork Migrate](https://github.com/bizkitPH/migrate/fork), create a branch in your fork, and open a pull request against `main`. Run `npm run verify` first. It checks the code and builds every release file.

To test decimal formatting in the packaged HTML and the converters it exports, run these commands after `npm run verify`.

```sh
npx playwright install chromium firefox webkit
npx playwright test tests/number-format.spec.mjs --browser=all --workers=1 --output=.tmp/browser-results
```

To test the web ZIP, extract it, run its `node serve.mjs`, and set `MIGRATE_TEST_PORT` to the local port before running the same tests. The tests execute the exported converter, so use your own local build.

To report a security problem, use [private reporting](https://github.com/bizkitPH/migrate/security/advisories/new).

If Migrate saved your data, [give it a star on GitHub](https://github.com/bizkitPH/migrate) to help other developers find it.

## License

[MIT](LICENSE). Migrate and Migo were created by [John Syte Tiopes](https://github.com/bizkitPH). Keep the [notice](NOTICE) in copies and modified versions.
