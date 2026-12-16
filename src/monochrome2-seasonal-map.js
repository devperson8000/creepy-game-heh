import {createNewYearEvent} from './monochrome2-newyear-event.js';
import {createMapFestive} from './monochrome2-festive-map.js';
import {syncSeasonClock} from './monochrome2-seasonal.js';

/** Everything seasonal in the Monochrome 2 map, behind one update() and one dispose(). */
export function createMonochrome2Seasonal({world,root,reduced=()=>false}){
 void syncSeasonClock();
 const event=createNewYearEvent({root,reduced}),festive=createMapFestive({world,event,reduced});
 let previous=performance.now();
 return {
  festive,event,
  update(time,player){const now=performance.now(),dt=Math.min(.1,(now-previous)/1000);previous=now;event.update();festive.update(time,dt,player);},
  dispose(){festive.dispose();event.dispose();}
 };
}
