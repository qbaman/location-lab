# Location Lab by Aman

**Plug your iPhone into your computer, pick a place on a map, and your phone thinks it's there.**

Location Lab is a free tool that changes where your iPhone or iPad *thinks* it is. It works with Apple Maps, Snap Maps and other apps that use your device's location. You can set one place, or draw a route and your phone "moves" along it. Stop any time to go back to your real GPS. On Windows, Location Lab opens in its own app window rather than a browser tab.

It runs on your own computer — Windows, Mac or Linux. Nothing is uploaded anywhere: your computer talks to your phone over a USB cable, using Apple's own developer location feature.

## Download

**Windows:** Download the `LocationLab-Windows-...zip` file from [Releases](https://github.com/qbaman/location-lab/releases), extract it, and double-click `LocationLab.exe`. You do not need Python or app packages. The app window uses Microsoft's WebView2 Runtime, which is normally already available on up-to-date Windows; if it is missing, install the free [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/).

You still need an iPhone or iPad on iOS/iPadOS 17.4 or newer, a USB data cable, Developer Mode enabled, and Apple's Apple Devices app or iTunes installed for the USB drivers.

The Windows executable is unsigned, so SmartScreen may show a warning. Choose **More info → Run anyway**; that prompt is because the app has no code-signing certificate, not because anything is hidden. GitHub Actions builds the release from this public source code. You can review the code, compare the ZIP's SHA256 value with its `.sha256` release file, or use the source setup below instead of running the prebuilt executable. In PowerShell, check a downloaded ZIP with:

```powershell
(Get-FileHash .\LocationLab-Windows-vX.Y.Z.zip -Algorithm SHA256).Hash
```

Compare the displayed hash with the value in the matching `.sha256` file.

**Mac and Linux:** There is no executable yet. Use the terminal setup below; it runs from source and requires Python 3.12.

> ⚠️ **Before you start, please read this bit:**
> - You need to turn on **Developer Mode** on your iPhone. This lowers your phone's security a little, so turn it off again when you're done. A spare phone is safest.
> - Your phone will ask you to tap **"Trust This Computer"**. That gives the computer wide access to the phone, so only ever do this on your own computer.
> - If the cable comes out while a simulated location is set, it can stick. Plug back in and press **Clear location**.
> - Closing Location Lab does not always clear a simulated location. If needed, restart your iPhone or toggle Location Services off and on to return to real GPS.
> - Some apps ban fake locations. Games, dating apps and similar may detect it and suspend your account. Use it at your own risk.
> - This is for testing and development. Don't use it to mislead emergency services or break another service's rules.

## What you need

### Windows release

- A **Windows 10/11 PC**
- An **iPhone or iPad on iOS/iPadOS 17.4 or newer**
- A **USB cable** that can transfer data
- **Developer Mode** enabled on the device
- Apple's **Apple Devices app or iTunes** installed for USB drivers

The Windows ZIP already includes Location Lab and its Python dependencies. No Python installation or package setup is needed. The app window uses Microsoft's WebView2 Runtime, usually already present on current Windows versions; install the free [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) only if it is missing.

### Mac and Linux

- A **Mac or Linux computer**
- An **iPhone or iPad on iOS/iPadOS 17.4 or newer**, a data-capable USB cable, and Developer Mode enabled
- **Python 3.12** — free from [python.org](https://www.python.org/downloads/)
- **Linux only:** `usbmuxd` installed, and permission to access USB devices

Mac and Linux currently run from source with `run.sh`; there is no executable build for these platforms yet.

## Set it up from source (Mac/Linux or Windows)

### 1. Download the source

If you are using the Windows release above, skip this section. Mac and Linux users need the source setup; Windows users can also use it instead of the ZIP.

1. On this GitHub page, click the green **Code** button, then **Download ZIP**.
2. Unzip it somewhere easy to find, like your Desktop or Documents.

Already use Git? This works too:

```sh
git clone https://github.com/qbaman/location-lab.git
```

### 2. Get your iPhone ready

1. Plug your iPhone into your computer with the USB cable and unlock it.
2. If your phone asks, tap **Trust This Computer** and enter your passcode. (Only on your own computer — see the warning above.)
3. On your iPhone, go to **Settings → Privacy & Security → Developer Mode** and turn it on. Your phone will restart and ask you to confirm — tap **Enable**.
4. Plug the phone back in after it restarts, unlock it, and tap **Trust** again if asked.

### 3. Start Location Lab

Open the Location Lab folder you unzipped, then:

**On Windows:** right-click inside the folder and choose **Open in Terminal** (or open PowerShell and `cd` into the folder), then run:

```powershell
.\run.ps1
```

**On Mac or Linux:** open Terminal, type `cd ` (with a space), drag the Location Lab folder into the Terminal window, press Enter, then run:

```sh
bash ./run.sh
```

The first run takes a minute or two — it sets up its own private workspace and downloads the exact pinned packages it needs, including the Mac-specific ones on macOS. After that, starting it is quick.

When it's ready, Location Lab opens in its own app window. The local server still runs at `127.0.0.1:8765` on your computer, but you don't need to open a browser or enter that address. On Mac and Linux, it opens a native window when the required system webview is available and otherwise falls back to your browser.

**Keep the terminal window open while you use Location Lab from source.** To stop the source server, press **Ctrl+C** in that window. The app log is saved at `%LOCALAPPDATA%\LocationLab\LocationLab.log` on Windows, `~/Library/Application Support/LocationLab/LocationLab.log` on macOS, and `$XDG_STATE_HOME/LocationLab/LocationLab.log` (or `~/.local/state/LocationLab/LocationLab.log`) on Linux; the full path is also shown in the app. A simulated location may remain set after the server stops.

## Use it

1. **Pick a place.** Search for a town or address, click anywhere on the map, or type coordinates in.
2. Press **Set device location**. Your iPhone now thinks it's there — open Apple Maps or Snap Maps and check.
3. **Want to "travel"?** Choose **Route**, click the map to add stops, set a speed, and press play. Your phone moves along the route. The v0.4.0 download uses straight lines. From source, you can also [preview walking or driving paths with local Valhalla](docs/routing.md).
4. **Done?** Press **Clear location** and your phone goes back to its real location. The exit dialog explains how to reset the phone if you choose to keep the simulated location.

Handy extras:

- **Current location** shows the fake position that's currently set.
- **Simulation history** lists recent places you've sent. It's stored only in your browser and you can clear it any time.
- Scroll on the map to zoom in and out.

## If something goes wrong

- **"Python 3.12 is required"** — install Python 3.12 from [python.org](https://www.python.org/downloads/), then run the start command again. On Windows, make sure you ticked "Add python.exe to PATH".
- **Your phone doesn't show up** — unlock it, check the cable (some cables only charge), tap **Trust This Computer** if asked, and confirm Developer Mode is still on in **Settings → Privacy & Security**.
- **The simulated location is stuck** — plug the phone back in and press **Clear location**. If Location Lab is closed, restart the iPhone or toggle Location Services off and on.
- **An app still shows your real location** — some apps detect simulated locations or use other signals. Location Lab can't force every app to believe it.
- **Still stuck?** [Open an issue](https://github.com/qbaman/location-lab/issues) and say what computer and iPhone you're using and what happened.

## Project status

This is an early project — Windows portable builds are available on the [Releases page](https://github.com/qbaman/location-lab/releases); Mac and Linux still run from source using the launchers above. Windows is the main tested platform; Mac and Linux still need more real-device testing. If you try it on a Mac, feedback is very welcome.

Current features: local map with place search, coordinate entry, USB device detection, set/clear location, route playback, browser-local history, favourites and recents, a native app window with safe close handling, and readable device/error notifications. For development status see the [roadmap](docs/roadmap.md) and [FAQ](docs/FAQ.md).

## Privacy and map data

Location Lab only ever talks to your own computer (`127.0.0.1`) and your phone over USB. There is no Location Lab cloud service, no account, and it does not read or upload your real GPS history. Simulation history is kept in your browser's local storage only.

The map itself loads tiles from OpenStreetMap, and place search sends your search text to Photon by komoot — those services see your public IP address, like any website. See [map and privacy details](docs/map-and-privacy.md).

## For developers

- The USB bridge uses [`pymobiledevice3`](https://github.com/doronz88/pymobiledevice3) 11.77.4, installed into the project's private `.venv` from PyPI at the exact versions pinned in [requirements-lock.txt](requirements-lock.txt), with platform markers so each OS gets the right packages.
- It uses Apple's developer location service. It does not rewrite GPS hardware, carrier location, or network location.
- Platform details: [host platform support](docs/platform-support.md).
- Regenerate the Windows executable icon and matching favicon with `python packaging/generate_icon.py` (requires Pillow from [requirements-lock.txt](requirements-lock.txt)).
- Bug reports and focused contributions are welcome through [GitHub Issues](https://github.com/qbaman/location-lab/issues) and pull requests. Windows builds are published on the [Releases page](https://github.com/qbaman/location-lab/releases).

## Credits

Made by **Aman** — [qbaman.xyz](https://qbaman.xyz). Location Lab is licensed under [GPL-3.0-or-later](LICENSE). See [NOTICE](NOTICE) for third-party notices. Map data © OpenStreetMap contributors.
