import json
import unittest
from unittest.mock import patch

from location_lab.routing import route


class RoutingTests(unittest.TestCase):
    def setUp(self):
        self.http = self.enterContext(patch("location_lab.routing.HTTPConnection"))
        self.connection = self.http.return_value
        self.response = self.connection.getresponse.return_value
        self.response.status = 200
        self.body = dict(profile="auto", stops=[
            dict(latitude=1, longitude=2, label="ignored"), dict(latitude=3, longitude=4)
        ])

    def shape(self, coords):
        geometry = dict(type="LineString", coordinates=coords)
        self.response.read.return_value = json.dumps(dict(code="Ok", routes=[dict(geometry=geometry)]))

    def test_geometry_and_payload(self):
        self.shape([[2, 1], [2, 1], [4, 1], [4, 3]])
        for profile in ("auto", "pedestrian"):
            self.body["profile"] = profile
            result = route(self.body)
            self.assertEqual(len(result), 3)
            self.assertEqual(result[1], dict(latitude=1, longitude=4))
            self.http.assert_called_with("127.0.0.1", 8002, timeout=8)
            method, path, payload, _ = self.connection.request.call_args.args
            self.assertEqual((method, path), ("POST", "/route"))
            data = json.loads(payload)
            self.assertEqual(data["costing"], profile)
            self.assertEqual(data["locations"], [dict(lat=1, lon=2), dict(lat=3, lon=4)])

    def test_input_rejected_before_request(self):
        for change in [dict(profile="bike"), dict(stops=[]), dict(stops=[{}, {}])]:
            with self.assertRaises(ValueError):
                route(self.body | change)
        self.http.assert_not_called()

    def test_bad_shapes(self):
        for point in [[1, 91], [181, 0], [0, False], [0], [0, 0], [0, float("nan")]]:
            self.shape([[0, 0], point])
            with self.assertRaises(RuntimeError):
                route(self.body)

    def test_fail_closed(self):
        for body in [b"bad", b'{"code":"NoRoute"}', b'{"code":"Ok","routes":[]}']:
            self.response.read.return_value = body
            with self.assertRaises(RuntimeError):
                route(self.body)
        self.response.status = 302
        with self.assertRaises(RuntimeError):
            route(self.body)
        self.connection.getresponse.side_effect = TimeoutError
        with self.assertRaisesRegex(RuntimeError, "timed out"):
            route(self.body)
