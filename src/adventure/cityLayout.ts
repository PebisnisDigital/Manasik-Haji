import type {Rect} from './districtModel.ts';
// Closely spaced two-storey mission blocks, with an open central circulation plaza.
export const CITY_BOUNDS={minX:-65,maxX:65,minZ:-49,maxZ:49};
export const CITY_LAYOUT=[[-11,37,Math.PI],[11,37,Math.PI],[33,37,Math.PI],[53,11,-Math.PI/2],[53,-11,-Math.PI/2],[33,-37,0],[11,-37,0],[-11,-37,0],[-33,-37,0],[-53,-11,Math.PI/2],[-53,11,Math.PI/2],[-33,37,Math.PI]] as const;
export const CITY_ROADS:readonly Rect[]=[
 ...[-20,20].map(z=>({x:0,z,w:74,d:7})),
 ...[-36,36].map(x=>({x,z:0,w:7,d:40})),
];
export const CITY_BOARD_POINT={x:0,z:0} as const;
export const CITY_BOARD_SPAWN={x:0,z:6.1} as const;
export const SOUVENIR_POSITION={x:18,z:-5} as const;
export const MISSION_BUILDING_HEIGHT=8.4;
export const SOUVENIR_BUILDING_HEIGHT=10;
export const CITY_BUILDING_FLOORS=2;
