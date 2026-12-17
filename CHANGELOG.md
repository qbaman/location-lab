# Changelog

Project changes are recorded here. Tagged packages will be listed on [GitHub Releases](https://github.com/qbaman/location-lab/releases).

## Unreleased

- Add a free Windows one-folder release build with an executable/UI smoke test and downloadable ZIP plus SHA256 checksum.
- Fix macOS dependency lock: pin the macOS-only packages (ioregistry, apple-compress, loguru, pexpect, ptyprocess) that pip previously resolved unpinned, and stop installing `av` on macOS, where pymobiledevice3 does not require it.
- Display the trusted device's friendly name in the connection status.
- Add a browser-local simulation history with a 100-position limit and a clear control.
- Add a macOS/Linux launch script and host support notes; Windows remains the validated host.
- Add project site, setup FAQ, privacy notes, and an explicit road-aware routing milestone.
- Search for places and addresses with Photon. Select a match to center the map.
- Road-following for walks and drives is planned for a future version.
