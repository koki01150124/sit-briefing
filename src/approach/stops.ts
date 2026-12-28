/** Watching posts on the way: the station, and where the camera hangs: metres before it along the line, to the side, up; metres along the line it looks at. */
export const CAMS = [
	{file: 'kosugi', name: 'MUSASHI-KOSUGI', lat: 35.5766, lon: 139.6596, back: -230, side: 60, up: 62, look: 60},
	{file: 'yokohama', name: 'YOKOHAMA', lat: 35.4657, lon: 139.6223, back: 210, side: -75, up: 58, look: -40},
	{file: 'ofuna', name: 'OFUNA', lat: 35.3535, lon: 139.5312, back: -200, side: -80, up: 48, look: 50},
	{file: 'fujisawa', name: 'FUJISAWA', lat: 35.3386, lon: 139.4873, back: 190, side: -55, up: 66, look: -20},
] as const;
