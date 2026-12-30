import { clearOfBranches, walkSections, walkOffset, type Bend } from './BranchPaths';
import { StreetShadows } from './StreetShadows';
import RAPIER from '@dimforge/rapier3d-compat';
import { PlayerConfig } from '../../player/PlayerConfig';
import { envModels } from './EnvModels';
import { cityModels, paintMaterial } from './CityModels';
import * as THREE from 'three';
import { Quality } from '../../core/Quality';
import { TrafficLightFx } from './TrafficLightFx';
import type { LevelContext, TimeOfDay, WeatherMode } from '../Level';
import { CITY, CITY_LAYOUT, districtAt, FACE_VEC } from './CityData';
import { inRiverChannel } from './CityRiver';
import { charGroundY, groundY, roadGroundY } from './CityTerrain';
import { box, merge, sph } from './ColorMesh';
import { bicycleGeo, scooterGeo, vehicleMaterial } from './Scooter';
import { buildModernVehicle } from './ModernVehicles';
import { buildBusWrapGeometry } from './CityBrands';
import { Clip, Crowd, CrowdConfig, VARIANT_COUNT, crowdColor, drawPose, newPose, packLook, randomLook, stepPose, type PoseState } from './Crowd';

/**
 * PACKAGE D6 L14: a living Kota Botanica. Ambient, NON-interactive people and traffic: pedestrians on the sidewalks, children
 * playing in the parks and school fields (chasing, kicking a ball, hopping), bicycles, motorbikes and cars in the lanes of the road
 * network of `CITY_LAYOUT.roads`.
 *
 *  - Nearby agents have kinematic colliders. Traffic and pedestrians brake and wait for Glen.
 *  - Cheap: ONE InstancedMesh per vehicle kind (no shadow casting), per-instance colour. People (walkers, children, bystanders) are
 *    animated Quaternius models drawn by the shared `Crowd` (GPU-skinned, baked clips, one draw call per body variant, see Crowd.ts).
 *    Only agents within `simRadius` of the player are simulated (at most `maxSim`), the rest stay frozen where they are;
 *    only those within `showRadius` and inside the camera frustum are written to the instance buffers.
 *  - No per-frame allocation: all state lives in plain preallocated objects and typed arrays.
 * Placement is derived from the city layout with the seeded generator (same crowd on every run).
 */
export const LifeConfig = {
  /** Agents closer than this to the player are simulated (m); the others are frozen. */
  simRadius: 70,
  /** Hard cap of simulated agents per frame. */
  maxSim: 120,
  /** Agents closer than this (and in view) are drawn (m). */
  showRadius: 48,
  /** Preserve mid-distance sidewalk activity on the low tier. */
  walkerViewLow: 42,
  cars: 56,
  motos: 30,
  bikes: 30,
  walkers: 250,
  /** People standing about (shop fronts, plaza). */
  idlers: 50,
  /** A vehicle stops this far in front of Glen (m), and starts braking `brakeDist` further out. */
  carStopGap: 3.2,
  brakeDist: 9,
  /** Lateral half width (m) of Glen's "in my lane" box. */
  laneHalf: 2.1,
  /** Walkers wait when Glen is within this distance ahead (m). */
  walkerGap: 1.5,
  /** Gap kept to the vehicle in front (m). */
  followGap: 4.5,
  carSpeed: [5.5, 7.5],
  /** Traffic lights on the main crossings (s): green and yellow time of one road, then everything red for a moment, then the other road. */
  lights: { green: 9, yellow: 1.6, allRed: 1.2, /** stop line before the crossing centre (m) = main road half width + this */ stopLine: 1.2, /** car brakes to rest this far before the line (m) */ margin: 0.4 },
  motoSpeed: [7, 9],
  bikeSpeed: [2.8, 3.8],
  walkSpeed: [1.0, 1.6],
} as const;

/** Footprint of a person (m, scale 1) used for the collider: unchanged from the old toy walker so the blocking feel stays the same. */
const PED_BOX = new THREE.Box3(new THREE.Vector3(-0.3027, 0.0148, -0.2212), new THREE.Vector3(0.3027, 1.345, 0.2249));

/**
 * Car models of public/env/cars/cars.glb (scripts/build-cars.mjs, Quaternius CC0): one InstancedMesh each. `weight` = share of the
 * cars on every lane; All cars drive on the main roads. A missing file keeps the single old car.
 */
const CAR_MODELS = [
  { name: 'car_n1', weight: 5, max: 40 },
  { name: 'car_n2', weight: 5, max: 40 },
  { name: 'car_suv_q', weight: 4, max: 40 },
  { name: 'car_sports', weight: 3, max: 30 },
  { name: 'car_taxi_q', weight: 3, max: 30 },
  { name: 'bus_city', weight: 1, max: 12 },
  { name: 'bus_school', weight: 1, max: 12 },
] as const;
const SIDE = { main: { off: 2.5, walk: 6.5 }, local: { off: 1.75, walk: 4.75 } } as const;

// ---- Data -------------------------------------------------------------------------------------------------------------------

/** A straight lane along one axis: `ax` x means it runs along x at z = `c`. */
interface Lane {
  bends?: Bend[];
  ax: 'x' | 'z';
  /** Fixed world coordinate of the lane centre line (already including the side offset). */
  c: number;
  a0: number;
  a1: number;
  dir: 1 | -1;
  main: boolean;
  /** Signalised crossings on this lane: position along the lane axis and the junction index. */
  stops: { pos: number; ix: number }[];
  /** Opposite-direction legal lane on the other side of the same road (used for legal U-turns at local street ends). */
  twin?: Lane;
  /** Live list of vehicles currently travelling in this lane (used for exact collision-free following). */
  vehicles: Agent[];
}

interface Agent {
  /** 0 car, 1 moto, 2 bike, 3 walker, 4 kid. */
  kind: number;
  /** Cars: index into CAR_MODELS (which InstancedMesh draws it, whose box is its collider). */
  model: number;
  /** Distance rolled (m): turns the wheels. */
  roll: number;
  /** True while Glen rides on the roof (set by the collider sync): the car does not brake for him then. */
  carrying?: boolean;
  /** Half length (m) of a vehicle: followers and the stop in front of Glen keep this much more room for long buses. */
  half: number;
  body?: RAPIER.RigidBody;
  placed?: boolean;
  lane: Lane | null;
  /** Position along the lane axis (vehicles, walkers). */
  s: number;
  v: number;
  cruise: number;
  /** Index of the vehicle ahead in the same lane (or -1). */
  leader: number;
  /** World x, z, yaw, hop height, anim phase / amplitude (written by `place`). */
  x: number;
  z: number;
  yaw: number;
  y: number;
  phase: number;
  color: number;
  /** Scale (x, y, z). */
  sx: number;
  sy: number;
  sz: number;
  /** Walker: lateral jitter. Kid: play mode data. */
  jit: number;
  mode: number;
  cx: number;
  cz: number;
  r: number;
  w: number;
  a0: number;
  /** Kid ball game: index of the ball (or -1). */
  ball: number;
  /** People: body variant and look (see Crowd), the clip wanted with its ground speed, the clip playing and its cycle fraction, the clip fading out. */
  variant: number;
  /** Visual size factor of a person (children are drawn a bit smaller than their collider scale says). */
  vs: number;
  look: number;
  want: number;
  spd: number;
  clip: number;
  ct: number;
  pclip: number;
  pct: number;
  bl: number;
  /** Drawn yaw (follows `yaw` smoothly; 99 = not placed yet). */
  ryaw: number;
  greetUntil: number;
  /** Local lane turn angle (radians). */
  turn: number;
  /** True while temporarily disappeared at a map edge waiting for clear entry. */
  hidden?: boolean;
  /** Seconds spent nearly stopped (anti-gridlock timer). */
  stuckT?: number;
  /** Battle reaction: 0 normal, 1 running away, 2 watching from a distance, 3 walking back. `ox`/`oz` is the offset from the usual place. */
  flee: number;
  ox: number;
  oz: number;
  /** Unit direction away from the fight (set when fleeing starts) and the stand-off distance wanted (m). */
  ux: number;
  uz: number;
  off: number;
}

/** What BattleMode tells the city (see `CityLife.battle`). */
export interface CityBattle {
  /** The fight's centre. */
  x: number;
  z: number;
  /** People closer than this to the centre run away (m); they stop `watchR` from it and watch. */
  fleeR: number;
  watchR: number;
  /** Vehicles closer than this stop (m). */
  stopR: number;
}

interface Ball {
  x: number;
  z: number;
  y: number;
}

function rngFor(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Straight stretches of road (centre line, along-range), letting main highways run cleanly across every flyover to the island rim. */
function roadLines(): { ax: 'x' | 'z'; c: number; a0: number; a1: number; main: boolean }[] {
  const out: { ax: 'x' | 'z'; c: number; a0: number; a1: number; main: boolean }[] = [];
  const lim = CITY.playHalf - 6;
  for (const r of CITY_LAYOUT.roads) {
    const alongX = r.x1 - r.x0 > r.z1 - r.z0;
    const c = alongX ? (r.z0 + r.z1) / 2 : (r.x0 + r.x1) / 2;
    let a0 = Math.max(-lim, alongX ? r.x0 : r.z0);
    let a1 = Math.min(lim, alongX ? r.x1 : r.z1);
    // Keep Bukit Lab forest cell (x > 42, z < -42) free of local traffic while letting BOTH main highways cross their flyovers!
    if (!r.main && alongX && c < -42) a1 = Math.min(a1, 42);
    if (!r.main && !alongX && c > 42) a0 = Math.max(a0, -42);
    if (a1 - a0 < 30) continue;
    out.push({ ax: alongX ? 'x' : 'z', c, a0, a1, main: r.main });
  }
  return out;
}

/** Palette of car / clothes colours (district colours first, then some plain ones). */
const PALETTE = [0xff8fb1, 0x4dabf7, 0xf2b632, 0xff9f43, 0x2ec4b6, 0xe8577e, 0x7bc96f, 0xf4f1ea, 0xd9432f, 0x8e7cc3];

// ---- Models (facing +Z, feet at y = 0; white vertex colour = tinted by the instance colour) -----------------------------------

const W = 0xffffff;
const DARK = 0x2b2a33;

/** Car: tinted body and cabin, dark windows and wheels, light lamps. About 110 triangles. Stretched into a van by the instance scale. */
function carGeo(): THREE.BufferGeometry {
  return merge([
    { g: box(1.5, 0.5, 3.4), c: W, p: [0, 0.5, 0] },
    { g: box(1.34, 0.46, 1.8), c: W, p: [0, 0.98, -0.2] },
    { g: box(1.38, 0.3, 1.5), c: 0x9fd6f2, p: [0, 1.0, -0.2] },
    { g: box(1.36, 0.06, 1.9), c: W, p: [0, 1.24, -0.2] },
    { g: box(0.22, 0.5, 0.56), c: DARK, p: [0.78, 0.25, 1.0] },
    { g: box(0.22, 0.5, 0.56), c: DARK, p: [-0.78, 0.25, 1.0] },
    { g: box(0.22, 0.5, 0.56), c: DARK, p: [0.78, 0.25, -1.0] },
    { g: box(0.22, 0.5, 0.56), c: DARK, p: [-0.78, 0.25, -1.0] },
    { g: box(0.3, 0.14, 0.06), c: 0xfff2b0, p: [0.5, 0.58, 1.72] },
    { g: box(0.3, 0.14, 0.06), c: 0xfff2b0, p: [-0.5, 0.58, 1.72] },
    { g: box(0.3, 0.12, 0.06), c: 0xd9432f, p: [0.5, 0.58, -1.72] },
    { g: box(0.3, 0.12, 0.06), c: 0xd9432f, p: [-0.5, 0.58, -1.72] },
  ]);
}

// ---- The system -----------------------------------------------------------------------------------------------------------------

export class CityLife {
  private readonly agents: Agent[] = [];
  private readonly vehicleAgents: Agent[] = [];
  private readonly walkerAgents: Agent[] = [];
  private readonly lanes: Lane[] = [];
  private readonly balls: Ball[] = [];
  private readonly cars: THREE.InstancedMesh;
  private readonly motos: THREE.InstancedMesh;
  private readonly bikes: THREE.InstancedMesh;
  private readonly peds: THREE.InstancedMesh;
  private readonly ballMesh: THREE.InstancedMesh;
  private readonly busWrap: THREE.InstancedMesh | null = null;
  private readonly meshes: THREE.InstancedMesh[];
  /** Bounding box of every car model (index = Agent.model); the first one is the old single car. */
  private readonly shadows: StreetShadows;
  private readonly trafficFx: TrafficLightFx;
  private readonly axles: { front: number; rear: number; bottom: number; track: number }[] = [];
  private readonly carBoxes: THREE.Box3[] = [];
  /** Main crossings with traffic lights, and one light per approach (position, yaw, the junction and the axis of the traffic it serves). */
  private readonly junctions: { x: number; z: number }[] = [];
  private readonly lightDefs: { x: number; z: number; yaw: number; ix: number; ax: 'x' | 'z' }[] = [];
  /** Non-low-poly traffic police officers (rigged Crowd characters) directing traffic at the 4 main intersections. */
  private readonly officers: { x: number; z: number; ix: number; yaw: number; pose: PoseState }[] = [];
  private readonly officerLook = packLook(1, crowdColor(0x1b3668), crowdColor(0x142038), crowdColor(0x1a1a1a));
  private lampState: THREE.InstancedBufferAttribute | null = null;
  /** Test hook: every signal shows green (other tests of the traffic should not wait at a red light). */
  private testGreen = false;
  /** Rolled-distance attribute per car mesh (same index as `meshes`); null where the mesh has no spinning wheels. */
  private readonly rollOf: (THREE.InstancedBufferAttribute | null)[] = [];
  private readonly frustum = new THREE.Frustum();
  private readonly pv = new THREE.Matrix4();
  private readonly sphere = new THREE.Sphere();
  private readonly tc = new THREE.Color();
  private t = 0;
  /** A boss arena: nobody of the city life is drawn inside this circle (they carry no colliders, so they would drive through the fight). */
  clearZone: { x: number; z: number; r: number } | null = null;
  /**
   * A fight is on (BattleMode): pedestrians, children and bystanders nearby run away (a cheerful "Awas!"), then watch from a distance
   * and cheer when a star breaks; vehicles near it stop. Null: normal life; everyone walks back.
   */
  battle: CityBattle | null = null;
  setBattle(b: CityBattle | null): void {
    this.battle = b;
    this.shouts = 0;
  }
  /** Shout bubbles ("Awas!", "Hore!") are handed to the UI: world position and the word. */
  onShout: ((x: number, y: number, z: number, text: string) => void) | null = null;
  private cheerLeft = 0;
  private shoutGap = 0;
  private shouts = 0;
  /** Counters for tests. */
  fleeing = 0;
  watching = 0;
  simulated = 0;
  shown = 0;
  stopped = 0;
  readonly counts: number[] = [0, 0, 0, 0, 0];

  constructor(private readonly ctx: LevelContext, private readonly crowd: Crowd, busWrapMaterial?: THREE.Material) {
    const rnd = rngFor(CITY.seed ^ 0x11fe);
    const pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)];
    const range = (r: readonly [number, number]): number => r[0] + rnd() * (r[1] - r[0]);
    const lines = roadLines();
    // Sculpted rounded modern cars and buses (Astro Bot / Mario Odyssey beveled silhouettes, never boxy low-poly toys).
    const carGeos = CAR_MODELS.map((m) => buildModernVehicle(m.name));
    const useModels = true;
    const modelRnd = rngFor(CITY.seed ^ 0xca75);
    const totalWeight = CAR_MODELS.reduce((t, m) => t + m.weight, 0);

    // Vehicle lanes (left-hand traffic): both directions of every road line, linked as opposite-direction twins.
    const lanes: Lane[] = [];
    for (const l of lines) {
      const off = l.main ? SIDE.main.off : SIDE.local.off;
      const pos: Lane = { ax: l.ax, c: l.ax === 'x' ? l.c - off : l.c + off, a0: l.a0, a1: l.a1, dir: 1, main: l.main, stops: [], vehicles: [] };
      const neg: Lane = { ax: l.ax, c: l.ax === 'x' ? l.c + off : l.c - off, a0: l.a0, a1: l.a1, dir: -1, main: l.main, stops: [], vehicles: [] };
      pos.twin = neg;
      neg.twin = pos;
      lanes.push(pos, neg);
    }
    this.lanes.push(...lanes);
    // Signalised crossings: every main x line meets every main z line (within both ranges).
    const mainLines = lines.filter((l) => l.main);
    for (const xl of mainLines.filter((l) => l.ax === 'x')) {
      for (const zl of mainLines.filter((l) => l.ax === 'z')) {
        if (zl.c > xl.a0 && zl.c < xl.a1 && xl.c > zl.a0 && xl.c < zl.a1) this.junctions.push({ x: zl.c, z: xl.c });
      }
    }
    const roadHalf = CITY.main.road;
    this.junctions.forEach((j, ix) => {
      for (const l of lanes) {
        if (!l.main) continue;
        const lineC = l.ax === 'x' ? l.c + l.dir * SIDE.main.off : l.c - l.dir * SIDE.main.off;
        if (l.ax === 'x' && Math.abs(j.z - lineC) < 0.5) l.stops.push({ pos: j.x, ix });
        if (l.ax === 'z' && Math.abs(j.x - lineC) < 0.5) l.stops.push({ pos: j.z, ix });
      }
      for (const dir of [1, -1] as const) {
        // A light on the kerb of each approach, before the crossing, its lamps facing the oncoming traffic.
        this.lightDefs.push({ x: j.x - dir * (roadHalf + 0.9), z: j.z - dir * (roadHalf + 0.7), yaw: -dir * Math.PI / 2, ix, ax: 'x' });
        this.lightDefs.push({ x: j.x + dir * (roadHalf + 0.7), z: j.z - dir * (roadHalf + 0.9), yaw: dir > 0 ? Math.PI : 0, ix, ax: 'z' });
      }
      // Traffic police officer (rigged non-low-poly Crowd character) standing cleanly beside the crosswalk, clear of the light pole.
      this.officers.push({ x: j.x + roadHalf + 2.45, z: j.z + roadHalf + 1.25, ix, yaw: -Math.PI * 0.75, pose: newPose(ix * 0.23) });
    });
    const mainLanes = lanes.filter((l) => l.main);
    const byLane = new Map<Lane, number[]>();
    const addVehicle = (kind: number, lane: Lane): void => {
      const a = this.blank(kind);
      a.lane = lane;
      a.s = lane.a0 + 8 + rnd() * (lane.a1 - lane.a0 - 16);
      a.cruise = kind === 0 ? range(LifeConfig.carSpeed) : kind === 1 ? range(LifeConfig.motoSpeed) : range(LifeConfig.bikeSpeed);
      a.v = a.cruise;
      const mid = lane.ax === 'x' ? lane.c : lane.c;
      const cx = lane.ax === 'x' ? a.s : mid;
      const cz = lane.ax === 'x' ? mid : a.s;
      const dist = districtAt(cx, cz);
      a.color = rnd() < 0.55 ? pick([dist.color, ...dist.roofs, dist.walls[0]]) : pick(PALETTE);
      if (kind === 0 && useModels) {
        // A model by weight; own random stream so the rest of the city keeps its layout. Buses are a little slower.
        let r = modelRnd() * totalWeight;
        let m = 0;
        while (m < CAR_MODELS.length - 1 && r >= CAR_MODELS[m].weight) r -= CAR_MODELS[m++].weight;
        a.model = m;
        a.sx = a.sy = a.sz = m >= 5 ? 1 : 0.96 + modelRnd() * 0.08;
        if (m >= 5) a.cruise *= 0.85;
        a.v = a.cruise;
        a.half = (cityModels.get(CAR_MODELS[m].name)!.max.z - cityModels.get(CAR_MODELS[m].name)!.min.z) * a.sz / 2;
      } else if (kind === 0 && rnd() < 0.4) {
        a.sx = 1.05;
        a.sy = 1.35;
        a.sz = 1.2;
      }
      const list = byLane.get(lane) ?? [];
      list.push(this.agents.length);
      byLane.set(lane, list);
      lane.vehicles.push(a);
      this.agents.push(a);
    };
    // Space vehicles of one lane at least `minGap` apart (retry the roll).
    const place = (kind: number, count: number, pool: Lane[]): void => {
      for (let i = 0; i < count; i++) {
        const lane = pool[(i * 7 + kind * 3) % pool.length];
        addVehicle(kind, lane);
        const list = byLane.get(lane) as number[];
        const me = this.agents[list[list.length - 1]];
        for (let tries = 0; tries < 12; tries++) {
          let ok = true;
          for (const j of list) {
            if (j !== list[list.length - 1] && Math.abs(this.agents[j].s - me.s) < 24) ok = false;
          }
          if (ok) break;
          me.s = lane.a0 + 8 + rnd() * (lane.a1 - lane.a0 - 16);
        }
      }
    };
    // Keep Sekolah local lanes calm & Pasar gravel market alleys car/motorbike-free (bicycles & pedestrians only!).
    const motoLanes = lanes.filter((l) => {
      if (l.main) return true;
      const mid = (l.a0 + l.a1) * 0.5;
      const mx = l.ax === 'x' ? mid : l.c;
      const mz = l.ax === 'x' ? l.c : mid;
      if (mz < -55) return false; // calm Sekolah campus
      if (mx > 55 && mz > -45) return false; // traditional gravel Pasar alleys
      return true;
    });
    place(0, LifeConfig.cars, mainLanes);
    place(1, LifeConfig.motos, motoLanes.length > 0 ? motoLanes : mainLanes);
    place(2, LifeConfig.bikes, lanes);
    // Leader of each vehicle = the next one ahead on its lane (wrapping), so followers keep their distance.
    for (const [lane, list] of byLane) {
      const sorted = list.slice().sort((p, q) => (this.agents[p].s - this.agents[q].s) * lane.dir);
      for (let i = 0; i < sorted.length; i++) this.agents[sorted[i]].leader = sorted.length > 1 ? sorted[(i + 1) % sorted.length] : -1;
    }
    for (let i = 0; i < this.agents.length; i++) this.vehicleAgents.push(this.agents[i]);

    // Walkers: on the sidewalks, both sides of every road line.
    const sideLanes: Lane[] = [];
    for (const l of lines) {
      const w = l.main ? SIDE.main.walk : SIDE.local.walk;
      for (const side of [-1, 1] as const) {
        const line = { ax: l.ax, c: l.c + side * w, a0: l.a0 + 4, a1: l.a1 - 4, dir: side };
        for (const section of walkSections(line)) {
          sideLanes.push({ ...line, ...section, main: l.main, stops: [], vehicles: [] });
        }
      }
    }
    for (let i = 0; i < LifeConfig.walkers; i++) {
      const a = this.blank(3);
      const lane = sideLanes[(i * 5 + 1) % sideLanes.length];
      a.lane = lane;
      a.s = lane.a0 + rnd() * (lane.a1 - lane.a0);
      a.cruise = range(LifeConfig.walkSpeed);
      a.v = a.cruise;
      a.jit = (rnd() - 0.5) * 1.0;
      a.color = pick(PALETTE);
      const g = 0.92 + rnd() * 0.2;
      a.sx = a.sz = g;
      a.sy = g;
      a.mode = rnd() < 0.5 ? 1 : -1;
      a.phase = rnd() * 6;
      this.agents.push(a);
      this.walkerAgents.push(a);
    }

    // Children at the parks, the school fields and the plaza.
    const ponds = CITY_LAYOUT.ponds;
    const spots = CITY_LAYOUT.pois.filter((p) => p.name === 'Taman' || p.name === 'Lapangan');
    spots.push({ id: 'plaza', name: 'Alun-alun', x: -14, z: -16, radius: 10 });
    let si = 0;
    for (const sp of spots) {
      // A pond-free centre a few metres from the middle.
      let found = false;
      let cx = sp.x;
      let cz = sp.z;
      for (const [dx, dz] of [[4, 4], [-4, 4], [4, -4], [-4, -4], [0, 6], [0, -6], [-6, 0], [6, 0], [0, 0]]) {
        const px = sp.x + dx;
        const pz = sp.z + dz;
        if (!clearOfBranches(px, pz, 3.2, 3.2)) continue;
        if (!ponds.some((p) => Math.hypot(px - p.x, pz - p.z) < p.r + 5) && !inRiverChannel(px, pz, 4.5)) {
          found = true;
          cx = px;
          cz = pz;
          break;
        }
      }
      if (!found || inRiverChannel(cx, cz, 4.0)) continue;
      const pitch = [[7, 7], [-7, 7], [7, -7], [-7, -7], [0, 6], [0, -7]].find(([dx, dz]) => {
        const x = cx + dx, z = cz + dz;
        return clearOfBranches(x, z + 1.75, 3, 1.75) && !inRiverChannel(x, z, 4) &&
          !ponds.some(p => Math.hypot(x - p.x, z - p.z) < p.r + 4);
      });
      const kid = (): Agent => {
        const a = this.blank(4);
        a.color = pick(PALETTE);
        a.sx = a.sy = a.sz = 0.78 + rnd() * 0.08;
        this.agents.push(a);
        return a;
      };
      si++;
      const game: number = 2;
      if (game === 0 || game === 2) {
        // Two children chasing each other round a spot.
        for (let k = 0; k < 2; k++) {
          const a = kid();
          a.mode = 0;
          a.cx = cx;
          a.cz = cz;
          a.r = 3.2;
          a.w = 1.1 * (game === 0 ? 1 : -1);
          a.a0 = k * Math.PI;
        }
      }
      if (pitch && (game === 1 || game === 2)) {
        // Kicking a ball to each other, plus one child hopping with joy.
        const ball = this.balls.length;
        this.balls.push({ x: 0, z: 0, y: 0 });
        for (let k = 0; k < 2; k++) {
          const a = kid();
          a.mode = 1;
          a.cx = cx + pitch[0] + (k ? 3 : -3);
          a.cz = cz + pitch[1];
          a.ball = ball;
          a.a0 = k;
        }
        const h = kid();
        h.mode = 2;
        h.cx = cx + pitch[0];
        h.cz = cz + pitch[1] + 3.5;
        h.a0 = rnd() * 6;
      }
    }

    // Idle people: round the plaza and in front of shops (they sway a little, facing the street or the shop).
    {
      const fronts: { x: number; z: number; yaw: number }[] = [];
      for (let i = 0; i < 10; i++) {
        const an = (i / 10) * Math.PI * 2;
        fronts.push({ x: Math.cos(an) * 12, z: Math.sin(an) * 12, yaw: an + Math.PI * 0.5 });
      }
      const shops = CITY_LAYOUT.buildings.filter((b) => b.kind === 'kiosk' || b.kind === 'ruko');
      for (const b of shops) {
        const f = FACE_VEC[b.face];
        const half = b.face < 2 ? b.d / 2 : b.w / 2;
        const fx = b.x + f[0] * (half + 3.3);
        const fz = b.z + f[1] * (half + 3.3);
        if (!inRiverChannel(fx, fz, 2.6)) fronts.push({ x: fx, z: fz, yaw: Math.atan2(-f[0], -f[1]) });
      }
      for (let i = 0; i < LifeConfig.idlers && fronts.length > 0; i++) {
        const f = fronts[Math.floor(rnd() * fronts.length)];
        const a = this.blank(4);
        a.mode = 3;
        a.cx = f.x + (rnd() - 0.5) * 1.6;
        a.cz = f.z + (rnd() - 0.5) * 1.6;
        if (!clearOfBranches(a.cx, a.cz)) { a.cx = f.x; a.cz = f.z; }
        if (!clearOfBranches(a.cx, a.cz)) continue;
        a.yaw = f.yaw;
        a.r = f.yaw;
        a.a0 = rnd() * 6;
        a.color = pick(PALETTE);
        a.sx = a.sy = a.sz = 0.92 + rnd() * 0.2;
        this.agents.push(a);
      }
    }

    // People: body variant, look and a random point in the cycle (own random stream: the crowd's layout stays the same).
    {
      const pr = rngFor(CITY.seed ^ 0x9e0b);
      for (const a of this.agents) {
        if (a.kind < 3) continue;
        // Casual, shirt, dress and tank top are common; long sleeves and the alternative look less so, suits are rare.
        const W = [3, 3, 1.5, 0.4, 3, 3, 3, 1.5];
        let u = pr() * W.reduce((t, w) => t + w, 0);
        let vi = 0;
        while (vi < VARIANT_COUNT - 1 && u >= W[vi]) u -= W[vi++];
        a.variant = vi;
        a.vs = 1;
        a.look = randomLook(pr);
        a.ct = pr();
      }
      // Riders of scooters and bicycles (own random stream again): the same cartoon people, seated.
      const rr = rngFor(CITY.seed ^ 0x51de);
      for (const a of this.agents) {
        if (a.kind !== 1 && a.kind !== 2) continue;
        let u = rr() * 20;
        const W = [3, 3, 1.5, 0.4, 3, 3, 3, 1.5];
        let vi = 0;
        while (vi < VARIANT_COUNT - 1 && u >= W[vi]) u -= W[vi++];
        a.variant = vi;
        a.look = randomLook(rr);
      }
    }

    this.trafficFx = new TrafficLightFx(ctx);
    this.shadows = new StreetShadows(ctx, this.agents.length);
    // Meshes.
    const carMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1 });
    const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, max: number): THREE.InstancedMesh => {
      const m = new THREE.InstancedMesh(geo, mat, max);
      m.castShadow = false;
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.count = 0;
      m.visible = false;
      m.setColorAt(0, this.tc.setHex(0xffffff));
      ctx.root.add(m);
      return m;
    };
    // Slot 3 of `meshes` stays so the indices of the other meshes keep their meaning; people are drawn by the Crowd, never by this one.
    this.peds = mk(new THREE.BoxGeometry(0.01, 0.01, 0.01), new THREE.MeshBasicMaterial(), 1);
    // Prefer the rounded toy car from the local env library.
    const envCar = envModels.geometry('car');
    const kCar = envCar ? null : cityModels.carGeometry();
    const rolls: Map<THREE.BufferGeometry, THREE.InstancedBufferAttribute> = new Map();
    const withRoll = (g: THREE.BufferGeometry, max: number): THREE.BufferGeometry => {
      const r = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
      r.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aRoll', r);
      rolls.set(g, r);
      return g;
    };
    const paint = useModels ? paintMaterial(true) : null;
    this.cars = paint
      ? mk(withRoll(carGeos[0], CAR_MODELS[0].max), paint, CAR_MODELS[0].max)
      : envCar ? mk(envCar.clone(), carMat, 70) : kCar ? mk(kCar, paintMaterial(), 70) : mk(carGeo(), carMat, 70);
    // Scooters and bicycles: one shared material (painted body, tinted helmet, spinning wheels); the riders are Crowd people.
    const vehicleMat = vehicleMaterial();
    this.motos = mk(withRoll(scooterGeo(), 40), vehicleMat, 40);
    this.bikes = mk(withRoll(bicycleGeo(), 40), vehicleMat, 40);
    this.ballMesh = mk(sph(0.16, 6, 4), new THREE.MeshStandardMaterial({ roughness: 0.5 }), Math.max(1, this.balls.length));
    for (let i = 0; i < this.balls.length; i++) this.ballMesh.setColorAt(i, this.tc.setHex(0xff7a59));
    this.meshes = [this.cars, this.motos, this.bikes, this.peds, this.ballMesh];
    // Other car models: meshes 5.. (index 4 + Agent.model); all share one paint material (one program).
    if (paint) for (let i = 1; i < CAR_MODELS.length; i++) this.meshes.push(mk(withRoll(carGeos[i], CAR_MODELS[i].max), paint, CAR_MODELS[i].max));
    if (paint && busWrapMaterial) {
      const wrap = new THREE.InstancedMesh(buildBusWrapGeometry(), busWrapMaterial, CAR_MODELS[5].max);
      wrap.castShadow = false;
      wrap.receiveShadow = true;
      wrap.frustumCulled = false;
      wrap.count = 0;
      wrap.visible = false;
      ctx.root.add(wrap);
      this.busWrap = wrap;
    }
    for (const m of this.meshes) {
      m.geometry.computeBoundingBox();
      const wheel = m.geometry.getAttribute('aWheel');
      let front = -Infinity;
      let rear = Infinity;
      let bottom = Infinity;
      let track = 0;
      for (let i = 0; wheel && i < wheel.count; i++) {
        const r = wheel.getW(i);
        if (r <= 0) continue;
        track = Math.max(track, Math.abs(wheel.getX(i)));
        front = Math.max(front, wheel.getZ(i));
        rear = Math.min(rear, wheel.getZ(i));
        bottom = Math.min(bottom, wheel.getY(i) - (r >= 10 ? r - 10 : r));
      }
      this.axles.push(front > rear ? { front, rear, bottom, track } : { front: 1.35, rear: -1.35, bottom: 0, track: 0 });
      this.rollOf.push(rolls.get(m.geometry) ?? null);
    }
    this.carBoxes.push(this.cars.geometry.boundingBox as THREE.Box3);
    for (let i = 1; paint && i < CAR_MODELS.length; i++) this.carBoxes.push(this.meshes[4 + i].geometry.boundingBox as THREE.Box3);
    // Traffic lights: one instanced mesh for the poles, one for the lamps (the lit lamp is chosen per instance in the shader).
    const poleGeo = cityModels.get('light_pole')?.geo;
    const lampGeo = cityModels.get('light_lamp')?.geo;
    if (poleGeo && lampGeo && this.lightDefs.length > 0) {
      const n = this.lightDefs.length;
      const poles = new THREE.InstancedMesh(
        poleGeo.clone(),
        new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xa0c6d2, roughness: 0.82, metalness: 0 }),
        n,
      );
      const lampMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
      lampMat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLamp;\nattribute float aState;').replace(
          '#include <color_vertex>',
          '#include <color_vertex>\nvColor.rgb *= abs(aLamp - aState) < 0.5 ? 1.0 : 0.14;',
        );
      };
      lampMat.customProgramCacheKey = () => 'sg-light-lamp';
      const lampGeoI = lampGeo.clone();
      this.lampState = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
      this.lampState.setUsage(THREE.DynamicDrawUsage);
      lampGeoI.setAttribute('aState', this.lampState);
      const lamps = new THREE.InstancedMesh(lampGeoI, lampMat, n);
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const up = new THREE.Vector3(0, 1, 0);
      const one = new THREE.Vector3(1, 1, 1);
      this.lightDefs.forEach((d, i) => {
        m4.compose(new THREE.Vector3(d.x, groundY(d.x, d.z), d.z), q.setFromAxisAngle(up, d.yaw), one);
        poles.setMatrixAt(i, m4);
        lamps.setMatrixAt(i, m4);
      });
      for (const m of [poles, lamps]) {
        m.frustumCulled = false;
        m.castShadow = false;
        m.receiveShadow = false;
        ctx.root.add(m);
        m.instanceMatrix.needsUpdate = true;
      }
      this.updateLights();
      ctx.onDispose(() => {
        for (const m of [poles, lamps]) {
          m.geometry.dispose();
          (m.material as THREE.Material).dispose();
          m.dispose();
        }
      });
    }
    ctx.onDispose(() => {
      for (const m of this.meshes) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
        m.dispose();
      }
      if (this.busWrap) {
        ctx.root.remove(this.busWrap);
        this.busWrap.geometry.dispose();
        this.busWrap.dispose();
      }
    });

    if ((window as unknown as { __SG_TEST?: boolean }).__SG_TEST === true) {
      const w = window as unknown as { __life?: unknown };
      w.__life = {
        total: () => this.agents.length,
        vehicles: () => this.agents.filter((a) => a.kind < 3).map((a, i) => ({ i, kind: a.kind, model: a.model, ax: a.lane?.ax, c: a.lane?.c, dir: a.lane?.dir, main: a.lane?.main, s: a.s, v: a.v, x: a.x, z: a.z })),
        agents: () => this.agents.map((a) => ({ kind: a.kind, x: a.x, z: a.z, v: a.v })),
        /** Put a car on the lane (axis, centre line near c) exactly `dist` m behind `along`, at cruise speed. */
        carOnLane: (ax: string, c: number, along: number, dist: number) => {
          let lane: Lane | null = null;
          for (const l of this.lanes) if (l.ax === ax && Math.abs(l.c - c) < 0.2 && (!lane || l.dir > 0)) lane = l;
          const car = this.agents.find((x) => x.kind === 0);
          if (!lane || !car) return null;
          car.lane = lane;
          car.leader = -1;
          car.s = along - lane.dir * dist;
          car.v = car.cruise;
          for (const o of this.agents) if (o.leader >= 0 && this.agents[o.leader] === car) o.leader = -1;
          return { dir: lane.dir, c: lane.c, s: car.s, index: this.agents.indexOf(car) };
        },
        signal: (ix: number, ax: 'x' | 'z') => this.signal(ix, ax),
        forceGreen: (on: boolean) => {
          this.testGreen = on;
        },
        stopLineOf: () => CITY.main.road + LifeConfig.lights.stopLine,
        half: (i: number) => this.agents[i].half,
        junctions: () => this.junctions.slice(),
        lights: () => this.lightDefs.map((d, i) => ({ ...d, lamp: this.lampState ? (this.lampState.array as Float32Array)[i] : -1 })),
        /** Roof of car `i`: centre x, z, the roof height and half sizes (smoke test of the moving platform). */
        carTop: (i: number) => {
          const a = this.agents[i];
          const b = this.carBoxes[a.model];
          return { x: a.x, y: a.y + b.max.y * a.sy, z: a.z, halfX: (b.max.x - b.min.x) * a.sx / 2, halfZ: (b.max.z - b.min.z) * a.sz / 2, yaw: a.yaw, v: a.v };
        },
        agent: (i: number) => {
          const a = this.agents[i];
          return { s: a.s, v: a.v, x: a.x, z: a.z };
        },
      };
      ctx.onDispose(() => {
        delete w.__life;
      });
    }
  }

  private blank(kind: number): Agent {
    return { kind, turn: 0, greetUntil: 0, roll: 0, model: 0, half: 1.75, lane: null, s: 0, v: 0, cruise: 0, leader: -1, x: 0, z: 0, yaw: 0, y: 0, phase: 0, color: 0xffffff, sx: 1, sy: 1, sz: 1, jit: 0, mode: 0, cx: 0, cz: 0, r: 0, w: 0, a0: 0, ball: -1, variant: 0, vs: 1, look: 0, want: 0, spd: 0, clip: 0, ct: 0, pclip: 0, pct: 0, bl: 0, ryaw: 99, flee: 0, ox: 0, oz: 0, ux: 0, uz: 0, off: 0 };
  }

  /** World position and yaw of a lane agent. */
  private lanePlace(a: Agent): void {
    const l = a.lane as Lane;
    const rev = a.kind === 3 && a.mode < 0;
    const offset = l.bends ? walkOffset(l.bends, a.s, l.dir, a.jit) : 0;
    if (l.ax === 'x') {
      a.x = a.s;
      a.z = l.c + offset;
      a.yaw = (l.dir > 0) !== rev ? Math.PI / 2 : -Math.PI / 2;
    } else {
      a.x = l.c + offset;
      a.z = a.s;
      a.yaw = (l.dir > 0) !== rev ? 0 : Math.PI;
    }
  }

  /** Step of the running fixed update (s), for the helpers below. */
  private dt = 1 / 60;

  /**
   * Advance the animation of a person: switch to the wanted clip (cross-fade, walk and run keep their step), advance the cycle so
   * the feet match the ground speed (`spd`), and turn the drawn yaw smoothly towards the walking direction.
   */
  private animate(a: Agent, d: number): void {
    const want = a.want;
    if (a.clip !== want) {
      a.pclip = a.clip;
      a.pct = a.ct;
      a.bl = 1;
      if (!((a.clip === Clip.walk && want === Clip.run) || (a.clip === Clip.run && want === Clip.walk))) a.ct = 0;
      a.clip = want;
    }
    const scale = a.sy;
    const cps = want === Clip.walk || want === Clip.run ? this.crowd.cps(a.variant, want, a.spd, scale * a.vs) : this.crowd.natural(a.variant, want);
    a.ct += Math.min(cps, 4) * d;
    if (a.ct >= 1) a.ct -= Math.floor(a.ct);
    if (a.bl > 0) a.bl = Math.max(0, a.bl - d / CrowdConfig.fade);
    if (a.ryaw > 50) a.ryaw = a.yaw;
    else {
      let diff = (a.yaw - a.ryaw) % (Math.PI * 2);
      if (diff > Math.PI) diff -= Math.PI * 2;
      else if (diff < -Math.PI) diff += Math.PI * 2;
      a.ryaw += diff * Math.min(1, d * 9);
    }
  }

  fixedUpdate(d: number): void {
    this.dt = d;
    this.t += d;
    this.updateLights();
    const p = this.ctx.player.position;
    const onGround = Math.abs(p.y - 0.55 - roadGroundY(p.x, p.z)) < 1.6;
    const simR = LifeConfig.simRadius * Quality.crowdRadius;
    const sim2 = simR * simR;
    const maxSim = Math.round(LifeConfig.maxSim * Quality.crowdSim);
    this.cheerLeft = Math.max(0, this.cheerLeft - d);
    this.shoutGap = Math.max(0, this.shoutGap - d);
    this.fleeing = 0;
    this.watching = 0;
    let sim = 0;
    let stopped = 0;
    const ag = this.agents;
    // Balls first (kids read them).
    for (let i = 0; i < ag.length; i++) {
      const a = ag[i];
      const ln = a.lane;
      const dx = (ln ? (ln.ax === 'x' ? a.s : ln.c) : a.cx) - p.x;
      const dz = (ln ? (ln.ax === 'x' ? ln.c : a.s) : a.cz) - p.z;
      const d2 = dx * dx + dz * dz;
      if ((d2 > sim2 + 400 || sim >= maxSim) && !a.body) {
        a.placed = false;
        continue;
      }
      const wasPlaced = a.placed === true;
      const oldX = a.x;
      const oldY = a.y;
      const oldZ = a.z;
      const oldS = a.s;
      const oldYaw = a.yaw;
      const oldTurn = a.turn;
      sim++;
      if (a.kind < 3) this.vehicle(a, d, p.x, p.z, onGround);
      else if (a.kind === 3) {
        if (a.flee !== 0) this.lanePlace(a);
        else this.walker(a, d, p.x, p.z, onGround);
      } else this.kid(a);
      if (a.kind >= 3) {
        this.react(a, d, p.x, p.z);
        this.animate(a, d);
      }
      this.syncCollider(a, p, wasPlaced, oldX, oldY, oldZ, oldS, oldYaw, oldTurn);
      // Commit the lane change only after Glen's collider accepted the last step.
      if (a.turn === Math.PI && ln?.twin) {
        ln.vehicles.splice(ln.vehicles.indexOf(a), 1);
        ln.twin.vehicles.push(a);
        a.lane = ln.twin;
        a.turn = 0;
      }
      a.placed = true;
      if (a.v < 0.15 && a.kind < 4) stopped++;
      if (a.kind === 4 && a.mode === 1 && a.a0 === 0 && a.ball >= 0) this.ballStep(a);
    }
    this.simulated = sim;
    this.stopped = stopped;
  }

  private readonly colliderPosition = { x: 0, y: 0, z: 0 };
  private readonly colliderRotation = { x: 0, y: 0, z: 0, w: 1 };

  private syncCollider(a: Agent, p: THREE.Vector3, placed: boolean, oldX: number, oldY: number, oldZ: number, oldS: number, oldYaw: number, oldTurn: number): void {
    a.carrying = false;
    const limit = a.body ? 18 : 14;
    if (a.hidden || (a.x - p.x) ** 2 + (a.z - p.z) ** 2 > limit ** 2) {
      if (a.body) this.ctx.physics.removeBody(a.body);
      a.body = undefined;
      return;
    }
    const scale = a.kind === 0 ? this.carBoxes[a.model] : PED_BOX;
    const halfX = (scale.max.x - scale.min.x) * a.sx / 2;
    const halfZ = (scale.max.z - scale.min.z) * a.sz / 2;
    const halfY = scale.max.y * a.sy / 2;
    const sin = Math.sin(a.yaw);
    const cos = Math.cos(a.yaw);
    const dx = p.x - a.x;
    const dz = p.z - a.z;
    const feet = p.y - PlayerConfig.height / 2;
    const radius = PlayerConfig.radius;
    // Match the car's rounded bumper corners while keeping the doors and roof solid.
    const bevel = a.kind === 0 ? 0.12 : 0;
    const lateral = Math.abs(dx * cos - dz * sin);
    const longitudinal = Math.abs(dx * sin + dz * cos);
    const cornerX = Math.max(0, lateral - halfX + bevel);
    const cornerZ = Math.max(0, longitudinal - halfZ + bevel);
    const overlaps = (a.kind === 0
      ? cornerX * cornerX + cornerZ * cornerZ < (radius + bevel) ** 2
      : lateral < halfX + radius && longitudinal < halfZ + radius)
      && feet < a.y + halfY * 2 - 0.04 && p.y + PlayerConfig.height / 2 > a.y;
    if (overlaps && placed && a.body) {
      a.x = oldX;
      a.y = oldY;
      a.z = oldZ;
      a.s = oldS;
      a.turn = oldTurn;
      a.yaw = oldYaw;
      a.v = 0;
    }

    // Moving platform: Glen standing on the roof is carried along with the car (the move is added to his next step, so his body and
    // the car body move together; a wall or post in the way cancels the carry).
    if (a.kind === 0 && a.body && placed && !overlaps) {
      const roof = a.y + halfY * 2;
      if (this.ctx.player.grounded && lateral < halfX - bevel && longitudinal < halfZ - bevel && feet > roof - 0.12 && feet < roof + 0.12) {
        a.carrying = true;
        const mx = a.x - oldX;
        const mz = a.z - oldZ;
        const dist = Math.hypot(mx, mz);
        if (dist > 1e-5 && dist < 1.5 && !this.carryBlocked(a, p, mx / dist, mz / dist, dist)) this.ctx.player.carry(mx, mz);
      }
    }

    const zone = this.clearZone;
    const hidden = zone && (a.x - zone.x) ** 2 + (a.z - zone.z) ** 2 < zone.r ** 2;
    if (hidden) {
      if (a.body) this.ctx.physics.removeBody(a.body);
      a.body = undefined;
      return;
    }

    // A teleport or lane wrap can place the player inside the footprint. Wait until clear before adding a body.
    if (!a.body && overlaps) return;
    const position = this.colliderPosition;
    position.x = a.x;
    position.y = a.y + halfY;
    position.z = a.z;
    const rotation = this.colliderRotation;
    rotation.y = Math.sin(a.yaw / 2);
    rotation.w = Math.cos(a.yaw / 2);
    if (a.body) {
      a.body.setNextKinematicTranslation(position);
      a.body.setNextKinematicRotation(rotation);
    } else {
      a.body = this.ctx.physics.world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(position.x, position.y, position.z).setRotation(rotation),
      );
      this.ctx.physics.track(a.body);
      const desc = a.kind === 0
        ? RAPIER.ColliderDesc.roundCuboid(halfX - bevel, halfY - bevel, halfZ - bevel, bevel)
        : a.kind < 3
          ? RAPIER.ColliderDesc.cuboid(halfX, halfY, halfZ)
          : RAPIER.ColliderDesc.cylinder(halfY, Math.max(halfX, halfZ));
      this.ctx.physics.world.createCollider(desc, a.body);
    }
  }

  /** Signal of junction `ix` for traffic along `ax`: 0 green, 1 yellow, 2 red. Two phases, offset per junction (deterministic). */
  signal(ix: number, ax: 'x' | 'z'): 0 | 1 | 2 {
    if (this.testGreen) return 0;
    const c = LifeConfig.lights;
    const half = c.green + c.yellow + c.allRed;
    let u = (this.t + (ix * half * 0.5) / Math.max(1, this.junctions.length / 2)) % (2 * half);
    if (ax === 'z') u = (u + half) % (2 * half);
    if (u < c.green) return 0;
    if (u < c.green + c.yellow) return 1;
    return 2;
  }

  /** Light the lamp that matches the signal (0 red, 1 yellow, 2 green): only written when it changes. */
  private updateLights(): void {
    if (!this.lampState) return;
    const arr = this.lampState.array as Float32Array;
    let changed = false;
    for (let i = 0; i < this.lightDefs.length; i++) {
      const d = this.lightDefs[i];
      const lamp = 2 - this.signal(d.ix, d.ax);
      if (arr[i] !== lamp) {
        arr[i] = lamp;
        changed = true;
      }
    }
    if (changed) this.lampState.needsUpdate = true;
  }

  private readonly carryRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 });
  /** A solid thing (not this car) right ahead of Glen in the carry direction: skip the carry so it never pushes him through it. */
  private carryBlocked(a: Agent, p: THREE.Vector3, ux: number, uz: number, dist: number): boolean {
    const o = this.carryRay.origin;
    o.x = p.x;
    o.y = p.y;
    o.z = p.z;
    const dir = this.carryRay.dir;
    dir.x = ux;
    dir.y = 0;
    dir.z = uz;
    const hit = this.ctx.physics.world.castRay(this.carryRay, dist + PlayerConfig.radius + 0.05, true, undefined, undefined, this.ctx.player.collider, a.body);
    return hit !== null;
  }

  update(mood: TimeOfDay, weather: WeatherMode): void {
    this.trafficFx.begin(mood, weather);
    const p = this.ctx.player.visualPosition;
    const showR = LifeConfig.showRadius * Quality.crowdRadius;
    const show2 = showR * showR;
    const walkerShow2 = Quality.tier === 'tv' ? show2 : Math.max(show2, LifeConfig.walkerViewLow ** 2);
    const cam = this.ctx.cameraRig.camera;
    this.frustum.setFromProjectionMatrix(this.pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const n = this.counts;
    while (n.length < this.meshes.length) n.push(0);
    n.fill(0);
    this.shadows.count = 0;

    // Rigged non-low-poly traffic police officers at each main intersection, directing traffic in sync with the lights.
    if (this.crowd.ready) {
      const dtVis = Math.min(this.dt || 1 / 60, 0.05);
      for (let i = 0; i < this.officers.length; i++) {
        const of = this.officers[i];
        const ox = of.x - p.x;
        const oz = of.z - p.z;
        if (ox * ox + oz * oz > show2) continue;
        const sigX = this.signal(of.ix, 'x');
        const sigZ = this.signal(of.ix, 'z');
        const wantYaw = sigX === 0 ? -Math.PI / 2 : sigZ === 0 ? Math.PI : -Math.PI * 0.75;
        let dy = (wantYaw - of.yaw) % (Math.PI * 2);
        if (dy > Math.PI) dy -= Math.PI * 2;
        else if (dy < -Math.PI) dy += Math.PI * 2;
        of.yaw += dy * Math.min(1, dtVis * 5);
        const clip = sigX === 0 || sigZ === 0 ? Clip.wave : Clip.idle;
        stepPose(this.crowd, 3, of.pose, clip, dtVis * 0.78);
        const oy = charGroundY(of.x, of.z);
        drawPose(this.crowd, 3, this.officerLook, of.x, oy, of.z, of.yaw, 1.04, of.pose);
        this.shadows.add(of.x, oy, of.z, Math.cos(of.yaw), Math.sin(of.yaw), 0.46, 0.62);
      }
    }

    const ag = this.agents;
    for (const a of ag) {
      if (!a.placed || a.hidden) continue;
      // Draw: near and in view.
      const ex = a.x - p.x;
      const ez = a.z - p.z;
      if (ex * ex + ez * ez > (a.kind >= 3 ? walkerShow2 : show2)) continue;
      const cz0 = this.clearZone;
      if (cz0 && (a.x - cz0.x) * (a.x - cz0.x) + (a.z - cz0.z) * (a.z - cz0.z) < cz0.r * cz0.r) continue;
      this.sphere.center.set(a.x, a.y + 0.8, a.z);
      this.sphere.radius = 2.6;
      if (!this.frustum.intersectsSphere(this.sphere)) continue;
      const k = a.kind === 4 ? 3 : a.kind === 0 && a.model > 0 ? 4 + a.model : a.kind;
      if (k === 3) {
        const scale = a.sy * a.vs;
        const near = ex * ex + ez * ez < 144;
        const drawn = near && a.bl === 0
          ? this.crowd.addSmooth(a.variant, a.look, a.x, a.y, a.z, a.ryaw, scale, a.clip, a.ct)
          : this.crowd.add(a.variant, a.look, a.x, a.y, a.z, a.ryaw, scale, this.crowd.row(a.variant, a.clip, a.ct),
              a.bl > 0 ? this.crowd.row(a.variant, a.pclip, a.pct) : 0, a.bl);
        if (drawn) {
          n[3]++;
          const y = a.kind === 4 || a.flee === 2 ? roadGroundY(a.x, a.z) : a.y;
          this.shadows.add(a.x, y, a.z, Math.cos(a.ryaw), Math.sin(a.ryaw), 0.46 * scale, 0.62 * scale);
        }
        continue;
      }
      const idx = n[k];
      if (idx >= (this.meshes[k].instanceMatrix.count)) continue;
      const cy = Math.cos(a.yaw);
      const sy_ = Math.sin(a.yaw);
      const o = idx * 16;
      const m = this.meshes[k].instanceMatrix.array as Float32Array;
      // Keep the visual footprint aligned with the collider, even at the lane wrap.
      // Pitch vehicles cleanly along flyover & underpass ramps (R_y(yaw) * R_x(rx) * S) so noses/wheels never stab into sloped decks!
      const bScale = a.kind === 2 ? 0.96 : 1;
      const sx = a.sx * bScale;
      const sy = a.sy * bScale;
      const sz = a.sz * bScale;
      const axle = this.axles[k];
      const front = axle.front * sz;
      const rear = axle.rear * sz;
      const yF = roadGroundY(a.x + sy_ * front, a.z + cy * front);
      const yB = roadGroundY(a.x + sy_ * rear, a.z + cy * rear);
      const slope = (yF - yB) / (front - rear);
      const rx = -Math.atan(slope);
      const cx = Math.cos(rx);
      const sx_ = Math.sin(rx);
      m[o] = sx * cy;
      m[o + 1] = 0;
      m[o + 2] = -sx * sy_;
      m[o + 3] = 0;
      m[o + 4] = sy * sy_ * sx_;
      m[o + 5] = sy * cx;
      m[o + 6] = sy * cy * sx_;
      m[o + 7] = 0;
      m[o + 8] = sz * sy_ * cx;
      m[o + 9] = -sz * sx_;
      m[o + 10] = sz * cy * cx;
      m[o + 11] = 0;
      const vy = yB - rear * slope - axle.bottom * sy / cx;
      m[o + 12] = a.x;
      m[o + 13] = vy;
      const box = k === 1 || k === 2 ? null : this.carBoxes[a.model];
      const width = box ? (box.max.x - box.min.x) * 0.77 : 0.54;
      const length = box ? (box.max.z - box.min.z) * 0.66 : 1.14;
      this.shadows.add(a.x, a.y, a.z, cy, sy_, width * sx, length * sz, slope);
      if (box && ex * ex + ez * ez < 26 * 26) {
        this.trafficFx.car(a.x, yB - rear * slope, a.z, cy, sy_, slope, front, rear,
          (axle.track || (box.max.x - box.min.x) * 0.36) * sx, box.max.z * sz, a.v, a.roll);
      }
      m[o + 14] = a.z;
      m[o + 15] = 1;
      const mesh = this.meshes[k];
      const roll = this.rollOf[k];
      if (roll) roll.array[idx] = a.roll;
      mesh.setColorAt(idx, this.tc.setHex(a.color));
      n[k]++;
      // Keep bicycle & scooter riders at natural full adult human scale (~1.02, matching walkers!) locked cleanly to the pitched saddle!
      if (k === 1 || k === 2) {
        const riderScale = a.sy * 1.02;
        const seatDrop = k === 2 ? 0.24 : 0.14;
        this.crowd.add(a.variant, a.look, a.x, vy - seatDrop, a.z, a.yaw, riderScale, this.crowd.row(a.variant, Clip.ride, 0), 0, 0);
      }
    }
    // Balls.
    const bm = this.ballMesh.instanceMatrix.array as Float32Array;
    let nb = 0;
    for (let i = 0; i < this.balls.length; i++) {
      const b = this.balls[i];
      const ex = b.x - p.x;
      const ez = b.z - p.z;
      if (ex * ex + ez * ez > show2 || (b.x === 0 && b.z === 0)) continue;
      const o = nb * 16;
      bm.fill(0, o, o + 16);
      bm[o] = bm[o + 5] = bm[o + 10] = bm[o + 15] = 1;
      bm[o + 12] = b.x;
      bm[o + 13] = b.y;
      bm[o + 14] = b.z;
      nb++;
    }
    n[4] = nb;
    for (let k = 0; k < this.meshes.length; k++) {
      if (k === 3) continue;
      const mesh = this.meshes[k];
      mesh.count = n[k];
      mesh.visible = n[k] > 0;
      if (n[k] > 0) {
        mesh.instanceMatrix.needsUpdate = true;
        const rl = this.rollOf[k];
        if (rl) rl.needsUpdate = true;
        if (mesh.instanceColor && k !== 4) mesh.instanceColor.needsUpdate = true;
      }
    }
    if (this.busWrap && this.meshes[9]) {
      const bc = n[9] ?? 0;
      this.busWrap.count = bc;
      this.busWrap.visible = bc > 0;
      if (bc > 0) {
        const src = this.meshes[9].instanceMatrix.array as Float32Array;
        const dst = this.busWrap.instanceMatrix.array as Float32Array;
        for (let i = 0; i < bc * 16; i++) dst[i] = src[i];
        this.busWrap.instanceMatrix.needsUpdate = true;
      }
    }
    this.shadows.end();
    this.trafficFx.end();
    this.shown = 0;
    for (let k = 0; k < this.meshes.length; k++) this.shown += n[k];
    const info = this.ctx.game.debugInfo;
    info.lifeAgents = ag.length;
    info.lifeSim = this.simulated;
    info.lifeShown = this.shown;
    info.lifeStopped = this.stopped;
  }

  /** Vehicle: cruise strictly in its legal lane direction (`l.dir`), brake for any vehicle ahead in the same lane and for Glen. Never wrong-way, never stacks! */
  private vehicle(a: Agent, dt: number, px: number, pz: number, onGround: boolean): void {
    const l = a.lane as Lane;
    const peers = l.vehicles;
    const entry = l.dir > 0 ? l.a0 : l.a1;
    // Disappeared at a map edge: stay invisible until the opposite entry is clear, then re-enter smoothly at cruise speed.
    if (a.hidden) {
      let clear = true;
      for (let i = 0; i < peers.length; i++) {
        const o = peers[i];
        if (o !== a && !o.hidden && Math.abs(o.s - entry) < 10) {
          clear = false;
          break;
        }
      }
      if (clear) {
        a.hidden = false;
        a.s = entry;
        a.v = a.cruise;
        a.turn = 0;
        a.stuckT = 0;
        this.lanePlace(a);
        a.y = roadGroundY(a.x, a.z) + (a.kind === 2 ? 0.012 : 0.008);
      }
      return;
    }

    let target = a.cruise;
    let atRed = false;
    let blockedByPlayer = false;
    const stopGap = LifeConfig.carStopGap + Math.max(0, a.half - 1.75);
    const roadHalf = CITY.main.road;

    // Never stop mid-intersection: once inside a main junction box, keep rolling to clear cross-traffic.
    let inJunction = false;
    for (let i = 0; i < this.junctions.length; i++) {
      const j = this.junctions[i];
      if (Math.abs(a.x - j.x) < roadHalf + 1.1 && Math.abs(a.z - j.z) < roadHalf + 1.1) {
        inJunction = true;
        break;
      }
    }

    if (onGround) {
      const along = l.ax === 'x' ? px : pz;
      const across = l.ax === 'x' ? pz : px;
      const ahead = (along - a.s) * l.dir;
      const side = Math.abs(across - l.c);
      if (!a.carrying && ahead > -1.5 && ahead < LifeConfig.brakeDist + stopGap && side < LifeConfig.laneHalf) {
        const k = Math.max(0, Math.min(1, (ahead - stopGap) / LifeConfig.brakeDist));
        target = Math.min(target, a.cruise * k);
        if (ahead < stopGap + 0.2) {
          target = 0;
          blockedByPlayer = true;
        }
      }
    }
    let room = Infinity;
    // Traffic lights: brake for red/yellow before the stop line, never after entering the junction.
    if (!inJunction) {
      for (const st of l.stops) {
        const d = (st.pos - l.dir * (roadHalf + LifeConfig.lights.stopLine) - a.s) * l.dir - a.half;
        if (d < -0.3 || d > 70) continue;
        const state = this.signal(st.ix, l.ax);
        if (state === 0) continue;
        if (state === 1 && d < (a.v * a.v) / 8 + 0.5) continue;
        room = Math.min(room, Math.max(0, d - LifeConfig.lights.margin));
        const k = Math.max(0, Math.min(1, (d - LifeConfig.lights.margin) / LifeConfig.brakeDist));
        target = Math.min(target, a.cruise * k * k);
        if (d < LifeConfig.lights.margin + 0.15) {
          target = 0;
          atRed = true;
        }
      }
    }
    const bt = this.battle;
    if (bt && (a.x - bt.x) * (a.x - bt.x) + (a.z - bt.z) * (a.z - bt.z) < bt.stopR * bt.stopR) target = 0;

    // Same-lane vehicle spacing (ignores hidden vehicles waiting to respawn).
    for (let i = 0; i < peers.length; i++) {
      const o = peers[i];
      if (o === a || o.hidden) continue;
      const gap = (o.s - a.s) * l.dir;
      if (gap > 0) room = Math.min(room, Math.max(0, gap - a.half - o.half - 0.85));
      const follow = LifeConfig.followGap + Math.max(0, a.half + o.half - 3.5);
      if (gap > -0.25 && gap < follow + 6) {
        if (gap < follow) target = 0;
        else target = Math.min(target, o.v + (gap - follow) * 0.8);
      }
    }

    // Yield ONLY to walkers actually on the roadway ahead, and to actively moving perpendicular vehicles (never stopped red-light cars!).
    if (target > 0 && !inJunction) {
      const walkList = this.walkerAgents;
      for (let i = 0; i < walkList.length; i++) {
        const w = walkList[i];
        if (!w.placed || w.hidden) continue;
        const along = l.ax === 'x' ? w.x : w.z;
        const across = l.ax === 'x' ? w.z : w.x;
        const ahead = (along - a.s) * l.dir;
        if (ahead < -0.25 || ahead > stopGap + 3.0) continue;
        // Only brake if the walker is actually inside the vehicle lane (not waiting safely on the sidewalk!).
        if (Math.abs(across - l.c) < LifeConfig.laneHalf + 0.15) {
          if (ahead < stopGap + 0.5) {
            target = 0;
            break;
          }
          const k = Math.max(0, (ahead - stopGap) / 2.5);
          target = Math.min(target, a.cruise * k * k);
        }
      }
      if (target > 0) {
        const vehList = this.vehicleAgents;
        for (let i = 0; i < vehList.length; i++) {
          const o = vehList[i];
          if (o === a || !o.placed || o.hidden || !o.lane || o.lane.ax === l.ax) continue;
          // Only yield to a perpendicular vehicle that is actively moving across our path!
          if (o.v < 0.45) continue;
          const along = l.ax === 'x' ? o.x : o.z;
          const across = l.ax === 'x' ? o.z : o.x;
          const ahead = (along - a.s) * l.dir;
          if (ahead < 0.25 || ahead > stopGap + 4.0) continue;
          if (Math.abs(across - l.c) < o.half + 1.2) {
            if (ahead < stopGap + 1.1) {
              target = 0;
              break;
            }
            const k = Math.max(0, (ahead - stopGap - 1.0) / 3.0);
            target = Math.min(target, a.cruise * k * k);
          }
        }
      }
    }

    // Anti-gridlock safety: if stuck for > 2.8 s while NOT at a red light and NOT blocked by Glen, creep forward to clear.
    if (target < 0.1 && room > 1 && !atRed && !blockedByPlayer && !bt) {
      a.stuckT = (a.stuckT ?? 0) + dt;
      if (a.stuckT > 2.8) target = Math.min(a.cruise * 0.55, 2.6);
    } else {
      a.stuckT = 0;
    }

    const acc = target > a.v ? 3.8 : 9;
    a.v += Math.max(-acc * dt, Math.min(acc * dt, target - a.v));
    if (dt > 0) a.v = Math.min(a.v, room / dt);
    a.s += l.dir * a.v * dt;
    a.roll += a.v * dt;

    // Reached the end of the road / map edge: IMMEDIATELY disappear instead of stopping or piling up!
    if ((l.dir > 0 && a.s > l.a1) || (l.dir < 0 && a.s < l.a0)) {
      let clear = true;
      for (let i = 0; i < peers.length; i++) {
        const o = peers[i];
        if (o !== a && !o.hidden && Math.abs(o.s - entry) < 10) {
          clear = false;
          break;
        }
      }
      if (clear) {
        a.s = entry;
        a.v = a.cruise;
        a.turn = 0;
        a.stuckT = 0;
      } else {
        a.hidden = true;
        a.s = entry;
        a.v = a.cruise;
        a.turn = 0;
        a.stuckT = 0;
        return;
      }
    }
    this.lanePlace(a);
    // Match tightened DrapedLayer road surface (+0.005 m) so bicycle, scooter & car tires sit flush ON TOP of the road!
    a.y = roadGroundY(a.x, a.z) + (a.kind === 2 ? 0.012 : 0.008);
  }

  /** Walker: strolls along the sidewalk, waits for Glen/approaching vehicles, sidesteps oncoming walkers, and disappears cleanly at map edges. */
  private walker(a: Agent, dt: number, px: number, pz: number, onGround: boolean): void {
    const l = a.lane as Lane;
    const dirW = l.dir * a.mode;
    let target = a.cruise;
    let yieldToGlen = false;
    if (onGround) {
      const along = l.ax === 'x' ? px : pz;
      const across = l.ax === 'x' ? pz : px;
      const ahead = (along - a.s) * dirW;
      if (ahead > -0.3 && ahead < LifeConfig.walkerGap + 1.2 && Math.abs(across - l.c - a.jit) < 0.9) {
        if (ahead < LifeConfig.walkerGap) {
          target = 0;
          yieldToGlen = true;
        } else target = Math.min(target, a.cruise * 0.4);
      }
    }
    // Pause at crossings when a vehicle is occupying or approaching the road directly ahead.
    if (target > 0) {
      const vehList = this.vehicleAgents;
      const wc = l.c + a.jit;
      for (let i = 0; i < vehList.length; i++) {
        const v = vehList[i];
        if (!v.placed || v.hidden) continue;
        const along = l.ax === 'x' ? v.x : v.z;
        const across = l.ax === 'x' ? v.z : v.x;
        const ahead = (along - a.s) * dirW;
        if (ahead < -0.3 || ahead > 3.5) continue;
        const side = Math.abs(across - wc);
        if (side < v.half + 0.85 || (v.v > 0.35 && side < v.half + 2.4)) {
          target = 0;
          break;
        }
      }
    }
    // Sidestep oncoming walkers or pace behind slower walkers on the same sidewalk.
    if (target > 0) {
      const walkList = this.walkerAgents;
      for (let i = 0; i < walkList.length; i++) {
        const o = walkList[i];
        if (o === a || o.lane !== l || !o.placed || o.hidden) continue;
        const ahead = (o.s - a.s) * dirW;
        if (ahead < -0.15 || ahead > 1.8) continue;
        const lat = o.jit - a.jit;
        if (Math.abs(lat) < 0.72) {
          if (o.mode !== a.mode) {
            const wantJit = dirW > 0 ? 0.55 : -0.55;
            a.jit += (wantJit - a.jit) * Math.min(1, dt * 4.5);
          } else if (ahead > 0 && ahead < 1.25) {
            target = Math.min(target, o.v * 0.85);
          }
        }
      }
    }
    a.v += (target - a.v) * Math.min(1, dt * 5);
    a.s += dirW * a.v * dt;
    if (a.s > l.a1 || a.s < l.a0) {
      a.s = Math.max(l.a0, Math.min(l.a1, a.s));
      a.mode = -a.mode;
    }
    // `lanePlace` reads `mode` as the facing: > 0 follows the lane direction.
    this.lanePlace(a);
    a.y = charGroundY(a.x, a.z);
    a.want = a.v < 0.12 ? Clip.idle : Clip.walk;
    // Greet once when yielding to Glen. Rearm only after he walks away.
    const dist2 = (px - a.x) ** 2 + (pz - a.z) ** 2;
    if (dist2 > 16) a.greetUntil = 0;
    if (!this.battle && yieldToGlen && target === 0 && a.v < 0.12) {
      if (!a.greetUntil) a.greetUntil = this.t + 1 / this.crowd.natural(a.variant, Clip.wave);
      a.yaw = Math.atan2(px - a.x, pz - a.z);
      if (this.t < a.greetUntil) a.want = Clip.wave;
    }
    a.spd = a.v;
  }

  /** Battle reaction of a walker, child or bystander (after its normal place was computed): run away, watch, cheer, walk back. */
  private react(a: Agent, dt: number, px: number, pz: number): void {
    const b = this.battle;
    if (b) {
      if (a.flee === 0 || a.flee === 3) {
        const dx = a.x + a.ox - b.x;
        const dz = a.z + a.oz - b.z;
        const d = Math.hypot(dx, dz);
        if (d < b.fleeR) {
          a.flee = 1;
          const inv = d > 0.01 ? 1 / d : 0;
          a.ux = d > 0.01 ? dx * inv : Math.cos(a.a0 * 2.1);
          a.uz = d > 0.01 ? dz * inv : Math.sin(a.a0 * 2.1);
          // Stand-off: spread between the watch ring and a little further (no two stand on the same spot).
          a.off = Math.max(0, b.watchR + ((a.jit * 7 + a.a0 * 3 + a.x * 0.37) % 1 + 1) % 1 * 5 - d);
          if (this.shoutGap <= 0 && this.shouts < 8 && (a.x - px) ** 2 + (a.z - pz) ** 2 < 55 * 55) {
            this.shoutGap = 0.28;
            this.shouts++;
            this.onShout?.(a.x, charGroundY(a.x, a.z) + 1.9, a.z, 'Awas!');
          }
        }
      }
    } else if (a.flee === 1 || a.flee === 2) a.flee = 3;
    if (a.flee === 0) return;
    // Offset moves: away (running) / back (walking).
    let tx = a.ux * a.off;
    let tz = a.uz * a.off;
    let sp = 5.2;
    if (a.flee === 3) {
      tx = 0;
      tz = 0;
      sp = 2.4;
    }
    const prevX = a.ox, prevZ = a.oz;
    const mx = tx - a.ox;
    const mz = tz - a.oz;
    const md = Math.hypot(mx, mz);
    const step = sp * dt;
    if (md <= step) {
      a.ox = tx;
      a.oz = tz;
      if (a.flee === 3) {
        a.flee = 0;
        a.ox = a.oz = 0;
        return;
      }
      a.flee = 2;
    } else {
      a.ox += (mx / md) * step;
      a.oz += (mz / md) * step;
    }
    if (!clearOfBranches(a.x + a.ox, a.z + a.oz)) {
      if (clearOfBranches(a.x + prevX, a.z + prevZ)) {
        a.ox = prevX;
        a.oz = prevZ;
      } else {
        a.ox = a.oz = 0;
      }
      a.flee = 2;
    }
    a.x += a.ox;
    a.z += a.oz;
    const gy = charGroundY(a.x, a.z);
    if (a.flee === 2) {
      this.watching++;
      // Face the fight; hop and wave when a star just broke.
      a.yaw = Math.atan2(-a.ux, -a.uz);
      const cheer = this.cheerLeft > 0;
      a.y = gy + (cheer ? Math.sin(this.t * 4 + a.a0 * 5) ** 2 * 0.22 : 0);
      a.want = cheer ? Clip.wave : Clip.idle;
      a.spd = 0;
      a.v = 1;
    } else {
      this.fleeing++;
      a.yaw = Math.atan2(mx / (md || 1), mz / (md || 1));
      a.y = gy;
      a.want = a.flee === 1 ? Clip.run : Clip.walk;
      a.spd = sp;
      a.v = 1;
    }
  }

  /** A star broke: the watchers jump for joy ("Hore!"). */
  cheer(px: number, pz: number): void {
    this.cheerLeft = 1.8;
    let n = 0;
    for (const a of this.agents) {
      if (a.flee !== 2 || (a.x - px) ** 2 + (a.z - pz) ** 2 > 40 * 40) continue;
      this.onShout?.(a.x, charGroundY(a.x, a.z) + 1.9, a.z, 'Hore!');
      if (++n >= 2) break;
    }
  }

  /** Child at play: 0 chase in a circle, 1 kicks a ball to a partner, 2 hops about. */
  private kid(a: Agent): void {
    const t = this.t;
    if (a.mode === 0) {
      const th = a.a0 + t * a.w;
      a.x = a.cx + Math.cos(th) * a.r;
      a.z = a.cz + Math.sin(th) * a.r;
      // Tangent direction (model faces +Z): velocity = (-sin, cos) * w.
      a.yaw = Math.atan2(-Math.sin(th) * Math.sign(a.w), Math.cos(th) * Math.sign(a.w));
      a.want = Clip.run;
      a.spd = Math.abs(a.w) * a.r;
      a.y = charGroundY(a.x, a.z);
      a.v = 1;
    } else if (a.mode === 1) {
      // Two partners face each other 6 m apart and hop a little when the ball arrives.
      a.x = a.cx;
      a.z = a.cz;
      a.yaw = a.a0 === 0 ? Math.PI / 2 : -Math.PI / 2;
      const cyc = (t % 3.2) / 1.6;
      const mine = (cyc < 1) === (a.a0 === 0);
      a.y = charGroundY(a.x, a.z) + (mine && cyc % 1 < 0.2 ? 0.25 * Math.sin((cyc % 1) * Math.PI * 5) : 0);
      a.want = mine ? Clip.wave : Clip.idle;
      a.spd = 0;
      a.v = 1;
    } else if (a.mode === 3) {
      a.x = a.cx;
      a.z = a.cz;
      a.y = charGroundY(a.x, a.z);
      // A bystander waves at Glen when he comes close and turns to him, then turns back to the shop or the street.
      const p = this.ctx.player.position;
      const dx = p.x - a.cx;
      const dz = p.z - a.cz;
      const dist2 = dx * dx + dz * dz;
      const near = dist2 < 36 && Math.abs(p.y - a.y) < 3 && !this.battle;
      if (dist2 > 64) a.greetUntil = 0;
      if (near && !a.greetUntil) {
        // Stagger neighbours' greetings, allowing each to turn first.
        a.greetUntil = this.t + 0.22 + a.a0 * 0.08 + 1 / this.crowd.natural(a.variant, Clip.wave);
      }
      const left = a.greetUntil - this.t;
      a.want = near && left > 0 && left * this.crowd.natural(a.variant, Clip.wave) <= 1 ? Clip.wave : Clip.idle;
      a.spd = 0;
      const want = near && left > -1 ? Math.atan2(dx, dz) : a.r + 0.22 * Math.sin(t * 0.83 + a.a0);
      let diff = (want - a.yaw) % (Math.PI * 2);
      if (diff > Math.PI) diff -= Math.PI * 2;
      else if (diff < -Math.PI) diff += Math.PI * 2;
      a.yaw += diff * Math.min(1, this.dt * 4);
      a.v = 1;
    } else {
      a.x = a.cx;
      a.z = a.cz;
      a.yaw = Math.sin(t * 0.7 + a.a0) * 2;
      a.y = charGroundY(a.x, a.z) + Math.abs(Math.sin(t * 5 + a.a0)) * 0.3;
      a.want = Clip.wave;
      a.spd = 0;
      a.v = 1;
    }
  }

  /** The ball of a kicking pair (driven by the first partner): a low arc between the two. */
  private ballStep(a: Agent): void {
    const b = this.balls[a.ball];
    const cyc = (this.t % 3.2) / 1.6;
    const u = cyc % 1;
    const from = cyc < 1 ? a.cx : a.cx + 6;
    const to = cyc < 1 ? a.cx + 6 : a.cx;
    b.x = from + (to - from) * u;
    b.z = a.cz;
    b.y = groundY(b.x, b.z) + 0.16 + 4 * u * (1 - u) * 0.9;
  }
}
