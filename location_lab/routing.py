"""Optional loopback Valhalla adapter for test routes."""

import json
from http.client import HTTPConnection, HTTPException


def route(body):
    profile = body.get("profile")
    stops = body.get("stops")
    if profile not in ("auto", "pedestrian"):
        raise ValueError("Choose walking or driving.")
    if not isinstance(stops, list) or not 2 <= len(stops) <= 64:
        raise ValueError("Choose 2 to 64 test stops.")
    locations = []
    for stop in stops:
        if not isinstance(stop, dict):
            raise ValueError("Invalid test stop.")
        lat, lon = stop.get("latitude"), stop.get("longitude")
        if not valid(lat, lon):
            raise ValueError("Invalid test stop.")
        locations.append({"lat": lat, "lon": lon})

    # Direct connection only. Never use system proxies or follow redirects.
    connection = HTTPConnection("127.0.0.1", 8002, timeout=8)
    try:
        payload = json.dumps({
            "locations": locations, "costing": profile, "format": "osrm",
            "shape_format": "geojson", "generalize": 0,
        })
        connection.request("POST", "/route", payload, {"Content-Type": "application/json"})
        response = connection.getresponse()
        if response.status != 200:
            raise RuntimeError("Local Valhalla could not route these stops. Check coverage and profile.")
        data = json.loads(response.read(4_000_001))
        if data["code"] != "Ok" or not data["routes"]:
            raise RuntimeError("No route found for these stops.")
        shape = data["routes"][0]["geometry"]
        if shape["type"] != "LineString":
            raise ValueError
        points = []
        for lon, lat in shape["coordinates"]:
            if not valid(lat, lon) or len(points) >= 50000:
                raise ValueError
            point = {"latitude": lat, "longitude": lon}
            if not points or point != points[-1]:
                points.append(point)
        if len(points) < 2:
            raise ValueError
        return points
    except TimeoutError:
        raise RuntimeError("Local Valhalla timed out.") from None
    except (OSError, HTTPException):
        raise RuntimeError("Start Valhalla on 127.0.0.1:8002 and try again.") from None
    except (ValueError, KeyError, TypeError, IndexError, RecursionError):
        raise RuntimeError("Invalid or oversized route from local Valhalla.") from None
    finally:
        connection.close()


def valid(lat, lon):
    return (type(lat) in (int, float) and -90 <= lat <= 90
            and type(lon) in (int, float) and -180 <= lon <= 180)
