# Road-aware routing plan

## The problem

The current route player interpolates between two coordinates as a straight line. That is why a route can pass through buildings, blocks, or places where a person or car cannot travel. A road-aware route needs a routing engine to snap stops to a suitable street/path and return the ordered path geometry. Location Lab can then play coordinates along that geometry at the chosen speed.

Walking and driving need different routing profiles. The mode should be an explicit choice; speed alone does not say whether the route should use sidewalks/footpaths or car roads. If routing is unavailable, the app should report the problem instead of silently drawing a straight route.

## Available approaches

| Approach | Benefits | Costs and privacy |
| --- | --- | --- |
| **Local Valhalla service (recommended for the privacy-first build)** | Open-source routing engine; supports automobile and pedestrian costing; route requests can stay on the PC. | Requires installing/running a local service and generating routing tiles from an OpenStreetMap region extract. It adds storage, memory, setup, and map-update work. The Valhalla project recommends Docker for local/server use. |
| **Local OSRM service** | Open-source, self-hostable, returns route geometry, and has prepared profiles including car and foot. | Profiles are selected when the routing graph is prepared, so walking and driving need the appropriate local data setup. Still requires a local service and regional OSM data. |
| **Hosted routing API** | Fastest setup; providers offer hosted road routing and multiple travel profiles. | Route stops leave the PC and go to the chosen provider. API keys, quotas, terms, service availability, and provider privacy policies matter. The app must disclose this and require explicit configuration/consent. |
| **Public demo endpoint** | Convenient for a quick prototype. | Not a dependable product backend. Capacity, usage rules, and availability are controlled by another organization; it is a poor silent default for private routes. |

## Candidate references

- [Valhalla route API](https://valhalla.github.io/valhalla/api/route/api-reference/) documents local requests, automobile `auto` costing, and pedestrian routing.
- [Valhalla project](https://github.com/valhalla/valhalla) documents its open-source engine and local Docker approach.
- [OSRM HTTP API](https://project-osrm.org/docs/v26.5.0/http) documents route geometry and the profile that determines car, bicycle, or foot behavior.
- [GraphHopper Routing API](https://docs.graphhopper.com/openapi/routing) documents route points, profile selection, snapping behavior, and an API key for its hosted service.
- [openrouteservice directions profiles](https://giscience.github.io/openrouteservice/api-reference/endpoints/directions/) documents hosted walking/driving profiles and the self-hosted option.

## Proposed implementation

1. Use Valhalla as the local-first route engine for a consistent walking/driving implementation.
2. Add an explicit **Walk** or **Drive** route profile, separate from the simulated movement speed.
3. Send the clicked stops to the local router, snap them to allowed walkable/drivable paths, and draw the returned road geometry on the map.
4. Play the route by distance along that geometry, emit smooth coordinates at controlled intervals, and calculate route distance and ETA from the routed result.
5. Keep a straight-line option only as an explicit mode. Never silently fall back to it if the requested road route fails.
6. Make map tile traffic and routing traffic separate privacy disclosures. A hosted provider can be an optional advanced choice later, after the local path is working.

## Current state

No routing provider is configured yet. The current alpha still plays straight-line segments. We are choosing an implementation that makes the route follow streets without sending private route coordinates to a third party by default. See the [roadmap](roadmap.md) and [FAQ](FAQ.md) for status.
