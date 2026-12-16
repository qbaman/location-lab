# Location Lab

A local-first Windows companion for simulated iPhone and iPad location during app development and testing.

Location Lab runs on your PC and opens its control interface in your browser. It connects to one trusted, USB-connected iPhone or iPad through Apple's developer services. The app uses the device's developer location simulation service; it does not rewrite the phone's GPS hardware, carrier location, or network location.

## Current status

The first build includes a local map, manual coordinate entry, route drawing, speed selection, route playback, USB device discovery, and set/clear location controls. Live operation still needs validation against a physical iPhone or iPad; device and iOS behavior can vary.

## What you need

- Windows 10 or 11, 64-bit
- Python 3.12 (`python` or the `py` launcher)
- Git, to clone the project
- Apple's iTunes for Windows installer, which provides the Apple Mobile Device Service used for USB connections ([Apple download](https://www.apple.com/itunes/download/win64))
- An iPhone or iPad on iOS/iPadOS 17.4 or later
- A USB data cable, device pairing, and Developer Mode enabled

The USB bridge uses [`pymobiledevice3`](https://github.com/doronz88/pymobiledevice3), an open-source Python library pinned to version 11.77.4. It is installed into this project's private `.venv` folder from PyPI. Its source and license are public. The project itself is GPL-3.0-or-later.

## Start the app

Clone this repository, open PowerShell in the project folder, and run:

```powershell
.\run.ps1
```

The first run creates a local virtual environment and installs the exact package versions in [requirements-lock.txt](requirements-lock.txt). Location Lab then opens at `http://127.0.0.1:8765`. Keep the PowerShell window open while using the app; press Ctrl+C there to stop it. The lock file makes repeat installs use the same dependency versions.

If the device is not detected, confirm that iTunes installed Apple's device support service, reconnect and unlock the iPad, then accept **Trust This Computer**. In Settings, open **Privacy & Security → Developer Mode**, turn it on, restart, and confirm **Enable** after the restart. Apple says Developer Mode reduces some device security protections, so enable it only on a device you control and use for development.

## Use the map

- Drag to pan, use the mouse wheel or +/- buttons to zoom, then click the map to select a point.
- Or enter latitude and longitude directly and choose **Set device location**.
- Choose **Route**, click the map to add stops, select a speed, then play the route. Segments move in straight lines between the stops at the selected speed.
- Choose **Stop simulation & restore GPS** to clear the simulated location and return to the device's real GPS.

The route is a sequence of simulated positions, not a road-following navigation route. Address search, offline maps, and multi-device selection are not included in this first build.

## Local data and maps

The HTTP server binds only to `127.0.0.1`. Device commands and selected coordinates are handled on the PC and connected device; the server does not store or log coordinates. Map tiles come from OpenStreetMap, so the map provider can see the PC's public IP address and which map tiles are viewed. See [map and privacy details](docs/map-and-privacy.md).

Map tile use requires an internet connection. Map data attribution is shown in the interface. The tile layer requests only tiles for the visible map; it does not prefetch or save maps for offline use.

## Limitations

- The first device target is iOS/iPadOS 17.4 or later. Earlier versions need a different developer-service path and are not supported by the first build.
- Device Mode and Trust must be enabled. The device must remain connected to the PC while the app controls it.
- This development interface is not a promise that every app will honor simulated location. Some apps can detect developer simulation or use other location signals.
- If the device disconnects or the PC loses power, the app cannot send a final clear command. Reconnect and use **Stop simulation & restore GPS** if simulation remains active.
- Do not use simulated location to mislead emergency services or bypass another service's rules.

## License and acknowledgements

Location Lab is licensed under GPL-3.0-or-later. See [LICENSE](LICENSE) and [NOTICE](NOTICE). Map data © OpenStreetMap contributors.
