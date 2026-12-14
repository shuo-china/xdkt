import type { Point } from './Battle';

export const EXPANDED_LONG_EDGE = 200;
export const CROWN_INSET = 7;
export const LIVE_MARKER_CLEARANCE = 10;
export const DEFEATED_MARKER_RADIUS = 5;

export function expandedMapGeometry(map: {width:number; height:number}) {
    const longest = Math.max(map.width, map.height);
    const width = EXPANDED_LONG_EDGE * map.width / longest;
    const height = EXPANDED_LONG_EDGE * map.height / longest;
    const scale = Math.min((width - 2) / map.width, (height - 2) / map.height);
    return {width, height, scale};
}

export function bossMarkersConflict(view: ReturnType<typeof expandedMapGeometry>, left: Point, right: Point,
        gap = LIVE_MARKER_CLEARANCE + DEFEATED_MARKER_RADIUS) {
    const boundX = (view.width / 2 - 1 - CROWN_INSET) / view.scale;
    const boundY = (view.height / 2 - 1 - CROWN_INSET) / view.scale;
    return Math.abs(Math.max(-boundX, Math.min(boundX, left.x)) - Math.max(-boundX, Math.min(boundX, right.x))) * view.scale < gap &&
        Math.abs(Math.max(-boundY, Math.min(boundY, left.y)) - Math.max(-boundY, Math.min(boundY, right.y))) * view.scale < gap;
}
