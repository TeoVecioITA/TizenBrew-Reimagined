# TizenBrew Reimagined

TizenBrew Reimagined is a beginner-friendly fork of TizenBrew Installer. It keeps the original installer workflow and adds a refreshed desktop interface, clearer connection guidance, and an interactive TV setup walkthrough.

This project is based on [reisxd/TizenBrewInstaller](https://github.com/reisxd/TizenBrewInstaller). It allows you to install TizenBrew and other Tizen apps, with resigning support for Tizen 7+ TVs.

[Discord Server Invite](https://discord.gg/m2P7v8Y2qR)

## Installation

To install TizenBrew Installer, you'll need a PC or a mobile device. Since Samsung has shut down the service for the USB Demo Package creation, the only way is using TizenBrew Installer Desktop.

## TizenBrew Installer Desktop

TizenBrew Installer Desktop is TizenBrew Installer on your PC or (Android only) mobile device. On Windows, start the **TizenBrew Reimagined** app: it starts the installer service, opens the browser automatically, and stays available to reopen the installer or stop the service. The upstream project’s packaged builds are in its [releases section](https://github.com/reisxd/TizenBrewInstaller/releases/latest).

### Guided TV setup

Open **Follow the setup guide** in the desktop installer for a step-by-step walkthrough. It covers enabling Developer Mode, using the computer IP for the TV's Host PC IP setting, connecting with the TV's separate network IP, installing TizenBrew, creating a Samsung certificate on Tizen 7+, and restoring the Host PC IP setting to `127.0.0.1` before restarting the TV.

### Using TizenBrew Installer Desktop manually

If you're using Termux or would like to use TizenBrew Installer Desktop manually, you can follow these steps:

1. Install [Node.js](https://nodejs.org/) (on Android, you can use [Termux](https://termux.com/) and install Node.js via `pkg install nodejs`).

2. Install [git](https://git-scm.com/) if you don't have it already (on Android/Termux, use `pkg install git`).

3. Clone the repository using `git clone https://github.com/reisxd/TizenBrewInstaller.git`.

4. Navigate to the `ui` folder using `cd TizenBrewInstaller/client/ui` and run `npm install --force && npm run build`.

5. Navigate to the `tizenbrew-installer-service` folder using `cd ../services/tizenbrew-installer-service` and run `npm install`.

6. Run the application using `node .`.
