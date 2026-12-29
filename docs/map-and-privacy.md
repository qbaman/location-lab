# Map, privacy, and network behavior

## Location commands

The desktop server binds to `127.0.0.1`, so it accepts connections from this PC rather than listening on the local network. The browser sends location and route commands to that local server. The server passes coordinates to Apple's developer location-simulation service through a USB-connected, trusted device. It does not send those coordinates to a Location Lab cloud service.

Route points and the selected point live in the browser's memory for the current session. The HTTP server does not write them to disk or include coordinates in routine request logs. Location Lab does not need an Apple Account password.

Simulation history is a separate browser-local list of up to 100 positions that Location Lab successfully sent to the device. It uses the browser's local storage, stays in that browser profile on this PC, and can be cleared from the interface. It records the app's simulated positions only; Location Lab does not read or keep a continuous history of the device's physical GPS location.

## Map tiles

The map draws OpenStreetMap raster tiles directly in the browser from `https://tile.openstreetmap.org/{z}/{x}/{y}.png`. The map provider sees requests for the visible map tiles, along with the PC's public IP address and the normal browser referrer. A tile's zoom and tile coordinates describe the small map area being viewed.

Submitting a place search sends the text you entered to [Photon by komoot](https://photon.komoot.io/) and reveals your public IP address to that service. Typing alone keeps the text in the browser. Photon uses OpenStreetMap data and may throttle heavy use.

The map needs an internet connection. The browser handles normal HTTP caching for tiles. Attribution and a map-issue link remain visible on the map. Follow the [OpenStreetMap tile usage policy](https://operations.osmfoundation.org/policies/tiles/); the service is best-effort and can change its policy or access conditions.

## Device bridge

The device bridge is [`pymobiledevice3` 11.77.4](https://github.com/doronz88/pymobiledevice3), installed in the project's private Python environment. Its published [Python API guide](https://doronz88.github.io/pymobiledevice3/master/guides/python-api/) describes the asyncio-based developer service interface and recommends a selector event loop on Windows. iOS/iPadOS 17.4 and later can use the no-root, in-process USB tunnel; Windows support for iOS 17.0–17.3 requires a separate elevated tunnel service, which this project does not install or start ([tunnel support notes](https://doronz88.github.io/pymobiledevice3/master/guides/ios17-tunnels/)).

Apple requires a device trust relationship for USB pairing. Developer Mode appears under **Settings → Privacy & Security** once developer pairing has been initiated, and enabling it requires a restart and a confirmation on the device. Apple warns that Developer Mode reduces some device protections ([Apple Developer documentation](https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device)).

## What the simulation means

The app uses Apple's developer location-simulation service to set coordinates reported to apps using the device's location services. It is a development/testing facility, not a change to the device's GNSS hardware, mobile carrier, IP address, or network routing. Other apps may detect simulation or use independent location signals.

The bridge attempts to clear simulation when the app exits normally. If the device disconnects or the PC stops unexpectedly, it may not be able to send that clear command. Reconnect the device and use **Stop simulation & restore GPS** if the simulated location remains active.

## Optional routing

[Route preview](routing.md) sends selected test stops to a local Valhalla instance on 127.0.0.1 port 8002 only when requested. The separate service may log requests. Use synthetic or public stops only.
