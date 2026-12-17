# Desktop platform support

Location Lab is a desktop companion that controls a paired iPhone or iPad from the computer it's connected to. It is not an iPhone app and cannot run the USB companion on the phone itself.

The app is written in Python with a browser-based local interface. The device bridge, [`pymobiledevice3`](https://github.com/doronz88/pymobiledevice3), supports Windows, macOS, and Linux. Its current documentation lists iOS/iPadOS 17.4 and later as supported across all three hosts with an in-process tunnel. Older iOS 17.0–17.3 releases have extra host-specific requirements, so they are outside Location Lab's current target.

## Host setup

| Host | Device support prerequisites | Launch |
| --- | --- | --- |
| Windows 10/11 | Apple Devices or iTunes for USB support, a trusted USB connection, and Developer Mode | Download the Windows release and run `LocationLab.exe`, or use `run.ps1` from PowerShell for source |
| macOS | A trusted USB connection and Developer Mode. The companion uses Apple's developer service library; it does not require Xcode to run its local interface. | `bash ./run.sh` from Terminal |
| Linux | `usbmuxd`, permissions to access the USB device, a trusted connection, and Developer Mode | `bash ./run.sh` from a terminal |

Source launch paths use Python 3.12, install the pinned dependencies into a project-local `.venv`, and open the browser interface on `127.0.0.1`. The Windows release bundles its runtime and dependencies. The device must stay connected to that host while Location Lab controls it.

## Validation and packaging status

Windows is the initial development and validation host, with an unsigned portable build available from [GitHub Releases](https://github.com/qbaman/location-lab/releases). It is not an installer or signed package. macOS and Linux still run from source and need physical-device validation and release builds.

For the upstream device support matrix, see [pymobiledevice3's iOS 17+ tunnel guide](https://github.com/doronz88/pymobiledevice3/blob/master/docs/guides/ios17-tunnels.md). Apple Developer Mode must also be enabled on the test device.

