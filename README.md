# Location Lab

A local-first Windows companion for simulated iPhone and iPad location during development and testing.

Location Lab is designed to run on your PC. It serves its control interface from localhost, then uses Apple's developer device services over a trusted USB connection. The first target is iOS/iPadOS 17.4 and later.

## Current status

This project is under active development. The map and route-planning interface are being built first. Live device simulation requires a compatible iPhone or iPad, Apple's Windows device support, a data cable, device pairing, and Developer Mode.

## Planned first release

- Choose a point from a world map or enter coordinates
- Send a one-time simulated location to a paired iPhone or iPad
- Draw a route and replay it at a selected speed
- Pause, resume, stop, and restore the device's real location
- Keep device control on the local PC; no account or hosted backend

## Requirements

- Windows 10 or 11, 64-bit
- Python 3.12
- Apple's iPhone/iPad device support for Windows
- iPhone or iPad on iOS/iPadOS 17.4 or later for the first device integration
- A USB data cable

The first connection requires tapping Trust on the device and enabling Developer Mode in Settings. Developer Mode requires a restart and reduces some device security protections.

## Run from source

Create a virtual environment with Python 3.12, install the project with pip, then run the location-lab command from the project folder.

The app binds only to 127.0.0.1 and opens its interface in your browser. It is not hosted on the public internet.

## Map and privacy

The map uses Leaflet and OpenStreetMap tiles. OpenStreetMap receives requests for the map tiles you view. The app does not send your selected device coordinates to a Location Lab server. Address search is not part of the first build.

Device pairing and simulation data stay on your PC and device. The bridge may download matching Apple developer support components when needed. See docs/map-and-privacy.md.

## Open source

Location Lab is licensed under GPL-3.0-or-later. Third-party acknowledgements are in NOTICE.

Map data © OpenStreetMap contributors.

