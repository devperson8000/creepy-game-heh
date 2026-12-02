/**
 * Clean launch build. `npm run build:launch` sets VITE_CLEAN_LAUNCH=1, and the bundle then ships only what a player
 * sees: no /testmonochrome2 lab, no /testlaunch control, no launch-rehearsal banner or pretend clock, no second-player
 * rig test controls. The normal `npm run build` keeps all of those for testing.
 */
export const CLEAN_LAUNCH=import.meta.env?.VITE_CLEAN_LAUNCH==='1';
