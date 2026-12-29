<div align="center">
  <img src="docs/assets/hero.webp" alt="TizenBrew Reimagined: the installer's home page and its Marketplace" width="100%" />
  <br /><br />
  <a href="https://github.com/TeoVecioITA/TizenBrew-Reimagined/releases/latest/download/TizenBrew-Reimagined_Windows_x64.exe"><img src="https://img.shields.io/badge/Download_for_Windows-2563eb?style=for-the-badge" alt="Download for Windows" /></a>
  <a href="#-download"><img src="https://img.shields.io/badge/macOS_and_Linux-334155?style=for-the-badge" alt="Downloads for macOS and Linux" /></a>
  <br />
  <a href="https://github.com/TeoVecioITA/TizenBrew-Reimagined/releases/latest"><img src="https://img.shields.io/github/v/release/TeoVecioITA/TizenBrew-Reimagined?style=flat-square&color=22d3ee&label=version" alt="Latest version" /></a>
  <a href="https://github.com/TeoVecioITA/TizenBrew-Reimagined/stargazers"><img src="https://img.shields.io/github/stars/TeoVecioITA/TizenBrew-Reimagined?style=flat-square&color=818cf8" alt="GitHub stars" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/TeoVecioITA/TizenBrew-Reimagined?style=flat-square&color=34d399" alt="License" /></a>
  <br /><br />
  <strong>Put TizenBrew and community apps on your Samsung TV, with a guide made for people who have never done it before.</strong>
  <br /><br />
  <a href="#-download">Download</a> · <a href="#-a-look-inside">A look inside</a> · <a href="#-the-guide">The guide</a> · <a href="#-something-not-working">Help</a> · <a href="#-translate-it">Translate</a> · <a href="https://discord.gg/m2P7v8Y2qR">Discord</a>
</div>

## 🚀 Download

| System | File |
| --- | --- |
| **Windows** (64-bit) | [TizenBrew-Reimagined_Windows_x64.exe](https://github.com/TeoVecioITA/TizenBrew-Reimagined/releases/latest/download/TizenBrew-Reimagined_Windows_x64.exe) |
| **macOS**, Apple chip (M1 or newer) | [TizenBrew-Reimagined_MacOS_arm64.zip](https://github.com/TeoVecioITA/TizenBrew-Reimagined/releases/latest/download/TizenBrew-Reimagined_MacOS_arm64.zip) |
| **macOS**, Intel | [TizenBrew-Reimagined_MacOS_x64.zip](https://github.com/TeoVecioITA/TizenBrew-Reimagined/releases/latest/download/TizenBrew-Reimagined_MacOS_x64.zip) |
| **Linux**, 64-bit PC | [TizenBrew-Reimagined_Linux_x64.tar.gz](https://github.com/TeoVecioITA/TizenBrew-Reimagined/releases/latest/download/TizenBrew-Reimagined_Linux_x64.tar.gz) |
| **Linux**, 64-bit ARM | [TizenBrew-Reimagined_Linux_arm64.tar.gz](https://github.com/TeoVecioITA/TizenBrew-Reimagined/releases/latest/download/TizenBrew-Reimagined_Linux_arm64.tar.gz) |

There is nothing to install, and Node.js is built in. Open the program, and its page opens in your browser. Then follow the [guide](#-the-guide), here or in the program.

The files are not signed with a paid certificate, so your system may stop them the first time. If you downloaded them from this page:

- **Windows** says "Windows protected your PC". Choose **More info**, then **Run anyway**.
- **macOS** says that it cannot check the app. Close the message, open **System Settings › Privacy & Security**, scroll down and choose **Open Anyway**. If macOS asks whether Terminal may find devices on your local network, allow it: otherwise the program cannot reach the TV.
- **Linux**: extract the file, open a terminal in its folder and run `./TizenBrew-Reimagined_Linux_x64` (or `_arm64`).

On Windows the program keeps running as an icon next to the clock. On macOS and Linux, keep the terminal window open while you use the program. Closing it stops the program.

You need a **Samsung TV with Tizen 3.0 or newer** (2017 models or later), its remote, and a computer on the **same home network**. No USB drive.

On Android? [Run it from source](#-run-it-from-source).

## ✨ What is it?

[TizenBrew](https://github.com/reisxd/TizenBrew) lets you use community apps on a Samsung TV, such as TizenTube. TizenBrew Reimagined is the program that puts it there: a community fork of [TizenBrew Installer](https://github.com/reisxd/TizenBrewInstaller) with a new interface, a step-by-step guide and tools for everything that comes after the first install.

| | |
| --- | --- |
| 📡 **Finds your TV** | Shows the address to enter on the TV, then looks for the TV by itself. |
| 🧭 **Guides you** | Seven small steps with drawings, also for people who have never opened Developer Mode. |
| 🛍️ **Marketplace** | Community apps with their logos, installed with one click or one after another in a queue. |
| 🎁 **Teoz's bundle** | [Vibelight](https://github.com/OpenstreamCo/Vibelight-for-Tizen) for PC games and [Stremio Origin](https://github.com/stremio-origin/tizen) for films and series: the apps I use on my own TV, together or one at a time. |
| 📦 **Your own bundles** | Put your apps in a file for yourself or a friend, or save the apps of your TV and install them again after a reset. |
| 📱 **My apps** | See, update and remove the apps you added to the TV. |
| 💬 **Clear errors** | Says what happened and what to do, instead of `install failed[118, -11]`. |
| 🔑 **Certificate backup** | Keep updating your apps when you change computers. |
| 🩺 **Finds the problem** | Follows the way from the computer to the TV and tells which step fails. |
| 📲 **From your phone** | Scan a code, enter the PIN and install from the sofa. |
| 🌍 **Eleven languages** | Deutsch, English, Español, Français, Italiano, Nederlands, Polski, Português, Српски, Türkçe, Tiếng Việt. [Add yours](#-translate-it). |

## 👀 A look inside

<sub>These are screenshots of version 2.3.0, connected to a simulated TV.</sub>

### Connect

The page shows the address of your computer, ready to copy onto the TV, and warns you if the computer has more than one network. While you restart the TV, the program looks for it and offers a **Connect** button as soon as it is ready. TVs you have already used stay in the list.

<p align="center"><img src="docs/assets/screenshot-connect.webp" alt="The connection page: a TV was found and is ready to connect, next to the address of this computer" width="90%" /></p>

### Install

TizenBrew, any Tizen app published on GitHub, or the `.wgt` and `.tpk` files you already have. Choose several files and they are installed one after another. If an install from GitHub fails, download the file yourself and choose it here.

<p align="center"><img src="docs/assets/screenshot-home.webp" alt="The home page with the cards to install TizenBrew Installer, TizenBrew, an app from GitHub or a file" width="90%" /></p>

### Discover apps in the Marketplace

**Install** puts an app on the TV with one click. **More details** shows its picture, permissions, similar apps and project page. Every app shows whether it fits your TV, and you can hide the ones that don't. Mark your favorites with the star, and see what is new. Choose others while one is installing and they join the **queue**, which waits for you if the TV or the internet drops.

<p align="center"><img src="docs/assets/screenshot-marketplace.webp" alt="The Marketplace with categories, search and app cards" width="90%" /></p>

> [!IMPORTANT]
> The packages are made available by the community, not by us, and we take no responsibility for any risk related to them. The Marketplace is only a simple way to install them.

The program checks the signature of the catalog and the SHA-256 of every package before it installs anything. App catalog by [Apps2Samsung community packages](https://github.com/Apps2Samsung/tizen-community-packages), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

The [marketplace](marketplace) folder keeps a daily copy of that catalog in case its server goes down, and the list of our other sources. To suggest an app, add a [small JSON file](marketplace/README.md#add-an-app-from-github).

### Share your apps, or keep them for later

**Create a bundle** puts apps from your favorites, your TV or GitHub in a small `.tbapps` file, and **Open a file** installs the ones you choose. **Copy the link** does the same without a file: the link opens on a computer where the program is running. In **My apps** you can save the list of the TV the same way, for after a reset or for a new TV. The file holds names and addresses, not the apps, so keep the `.wgt` or `.tpk` files that you installed by hand.

### Play your PC games

**Connect the PC**, next to Vibelight, checks whether Sunshine, Apollo or Vibepollo is running on this computer and leads you to the PIN that connects it with the TV.

### Keep your apps up to date

**My apps** lists what you added to the connected TV and shows when there is a new version, also for Marketplace apps that you installed from a file. Update one, update all, go back to an earlier version, or remove what you no longer use. If a Samsung update removed your apps, the home page offers to put them back.

<p align="center"><img src="docs/assets/screenshot-my-apps.webp" alt="My apps: five apps on the TV, two with a new version" width="90%" /></p>

### Understand what went wrong

Every known problem has its own explanation, with the steps to solve it and, when possible, a button that does it for you. If that is not enough, a link opens a report on GitHub with the technical details already filled in. You read it before you send it.

<p align="center"><img src="docs/assets/screenshot-error.webp" alt="A message explaining that the TV has a version signed with another certificate, and how to solve it" width="90%" /></p>

### Look after everything else

<p align="center"><img src="docs/assets/screenshot-tools.webp" alt="The tools: certificate, saved TVs, diagnostics and version" width="90%" /></p>

- **Certificate:** a TV refuses updates signed with a different certificate than the first install. Save yours in a password-protected file before you change computers. Nobody can recover that password.
- **Your TVs:** give each one a name and connect with one click.
- **From your phone:** switch it on, scan the code and enter the PIN. It works on your home network only, and ends with the program.
- **History:** what was installed and removed, and when.
- **Diagnostics:** a report to copy when you ask for help. Your name, email address, passwords and certificates are left out; read it before you send it.
- **Version:** tells you when a new release is out. One click downloads it, checks it and restarts the program. With version 2.1.0 or older, download the new file from this page once.

## 🧭 The guide

The same guide is in the program, where it remembers the step you are on. Written by Teoz; the [original is on Notion](https://app.notion.com/p/TizenBrew-Guide-30437864d8618033bb03e818e894fd5c).

<p align="center"><img src="docs/assets/screenshot-guide.webp" alt="The guide in the program, with its seven steps" width="90%" /></p>

There are **two addresses**, and swapping them is the most common mistake:

<p align="center"><img src="docs/assets/guide/ip-map.webp" alt="The computer's IP goes on the TV, in Host PC IP. The TV's IP goes on the computer, in the installer." width="70%" /></p>

### 1. Find your computer's IP address

1. Put the TV and the computer on the same network, by Wi-Fi or cable. Guest Wi-Fi often stops devices from seeing each other.
2. Open the program and note the **IP address of this computer**.

### 2. Turn on Developer Mode on the TV

1. On the TV press **Home**, open **Apps**, then **App Settings**. On newer TVs it is at the bottom of the Apps page. On others look for a gear, "Settings" or "View all apps installed".

   <img src="client/ui/src/assets/guide/home.webp" alt="The Home screen of the TV with Apps selected" width="49%" /> <img src="client/ui/src/assets/guide/app-settings.webp" alt="App Settings at the bottom of the Apps page" width="49%" />

2. Press **1 2 3 4 5** on the remote. If it has no number buttons, press **123**, choose the numbers on the screen, then **Done**.

   <img src="client/ui/src/assets/guide/remote.webp" alt="The 123 button on the remote" width="42%" /> <img src="client/ui/src/assets/guide/keypad.webp" alt="1 2 3 4 5 and Done on the screen of the TV" width="56%" />

3. Switch **Developer Mode** to **On**.
4. Enter your **computer's IP** in **Host PC IP**, then choose **OK**.

   <img src="client/ui/src/assets/guide/host-pc.webp" alt="Developer Mode on, with the computer's address in Host PC IP" width="90%" />

### 3. Note the TV's IP, then restart it

1. Open the TV's settings, the gear at the bottom left of the Home screen, then **Connections → Network → Network Status → IP Settings**. Write down the **IP address**. On other TVs look for Network or Wi-Fi in the settings.

   <img src="client/ui/src/assets/guide/menu-settings.webp" alt="Connections in the settings of the TV" width="32%" /> <img src="client/ui/src/assets/guide/menu-connections.webp" alt="Network in Connections" width="32%" /> <img src="client/ui/src/assets/guide/menu-network.webp" alt="Network Status in Network" width="32%" /> <img src="client/ui/src/assets/guide/menu-network-status.webp" alt="IP Settings in Network Status" width="32%" /> <img src="client/ui/src/assets/guide/menu-ip-settings.webp" alt="The IP address of the TV in IP Settings" width="32%" />

2. **Hold Power** on the remote until the Samsung logo appears, or QLED on some TVs. Keep holding when the screen goes dark: a quick press only puts the TV on standby, and that is not enough.

<p align="center">
  <img src="client/ui/src/assets/guide/power.webp" alt="The Power button on the remote" width="60%" />
  <img src="client/ui/src/assets/guide/logo.webp" alt="The QLED logo, then the Home icon, while the TV restarts" width="92%" />
</p>

### 4. Connect

If the TV appears in the program, choose **Connect**. Otherwise enter the **TV's IP** and choose **Connect to TV**.

### 5. Install TizenBrew

1. Choose **Install TizenBrew Installer**. If you are asked to allow a certificate to be created, answer Yes.
2. On Tizen 7 or newer, sign in to your Samsung account on the page that opens. Then the page turns black: that's normal, it can take from a few seconds to a few minutes. When it turns white and says "You can now close this window", close it.

   <img src="client/ui/src/assets/guide/sign-in.webp" alt="The sign-in page of the Samsung account" width="60%" />

   <img src="client/ui/src/assets/guide/page-black.webp" alt="The black page while the certificate is made" width="40%" /> <img src="client/ui/src/assets/guide/page-finished.webp" alt="Certificate creation was successful. You can now close this window." width="40%" />

3. If you had to sign in, choose **Install TizenBrew Installer** again: the first time only created the certificate.
4. Choose **Install TizenBrew** and wait for it to finish.

> [!TIP]
> Use the same computer for future installs, or [back up the certificate](#look-after-everything-else).

### 6. Install more apps (optional)

Do it now, while the TV is connected: from the **Marketplace**, from GitHub, or from a file. TizenTube is already inside TizenBrew.

### 7. Point the TV back to itself

TizenTube only works with this setting. Open the Developer Mode panel again as in step 2, change **Host PC IP** to `127.0.0.1`, and restart the TV by holding Power. The program's **final check** follows these last steps with you.

<p align="center">
  <img src="client/ui/src/assets/guide/host-local.webp" alt="Host PC IP set to 127.0.0.1" width="36%" />
  <img src="docs/assets/screenshot-final-check.webp" alt="The final check on the home page of the program" width="54%" />
</p>

- Is your TV set to a right-to-left language? Enter `1.0.0.127` instead.
- To install apps later, put your computer's IP back in Host PC IP and restart the TV. When you have finished, go back to `127.0.0.1` and restart again.

<sub>The drawings follow a 2023 Samsung TV with Tizen 9. Menu names and positions vary by TV model and software version.</sub>

## 🛟 Something not working?

<details>
<summary><strong>The TV doesn't connect</strong></summary>

Nearly always it is a swapped address or a TV that was not fully restarted.

- On the TV, check that Host PC IP is the address of this computer. It can change. With more than one network adapter, use the one in use.
- If Host PC IP is `127.0.0.1`, the TV only listens to itself. Put your computer's IP back.
- In the program, check that you entered the TV's IP, not the computer's.
- Restart the TV by holding Power until the Samsung logo appears.
- Check that both are on the same network, not on guest Wi-Fi, and turn off any VPN on the computer.
- Still nothing? Unplug the TV for 30 seconds, plug it back in and try again.

</details>

<details>
<summary><strong>"Author certificate not match"</strong></summary>

The TV already has this app, signed with another certificate, for example one made on another computer. Even with the same Samsung account, a new certificate has a new key, so the TV refuses the update.

- If you have a backup of the first certificate, restore it in **Tools**, then install again.
- Otherwise choose **Remove old version and reinstall** in the message. This also erases the app's data and the modules you added.

</details>

<details>
<summary><strong>The Samsung sign-in page is black</strong></summary>

That is normal: the page is working. Leave it open until it says it has finished, close it, and start the install again.

</details>

<details>
<summary><strong>The TizenTube shortcut is missing</strong></summary>

- Check that Host PC IP is `127.0.0.1` and that you fully restarted the TV afterwards.
- Open TizenBrew on the TV, go to **Module Manager** and add `@foxreis/tizentube`, then go back to the Home screen.

</details>

Still stuck? [Open an issue](https://github.com/TeoVecioITA/TizenBrew-Reimagined/issues/new), or ask on the [TizenBrew Discord](https://discord.gg/m2P7v8Y2qR). The **diagnostics** report in **Tools** helps to find the cause: read it before you share it.

## 🌍 Translate it

Is your language missing, or is a text wrong? Every language is one file: download the English one, translate it and propose it here on GitHub. You do it in the browser, without installing anything.

**[How to translate](docs/TRANSLATING.md)** · [English file](client/ui/src/lang/en.json) · [Send a file without a pull request](https://github.com/TeoVecioITA/TizenBrew-Reimagined/issues/new?template=translation.yml)

## 💻 Run it from source

On Windows, macOS, Linux, or Android with Termux, install Node.js and Git first (on Termux: `pkg install nodejs git`).

```sh
git clone https://github.com/TeoVecioITA/TizenBrew-Reimagined.git
cd TizenBrew-Reimagined/client/ui
npm install --force
npm run build
cd ../services/tizenbrew-installer-service
npm install
npm run build
node .
```

Then open `http://localhost:8091` in a browser.

To build the app for Windows, macOS or Linux, or to change something, see [Development](docs/DEVELOPMENT.md).

## 💙 Support

I'm not asking for anything. I just like modernizing some procedures and making them simpler for people who are new to this world. If it helped you, a star or sharing the link is more than enough.

## 💬 Credits

- Original installer: [reisxd/TizenBrewInstaller](https://github.com/reisxd/TizenBrewInstaller)
- TizenBrew: [reisxd/TizenBrew](https://github.com/reisxd/TizenBrew)
- App catalog: [Apps2Samsung/tizen-community-packages](https://github.com/Apps2Samsung/tizen-community-packages)
- Apps in the bundle: [Vibelight](https://github.com/OpenstreamCo/Vibelight-for-Tizen) and [Stremio Origin](https://github.com/stremio-origin/tizen), downloaded from their own releases

TizenBrew Reimagined is an independent community fork. It is not affiliated with Samsung. See the [license](LICENSE).
