# How to use Migrate

Developed by John Syte Tiopes. Keep this guide with your files for offline use.

## Your first migration

Convert a file in four steps. Migrate reads your data locally and writes a separate download.

1. **Bring in your data.** Choose a file, or paste text and click **Import**. Migo checks it as soon as it appears in the import window. Check the format and delimiter, then choose **Import file**. Use **Review changes** beside Migo to see the corrections.
2. **Map the fields.** In **Forward**, edit the target names and types. For example, rename a column called `Customer Code` to `customerId`. Keep **Text** to preserve `007`.
3. **Check the result.** Open **Preview** and verify the row count. Open **Round Trip** to compare the original and restored values. Resolve failed rows before exporting.
4. **Download your file.** Choose **Export** and then **Converted JSON** or **Converted CSV**. Open the download and check the values. Choose **Save project** to reuse your mapping.

> Migo, the file with the suitcase, shows the result of each check and suggests a next step. Click Migo on the first screen for tips. The speaker button beside **Help** turns sounds on or off. Press **?** outside a text field to reopen Help. Press **Esc** to close it. You can search for a button name or part of an error message.

## Import a file

Start with one UTF-8 file of up to 50 MiB, 500,000 rows, 128 fields and 5,000,000 cells. Split larger files into batches and repeat the header in each CSV. Open files above 10 MiB on a computer, because a phone may run out of memory.

1. **CSV or TSV.** Use a unique header for each column. Review **CSV delimiter** before importing. Use a comma, semicolon, pipe or `\t` for a tab. Quote a cell containing a delimiter or line break. Double any quote inside a quoted cell.
2. **JSON.** Use an array of objects such as `[{"customer":{"code":"007"}}]`. Access this value as `customer.code`. Quote long identifiers. A single object is reserved for a mapping or regression file.
3. **Reuse a mapping.** Import a `.mapping.json` file. Click **Choose source**, select data in the matching format and leave **Keep current field mapping** checked. You can also import data first and apply a mapping afterward.

> If every row appears in one column, import the file again with the correct delimiter. If a CSV row has the wrong number of fields, check the line in the error and its preceding quotes.

## Inspect & repair

**Let Migo fix my data** is on by default. Migo checks your file locally, fixes structural problems and validates the copy before import. Watch the preview change as Migo works. Focus the text box to edit your original text and leave it to see the corrected version. **Import file** uses the latest check. Turn off the checkbox to import strictly. After import, use Migo’s **Review changes**, **Download repaired copy**, **Undo repair** and **Redo repair** controls. The source file stays untouched. Undo history lasts until you close the migration or replace the source.

1. **Optional inspection.** Choose a CSV, TSV, JSON, JSONL or NDJSON file, or paste your data. For delimited text, check the delimiter first. Click **Inspect & repair** in the import window to customize repairs. In an open migration, use **Inspect & repair source**.
2. **Review the changes.** Expand **Before and after** to see source lines and examples. Turn individual groups on or off. Migrate checks the entire result again. If a problem remains, use **Back** to edit the input and inspect again.
3. **Check the assumptions.** Extra CSV cells get new columns, short rows get empty cells at the end, and blank lines outside multi-column records can be skipped. Repeated headers get distinct names. Inspect the alignment if a cell might be missing in the middle. Trimming outer whitespace can change meaningful text and starts off.
4. **Protect JSON values.** Migo reads numbers before parsing the file. It quotes codes with leading zeros, numbers with 16 or more digits, numbers too large to store, and numbers whose formatting would change. For example, `1.230` becomes `"1.230"` so the last zero survives. In **Inspect & repair**, clear the long number or formatting option if you need numeric values and accept normalization. A repeated JSON key or broken quote needs a manual edit.
5. **Keep the result.** Choose **Download copy** for the corrected source, or **Use repaired copy** and then **Import file** to continue. **Restore original** reverses the change before import. A raw copy keeps formulas. Open it as text and use spreadsheet-safe export for spreadsheets.

> In a terminal, inspect with `migrate repair input.csv`. Write a validated copy with `migrate repair input.csv --out cleaned.csv`. Add `--trim` only if you want to remove whitespace. For JSON Lines, use `migrate repair events.jsonl --out events.json`. In VS Code, run **Migrate: Inspect and Repair** and compare both sides before saving the new document.

> **JSON number formatting.** With automatic repair off, Preview, Round Trip and the export review show when reading JSON changes a number’s format. For example, `12345678901234.50` becomes `12345678901234.5`. The CLI and VS Code show the same note. Strict mode compares parsed values, so this can still pass. The optional **Decimal scale** rule also checks the original digits. To keep every decimal place, repair the file first and map the field as **Text** in both directions.

## Field mapping and rules

A field links one source column or JSON path to a target name. Only mapped fields appear in the converted file.

1. **Forward.** Edit the target name and choose **Text** for codes, **Integer** for whole numbers, **Number** for decimals or **Boolean** for true and false. Use **JSON** for arrays stored as JSON in a CSV cell. Arrays stay in one cell.
2. **Add rule.** Choose **Distinct** to stop different inputs collapsing to one value. Repeated identical inputs are allowed. **Required** rejects missing, null and empty values. **Preserve** checks exact value and type. **Leading zeros** protects padded digit strings.
3. **Reverse.** Set the return name to the original field and choose the type to restore. Changing a reverse type cannot recover digits already lost in the forward step.
4. **Find a field.** Type part of a name, type or rule in **Search fields**. Every table shows five lines per page.
5. **Add or remove a field.** Use **Add field** for an excluded source. Use the trash icon to exclude a column. **Undo mapping change** reverses your latest edit.

**Decimal scale.** Choose **Add rule → Decimal scale** for the field you want to check. Pick 0 to 100 places. Select the field’s scale button to edit the rule or clear the checkbox to remove it. Other fields keep their own rules.

**At most** checks whether a value fits without rounding. At two places, `12.5`, `12.50` and `12.500` pass. `12.505` fails. Extra trailing zeros are fine and exponents are taken into account. In a mapping file add `"scale": {"mode": "max", "places": 2}` beside the field’s `rules` array.

**Exactly** counts every digit after the decimal point in a plain decimal. At two places, `12.50` passes while `12.5`, `12.500` and exponent notation fail. Choose **Text** in both directions to keep trailing zeros. For unquoted JSON numbers, enable repairs first or use `migrate repair prices.json --out fixed.json`. In a mapping file use `"scale": {"mode": "exact", "places": 2}`.

Migrate checks the source, converted and restored values. A failure blocks converted data export even with strict mode off. Migrate never pads or rounds to meet a rule. Missing, null and empty values skip the scale check. **Required**, type checks and strict mode still apply separately. Use Migrate 1.6.0 or later for mappings with scale rules and re-export older TypeScript converters.

> Use unique names in each direction. A dot in a JSON name starts a nested object, so `address.city` puts `city` inside `address`. It cannot coexist with `address` as a separate output field. A column such as `Student No.` is named `Student No` in JSON. Round Trip still restores the original header.

## Preview and Round Trip

Use these checks on your actual data. A successful preview can still contain changes that you did not forbid.

1. **Preview.** Check the row count and output values. Select **Failed** to isolate invalid rows. Use **Search values** to find rows by their contents. Use the page number and press Enter to jump to a page. The row number stays tied to the original record.
2. **Round Trip.** **Changes by field** counts the values that did not return the same, with the most affected field first. Choose a field to see only its values, and choose it again to see every field. Each line below is one value. Search by field name or value, and read across Original, Converted and Restored. **Preserved** means the value and type match. **Changed** means they differ. **Missing** means the return path lost the field. **Failed** indicates a conversion or rule error.
3. **Check a column.** In Preview or the export review, select a count such as **mobile 12 of 50 changed** to jump to the affected values in Round Trip. With more than five affected fields, search by source or target name.
4. **Keep as Text.** If a numeric mapping would drop a digit or change formatting, compare the highlighted example with the restored value. Apply **Keep as Text** to the whole field or review several fixes and select only the fields you want. Both mapping directions update together. **Undo mapping change** reverses the entire selection. Mixed JSON fields containing actual numbers need manual review.
5. **Strict mode.** Enable it to block dropped columns, differences and spreadsheet protection changes. Otherwise, use **Round-trip changes** to inspect differences before deciding whether to accept them.
6. **Export evidence.** Choose **Export** then **Round Trip report** to download the full report, including rows outside the current page. Its `fields` list holds the count for each field. Reports can contain original values.

> CSV uses empty text for missing fields and null. JSON can distinguish missing, null and empty strings. Exact restoration may require a different input representation.

## Stress tests and regressions

Stress Test uses generated inputs. It can reveal a problem even when all imported rows pass.

1. **Stress Test.** Choose a case and compare Input, Converted and Restored. Read Expected and Actual. Reuse the same seed and mapping to repeat a run. Expand **Rule coverage** to see what ran.
2. **Save as Regression Test.** Select a failed case, confirm the assertion and click **Save and download**. The `.repro.json` contains the synthetic fixture, assertion and original mapping.
3. **Fix the mapping.** If `007` and `7` both become the number `7`, change the forward type from Integer to Text. Keep the original source name.
4. **Replay the fix.** Open **Regressions** and click **Replay current**. Look for Passed. **Restore original** switches back to the stored mapping. Import a downloaded regression to replay it later.

> A failing synthetic case describes an input your mapping cannot handle. Check whether it belongs in your allowed data. Review field names and imported fixtures before sharing a regression file.

## Save and reopen projects

Save a reusable project locally or export files for another browser or editor.

1. **Save project.** Give the project a name. The browser stores its mapping, seed, Strict mode setting and regression tests. Only select **Include source data** if this browser profile may retain the file.
2. **Save locally.** Saving without the source removes any previously stored source for that project. Use **Save as a separate project** to retain an earlier version.
3. **Reopen.** Choose **Workspace** and select a saved project. For a mapping-only project, attach a matching source. If a second tab changed your project, save a copy or reopen the latest version.
4. **Back up.** Export the mapping and any regression files. Clearing browser storage can erase projects. Use the same browser profile, hostname and port to see your saved work. Projects saved in the single HTML file and in the web version are separate.

> Wait for **Available offline** before disconnecting. All users of this browser profile may be able to read locally saved data. If you opened Migrate as a single HTML file, other HTML files opened from this computer can read its projects too, so leave **Include source data** off for private files.

## Export and converter

Open **Export** in a migration and choose the file you need.

1. **Converted JSON or CSV.** Review any excluded fields or changes before confirming the download. Spreadsheet-safe CSV adds an apostrophe before possible formulas, including negative numbers. Only disable it for a trusted destination that needs raw values.
2. **Mapping.** Save the `.mapping.json` for another file or tool. Strict mode is a project setting. Use `--strict` separately with the CLI.
3. **Reports.** Choose **Round Trip report** for source data. In Stress Test or Replay choose **Current report** for synthetic or saved cases.
4. **TypeScript converter.** Extract the ZIP and use Node 24. Run `node converter.ts --help`, then `node converter.ts input.csv` or `node converter.ts input.json` for the mapped input format. Run `npm test` to check synthetic rules and included regressions.

> The converter writes data to standard output and warnings to standard error. Use `--strict-input` to skip automatic repairs. It warns if reading JSON changes a number’s format or if a numeric mapping removes decimal places from text. Its tests may fail on unresolved mapping problems. Read the failing assertion and fix the mapping before relying on the result.

## Use on a phone

Migrate runs in Safari on iPhone and iPad and in Chrome on Android. The tabs move to the bottom of the screen.

1. **Open the live version.** Go to `https://bizkitph.github.io/migrate/`. Your files still stay on the phone.
2. **Open it from your computer.** Connect both devices to the same Wi-Fi network you trust. In PowerShell run `$env:HOST='0.0.0.0'; node serve.mjs`. On macOS or Linux run `HOST=0.0.0.0 node serve.mjs`. Type the address shown for your phone into its browser.
3. **Add it to the home screen.** On iPhone choose **Share** and **Add to Home Screen**. On Android open the browser menu and choose **Install app** or **Add to Home screen**. This needs an HTTPS address for offline use.
4. **Import and export.** **Choose file** opens Files or your document picker. Exports are saved to Files on iPhone and to Downloads on Android.

> Projects are stored per device and address, so they do not move between your phone and computer. Export the mapping to share it.

## CLI and VS Code

Use a mapping exported from the browser. Replace the filenames below with paths to your own files.

1. **Install the CLI.** Use Node 24 and run `npm install --global ./migrate-1.6.0-cli.tgz`. Run `migrate --help` or `migrate help replay` for usage.
2. **Check or convert.** Run `migrate check records.csv -m records.mapping.json --out records.json`. Choose an output path that does not exist. Run `migrate round-trip records.csv -m records.mapping.json --strict --json` for an exact comparison.
3. **Generate and replay.** Run `migrate stress -m records.mapping.json --seed 42` and `migrate replay case.repro.json -m records.mapping.json`. Exit 0 means pass, 1 means a failed check and 2 means an invalid input or file operation.
4. **Install the VSIX.** In desktop VS Code, choose **Extensions**, open the menu and select **Install from VSIX**. Press **F1** and select **Migrate: Help** to reopen this guide.
5. **Run in VS Code.** Open the data file for **Preview Conversion** or **Run Round Trip**, the mapping for **Stress Test Mapping**, or a repro for **Replay Regression Case**. Pick the matching files. Follow **Open mapping** in the report, edit the type, save and replay.

> For GitHub Actions, commit the mapping and a directory of matching repro files. Pass their relative paths to the reusable workflow as `mapping` and `cases`. A failed assertion creates an annotation on the mapping rule.

## Troubleshooting

Use the first failed line or field to narrow down the cause. Fix a copy of the source before running the check again.

1. **Duplicate CSV header or JSON key.** Rename the repeated field in the source. For JSON, check each object, including nested values.
2. **Missing CSV header or JSON path absent.** Match the spelling and case of the source field. Check the delimiter. Verify that at least one record contains the JSON path.
3. **JSON name has an extra dot.** Remove the dot at the start or end of the target name, or type the nested name after it.
4. **Unsafe number or lost leading zeros.** Keep identifiers as text. In JSON put quotes around the digits before importing. Digits lost by an earlier tool must be recovered from the original file.
5. **Export disabled.** Attach source data, wait for Preview and fix failed rows. Check for excluded fields or spreadsheet changes if Strict mode is on. Download a report to review all findings.
6. **Project missing.** Reopen the same browser profile and address. Import an exported mapping if storage was cleared. For a conflict between tabs, save a separate project.
7. **Cannot open the browser app.** The simplest fix is to download `migrate-1.6.0.html` and open it, which needs no server. To use the web ZIP, extract the entire web ZIP, open a terminal in the extracted folder and run `node serve.mjs` using Node 24. Keep it running and open `http://127.0.0.1:4173/`. If the port is in use, check whether Migrate is already running.
8. **File is not UTF-8 text.** In Excel choose **File**, **Save As** and the **CSV UTF-8** format. In Notepad choose **Save as** and set **Encoding** to **UTF-8**.
9. **Old version after an update.** Reload the page twice while the server is running. Saved projects are kept.

> A report is an output file. Import the original data, a mapping or a regression file to continue working.
