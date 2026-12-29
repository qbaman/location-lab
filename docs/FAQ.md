# Frequently asked questions

## What does Location Lab actually change?

It asks Apple's developer location-simulation service to report a chosen coordinate to location-aware apps while the trusted device is connected. It does not alter the GPS chip, carrier location, IP address, or network traffic.

## Will every app show the simulated place?

No guarantee. Apps can detect developer simulation or use other location signals. Location Lab is intended for app development and testing on a device you control.

## Why do I need Developer Mode?

The app connects to Apple's developer services over a paired USB connection. iOS/iPadOS requires Developer Mode for development features. The first bridge targets version 17.4 or later; earlier versions are not supported by this build.

## Does the app need to stay connected to the computer?

Yes. Keep the device connected, unlocked as needed, and trusted over USB while using the controls. The local server runs on the Windows PC and listens only on `127.0.0.1`.

## Does route playback follow streets?

Route playback moves in straight segments between stops, so a route can cross buildings. In the source version, select [local Valhalla](routing.md) and preview a walking or driving path before playback.

## How does Current location work?

During simulation the blue dot shows the last position accepted by the connected device. With simulation off, open Maps on the device and drop a pin on your current position. Open the pin details, copy its coordinates, and paste them into **Current location**. This shows a snapshot. The USB simulation service has no live GPS feed. [Apple’s guide to copying coordinates](https://support.apple.com/guide/ipad/ipadcc61a197/ipados)

## What is in Simulation history?

It is a short, local record of coordinates that Location Lab successfully sent to the device. The browser keeps at most 100 entries in its own local storage. It is not a sensor log or a full history of where the device physically travelled. Use **Clear history** to remove it.

## Are coordinates uploaded to a server?

Location commands go through the browser to the PC's loopback server and then to the device over USB. Location Lab does not operate a cloud service. Visible map tiles are requested directly from OpenStreetMap, which can see the PC's public IP address and tile areas. Optional route previews use a separately installed local Valhalla service.

## Does GitHub Pages host the app?

The project site is static documentation. The control server must run on the Windows PC because it is the computer connected to the iPhone or iPad over USB.

## Can I search for an address or use it offline?

Enter a place or address above the map, press **Search**, and choose a result. Submitting the search sends the text to Photon by komoot. Search and map tiles need an internet connection.

## What should I do if the device disconnects?

Reconnect and unlock it, accept **Trust This Computer** if prompted, then check Developer Mode. If simulation remains active, use **Stop simulation & restore GPS** after the connection is ready. A PC shutdown or cable removal can prevent a final clear command from reaching the device.

## Where can I get help or find releases?

Use [GitHub Issues](https://github.com/qbaman/location-lab/issues) for bug reports and questions. Shared alpha builds will be listed on the [Releases page](https://github.com/qbaman/location-lab/releases) when ready.
