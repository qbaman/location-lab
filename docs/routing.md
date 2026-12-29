# Road and path playback

This source feature requires a separate local [Valhalla](https://github.com/valhalla/valhalla) service for walking and driving. The v0.4.0 download only supports straight lines.

## Set up the router

Run a trusted Valhalla instance on 127.0.0.1 port 8002. For example, with a working Docker engine using Linux containers, run this in PowerShell or a Mac/Linux shell for a small public Andorra test region. The first run downloads the image and regional data and builds routing tiles. Allow time and disk space for that build.

```sh
docker run -d --name lab-router -p 127.0.0.1:8002:8002 -v lab-tiles:/custom_files -e tile_urls=https://download.geofabrik.de/europe/andorra-latest.osm.pbf ghcr.io/valhalla/valhalla-scripted:latest
docker logs -f lab-router
```

Leave the log display with Ctrl+C once ready. Use `docker stop lab-router` and `docker start lab-router` between sessions. See the [official container guide](https://github.com/valhalla/valhalla/blob/master/docker/README.md) for other regions and updates.

## Preview and test

1. Launch Location Lab from source. Select **Route** and add 2–64 public or synthetic test stops inside the loaded region, for example two intersections in Andorra la Vella.
2. Select **Local Valhalla · Walk** or **Local Valhalla · Drive** and click **Preview route**. Check the path and distance before playing. The router can snap stops onto nearby accessible paths. Editing stops or changing profiles requires another preview.
3. Connect a development device to play. Speed presets and the slider control simulated speed independently of the path. The estimate covers the whole path at the selected speed. Stop requests GPS restoration. Completion holds the last position until cleared.

Cancel discards the preview even if the router is still computing. For errors check the service, region, distance and profile. Try closer stops for oversized routes. Select **Straight lines** explicitly to connect stops directly without routing.

## Privacy and licences

Preview posts only the stops and routing options to the local [route API](https://valhalla.github.io/valhalla/api/route/api-reference/). No hosted routing account or API key is used. Keep the router local and check its logs and retention settings. Map tiles, place searches and local simulation history have [separate privacy considerations](map-and-privacy.md).

Valhalla is MIT licensed and installed separately. Routing data in the example is © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the ODbL via [Geofabrik](https://download.geofabrik.de/). Preserve attribution and review redistribution obligations before sharing data or derived databases.

## Development checks

Run `python -m unittest discover` from the repository root. The optional `python -m tests.smoke` requires Playwright for Python and Chromium. It runs the launcher with a test bridge and fixture router in headless Chromium, blocking external browser requests. The optional `--local` flag instead requires a dedicated synthetic Valhalla graph on port 8002 with a residential way through (longitude, latitude) points (0,0), (.001,0), (.001,.001), (.002,.001), (.002,.002).
