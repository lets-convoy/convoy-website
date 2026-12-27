# Where the real trails come from

The stages in No Way Back whose `id` ends in `-trail` follow real ones. Their routes and heights are public map data, fetched on December 26, 2026.

> Real routes from the U.S. Geological Survey, National Geospatial Program (The National Map and 3DEP), the U.S. Forest Service and the National Park Service. Utah routes: UGRC SGID (data modified), CC BY 4.0. Simplified and rescaled for a game. Not for navigation, and not endorsed by any agency.

| Stages | Route from |
| --- | --- |
| Elephant Hill | [The National Map](https://www.usgs.gov/programs/national-geospatial-program/national-map) (National Park Service), and Utah Roads for a gap |
| Long Canyon, Fins and Things, Poison Spider Mesa | [Utah Roads](https://gis.utah.gov/), State Geographic Information Datasource, Utah Geospatial Resource Center (UGRC) |
| Imogene Pass, Ophir Pass, Black Bear Pass, Slate River, Medano Creek, Red Cone, Rubicon Springs, Dusy Ershim | The National Map, which gathers roads and trails from the U.S. Forest Service, National Park Service, Census Bureau, Bureau of Land Management and state parks |
| Engineer Pass, Hagerman Pass, part of Slate River | [U.S. Forest Service roads](https://data.fs.usda.gov/geodata/) |

Every height is from the USGS [3D Elevation Program](https://www.usgs.gov/3d-elevation-program).

## What we changed

Each stage is a stretch of about two miles, redrawn as straights and round bends at its real size. The tightest hairpins are opened up so a truck gets round. Gentle trails have their hills made up to twice as tall. Rivers, jumps, weather, narrow places and everything lying on the road are made up, and some trails run in the direction that makes the better race.

## Rockfall's mountains

The ground in Rockfall (`games/rockfall/land.js`) is real: heights around Imogene Pass, Black Bear Pass and Ophir Pass, Colorado, from the U.S. Geological Survey's [3D Elevation Program](https://www.usgs.gov/3d-elevation-program), by way of the [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) on AWS (Mapzen), fetched on December 27, 2026. Each trail is No Way Back's copy of the real one, above, turned and moved until its heights matched the ground. It was cut to a square of about 900 m and turned so that downhill is ahead. Around each crossing the ground is reshaped into a bowl with a way in from uphill, and the cliff and its trail above them are made up. The side by sides, their tracks and the trees are made up.

## The Utah data

The routes for the Utah stages are derived from the UGRC SGID under the [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) license, and changed as above. UGRC asks that its disclaimer goes with the data:

> The data, including but not limited to geographic data, tabular data, and analytical data, are provided “as is” and “as available”, with no guarantees relating to the availability, completeness, or accuracy of data, and without any express or implied warranties.
>
> These data are provided as a public service for informational purposes only. You are solely responsible for obtaining the proper evaluation of a location and associated data by a qualified professional. UGRC reserves the right to change, revise, suspend or discontinue published data and services without notice at any time.
>
> Neither UGRC nor the State of Utah are responsible for any misuse or misrepresentation of the data. UGRC and the State of Utah are not obligated to provide you with any maintenance or support. The user assumes the entire risk as to the quality and performance of the data. You agree to hold the State of Utah harmless for any claims, liability, costs, and damages relating to your use of the data. You agree that your sole remedy for any dissatisfaction or claims is to discontinue use of the data.
