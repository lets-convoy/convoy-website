// Everything the engine takes from outside, as one global, so games need no modules and still open from a folder.
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { ClusteredLighting } from 'three/addons/lighting/ClusteredLighting.js';
import { FireSimulation } from './fire/src/index.ts';
window.CONVOY_THREE = { THREE, TSL, ClusteredLighting, FireSimulation };
