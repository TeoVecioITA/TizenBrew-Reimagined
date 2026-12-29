# 🌍 Translate TizenBrew Reimagined

Every language is one file. You translate it from English and propose it here on GitHub, in the browser: there is nothing to install. You only need a free [GitHub account](https://github.com/signup).

## Correct a language

| Language | File | |
| --- | --- | --- |
| English (the original) | [en.json](../client/ui/src/lang/en.json) | |
| Deutsch | [de.json](../client/ui/src/lang/de.json) | [✏️ Edit](https://github.com/TeoVecioITA/TizenBrew-Reimagined/edit/main/client/ui/src/lang/de.json) |
| Español | [es.json](../client/ui/src/lang/es.json) | [✏️ Edit](https://github.com/TeoVecioITA/TizenBrew-Reimagined/edit/main/client/ui/src/lang/es.json) |
| Français | [fr.json](../client/ui/src/lang/fr.json) | [✏️ Edit](https://github.com/TeoVecioITA/TizenBrew-Reimagined/edit/main/client/ui/src/lang/fr.json) |
| Italiano | [it.json](../client/ui/src/lang/it.json) | [✏️ Edit](https://github.com/TeoVecioITA/TizenBrew-Reimagined/edit/main/client/ui/src/lang/it.json) |
| Nederlands | [nl.json](../client/ui/src/lang/nl.json) | [✏️ Edit](https://github.com/TeoVecioITA/TizenBrew-Reimagined/edit/main/client/ui/src/lang/nl.json) |
| Polski | [pl.json](../client/ui/src/lang/pl.json) | [✏️ Edit](https://github.com/TeoVecioITA/TizenBrew-Reimagined/edit/main/client/ui/src/lang/pl.json) |
| Português | [pt.json](../client/ui/src/lang/pt.json) | [✏️ Edit](https://github.com/TeoVecioITA/TizenBrew-Reimagined/edit/main/client/ui/src/lang/pt.json) |
| Srpski | [sr.json](../client/ui/src/lang/sr.json) | [✏️ Edit](https://github.com/TeoVecioITA/TizenBrew-Reimagined/edit/main/client/ui/src/lang/sr.json) |
| Türkçe | [tr.json](../client/ui/src/lang/tr.json) | [✏️ Edit](https://github.com/TeoVecioITA/TizenBrew-Reimagined/edit/main/client/ui/src/lang/tr.json) |
| Tiếng Việt | [vi.json](../client/ui/src/lang/vi.json) | [✏️ Edit](https://github.com/TeoVecioITA/TizenBrew-Reimagined/edit/main/client/ui/src/lang/vi.json) |

Choose **Edit**, correct the text, then continue from [Propose it](#3-propose-it).

## Add a language

First look at the [open proposals](https://github.com/TeoVecioITA/TizenBrew-Reimagined/pulls): someone may already be working on yours.

### 1. Download the English file

Open [en.json](../client/ui/src/lang/en.json) and press **Download raw file**, the arrow at the top right of the text.

### 2. Translate it

Rename the file with the [code of your language](https://en.wikipedia.org/wiki/List_of_ISO_639_language_codes), such as `de.json`. For a regional version use `pt-BR.json`. Open it with a text editor, such as Notepad or [VS Code](https://code.visualstudio.com).

Translate only the text **on the right**:

```diff
  "language": {
-     "name": "English",
-     "label": "Language"
+     "name": "Svenska",
+     "label": "Språk"
  },
```

- **`language.name`** is the name shown in the menu. Write it in your language: `Svenska`, not `Swedish`.
- **Keep what is between double braces**, such as `{{count}}` or `{{message}}`. The app replaces it. You can move it within the sentence.
- **Keep addresses and names as they are**: `127.0.0.1`, web links, `@foxreis/tizentube`, TizenBrew, Developer Mode, Host PC IP.
- **Keep the punctuation of the file**: the quotation marks around each text and the comma at the end of the line. Inside a text, write a quotation mark as `\"`. `\n` starts a new line.
- **Not sure about a text?** Delete its whole line, and the app shows it in English. You can also send a translation that is not finished.
- **Numbers**: `_one` is for one thing and `_other` for the rest. If your language has more forms, add lines that end in `_few` or `_many`, like [Polish](../client/ui/src/lang/pl.json) and [Serbian](../client/ui/src/lang/sr.json) does.
- **Your name**: write it in `__contributors`, near the end of the file, in place of the one that is there. It is optional.

Write as you would to a friend who has never done this before: short sentences and no technical words.

<details>
<summary>Languages written from right to left</summary>

The pages do not turn around for Arabic, Hebrew or Persian yet. [Open an issue](https://github.com/TeoVecioITA/TizenBrew-Reimagined/issues/new) before you start, so that the layout can be prepared.

</details>

### 3. Propose it

1. For a new language, open [this page](https://github.com/TeoVecioITA/TizenBrew-Reimagined/new/main/client/ui/src/lang?filename=de.json), change `de.json` to the name of your file, and paste the whole translated text. If GitHub asks you to **fork this repository**, accept: it makes your own copy, where you can change what you like.
2. Press **Commit changes…**, then **Propose changes**.
3. Press **Create pull request**, and once more to confirm.

That is all. GitHub checks the file and marks the lines to correct, if there are any. The first time, the check waits until we start it. To correct something, edit the file in your pull request: it is checked again by itself.

We read every proposal before we accept it. Your language arrives with the next version of the program.

### Rather not use pull requests?

[Send us the file](https://github.com/TeoVecioITA/TizenBrew-Reimagined/issues/new?template=translation.yml) and we will add it for you.

## For who maintains the project

- **Approve**: open the [pull request](https://github.com/TeoVecioITA/TizenBrew-Reimagined/pulls). If the check is waiting, look at **Files changed** first, then press **Approve and run workflows**. When it is green, press **Merge pull request**.
- **What the check covers**: valid file, language code and name, unknown lines, `{{…}}`, and addresses that differ from the English ones. It does not judge the translation: ask someone who speaks the language, or compare it with a translator.
- **What to look at**: a translation changes only its own file in `client/ui/src/lang`. Be careful with one that changes anything else.
- **The menu** finds the file by itself. Until its flag is drawn in [Flag.jsx](../client/ui/src/components/Flag.jsx), it shows the code of the language. Add the language to the table above and to the README.
- **New texts in the app** go in `en.json` first. The other languages show them in English until they are translated.
- **On your computer**: `npm run check-translations` in `client/ui` runs the same check.
