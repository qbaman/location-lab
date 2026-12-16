# Location Lab by Aman

**A local-first desktop companion for iPhone and iPad location simulation during app development.**

Location Lab gives you a map and simple controls on the computer connected to your device. The first build targets Windows; macOS and Linux launch support is being prepared. Connect one trusted iPhone or iPad over USB, then use Apple's developer location service to set a test point or play back a route. It does not rewrite GPS hardware, carrier location, or network location.

[Project site](https://qbaman.github.io/location-lab/) · [FAQ](docs/FAQ.md) · [Roadmap](docs/roadmap.md) · [Releases](https://github.com/qbaman/location-lab/releases) · [Report an issue](https://github.com/qbaman/location-lab/issues)

## Project status

This is an early, source-first project. The current build has a local map, coordinate entry, USB device discovery, set and clear controls, and route playback. Route playback currently moves in straight segments between selected stops. Walking and driving routes that follow streets are a planned improvement. Operation still needs validation across physical devices and iOS/iPadOS versions.

## What you need

- Windows 10 or 11, macOS, or Linux (Windows is the initial validated host; see [platform support](docs/platform-support.md))
- Python 3.12 (`python` or the `py` launcher)
- Git
- Windows: Apple's [iTunes for Windows installer](https://www.apple.com/itunes/download/win64) or Apple Devices app, which provides USB device support
- Linux: `usbmuxd` and permission to access the USB device
- macOS: USB device pairing and trust
- iPhone or iPad on iOS/iPadOS 17.4 or later, a USB data cable, device pairing, and Developer Mode enabled

The USB bridge uses [`pymobiledevice3`](https://github.com/doronz88/pymobiledevice3) 11.77.4, installed into this project's private `.venv` from PyPI. Its source and license are public. Location Lab is licensed under GPL-3.0-or-later.

## Start Location Lab

Clone the repository. On Windows, open PowerShell in the project folder and run:

```powershell
.\run.ps1
```

On macOS or Linux, open a terminal in the project folder and run:

```sh
bash ./run.sh
```

Each launcher creates a local virtual environment and installs the pinned packages listed in [requirements-lock.txt](requirements-lock.txt). The app opens at `http://127.0.0.1:8765`. Keep its terminal window open while using Location Lab; press Ctrl+C there to stop it.

Unlock and pair your device, then enable **Settings → Privacy & Security → Developer Mode**. The device may restart and ask you to confirm **Enable**. Reconnect it and accept **Trust This Computer** if asked. Apple notes that Developer Mode reduces some device security protections; use a device you control for development.

## Use the app

- Search for a place or address and select a match, click the map, or enter coordinates. In Single point mode, a search result becomes the destination.
- Use **Set device location** to start simulation and **Stop simulation & restore GPS** to clear it.
- Scroll over a map feature to zoom around it. **Current location** shows the active simulated position. For a real position, copy the coordinates of your location pin from Maps on the device and paste them into the dialog.
- Choose **Route** and click the map to add stops. Set a movement speed and play the route.
- Open **Simulation history** to review recent locations sent by Location Lab. It is stored in the current browser only and can be cleared in the interface.

Route playback moves in straight lines between stops. Road-following is planned for a future version.

## Privacy and map data

The companion server listens only on `127.0.0.1`. Location commands go from the browser to that local server and then over USB to the device; there is no Location Lab cloud service. Simulation history is held in this browser's local storage and contains only locations sent through the app. Location Lab does not continuously read real GPS history.

The browser loads visible tiles from OpenStreetMap. Pressing **Search** sends your text to Photon by komoot. Each service sees your public IP address. See [map and privacy details](docs/map-and-privacy.md).

## Limitations

- The initial device bridge targets iOS/iPadOS 17.4 or later. The device must remain connected over USB with Developer Mode and pairing enabled. See [host platform support](docs/platform-support.md) for OS-specific setup and validation status.
- Apps may detect developer simulation or use independent location signals, so a simulated position is not guaranteed to affect every app.
- A normal app exit attempts to clear simulation. If the device disconnects or the PC loses power, reconnect and use the restore control if needed.
- Simulated location is for development and testing. Do not use it to mislead emergency services or bypass another service's rules.

## Contributing and releases

Read the [FAQ](docs/FAQ.md), [roadmap](docs/roadmap.md), and [license](LICENSE). Bug reports and focused contributions are welcome through [GitHub Issues](https://github.com/qbaman/location-lab/issues) and pull requests. Tagged builds will appear on the [Releases page](https://github.com/qbaman/location-lab/releases) once an alpha build is ready to share.

## Credits

Made by **Aman**. Location Lab is licensed under [GPL-3.0-or-later](LICENSE). See [NOTICE](NOTICE) for third-party notices. Map data © OpenStreetMap contributors.

