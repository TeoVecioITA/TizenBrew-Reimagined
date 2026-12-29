# 💻 Development

How the project is organized, how to try a change, and how a version is published. To only run the program, see the [README](../README.md#-run-it-from-source).

## Where things are

| Folder | What it holds |
| --- | --- |
| [client/ui](../client/ui) | The pages, made with Preact, Vite and Tailwind. Texts are in `src/lang`, see [Translate](TRANSLATING.md). |
| [client/services/tizenbrew-installer-service](../client/services/tizenbrew-installer-service) | The program that talks to the TV: Node.js, with its tests in `test`. |
| [client/packaging](../client/packaging) | What turns the two into an app: the Windows window (`windows`), macOS and Linux (`unix`), and the test of the finished app. |
| [marketplace](../marketplace) | The sources of the Marketplace and the backup of its list, see [its README](../marketplace/README.md). |
| [docs](.) | Guides, pictures (`assets`) and release notes (`releases`). |
| [.github](../.github) | Automatic builds and checks, and the forms for issues. |

`config.xml`, `icon.png`, `.project` and `.tproject` in `client` belong to the version that runs on the TV. Tizen Studio expects them there.

## Try a change

Install the packages once, as in the [README](../README.md#-run-it-from-source). Then:

```sh
cd client/services/tizenbrew-installer-service
npm test
node .
```

The tests use a simulated TV and never contact a real one. In `client/ui`, `npm test` checks the lists of apps, `npm run build` renews the pages, `npm run test:page` then uses them in Chrome or Edge with a simulated TV, and `npm run check-translations` compares the languages.

These variables help to try the program next to one that is in use: `TBI_PORT` and `TBI_AUTH_PORT` change its ports, and `TBI_OPEN_BROWSER=0` leaves the browser closed. The Windows app also needs `TBI_DATA_DIR`, a folder of its own. `TBI_UPDATE_CHECK=0` stops the check for a new version, `TBI_UPDATE_API` takes releases from a server on this computer (`http://127.0.0.1:` and a port), and `TBI_GAME_HOST_PORT` is where the program looks for Sunshine.

## Change the bundle

The apps are in [bundle.json](../client/services/tizenbrew-installer-service/utils/bundle.json): name, GitHub repository, oldest Tizen version and logo. The newest release of the repository has to contain a `.wgt` or `.tpk` file. The description of an app is in the language files, under `bundle.apps` and its `id`.

## Build the app

The result is in `client/dist`. First install the packages:

```sh
cd client/services/tizenbrew-installer-service && npm install
cd ../../ui && npm install --force
cd .. && npm install --no-save @yao-pkg/pkg
```

**Windows**, in PowerShell, from the main folder:

```powershell
powershell -ExecutionPolicy Bypass -File .\client\packaging\windows\build-windows-app.ps1
```

**macOS or Linux**, on the system the app is for. Targets are `node22-macos-arm64 MacOS_arm64`, `node22-macos-x64 MacOS_x64`, `node22-linux-x64 Linux_x64` and `node22-linux-arm64 Linux_arm64`.

```sh
bash client/packaging/unix/build-unix-app.sh node22-linux-x64 Linux_x64
```

## Publish a new version

1. Raise `version` in `client/services/tizenbrew-installer-service/package.json` and `package-lock.json`.
2. If you like, write the release notes in `docs/releases/vX.Y.Z.md`.
3. Push a tag with the same number, such as `v2.1.0`. GitHub Actions tests and builds the app for Windows, macOS and Linux. It publishes the release only if every build starts correctly.

To try the builds without publishing, start the workflow by hand in **Actions**, or push a branch whose name starts with `build/`.

Programs that are already installed notice the new release by themselves, and from version 2.2.0 on they install it when the user agrees. For that, the names of the files have to stay the same. The program compares each file with the SHA-256 that GitHub shows for it.

On Windows the downloaded file replaces the old one and starts it again. On macOS and Linux the running program replaces its own file, and `packaging/test-self-update.js` tries that in every build.

## Pictures of the guide

The steps are in `client/ui/src/components/guide/steps.js`. Each one names its pictures, which are `client/ui/src/assets/guide/<name>.webp`. A step without one shows a simple drawing instead.

The pictures are drawn by code in `client/ui/scripts/guide-drawings`: `screens.js` holds the screens of the TV and the remote, `menus.js` its settings menus, `pages.js` the pages of the browser, `apps.js` the icons and `kit.js` the shapes. After a change run `npm run draw-guide` in `client/ui`, on Windows because of the font. Don't add photos: they can show private details of a home.
