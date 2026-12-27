<div align="center">
  <img src="docs/assets/hero.svg" alt="TizenBrew Reimagined — a simpler way to set up TizenBrew" width="100%" />
  <br />
  <a href="https://github.com/TeoVecioITA/TizenBrew-Reimagined/stargazers"><img src="https://img.shields.io/github/stars/TeoVecioITA/TizenBrew-Reimagined?style=for-the-badge&logo=github&color=818cf8" alt="GitHub stars" /></a>
  <a href="https://github.com/TeoVecioITA/TizenBrew-Reimagined/network/members"><img src="https://img.shields.io/github/forks/TeoVecioITA/TizenBrew-Reimagined?style=for-the-badge&logo=github&color=22d3ee" alt="GitHub forks" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/TeoVecioITA/TizenBrew-Reimagined?style=for-the-badge&color=34d399" alt="License" /></a>
  <br /><br />
  <strong>Install TizenBrew and community apps on Samsung Tizen TVs—with a desktop launcher and a walkthrough built for first-timers.</strong>
  <br /><br />
  <a href="#-get-started">Get started</a> · <a href="#-product-tour">Product tour</a> · <a href="#-the-guided-setup">Guided setup</a> · <a href="https://discord.gg/m2P7v8Y2qR">Community support</a>
</div>

## ✨ What is TizenBrew Reimagined?

TizenBrew Reimagined is a community fork of [TizenBrew Installer](https://github.com/reisxd/TizenBrewInstaller) focused on making setup clearer and less intimidating. It keeps the original installer workflow and adds a refreshed desktop experience, a guided TV setup, and a language picker.

Use it to connect a Samsung TV to the installer, install TizenBrew, and install compatible community apps. TVs on Tizen 7 and newer may also need a Samsung certificate to sign packages.

## 🖥️ Product tour

### Connect your TV

Enter the TV’s network IP, connect, and continue from a focused installer screen. The TV IP is different from the computer IP used in Developer Mode; the walkthrough explains where each one goes.

<p align="center"><img src="docs/assets/desktop-preview.svg" alt="Illustrated preview of the TizenBrew desktop connection screen" width="88%" /></p>
<p align="center"><sub>Installer interface preview · the TV and computer must be on the same network.</sub></p>

### Follow the walkthrough

The seven-part guide breaks setup into small actions. Each instruction includes a numbered cue, an icon, and a visual diagram. Progress stays in the current browser session.

<p align="center"><img src="docs/assets/guide-preview.svg" alt="Illustrated preview of the step-by-step TizenBrew setup guide" width="88%" /></p>
<p align="center"><sub>Guide interface preview · TV menus vary by Samsung model and software version.</sub></p>

### A small Windows app, then your browser

The Windows launcher has an app icon, starts the local installer service in the background, and opens the installer in your default browser. Keep the launcher open while using the installer; you can minimize it, reopen the page, or stop a service it started.

## 🧭 The guided setup

Open **Follow the setup guide** from the installer. It walks through:

1. 📶 Preparing the TV and computer on the same network.
2. 🛠️ Enabling Developer Mode and entering the **computer’s** IPv4 address as **Host PC IP**.
3. 🔄 Fully restarting the TV so the setting takes effect.
4. 📺 Finding the **TV’s** network IP and connecting from the installer.
5. 📦 Installing TizenBrew and completing the Samsung certificate prompt when needed.
6. 🏠 Optionally setting Host PC IP to `127.0.0.1` for local TV apps.
7. 🧩 Optionally installing other apps from GitHub.

> **Two IP addresses, two jobs:** Developer Mode’s **Host PC IP** is the computer’s address. The installer’s **TV IP address** field is the TV’s address. The guide shows how to find each one.

## 🌍 Languages

The app can use the TV or browser language automatically. You can also choose a language from the header and the choice is remembered in that browser.

**English · Français · Italiano · Nederlands · Srpski · Türkçe · Tiếng Việt**

## 🚀 Get started

### Windows launcher

Build the launcher from this repository on Windows with PowerShell. It creates `client/dist/TizenBrew-Reimagined-App.exe` with the service embedded and an app icon.

```powershell
git clone https://github.com/TeoVecioITA/TizenBrew-Reimagined.git
cd TizenBrew-Reimagined
cd client/services/tizenbrew-installer-service
npm install
cd ../../ui
npm install --force
cd ../..
npm install --no-save @yao-pkg/pkg
powershell -ExecutionPolicy Bypass -File .\build-windows-app.ps1
```

Launch `client/dist/TizenBrew-Reimagined-App.exe`. It opens the local installer in your default browser. The packaged app does not require you to install Node.js separately.

### Run the desktop installer from source

For other desktop environments or Android with Termux, install Node.js and Git first, then build the UI and service:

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

Open `http://localhost:8091` in a browser. On Android/Termux, install Node.js and Git with `pkg install nodejs git` first.

## ✅ Before you begin

- A Samsung TV running Tizen 3.0 or newer (2017 models or newer, according to the upstream guide).
- A computer and TV connected to the same local network. Guest Wi-Fi may prevent them from communicating.
- Developer Mode enabled on the TV.
- For Tizen 7+, access to a Samsung account may be needed to create the signing certificate.

## 🧰 Troubleshooting

| What you see | What to check |
| --- | --- |
| Installer stays disconnected | Confirm the TV is on, both devices share the same non-guest network, and the installer has the TV’s current network IP. |
| SDB connection error | In Developer Mode, Host PC IP must be the computer’s local IPv4 address. Hold the TV remote’s Power button until the Samsung logo appears to perform a full restart. |
| Installer connects, but an install fails | Keep the TV awake, read the installer notification, and on Tizen 7+ complete the Samsung certificate sign-in when prompted. |
| A TV menu looks different | Samsung menu names vary by model and software version. Follow the closest matching option in the guide and ask in the community if you get stuck. |

## 💬 Community and credits

- Questions and setup help: [TizenBrew Discord](https://discord.gg/m2P7v8Y2qR)
- Original project and installer workflow: [reisxd/TizenBrewInstaller](https://github.com/reisxd/TizenBrewInstaller)
- TizenBrew app: [reisxd/TizenBrew](https://github.com/reisxd/TizenBrew)

TizenBrew Reimagined is an independent community fork. TizenBrew Installer and TizenBrew are maintained by their respective upstream contributors.

## 📄 License

See [LICENSE](LICENSE).
