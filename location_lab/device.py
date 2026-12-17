"""USB discovery and developer-service location simulation."""

from __future__ import annotations

import asyncio
import logging
import re
import threading
import time
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class DeviceStatus:
    state: str = "starting"
    label: str = "Checking for a device"
    detail: str = "Looking for an iPhone or iPad over USB."
    connected: bool = False
    diagnostic: str | None = None


class DeviceOperationError(RuntimeError):
    def __init__(self, message: str, details: str) -> None:
        super().__init__(message)
        self.details = details


class DeviceBridge:
    """Owns one persistent developer tunnel on a private asyncio loop."""

    def __init__(self) -> None:
        self._status_lock = threading.Lock()
        self._status = DeviceStatus()
        self._thread = threading.Thread(target=self._thread_main, name="location-device", daemon=True)
        self._loop: asyncio.AbstractEventLoop | None = None
        self._task: asyncio.Task[None] | None = None
        self._rsd_tunnel: Any = None
        self._rsd: Any = None
        self._dvt: Any = None
        self._location: Any = None
        self._device_id: str | None = None
        self._name: str | None = None
        self._next_name_check = 0.0
        self._last_error_at = 0.0
        self._simulated_point: tuple[float, float] | None = None
        self._started = threading.Event()
        self._stopping = threading.Event()
        self._thread.start()
        self._started.wait(timeout=3)

    def snapshot(self) -> dict[str, Any]:
        with self._status_lock:
            status = self._status
            point = self._simulated_point
        return {
            "state": status.state,
            "label": status.label,
            "detail": status.detail,
            "connected": status.connected,
            "diagnostic": status.diagnostic,
            "simulation_active": point is not None,
            "simulated_point": {"latitude": point[0], "longitude": point[1]} if point is not None else None,
        }

    def set_location(self, latitude: float, longitude: float) -> None:
        self._submit(self._set_location(latitude, longitude))

    def clear(self) -> None:
        self._submit(self._clear_location())

    def close(self) -> None:
        if self._stopping.is_set():
            return
        self._stopping.set()
        loop = self._loop
        if loop and loop.is_running():
            future = asyncio.run_coroutine_threadsafe(self._shutdown(), loop)
            try:
                future.result(timeout=5)
            except Exception:
                pass
            loop.call_soon_threadsafe(loop.stop)
        self._thread.join(timeout=6)

    def _set_status(
        self,
        state: str,
        label: str,
        detail: str,
        connected: bool = False,
        diagnostic: str | None = None,
    ) -> None:
        with self._status_lock:
            self._status = DeviceStatus(state, label, detail, connected, diagnostic)

    def _submit(self, coroutine: Any) -> None:
        loop = self._loop
        if loop is None or not loop.is_running():
            coroutine.close()
            raise RuntimeError("The device service is starting. Try again in a moment.")
        future = asyncio.run_coroutine_threadsafe(coroutine, loop)
        try:
            future.result(timeout=12)
        except TimeoutError as exc:
            future.cancel()
            raise RuntimeError("The device did not respond in time. Check the cable and unlock the device.") from exc

    def _thread_main(self) -> None:
        loop = asyncio.SelectorEventLoop()
        self._loop = loop
        asyncio.set_event_loop(loop)
        self._task = loop.create_task(self._watch_devices())
        self._started.set()
        try:
            loop.run_forever()
        finally:
            pending = asyncio.all_tasks(loop)
            for task in pending:
                task.cancel()
            if pending:
                loop.run_until_complete(asyncio.gather(*pending, return_exceptions=True))
            loop.close()

    async def _watch_devices(self) -> None:
        try:
            from pymobiledevice3.remote.rsd_tunnel import PreferredRsdTunnel
            from pymobiledevice3.services.dvt.instruments.dvt_provider import DvtProvider
            from pymobiledevice3.services.dvt.instruments.location_simulation import LocationSimulation
            from pymobiledevice3.usbmux import list_devices
        except ImportError:
            self._set_status(
                "setup",
                "Device bridge needs setup",
                "Run run.ps1 to install the device bridge, then restart Location Lab.",
            )
            return

        self._set_status("searching", "Waiting for iPhone or iPad", "Connect it with a data cable and unlock it.")
        while not self._stopping.is_set():
            try:
                devices = await list_devices()
                usb_devices = [device for device in devices if device.is_usb]
                device = usb_devices[0] if usb_devices else None

                if device is None:
                    if self._location is not None:
                        await self._close_session()
                    self._set_status(
                        "disconnected",
                        "Waiting for iPhone or iPad",
                        "Connect it with a data cable, unlock it, and tap Trust if prompted.",
                    )
                elif device.serial != self._device_id or self._location is None:
                    if self._location is not None:
                        await self._close_session()
                    self._set_status("connecting", "Device found", "Opening Apple’s developer location service.")
                    self._device_id = device.serial
                    try:
                        self._rsd_tunnel = PreferredRsdTunnel(serial=device.serial)
                        self._rsd = await self._rsd_tunnel.__aenter__()
                        self._dvt = DvtProvider(self._rsd)
                        await self._dvt.__aenter__()
                        self._location = LocationSimulation(self._dvt)
                        await self._location.__aenter__()
                    except Exception as exc:
                        await self._close_session()
                        self._device_id = device.serial
                        diagnostic = _diagnostic_message(exc, device.serial)
                        logging.error(
                            "Developer-service connection failed (%s): %s",
                            type(exc).__name__,
                            diagnostic,
                        )
                        self._set_status(
                            "needs-setup",
                            "Device found, developer service unavailable",
                            _friendly_device_error(exc),
                            diagnostic=diagnostic,
                        )
                        self._last_error_at = time.monotonic()
                if self._location is not None and device is not None:
                    if time.monotonic() >= self._next_name_check:
                        self._name = await _read_usb_name(device.serial) or self._name
                        self._next_name_check = time.monotonic() + (60 if self._name else 12)
                    self._set_status(
                        "ready",
                        self._name or "Device ready",
                        f"Developer location service connected ({self._rsd.product_version}).",
                        True,
                    )
            except Exception as exc:
                diagnostic = _diagnostic_message(exc, self._device_id or "")
                if self._location is not None:
                    await self._close_session()
                self._device_id = None
                self._set_status(
                    "usbmux-unavailable",
                    "Waiting for Apple device support",
                    "Install or update Apple Devices for Windows, reconnect the cable, and unlock the device.",
                    diagnostic=diagnostic,
                )
            await asyncio.sleep(4 if time.monotonic() - self._last_error_at > 4 else 8)
        await self._close_session()

    async def _set_location(self, latitude: float, longitude: float) -> None:
        if self._location is None:
            raise RuntimeError("Connect and unlock an iPhone or iPad, then enable Developer Mode in Settings.")
        try:
            await self._location.set(latitude, longitude)
            with self._status_lock:
                self._simulated_point = (latitude, longitude)
        except Exception as exc:
            await self._close_session()
            diagnostic = _diagnostic_message(exc, self._device_id or "")
            self._set_status(
                "needs-setup",
                "Device connection interrupted",
                _friendly_device_error(exc),
                diagnostic=diagnostic,
            )
            raise DeviceOperationError(_friendly_device_error(exc), diagnostic) from exc

    async def _clear_location(self) -> None:
        if self._location is None:
            raise RuntimeError("Connect an iPhone or iPad before stopping location simulation.")
        try:
            await self._location.clear()
            with self._status_lock:
                self._simulated_point = None
        except Exception as exc:
            await self._close_session()
            diagnostic = _diagnostic_message(exc, self._device_id or "")
            self._set_status(
                "needs-setup",
                "Device connection interrupted",
                _friendly_device_error(exc),
                diagnostic=diagnostic,
            )
            raise DeviceOperationError(_friendly_device_error(exc), diagnostic) from exc

    async def _close_session(self) -> None:
        for resource in (self._location, self._dvt, self._rsd_tunnel):
            if resource is not None:
                try:
                    await resource.__aexit__(None, None, None)
                except Exception:
                    pass
        self._location = None
        self._dvt = None
        self._rsd_tunnel = None
        self._rsd = None
        self._name = None
        self._next_name_check = 0.0

    async def _shutdown(self) -> None:
        await self._close_session()


async def _read_usb_name(serial: str) -> str | None:
    from pymobiledevice3.lockdown import create_using_usbmux

    try:
        async with asyncio.timeout(3):
            async with await create_using_usbmux(serial=serial, connection_type="USB", autopair=False) as client:
                name = await client.get_value(key="DeviceName")
                if isinstance(name, str) and name.strip():
                    return name.strip()
    except Exception:
        # A locked device can temporarily withhold its name while simulation still works.
        pass
    return None


def _friendly_device_error(error: Exception) -> str:
    message = str(error).lower()
    if "developer mode" in message or "developer image" in message or "image" in message:
        return "Enable Developer Mode in Settings, restart the device if asked, then reconnect it."
    if "pair" in message or "trust" in message:
        return "Unlock the device and tap Trust This Computer. If needed, reconnect the cable."
    if any(version in message for version in ("17.0", "17.1", "17.2", "17.3")):
        return "The first device bridge targets iOS/iPadOS 17.4 or later with Developer Mode enabled."
    return "Apple's developer service could not start. Check pairing and Developer Mode, then reconnect the device."


def _diagnostic_message(error: Exception, device_id: str) -> str:
    message = str(error)
    if device_id:
        message = message.replace(device_id, "[device-id]")
    message = re.sub(r"(?i)\b[0-9a-f]{8}-[0-9a-f]{16}\b|\b[0-9a-f]{40}\b", "[device-id]", message)
    message = re.sub(r"(?i)C:\\Users\\[^\\\s]+", "[user-path]", message)
    return message or "No additional details."

