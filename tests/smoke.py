"""Run from the project root with python -m tests.smoke (requires Playwright)."""

import runpy
import shutil
import sys
from unittest.mock import patch

from playwright.sync_api import sync_playwright, expect

from location_lab import server


class Bridge:
    def __init__(self):
        self.samples = []
        self.active = False

    def snapshot(self):
        return dict(connected=True, state="connected", label="Test", detail="Test",
                    simulation_active=self.active,
                    simulated_point=dict(latitude=.001, longitude=.001))

    def set_location(self, latitude, longitude):
        self.active = True
        self.samples.append((latitude, longitude))

    def clear(self):
        self.active = False

    def close(self):
        pass


def smoke(app):
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        page = browser.new_page()
        page.set_default_timeout(5000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        origin = f"http://127.0.0.1:{app.server_port}"
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin + "/") else r.abort())
        page.goto(origin)
        page.click("#currentLocationButton")
        page.click("#routeMode")
        page.select_option("#routeProfile", "pedestrian")
        box = page.locator("#mapViewport").bounding_box()
        for delta in (-47, 47):
            page.mouse.click(box["x"] + box["width"]/2 + delta, box["y"] + box["height"]/2 - delta)
        play = page.locator("#startRouteButton")
        expect(play).to_be_disabled()
        for profile in ("pedestrian", "auto"):
            page.select_option("#routeProfile", profile)
            expect(play).to_be_disabled()
            page.click("#previewRoute")
            expect(play).to_be_enabled()
            assert len(page.get_attribute("#routeLine", "points").split()) == 5
            print(profile, page.inner_text("#routeDistance"))
        play.click()
        page.wait_for_timeout(650)
        page.click('[data-speed="100"]')
        page.wait_for_timeout(850)
        play.click()
        expect(page.locator("#routeProfile")).to_be_enabled()
        samples = app.bridge.samples
        assert not app.bridge.active and len(samples) >= 4
        assert samples[-1][1] - samples[0][1] > .0001
        assert all(abs(lat) < .00001 for lat, lon in samples)
        page.click("#undoStopButton")
        expect(play).to_be_disabled()
        page.click("#clearRouteButton")
        expect(page.locator("#routeCount")).to_have_text("0")
        page.select_option("#routeProfile", "")
        page.mouse.click(box["x"] + 100, box["y"] + 100)
        page.mouse.click(box["x"] + 103, box["y"] + 100)
        play.click()
        expect(page.locator("#routeProfile")).to_be_enabled()
        assert app.bridge.active
        page.click("#clearRouteSimulationButton")
        expect(page.locator("#clearRouteSimulationButton")).to_be_disabled()
        assert not app.bridge.active
        assert not errors, errors
        browser.close()
    return True


def fixture(body):
    return [dict(latitude=y/1000, longitude=x/1000)
            for x, y in [(0, 0), (1, 0), (1, 1), (2, 1), (2, 2)]]


if __name__ == "__main__":
    router = server.build_route if "--local" in sys.argv else fixture
    with patch.multiple(server, DeviceBridge=Bridge, _run_native_window=smoke,
                        _configure_logging=lambda: None, build_route=router), \
            patch.object(sys, "argv", ["launcher", "--port", "0"]):
        runpy.run_path("packaging/launcher.py", run_name="__main__")
