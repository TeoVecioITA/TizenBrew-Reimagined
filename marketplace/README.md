# 🛍️ Marketplace

Where the apps in the Marketplace come from, and a copy of the list in case its source goes down.

| | |
| --- | --- |
| [sources](sources) | One small JSON file for every source. **This is the only folder you edit.** |
| [catalog.json](catalog.json) | The apps of our own sources, with address, version and SHA-256. Written by `build.js`. |
| [backup](backup) | Copies of the lists that belong to others. Written by `build.js`. |
| [build.js](build.js) | Reads the sources and writes the two above. |

GitHub runs `build.js` every day and whenever a source changes, so new versions of an app and new community packages arrive by themselves. The program reads these files from GitHub: **a new source shows up without a new version of the program** (from the first version after 2.3.0).

## Add an app from GitHub

Create a file in `sources`, for example `sources/my-app.json`. On GitHub: **Add file → Create new file**.

```json
{
    "type": "github",
    "repo": "owner/my-app",
    "name": "My App",
    "description": "One sentence in English about what it does.",
    "category": "media",
    "added": "2026-12-29",
    "icon": "https://raw.githubusercontent.com/owner/my-app/main/icon.png",
    "files": [
        { "asset": "my-app.wgt" }
    ]
}
```

The newest release of the repository has to contain the file. Version, app ID, oldest Tizen version, size and SHA-256 are read from it.

| Field | |
| --- | --- |
| `asset` | The name of the file in the release. `*` stands for the part that changes: `my-app-v*.wgt`. |
| `variant` | Which TVs a file is for, such as `Tizen 6 and newer`. Needed when there are several files. |
| `category` | `media`, `iptv`, `streaming`, `games`, `casting`, `home`, `tools` or `other`. |
| `added` | Today's date. It puts the app among the new ones. |
| `icon`, `preview_image` | Optional. Addresses that start with `https://`. |
| `flags` | Optional: `root`, `closed-source`, `self-updating`, `paid`, `freemium`. |

An app that is also in the community packages is shown once. The community package stays, and files for other versions of Tizen are added to it.

## Add a whole list

```json
{
    "type": "json",
    "url": "https://example.com/catalog.json"
}
```

The list has the [format of the community packages](https://github.com/Apps2Samsung/tizen-community-packages/blob/main/docs/catalog.md#catalogjson), like our [catalog.json](catalog.json). Every app needs `file`, `name`, `repo`, `host`, `download_url`, `size` and `sha256`, and its file has to be in a GitHub release. Only add lists of people you trust: they decide which files are offered.

## Try it

```sh
cd client/services/tizenbrew-installer-service && npm install && cd ../../..
node marketplace/build.js
```

It names the file and the problem if something is wrong. In a pull request GitHub does the same.

## If a source goes down

- **The community list is gone:** the program first uses the copy on the computer, up to 7 days old. After that it reads the one in `backup`, tells the date, and checks the signature of Apps2Samsung as always.
- **A source fails while the backup is renewed:** the last good copy stays, and GitHub reports the run as failed. The same happens if a list suddenly loses more than half of its files.

The backup holds the list, not the packages. They stay in the releases of their projects, because each app has its own license and many don't allow others to share the files. If a project deletes its release, that app can't be installed any more.

## Licenses

The list in `backup/tizen-community.json.signed` is an unchanged copy of the catalog of the [Apps2Samsung community packages](https://github.com/Apps2Samsung/tizen-community-packages), under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Every app keeps the license of its author.
