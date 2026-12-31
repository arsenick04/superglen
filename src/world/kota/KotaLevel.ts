import { SceneryColliders } from './CollisionCells';
import { batchGate } from './GateBatch';
import { VisibleScenery } from './VisibleScenery';
import * as THREE from 'three';
import { CityDressing } from './CityDressing';
import { CityNature } from './CityNature';
import { CityFinish } from './CityFinish';
import { CityVolumetrics } from './CityVolumetrics';
import { applySky, setCityEnvironment } from './Sky';
import { buildSkyClouds, type SkyCloudsHandle } from './SkyClouds';
import { mountStorybookFurniture, type StorybookFurnitureHandle } from './StorybookFurniture';
import { CityBrands } from './CityBrands';
import { CityBusTour } from './CityBusTour';
import { nightBackground, rainDayBackground, sunsetBackground, StarField } from './NightSky';
import { setGlenEdge } from '../../player/CostumeLook';
import { DAY, MORNING, NIGHT, RAIN, SUNSET } from '../../config/sky';
import { WorldAtmosphere } from '../../fx/WorldAtmosphere';
import { MotionParticles } from '../../fx/MotionParticles';
import type { Level, LevelContext, TimeOfDay, WeatherMode } from '../Level';
import { makeMaterials } from '../bab1/Batch';
import { makeCityMaterial } from './CityMaterial';
import { groundShade } from './GroundShade';
import { Quality, onQualityChange } from '../../core/Quality';
import { ShadowFollower } from '../../core/ShadowSnap';
import { CITY, CITY_LAYOUT, FACE_VEC, KOTA_REACH, districtAt, type Solid } from './CityData';
import { buildCity, FLAT_BIAS_UNITS, type BuiltCity } from './CityBuilder';
import { ChunkStreamer, STREAM, applyStreamQuality } from './ChunkStreamer';
import { groundY, roadGroundY, islandCoastDist, mountainRimWeight } from './CityTerrain';
import {
  NORTH_FENCE_Z, SWIM_BUOY_COAST_DIST,
  buildCoastalPalms,
  buildMountainsAndIslets,
  buildOcean,
  buildSkySun,
  mountMapBoundariesAndReef,
  type OceanHandle,
  type SkySunHandle,
} from './IslandScenery';
import { mountAlunWorship } from './AlunWorship';
import { mountRegionalScenery } from './RegionalScenery';
import { mountRiverVisuals, type RiverVisualsHandle } from './RiverVisuals';
import { ReefLife } from './ReefLife';
import { mountRiverLife, type RiverLifeHandle } from './RiverLife';
import { RIVER_DOCKS, onRiverBridge, riverCenterX, riverHalfWidth, riverSlopeDXDZ } from './CityRiver';
import { RiverSwim } from './RiverSwim';
import type { FootSurface } from '../../audio/Sfx';
import { CityHud } from './CityHud';
import { CityMap } from './CityMap';
import type { MapSource } from '../MapSource';
import { Chapter1Walk } from './Chapter1Walk';
import { flow, sandboxActive, HILL_DOOR_SPOT, marketBattleSpawn, setArrival, takeArrival, travel } from '../progress';
import { CityD3 } from './CityD3';
import { CITY_GATE_LINES, cityGateMission, cityMissionUnlocked, type GatedChapter } from '../../config/cityMissions';
import { startGate } from '../../core/StartGate';
import { CityLife } from './CityLife';
import { Crowd } from './Crowd';
import { Chapter3 } from './Chapter3';
import { MARKET } from './Bab3Data';
import { Chapter4 } from './Chapter4';
import { Chapter5 } from './Chapter5';
import { SNAKE_FIELD } from './Bab5Data';
import { Chapter6 } from './Chapter6';
import { RAKUS_ARENA } from './Bab6Data';
import { LetterHunt } from './LetterHunt';
import { Chapter7Intro } from './Chapter7Intro';
import { Kit } from '../bab1/Kit';
import { JumpTutorial } from '../bab1/JumpTutorial';
import { AaraActor } from './Aara';
import { AaraFollower } from './AaraFollower';
import { mountGlenHomeCar } from './GlenHomeCar';
import { CheetahPortal, CHEETAH_RETURN_SPOT } from './CheetahPortal';
import { Chapter9, SavanaCityGate, SAVANA_RETURN_SPOT } from './Chapter9';
import { Chapter10, OrchardCityGate, ORCHARD_RETURN_SPOT } from './Chapter10';
import { GiraffePortal, GIRAFFE_RETURN_SPOT } from './GiraffePortal';
import { Chapter11, BeachCityGate, BEACH_RETURN_SPOT } from './Chapter11';
import { SharkPortal, SHARK_RETURN_SPOT } from './SharkPortal';
import { Chapter12, ZooCityGate, ZOO_RETURN_SPOT, ZOO_GATE_POS } from './Chapter12';
import { Chapter13 } from './Chapter13';

/** Recipes are CPU-only and identical on every visit: built once per page. */
let BUILT: BuiltCity | null = null;

/**
 * KOTA BOTANICA (`?level=kota`): the open city for free roaming as Glen or Superglen. Data: CityData.ts (layout, routes,
 * colliders), visuals: CityBuilder.ts, streaming: ChunkStreamer.ts.
 *
 * The world edge is soft: walking or flying toward it eases the child back (Flight.groundBounds / bounds), behind that a forest
 * and a ring of steep hills; the ground goes on under all of it, and a fall still returns to the last safe spot.
 *
 * STORY (world/progress.ts has the flow):
 *   Chapter 1 not done: Glen only (no powers, no switch), start at the school, Chapter1Walk guides to the hill.
 *   Chapter 1 done:     the save's powers, the switch allowed; Chapter 2 done: every power.
 *   The door of the old building (`CITY_LAYOUT.lab.door`): reaching it discovers the building (map) and fires
 *   `onLabEntrance`; pressing at it fades into the lab (`enterLab`). Coming out of the lab arrives at `HILL_DOOR_SPOT`.
 *   `?level=kota` (debug, `flow.sandbox`): free roam as before (unless the save says Chapter 3 waits: then the story; `&free=1` forces it), every power, plaza spawn, no Chapter 1 walk.
 *
 * EXTENSION POINTS for D3 (coins, bike, people, missions, signposts): build them in `build()` after the streamer (chunk
 * colliders near the spawn are ready then), tick them in `fixedUpdate` / `update`; put static placement data into
 * CityData.ts (a Solid for anything with a collider, then `npm run check:reach`); guide with `ctx.objectives` (the map star
 * follows `map.goal()` -> `this.goal`, set it with `setGoal`). `this.story` is non-null only during Chapter 1.
 */
export class KotaLevel implements Level {
  readonly id = 'kota';
  spawn: { x: number; y: number; z: number; yaw: number } = { ...CITY_LAYOUT.spawn };
  /** "Kembali ke tengah kota": the plaza, whatever the spawn was. */
  readonly home = { ...CITY_LAYOUT.spawn };
  /** Story hook: the player reached the door of the hidden old Barongsai building (discovery). */
  onLabEntrance: (() => void) | null = null;
  /** Chapter 1's walk (null when Chapter 1 is done or in the debug free roam). */
  story: Chapter1Walk | null = null;
  /** Map star override (null: the star follows the objective beam). */
  private goalOverride: { x: number; z: number } | null = null;
  private storyLight = false;
  /** Show the beam on the door once the player is this far from it (between Chapter 1 and 2). */
  private doorBeam = false;
  private readonly doorTarget = new THREE.Vector3();
  /** A chapter hook waiting for the child to help a resident first (config/cityMissions.ts). */
  private gate: { chapter: GatedChapter; mission: string; start: () => void } | null = null;
  private gateBannerEl: HTMLDivElement | null = null;
  /** Debug free roam / chapter previews: no mission is locked and no gate waits. */
  private gateOpen = false;
  /** Mini map and full map data (the old building shows only after it was found). */
  map: MapSource | undefined;
  private cityMap!: CityMap;
  /** Package D3 (coins, bikes, people, signposts): null during the Chapter 1 walk. */
  d3: CityD3 | null = null;
  /** D6 L14: ambient pedestrians, children and traffic (always, also during the Chapter 1 walk). */
  life: CityLife | null = null;
  /** The animated people (residents, pedestrians, children, the doctor): packed once per frame in `update`. */
  crowd!: Crowd;
  /** Package D4: Chapter 3 (the market) while it is on: Chapter 2 done, Chapter 3 not (null otherwise). */
  ch3: Chapter3 | null = null;
  /** Package D5: Chapter 4 (Aara, the park clues, the figure) while it is on: Chapter 3 done, Chapter 4 not (null otherwise). */
  ch4: Chapter4 | null = null;
  /** Package L11b: Chapter 5 (Aara to the Lab, Ular Melar) while it is on: Chapter 4 done, Chapter 5 not (null otherwise). */
  ch5: Chapter5 | null = null;
  /** Chapter 6 (Gudang Pasar, Tikus Rakus) while it is on: Chapter 5 done, Chapter 6 not (null otherwise). */
  ch6: Chapter6 | null = null;
  private letters: LetterHunt | null = null;
  private elangIntro: Chapter7Intro | null = null;
  private forestAara: AaraActor | null = null;
  private forestAaraFollower: AaraFollower | null = null;
  private cheetahPortal: CheetahPortal | null = null;
  private giraffePortal: GiraffePortal | null = null;
  private sharkPortal: SharkPortal | null = null;
  private savanaGate: SavanaCityGate | null = null;
  private orchardGate: OrchardCityGate | null = null;
  private beachGate: BeachCityGate | null = null;
  private ch9: Chapter9 | null = null;
  private ch10: Chapter10 | null = null;
  private ch11: Chapter11 | null = null;
  private zooGate: ZooCityGate | null = null;
  private ch12: Chapter12 | null = null;

  private ctx!: LevelContext;
  /** The city's shared lit material (small story models use it: no new shader). */
  private lit!: THREE.Material;
  private cityLit!: THREE.Material;
  private cityDeco!: THREE.Material;
  private streamer!: ChunkStreamer;
  private hud!: CityHud;
  private sun!: THREE.DirectionalLight;
  private hemi!: THREE.HemisphereLight;
  private lampPool: THREE.PointLight | null = null;
  private stars: StarField | null = null;
  private parkedCar?: THREE.Group;
  private dressing!: CityDressing;
  private trees!: CityNature;
  private atmo!: WorldAtmosphere;
  private motionParticles: MotionParticles | null = null;
  private ocean: OceanHandle | null = null;
  private skySun: SkySunHandle | null = null;
  private skyClouds: SkyCloudsHandle | null = null;
  private gateDetails: THREE.Object3D[] = [];
  private scenery!: VisibleScenery;
  private furniture: StorybookFurnitureHandle | null = null;
  private brands: CityBrands | null = null;
  private busTour: CityBusTour | null = null;
  private river: RiverVisualsHandle | null = null;
  private reefLife: ReefLife | null = null;
  private riverLife: RiverLifeHandle | null = null;
  private riverSwim: RiverSwim | null = null;
  private follower: ShadowFollower | null = null;
  private readonly sunOffset = new THREE.Vector3(...DAY.sunOffset);
  private finish?: CityFinish;
  private volumetrics: CityVolumetrics | null = null;
  private groundShadeMap?: THREE.DataTexture;
  private glimmer!: THREE.Mesh;
  private glimmerMat!: THREE.MeshBasicMaterial;
  private t = 0;
  private labFound = false;
  private hillIntroStarted = false;
  private lastHud = '';
  private lastDistrict = '';
  private mood: TimeOfDay = 'day';
  private weather: WeatherMode = 'clear';
  private weatherPinned = false;
  private completedMissions = 0;
  private morningTone = false;
  private dynamicBg: THREE.Texture | null = null;

  build(ctx: LevelContext): void {
    this.ctx = ctx;
    this.completedMissions = ctx.save.data.city.missions.length;
    const { scene, root, physics, game } = ctx;
    this.cityMap = new CityMap(() => ctx.save.data.discovered.lab);
    this.cityMap.goal = () => this.goalOverride ?? (ctx.objectives.active ? ctx.objectives.position : null);
    this.map = this.cityMap;
    ctx.audio.music.setScene('jelajah');
    const sandbox = sandboxActive(ctx.save);
    const bab1 = ctx.save.isChapterDone('bab1');
    const arrival = takeArrival('kota');
    {
      // Glen's hearts show in the city once Chapter 1 is behind him. The Rumah Sakit rest spot: on the pavement in front of it.
      const hb = CITY_LAYOUT.buildings.find((b) => b.kind === 'hospital');
      if (hb) {
        const [fx, fz] = FACE_VEC[hb.face];
        const half = hb.face < 2 ? hb.d / 2 : hb.w / 2;
        ctx.health.hospital = { x: hb.x + fx * (half + 3.2), z: hb.z + fz * (half + 3.2), yaw: Math.atan2(fx, fz) };
      }
      ctx.health.setShown(sandbox || bab1);
      ctx.onDispose(() => {
        ctx.health.hospital = null;
        ctx.health.setShown(false);
      });
    }
    if (!sandbox) ctx.save.setWhere('kota');
    if (sandbox || ctx.save.isChapterDone('bab2')) {
      // Free roam: every power on (not written to the save), the child may switch Glen <-> Superglen.
      game.setTransformAllowed(true);
      game.setPlayerMode(ctx.save.data.lastMode, false);
      game.setSkills({ laser: true, shield: true, fly: true });
    } else if (bab1) {
      // Between Chapter 1 and 2: the costume is his (the switch), the powers are what the save has unlocked.
      game.setTransformAllowed(true);
      game.setPlayerMode(ctx.save.data.lastMode, false);
    } else {
      // Chapter 1: Glen walking home from school, no powers yet.
      game.setTransformAllowed(false);
      game.setSkills({ laser: false, shield: false, fly: false });
      game.setPlayerMode('glen', false);
    }
    if (arrival === 'marketBattle') {
      this.spawn = marketBattleSpawn(ctx.save.data.bab3.step);
    } else if (arrival === 'snakeVictory') {
      this.spawn = { x: SNAKE_FIELD.x, y: 0, z: SNAKE_FIELD.z + 9, yaw: Math.PI };
    } else if (arrival === 'rakusVictory') {
      this.spawn = { x: RAKUS_ARENA.x, y: 0, z: RAKUS_ARENA.z, yaw: Math.PI };
    } else if (arrival === 'elangVictory' || arrival === 'bankApproach') {
      const bank = CITY_LAYOUT.buildings.find((b) => b.kind === 'bank');
      if (bank) {
        const [fx, fz] = FACE_VEC[bank.face];
        const half = bank.face < 2 ? bank.d / 2 : bank.w / 2;
        // Preview starts outside the encounter so the player approaches the Bank naturally.
        const distance = arrival === 'bankApproach' ? half + 20 : half + 5;
        this.spawn = { x: bank.x + fx * distance, y: bank.base, z: bank.z + fz * distance, yaw: Math.atan2(-fx, -fz) };
      }
    } else if (arrival === 'homeMorning') {
      this.spawn = this.glenHomeSpot();
    } else if (arrival === 'hillDoor') {
      // Out of the old building: it is known now (the map shows it).
      this.spawn = { ...HILL_DOOR_SPOT };
      ctx.save.discoverLab();
    } else if (arrival === 'cheetahArch') {
      this.spawn = { ...CHEETAH_RETURN_SPOT };
    } else if (arrival === 'savanaGate') {
      this.spawn = { ...SAVANA_RETURN_SPOT };
    } else if (arrival === 'orchardGate') {
      this.spawn = { ...ORCHARD_RETURN_SPOT };
    } else if (arrival === 'giraffeArch') {
      this.spawn = { ...GIRAFFE_RETURN_SPOT };
    } else if (arrival === 'beachGate') {
      this.spawn = { ...BEACH_RETURN_SPOT };
    } else if (arrival === 'sharkArch') {
      this.spawn = { ...SHARK_RETURN_SPOT };
    } else if (arrival === 'zooGate') {
      this.spawn = { ...ZOO_RETURN_SPOT };
    }
    else if (!sandbox && !bab1) this.spawn = { ...CITY_LAYOUT.chapter1.start };
    else if (sandbox && new URLSearchParams(window.location.search).get('spot') === 'rumah-glen') {
      this.spawn = this.glenHomeSpot();
    }
    else if (sandbox && new URLSearchParams(window.location.search).get('spot') === 'taman-selatan') {
      this.spawn = { x: -72, y: groundY(-72, 82), z: 82, yaw: Math.PI };
    }
    else if (sandbox && new URLSearchParams(window.location.search).get('spot') === 'taman-utara') {
      this.spawn = { x: -72, y: groundY(-72, 35), z: 35, yaw: Math.PI };
    }
    else if (sandbox && new URLSearchParams(window.location.search).get('tour') === '1') {
      // Direct preview spawn right beside Halte Alun-Alun Barat facing Pak Budi & Bus Wisata Trans Botanica!
      this.spawn = { x: -40.8, y: groundY(-40.8, -18.5), z: -18.5, yaw: Math.PI * 1.12 };
    }
    else if (sandbox && new URLSearchParams(window.location.search).get('spot') === 'west-beach') {
      // Free-roam preview looking west. Story arrivals always take priority.
      this.spawn = { x: -144, y: groundY(-144, 0), z: 0, yaw: -Math.PI / 2 + 0.10 };
    }
    // Align outer flight/ground safety bounds directly behind the visible North mountain fence, coastal cliffs & floating ocean swim buoys (zero invisible bouncing in open space!).
    const box = { minX: -183, maxX: 183, minZ: NORTH_FENCE_Z - 2.5, maxZ: 183, margin: 3, push: CITY.boundsPush };
    ctx.player.flight.maxFlyHeight = CITY.flyHeight;
    ctx.player.flight.bounds = box;
    ctx.player.flight.groundBounds = box;

    const urlParams = new URLSearchParams(window.location.search);
    const tod = urlParams.get('tod');
    const weatherParam = urlParams.get('weather');
    const morning = tod === 'morning' || (!tod && arrival === 'homeMorning');
    this.morningTone = morning;
    this.weatherPinned = weatherParam === 'rain' || weatherParam === 'clear';
    this.weather = this.pickNaturalWeather(weatherParam, sandbox, bab1, arrival);
    const daylight = morning ? MORNING : DAY;
    this.sunOffset.set(daylight.sunOffset[0], daylight.sunOffset[1], daylight.sunOffset[2]);
    setGlenEdge(morning ? 0xffdfa8 : 0xffefcc, 0.56);
    ctx.onDispose(() => {
      this.replaceDynamicBg(null);
      setGlenEdge();
    });
    // Bright daylight: sky, a long fog (the far layer is cheap), one shadow-casting sun that follows the player.
    scene.userData.cityDaylight = true;
    ctx.onDispose(() => { delete scene.userData.cityDaylight; });
    const sky = 0x5ab8ff;
    scene.background = new THREE.Color(sky);
    // Physical fog distances keep the same colour on touch and desktop; draw distance can still follow the preset.
    // Start the atmospheric perspective before the skyline: distant blocks
    // recede while the player and nearby NPCs remain crisp.
    scene.fog = new THREE.Fog(daylight.fog, daylight.near * Quality.fogScale, daylight.far * Quality.fogScale);
    const hemi = new THREE.HemisphereLight(daylight.hemiSky, daylight.hemiGround, 1.36);
    this.hemi = hemi;
    root.add(hemi);
    this.sun = new THREE.DirectionalLight(daylight.lightColor, daylight.lightIntensity);
    // Keep a stronger fallback fill on devices without the environment map.
    applySky(scene, () => {
      hemi.intensity = daylight.hemiIntensity;
      scene.environmentIntensity = daylight.envIntensity;
    });
    this.atmo = new WorldAtmosphere(ctx, 'kota', { fountains: CITY_LAYOUT.ponds.map((p) => ({ ...p, y: groundY(p.x, p.z) })) });
    // Pulau Botanica surroundings: animated tropical ocean + sculpted layered mountains & offshore islets (2 draw calls total).
    this.ocean = buildOcean();
    root.add(this.ocean.mesh);
    ctx.onDispose(() => { this.ocean?.dispose(); this.ocean = null; });
    const mountains = buildMountainsAndIslets();
    root.add(mountains);
    ctx.onDispose(() => {
      mountains.geometry.dispose();
      (mountains.material as THREE.Material).dispose();
    });
    const coast: Solid[] | undefined = BUILT ? undefined : [];
    const palms = buildCoastalPalms(coast, CITY_LAYOUT.roads, CITY_LAYOUT.buildings);
    root.add(palms);
    ctx.onDispose(() => {
      palms.geometry.dispose();
      (palms.material as THREE.Material).dispose();
    });
    this.skySun = buildSkySun();
    root.add(this.skySun.mesh);
    ctx.onDispose(() => { this.skySun?.dispose(); this.skySun = null; });
    this.skyClouds = buildSkyClouds();
    root.add(this.skyClouds.mesh);
    ctx.onDispose(() => { this.skyClouds?.dispose(); this.skyClouds = null; });
    // Alun-Alun 4 Houses of Worship (Masjid, Gereja, Wihara, Pura) + Regional Sawah Terasering & Metropolitan Skyline!
    mountAlunWorship(ctx);
    const scenery = new SceneryColliders();
    mountRegionalScenery(ctx, scenery);
    // Visible map boundaries (North mountain reserve fence, road-end guardrails, river log boom, NW/NE coastal cliffs) + coastal swim buoys & underwater coral reef!
    const plants = mountMapBoundariesAndReef(ctx, scenery, coast);
    this.reefLife = new ReefLife(root, plants);
    ctx.onDispose(() => { this.reefLife?.dispose(); this.reefLife = null; });
    // Sungai Botanica: flowing river shader, 5 zonal bridges, 2 wooden swimming docks & kid-safe swimming for Glen/Superglen!
    const finish = this.finish = Quality.cheapMaterials ? undefined : new CityFinish(ctx);
    ctx.onDispose(() => { this.finish = undefined; });
    this.river = mountRiverVisuals(ctx, scenery, finish);
    ctx.onDispose(() => { this.river = null; });
    this.riverSwim = new RiverSwim(ctx, () => ctx.dialog.active || !ctx.game.controlsEnabled);
    ctx.onDispose(() => { this.riverSwim = null; });
    this.motionParticles = new MotionParticles(ctx);
    ctx.onDispose(() => { this.motionParticles = null; });
    ctx.setSurfaceResolver((x, y, z): FootSurface => this.surfaceAt(x, y, z));
    this.sun.castShadow = Quality.shadows;
    if (Quality.shadows) {
      const s = this.sun.shadow;
      // Tight depth range (the light sits ~57 m from the player): bias is relative to it, so a long range means a big offset.
      s.camera.near = 8;
      s.camera.far = 100;
      // Soft, light shadows (storybook look): wider PCF kernel, tuned per mood/weather.
      s.intensity = daylight.shadowIntensity;
      this.applyShadowQuality();
      this.follower = new ShadowFollower(this.sun, this.sunOffset, Quality.shadowArea, Quality.shadowMapSize);
      // The quality tier can change while playing (Otomatis): a new map size and shadow distance.
      ctx.onDispose(onQualityChange(() => {
        this.applyShadowQuality();
        if (this.groundShadeMap) groundShade(CITY_LAYOUT, this.sunOffset, this.castStrength, this.groundShadeMap, this.reefLife?.garden.beds);
      }));
    }
    // Pre-mount the warm night light pool at intensity 0 so toggling Night <-> Day/Sunset never triggers shader recompilation!
    this.lampPool = new THREE.PointLight(NIGHT.lampColor, 0, NIGHT.lampDistance, 1.6);
    root.add(this.lampPool);
    root.add(this.sun, this.sun.target);
    this.volumetrics = new CityVolumetrics(ctx);
    ctx.onDispose(() => { this.volumetrics = null; });

    if (tod === 'night') this.setNight();
    else if (tod === 'sunset') this.setSunset();
    else if (!sandbox && ctx.save.data.interlude === 'forest_home') this.setSunset();
    else if (!sandbox && this.isWalkingHome()) this.setNight();
    else if (this.weather === 'rain') this.applyAtmosphere();
    else {
      setCityEnvironment(scene, this.mood, this.morningTone);
      this.finish?.setMood(this.mood, false, this.morningTone);
      this.skyClouds?.setMood(this.mood, this.weather, this.morningTone);
      this.volumetrics.setMood(this.mood, this.weather, this.sunOffset, this.morningTone);
    }

    BUILT ??= buildCity(CITY_LAYOUT, coast);
    const mats = makeMaterials();
    this.lit = mats.lit;
    this.cityLit = makeCityMaterial(undefined, undefined, undefined, finish);
    // Depth bias (see CityMaterial): decorations (deco) lie on the lit parts, the bright climbing edges (glow) on top of both.
    this.cityDeco = makeCityMaterial([-1, -4], undefined, undefined, finish);
    mats.glow.polygonOffset = true;
    mats.glow.polygonOffsetFactor = -2;
    mats.glow.polygonOffsetUnits = -8;
    // Terrain-draped road/ground levels: layered cleanly by depth bias above the subdivided island terrain.
    const flatCount = Math.max(BUILT.flatLayers.length, BUILT.drapedLayers.length);
    const shade = Quality.cheapMaterials ? undefined : groundShade(CITY_LAYOUT, this.sunOffset, this.castStrength, undefined, this.reefLife.garden.beds);
    this.groundShadeMap = shade;
    if (shade) ctx.onDispose(() => { shade.dispose(); this.groundShadeMap = undefined; });
    const flatMats = Array.from({ length: flatCount }, (_, lv) =>
      makeCityMaterial(lv === 0 ? undefined : [-1.25 * lv, -lv * FLAT_BIAS_UNITS], shade, lv === 0 ? this.ocean?.clock : undefined, finish));
    applyStreamQuality();
    ctx.onDispose(onQualityChange(applyStreamQuality));
    this.streamer = new ChunkStreamer(BUILT, physics, root, this.cityLit, mats.glow, this.cityDeco, flatMats, scenery.solids);
    // L18: buildings dressed with Kenney / owner models (one batched draw call + the custom buildings).
    this.dressing = new CityDressing(CITY_LAYOUT, root);
    ctx.onDispose(() => this.dressing.dispose());
    this.dressing.update(this.spawn.x, this.spawn.z, true);
    this.trees = new CityNature(ctx);
    this.trees.update(this.spawn.x, this.spawn.z);
    this.furniture = mountStorybookFurniture(CITY_LAYOUT, root);
    this.scenery = new VisibleScenery(root);
    this.furniture.setMood(this.mood, this.weather);
    ctx.onDispose(() => { this.furniture?.dispose(); this.furniture = null; });
    this.brands = new CityBrands(ctx);
    this.brands.setMood(this.mood);
    ctx.onDispose(() => { this.brands = null; });
    this.parkedCar = mountGlenHomeCar(ctx);
    // The spawn's neighbourhood is complete before the player is placed (LevelManager refreshes the queries after build).
    const sp = this.spawn;
    this.streamer.ensureNear(sp.x, sp.z, STREAM.colIn);
    this.streamer.flushVisuals(sp.x, sp.z);
    // CityData keeps the jump-bar collider after Chapter 1. Keep its striped
    // visual too, otherwise returning players trip over an invisible bar.
    if (sandbox || bab1) {
      const b = CITY_LAYOUT.chapter1.bar;
      const kit = new Kit(ctx.physics, mats, true);
      new JumpTutorial(ctx, kit, ctx.fx.sparkles, { x: b.x, z: b.z, half: b.w / 2, h: b.h, plankDx: 1.6, collider: false, y: groundY(b.x, b.z) });
      kit.build(root);
    }

    // The hidden old Barongsai building: a faint golden glimmer at its door and the hook zone.
    const door = CITY_LAYOUT.lab.door;
    this.glimmerMat = new THREE.MeshBasicMaterial({ color: 0xffd87a, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    this.glimmer = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 6), this.glimmerMat);
    this.glimmer.position.set(door.x, door.y + 1.1, door.z + 0.2);
    root.add(this.glimmer);
    ctx.interactions.addZone({
      shape: 'sphere',
      center: new THREE.Vector3(door.x, door.y + 0.6, door.z + 0.8),
      radius: 2.6,
      once: false,
      onEnter: () => {
        this.labFound = true;
        if (!ctx.save.data.discovered.lab) {
          ctx.save.discoverLab();
          this.cityMap.invalidate();
        }
        this.hud.show('Gedung Barongsai Tua', 0xc9a46f, true);
        ctx.game.debugInfo.labFound = true;
        if (!sandbox && !bab1 && !this.hillIntroStarted) {
          this.hillIntroStarted = true;
          // The hill film is the doorway into the story building: when it ends,
          // carry Glen straight inside instead of leaving him outside at the door.
          void ctx.game.playCinematic('hill').then(() => this.enterLab());
        } else {
          this.onLabEntrance?.();
        }
      },
    });
    // Going in: press at the door (hand icon). Works whenever the building is known (it is, once the zone above was reached).
    ctx.interactions.add({
      position: new THREE.Vector3(door.x, door.y + 0.2, door.z + 0.9),
      radius: 2.4,
      icon: 'hand',
      promptHeight: 1.9,
      enabled: () => ctx.save.data.discovered.lab || this.labFound,
      onInteract: () => this.enterLab(),
    });

    // D3: the city fills up once Chapter 1 is done (and in the free roam). Never during the Chapter 1 walk.
    this.crowd = new Crowd(ctx.root);
    ctx.onDispose(() => this.crowd.dispose());
    this.riverLife = mountRiverLife(ctx, this.crowd);
    ctx.onDispose(() => { this.riverLife?.dispose(); this.riverLife = null; });
    const freeActivityOk = (): boolean =>
      flow.free || ((ctx.save.data.interlude === '' || this.gate !== null) && !this.doorBeam && !(this.ch3?.active ?? false) && !(this.ch4?.active ?? false) && !(this.ch5?.active ?? false) && !(this.ch6?.active ?? false));
    const qs = new URLSearchParams(window.location.search);
    const tourPreview = qs.get('tour') === '1';
    this.gateOpen = sandbox || ['ch9', 'ch10', 'ch11', 'ch12', 'ch13'].some((k) => qs.get(k) === '1');
    if (sandbox || bab1) {
      this.d3 = new CityD3(ctx, mats.lit, this.cityMap, freeActivityOk, this.crowd, (id) => cityMissionUnlocked(ctx.save, id, this.gateOpen));
      const prevChange = this.d3.people.onChange;
      this.d3.people.onChange = () => {
        prevChange?.();
        this.onMissionChange();
      };
      if (this.brands) {
        this.busTour = new CityBusTour(
          ctx,
          mats.lit,
          this.crowd,
          this.brands.busWrapMaterial,
          freeActivityOk,
          () => {
            if (this.d3?.skate.isRiding) this.d3.skate.toggle();
          },
          (goal) => this.setGoal(goal),
        );
        ctx.onDispose(() => { this.busTour = null; });
      }
    }
    const ch9Preview = new URLSearchParams(window.location.search).get('ch9') === '1';
    const ch10Preview = new URLSearchParams(window.location.search).get('ch10') === '1';
    const ch11Preview = new URLSearchParams(window.location.search).get('ch11') === '1';
    const part1Done = ctx.save.isChapterDone('ending');
    const bab9Done = ctx.save.isChapterDone('bab9');
    const bab10Done = ctx.save.isChapterDone('bab10');
    const ch12Preview = new URLSearchParams(window.location.search).get('ch12') === '1';
    const bab11Done = ctx.save.isChapterDone('bab11');
    const bab12Done = ctx.save.isChapterDone('bab12');
    const ch13Preview = new URLSearchParams(window.location.search).get('ch13') === '1';
    const bab13Done = ctx.save.isChapterDone('bab13');
    const firstGate = root.children.length;
    // Quick replay arches in Alun-Alun appear only AFTER each chapter story is completed (or debug free-roam).
    if (sandbox || bab9Done) {
      this.cheetahPortal = new CheetahPortal(ctx, () => sandbox || freeActivityOk());
    }
    if (sandbox || bab10Done) {
      this.giraffePortal = new GiraffePortal(ctx, () => sandbox || freeActivityOk());
    }
    if (sandbox || bab11Done) {
      this.sharkPortal = new SharkPortal(ctx, () => sandbox || freeActivityOk());
    }
    // East Road gateway to Padang Savana opens once Part 1 is complete (or ?ch9=1 / ?free=1).
    if (sandbox || part1Done || ch9Preview) {
      this.savanaGate = new SavanaCityGate(ctx, () => sandbox || bab9Done || (this.ch9?.gateReady ?? false));
      this.cityMap.savana = { x: 102, z: 0 };
      this.cityMap.invalidate();
    }
    // West Road gateway to Kebun Buah Bukit opens once Chapter 9 is complete (or ?ch10=1 / ?free=1).
    if (sandbox || bab9Done || ch10Preview) {
      this.orchardGate = new OrchardCityGate(ctx, () => sandbox || bab10Done || (this.ch10?.gateReady ?? false));
      this.cityMap.orchard = { x: -102, z: 0 };
      this.cityMap.invalidate();
    }
    // South Road gateway to Pantai Botanica opens once Chapter 10 is complete (or ?ch11=1 / ?free=1).
    if (sandbox || bab10Done || ch11Preview) {
      this.beachGate = new BeachCityGate(ctx, () => sandbox || bab11Done || (this.ch11?.gateReady ?? false));
      this.cityMap.beach = { x: 0, z: 102 };
      this.cityMap.invalidate();
    }
    // North Road gateway to Kebun Binatang Botanica opens once Chapter 11 is complete (or ?ch12=1 / ?ch13=1 / ?free=1); it stays open after Chapter 12.
    if (sandbox || bab11Done || ch12Preview || ch13Preview) {
      this.zooGate = new ZooCityGate(ctx, () => sandbox || bab12Done || ch13Preview || (this.ch12?.gateReady ?? false));
      this.cityMap.zoo = { x: ZOO_GATE_POS.x, z: ZOO_GATE_POS.z + 2 };
      this.cityMap.invalidate();
    }

    // Only the replay arches and road gateways created above use this distance LOD.
    for (const group of root.children.slice(firstGate)) {
      if (group instanceof THREE.Group) this.gateDetails.push(...batchGate(ctx, group));
    }
    this.life = new CityLife(ctx, this.crowd, this.brands?.busWrapMaterial);
    ctx.battle.setCity(this.life);
    ctx.onDispose(() => ctx.battle.setCity(null));
    this.hud = new CityHud(ctx.ui, CITY_LAYOUT.pois);
    ctx.onDispose(() => this.hud.dispose());
    this.hud.prime(sp.x, sp.z);
    this.hud.show('Kota Botanica', 0xf2b632, true);
    if (!flow.free) this.setupHomeInterlude(arrival);
    if (tourPreview) this.busTour?.guideToStart();
    if (!sandbox && (ctx.save.data.interlude === 'elang_bank' || ctx.save.data.interlude === 'elang_met')) {
      ctx.game.preloadCinematic('elang');
      this.elangIntro = new Chapter7Intro(ctx, () => {
        this.hud.show('Elang Belang di atas Bank', 0x8bbdff, true);
        ctx.seq.run(async () => {
          await ctx.game.playCinematic('elang');
          await ctx.game.loadLevel('battle-elang');
        });
      });
      this.hud.show('Malam hari — menuju Bank', 0x8bbdff, true);
    }
    if (!sandbox && ctx.save.isChapterDone('bab6') && ctx.save.data.interlude === 'rakus_letters') {
      this.letters = new LetterHunt(ctx, (goal) => this.setGoal(goal), () => {
        this.hud.show('SUPERGLEN lengkap! Nino menunggu di Lab', 0xffd23f, true);
        this.setupHomeInterlude(null);
      });
    }

    if (!sandbox && !bab1) {
      // Chapter 1: guided walk from the school to the hill; the light in the old building shows from far away.
      this.story = new Chapter1Walk(ctx);
      this.storyLight = true;
      this.story.start();
      // The map star: the old building itself (the destination), not the next waypoint.
      const d = CITY_LAYOUT.lab.door;
      this.goalOverride = { x: d.x, z: d.z };
      ctx.onDispose(() => this.story?.dispose());
    } else if (!sandbox && arrival === 'hillDoor' && !ctx.save.isChapterDone('bab2') && ctx.save.data.interlude === '') {
      // Out of the lab between the chapters: the beam shows the way back in (Nino waits with Chapter 2), once the player
      // has walked a bit away (right at the door the camera would stand inside the beam).
      this.doorBeam = true;
      this.goalOverride = { x: door.x, z: door.z };
    }

    // D4: Chapter 3 (the market) follows Chapter 2. Never in the debug free roam.
    if (!sandbox && ctx.save.isChapterDone('bab2') && !ctx.save.isChapterDone('bab3')) {
      this.holdGate('bab3', () => {
        try {
          if ((window as unknown as { __SG_BREAK_CH3?: boolean }).__SG_BREAK_CH3 === true) throw new Error('test: Chapter 3 broken on purpose');
          this.ch3 = new Chapter3(ctx, {
            setGoal: (g) => this.setGoal(g),
            dropMission: () => this.d3?.people.drop(),
            finished: () => this.d3?.people.onChange?.(),
            placePlayer: (x, z, yaw) => this.placePlayer(x, z, yaw),
            afterParty: () => this.startCh4(),
          }, this.crowd);
          this.ch3.start();
        } catch (err) {
          // Safety net: whatever goes wrong inside the chapter, the city still finishes building and the child is pointed to the market.
          const planned = (window as unknown as { __SG_BREAK_CH3?: boolean }).__SG_BREAK_CH3 === true;
          (planned ? console.warn : console.error)('Chapter 3 failed to start:', err);
          this.ch3 = null;
          this.setGoal({ x: MARKET.hub.x, z: MARKET.hub.z });
          ctx.objectives.set(new THREE.Vector3(MARKET.hub.x, 0, MARKET.hub.z));
          ctx.game.debugInfo.ch3Fallback = true;
        }
      });
    } else if (!sandbox && ctx.save.isChapterDone('bab3') && !ctx.save.isChapterDone('bab4')) {
      this.startCh4();
    } else if (!sandbox && ctx.save.isChapterDone('bab4') && !ctx.save.isChapterDone('bab5')) {
      this.startCh5();
    } else if (!sandbox && ctx.save.isChapterDone('bab5') && !ctx.save.isChapterDone('bab6')) {
      if (ctx.save.data.interlude === 'snake_lab') this.startCh5();
      else if (ctx.save.data.interlude === '') this.startCh6();
    } else if ((!sandbox && part1Done && !bab9Done) || ch9Preview) {
      this.holdGate('bab9', () => {
        this.ch9 = new Chapter9(ctx, mats.lit, (g) => this.setGoal(g), (label, color) => this.hud.show(label, color, true));
        this.ch9.start();
      });
    } else if ((!sandbox && bab9Done && !bab10Done) || ch10Preview) {
      this.holdGate('bab10', () => {
        this.ch10 = new Chapter10(ctx, mats.lit, (g) => this.setGoal(g), (label, color) => this.hud.show(label, color, true));
        this.ch10.start();
      });
    } else if ((!sandbox && bab10Done && !bab11Done) || ch11Preview) {
      this.ch11 = new Chapter11(ctx);
    } else if ((!sandbox && bab11Done && !bab12Done) || ch12Preview) {
      this.ch12 = new Chapter12(ctx, (label, color) => this.hud.show(label, color, true));
    } else if ((!sandbox && bab12Done && !bab13Done) || ch13Preview) {
      // Chapter 13: the zoo opens a new attraction; the beam and the map star point at the zoo gateway.
      void new Chapter13(ctx, (label, color) => this.hud.show(label, color, true));
    }

    const info = game.debugInfo;
    info.weather = this.weather;
    info.mood = this.mood;
    info.buildings = CITY_LAYOUT.buildings.length;
    info.footholds = KOTA_REACH.footholds.length;
    info.chunks = BUILT.chunks.length;
    info.chunkSize = CITY.chunk;
    info.playHalf = CITY.playHalf;
    info.labX = door.x;
    info.labY = door.y;
    info.labZ = door.z;
    info.labDist = Math.round(Math.hypot(door.x, door.z) * 10) / 10;
    info.labFound = false;
    info.farTris = Math.round((BUILT.far.reduce((a, r) => a + r.indices, 0) + BUILT.flat.indices + BUILT.flatLayers.reduce((a, r) => a + r.indices, 0)) / 3);
    info.slotVerts = this.streamer.slotCapacity.join(',');
    let maxChunkTris = 0;
    for (const c of BUILT.chunks) maxChunkTris = Math.max(maxChunkTris, (c.lit.indices + c.deco.indices + c.glow.indices) / 3);
    info.maxChunkTris = Math.round(maxChunkTris);
    if ((window as unknown as { __SG_TEST?: boolean }).__SG_TEST === true) {
      info.avenueDeckY = roadGroundY(50, -20);
      info.underpassY = roadGroundY(-50, 30);
      info.eastStartY = roadGroundY(120, 50);
      info.buoyDistance = SWIM_BUOY_COAST_DIST;
      info.worldEast = box.maxX;
      // Test-only: a few roofs per class (x, z, top) the smoke test drops the player onto.
      const pick = (cls: string): { id: string; x: number; z: number; top: number }[] =>
        CITY_LAYOUT.buildings
          .filter((b) => b.cls === cls)
          .filter((_, i) => i % 9 === 0)
          .map((b) => ({ id: b.id, x: b.x, z: b.z, top: b.base + b.wall }));
      info.roofSamples = JSON.stringify([...pick('house'), ...pick('ruko'), ...pick('landmark')]);
    }
  }

  /** Outside Glen's front door, clear of the house collider. */
  private glenHomeSpot(): { x: number; y: number; z: number; yaw: number } {
    const b = CITY_LAYOUT.buildings.find((x) => x.glen);
    if (!b) return { ...CITY_LAYOUT.spawn };
    const [fx, fz] = FACE_VEC[b.face];
    const half = b.face < 2 ? b.d / 2 : b.w / 2;
    return { x: b.x + fx * (half + 2.8), y: b.base, z: b.z + fz * (half + 2.8), yaw: Math.atan2(-fx, -fz) };
  }

  /** Story pauses that require Glen to walk home before the next morning. */
  private isWalkingHome(): boolean {
    return ['costume_home', 'snake_home', 'rakus_home', 'elang_bank', 'elang_met', 'elang_home'].includes(this.ctx.save.data.interlude);
  }

  getTimeOfDay(): TimeOfDay {
    return this.mood;
  }

  getWeather(): WeatherMode {
    return this.weather;
  }

  /** Switch Kota Botanica live between Pagi Cerah ('day'), Sore Senja ('sunset'), and Malam Lampion ('night'). */
  setTimeOfDay(mood: TimeOfDay): void {
    this.morningTone = false;
    if (mood === 'night') this.setNight();
    else if (mood === 'sunset') this.setSunset();
    else this.setDay();
  }

  /** Switch Kota Botanica live between Cerah ('clear') and Gerimis ('rain'). */
  setWeather(weather: WeatherMode): void {
    this.weather = weather;
    this.applyAtmosphere();
    if (this.ctx) this.ctx.game.debugInfo.weather = weather;
  }

  /**
   * Organic kid-friendly weather roll (~76% Cerah, ~24% Gerimis):
   * - Respects explicit `?weather=clear|rain` for deterministic testing.
   * - Keeps Chapter 1 first walk and bare `?level=kota&free=1` clear so onboarding & smoke tests stay predictable.
   * - Randomizes whenever Glen starts a new morning (`homeMorning`), exits Lab (`hillDoor`), returns from another area/battle, or resumes a story save after Chapter 1.
   */
  private pickNaturalWeather(
    weatherParam: string | null,
    sandbox: boolean,
    bab1: boolean,
    arrival: ReturnType<typeof takeArrival>,
  ): WeatherMode {
    if (weatherParam === 'rain') return 'rain';
    if (weatherParam === 'clear') return 'clear';
    if (!bab1 && !sandbox) return 'clear';
    if (sandbox && !arrival) return 'clear';
    return Math.random() < 0.24 ? 'rain' : 'clear';
  }

  /** Gently roll weather after finishing a city mission or chapter (skipped if pinned by `?weather=` or in bare sandbox). */
  private rollWeatherAfterMission(): void {
    if (this.weatherPinned || !this.ctx || sandboxActive(this.ctx.save)) return;
    const next: WeatherMode = Math.random() < 0.22 ? 'rain' : 'clear';
    if (next !== this.weather) this.setWeather(next);
  }

  private surfaceAt(x: number, y: number, z: number): FootSurface {
    for (let i = 0; i < RIVER_DOCKS.length; i++) {
      const d = RIVER_DOCKS[i];
      if (Math.abs(x - d.x) <= d.length * 0.62 && Math.abs(z - d.z) <= d.width * 0.62) return 'wood';
    }
    if (z >= 140 || (Math.abs(x) >= 142 && z >= 60)) return 'sand';
    if (onRiverBridge(x, z, 0.5) || y > groundY(x, z) + 0.55) return 'asphalt';
    const roads = CITY_LAYOUT.roads;
    for (let i = 0; i < roads.length; i++) {
      const r = roads[i];
      if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return 'asphalt';
    }
    return 'grass';
  }

  private replaceDynamicBg(tex: THREE.Texture | null): void {
    if (this.dynamicBg) {
      this.dynamicBg.dispose();
      this.dynamicBg = null;
    }
    this.dynamicBg = tex;
  }

  /** Bright midday / morning sky & sunlight (reversible from sunset, night, or rain). */
  private setDay(): void {
    this.mood = 'day';
    this.applyAtmosphere();
  }

  /** Evening lasts until Glen enters his house; a fresh city scene restores daylight in the morning. */
  private setNight(): void {
    this.mood = 'night';
    this.applyAtmosphere();
  }

  /** Warm late-afternoon light after the forest quiz: the sun sits low in the WEST (-x), lavender-blue toward the east. */
  private setSunset(): void {
    this.mood = 'sunset';
    this.applyAtmosphere();
  }

  // Ground contact stays readable in all weather. Only cast shadows soften in
  // diffuse light, and hardware prop shadows already supply the nearby detail.
  private get castStrength(): number {
    if (this.weather === 'rain') return 0.34;
    if (this.mood === 'night') return 0.43;
    return Quality.propShadows ? 0.69 : 1;
  }

  /** Apply cohesive sky, fog, sun/moon lighting, soft shadows, clouds, lanterns, stars, and rain for the current mood + weather. */
  private applyAtmosphere(): void {
    const { scene } = this.ctx;
    const mood = this.mood;
    const weather = this.weather;
    const rainy = weather === 'rain';

    if (mood === 'night') {
      setGlenEdge(0xaccfff, 0.56);
      const bg = nightBackground();
      this.replaceDynamicBg(bg);
      scene.background = bg;
      if (scene.fog instanceof THREE.Fog) {
        scene.fog.color.setHex(rainy ? RAIN.nightFog : NIGHT.fog);
        scene.fog.near = NIGHT.near * (rainy ? RAIN.fogNearScale : 1) * Quality.fogScale;
        scene.fog.far = NIGHT.far * (rainy ? RAIN.fogFarScale : 1) * Quality.fogScale;
      }
      scene.environmentIntensity = NIGHT.envIntensity * (rainy ? RAIN.envScale : 1);
      this.hemi.color.setHex(NIGHT.hemiSky);
      this.hemi.groundColor.setHex(NIGHT.hemiGround);
      this.hemi.intensity = NIGHT.hemiIntensity * (rainy ? 1.05 : 1);
      this.sun.color.setHex(NIGHT.moonColor);
      this.sun.intensity = NIGHT.moonIntensity * (rainy ? 0.68 : 1);
      this.sunOffset.set(...NIGHT.sunOffset);
      if (Quality.shadows) this.sun.shadow.intensity = rainy ? RAIN.shadowIntensity : NIGHT.shadowIntensity;
      // One warm light pool that travels with the player (a street lamp glow); no shadows.
      if (!this.stars) {
        this.stars = new StarField();
        this.ctx.root.add(this.stars.group);
        this.ctx.onDispose(() => {
          this.stars?.dispose();
          this.stars = null;
        });
      }
      this.stars.group.visible = !rainy;
      if (this.lampPool) {
        this.lampPool.color.setHex(NIGHT.lampColor);
        this.lampPool.intensity = NIGHT.lampIntensity;
        this.lampPool.distance = NIGHT.lampDistance;
      }
    } else if (mood === 'sunset') {
      setGlenEdge(rainy ? 0xf2bf9e : 0xffb575, rainy ? 0.50 : 0.82);
      const bg = sunsetBackground();
      this.replaceDynamicBg(bg);
      scene.background = bg;
      if (scene.fog instanceof THREE.Fog) {
        scene.fog.color.setHex(rainy ? RAIN.sunsetFog : SUNSET.fog);
        scene.fog.near = SUNSET.near * (rainy ? RAIN.fogNearScale : 1) * Quality.fogScale;
        scene.fog.far = SUNSET.far * (rainy ? RAIN.fogFarScale : 1) * Quality.fogScale;
      }
      scene.environmentIntensity = SUNSET.envIntensity * (rainy ? RAIN.envScale : 1);
      this.hemi.color.setHex(SUNSET.hemiSky);
      this.hemi.groundColor.setHex(SUNSET.hemiGround);
      this.hemi.intensity = SUNSET.hemiIntensity * (rainy ? RAIN.hemiScale : 1);
      this.sun.color.setHex(SUNSET.lightColor);
      this.sun.intensity = SUNSET.lightIntensity * (rainy ? RAIN.sunScale : 1);
      this.sunOffset.set(...SUNSET.sunOffset);
      if (Quality.shadows) this.sun.shadow.intensity = rainy ? RAIN.shadowIntensity : SUNSET.shadowIntensity;
      if (this.stars) this.stars.group.visible = false;
      if (this.lampPool) this.lampPool.intensity = 0;
    } else {
      const daylight = this.morningTone ? MORNING : DAY;
      setGlenEdge(rainy ? 0xd9ecfa : this.morningTone ? 0xffdfa8 : 0xffefcc, 0.56);
      const envIntensity = daylight.envIntensity * (rainy ? RAIN.envScale : 1);
      const hemiIntensity = daylight.hemiIntensity * (rainy ? RAIN.hemiScale : 1);
      if (rainy) {
        const bg = rainDayBackground();
        this.replaceDynamicBg(bg);
        scene.background = bg;
        scene.environmentIntensity = envIntensity;
        this.hemi.intensity = hemiIntensity;
      } else {
        this.replaceDynamicBg(null);
        scene.userData.cityDaylight = true;
        // Restore the full vivid storybook procedural sky & PMREM environment (never fall back to a flat color).
        applySky(scene, () => {
          this.hemi.intensity = hemiIntensity;
          scene.environmentIntensity = envIntensity;
        });
      }
      if (scene.fog instanceof THREE.Fog) {
        scene.fog.color.setHex(rainy ? RAIN.dayFog : daylight.fog);
        scene.fog.near = daylight.near * (rainy ? RAIN.fogNearScale : 1) * Quality.fogScale;
        scene.fog.far = daylight.far * (rainy ? RAIN.fogFarScale : 1) * Quality.fogScale;
      }
      this.hemi.color.setHex(rainy ? RAIN.dayHemiSky : daylight.hemiSky);
      this.hemi.groundColor.setHex(rainy ? RAIN.dayHemiGround : daylight.hemiGround);
      this.hemi.intensity = hemiIntensity;
      this.sun.color.setHex(rainy ? RAIN.dayLightColor : daylight.lightColor);
      this.sun.intensity = daylight.lightIntensity * (rainy ? RAIN.sunScale : 1);
      this.sunOffset.set(daylight.sunOffset[0], daylight.sunOffset[1], daylight.sunOffset[2]);
      if (Quality.shadows) this.sun.shadow.intensity = rainy ? RAIN.shadowIntensity : daylight.shadowIntensity;
      if (this.stars) this.stars.group.visible = false;
      if (this.lampPool) this.lampPool.intensity = 0;
    }

    if (this.groundShadeMap) groundShade(CITY_LAYOUT, this.sunOffset, this.castStrength, this.groundShadeMap, this.reefLife?.garden.beds);
    if (this.follower) this.follower = new ShadowFollower(this.sun, this.sunOffset, Quality.shadowArea, Quality.shadowMapSize);
    this.fitShadowBias();
    setCityEnvironment(scene, mood, this.morningTone);
    this.finish?.setMood(mood, rainy, this.morningTone);
    this.atmo.setMood(mood, weather);
    this.ocean?.setMood(mood, weather);
    this.river?.setMood(mood, weather);
    this.skySun?.setMood(mood, weather);
    this.skyClouds?.setMood(mood, weather, this.morningTone);
    this.volumetrics?.setMood(mood, weather, this.sunOffset, this.morningTone);
    this.furniture?.setMood(mood, weather);
    this.brands?.setMood(mood);
  }

  /** Shadow map size and distance of the current quality tier (also runs when the tier changes: the old map is released). */
  private applyShadowQuality(): void {
    const s = this.sun.shadow;
    const a = Quality.shadowArea;
    if (s.mapSize.x !== Quality.shadowMapSize) {
      s.mapSize.set(Quality.shadowMapSize, Quality.shadowMapSize);
      s.map?.dispose();
      s.map = null;
    }
    s.camera.left = -a;
    s.camera.right = a;
    s.camera.top = a;
    s.camera.bottom = -a;
    s.camera.updateProjectionMatrix();
    const texel = (a * 2) / Quality.shadowMapSize;
    // Keep the penumbra about 11 cm wide as the automatic quality tier changes.
    s.radius = THREE.MathUtils.clamp(0.11 / texel, 2, 4);
    // Normal offset scales with the texel: kills acne / blocky shadow steps on walls seen at grazing light.
    s.normalBias = Math.max(0.03, texel * 3);
    this.fitShadowBias();
    this.follower?.resize(a, Quality.shadowMapSize);
  }

  /**
   * Depth bias of the sun's shadow for the current light direction. On flat ground the shadow-map depth changes by `texel / tan(elevation)`
   * from one texel to the next: ~1.4 cm at noon but ~7 cm in the sunset's 13 degree light, where the old fixed bias (1.8 cm) left striped
   * acne on the ground. The bias follows that slope (never below the old value), so day looks the same.
   */
  private fitShadowBias(): void {
    if (!Quality.shadows) return;
    const s = this.sun.shadow;
    const texel = (Quality.shadowArea * 2) / Quality.shadowMapSize;
    const el = Math.asin(this.sunOffset.y / this.sunOffset.length());
    const slope = texel / Math.max(0.15, Math.tan(el));
    s.bias = -Math.max(0.0002, (slope * 1.1) / (s.camera.far - s.camera.near));
  }

  /** Story pauses that require Glen to walk home before the next morning. */
  private setupHomeInterlude(arrival: ReturnType<typeof takeArrival>): void {
    const { ctx } = this;
    const state = ctx.save.data.interlude;
    if (arrival === 'homeMorning' && state === '') this.hud.show('Keesokan pagi', 0xf2b632, true);
    if (!['costume_home', 'costume_return', 'snake_home', 'snake_return', 'rakus_home', 'rakus_letters', 'rakus_lab', 'elang_home', 'forest_invite', 'forest_lab', 'forest_ready', 'forest_home', 'forest_fire_invite', 'forest_fire_lab', 'forest_fire_ready'].includes(state)) return;
    if (arrival === 'homeMorning') {
      this.hud.show('Keesokan pagi', 0xf2b632, true);
      if (state === 'rakus_letters') void ctx.dialog.say({ id: 'rakus_morning_letters', speaker: 'nino', text: 'Selamat pagi, {nama}! Cari huruf SUPERGLEN yang tersebar di kota. Setelah lengkap, datang ke Lab, ya!' });
    }
    if (state === 'rakus_letters') return;
    if (state === 'forest_home') {
      // Aara stays in the Lab after hosting the quiz. Glen walks home alone.
      this.hud.show('Senja — pulang ke rumah', 0xffa35c, true);
    }
    if (state === 'forest_invite') {
      const home = this.glenHomeSpot();
      this.forestAara = new AaraActor(this.lit, ctx.dialog);
      // Face Glen's front door while waiting, rather than looking out toward the road.
      this.forestAara.place(home.x + 2.2, home.z + 1.2, home.yaw);
      this.forestAara.setLevel(3);
      ctx.root.add(this.forestAara.group);
      ctx.onDispose(() => this.forestAara?.dispose());
      this.setGoal({ x: home.x + 2.2, z: home.z + 1.2 });
      ctx.objectives.set(new THREE.Vector3(home.x + 2.2, home.y, home.z + 1.2));
      ctx.interactions.add({
        position: new THREE.Vector3(home.x + 2.2, home.y, home.z + 1.2),
        radius: 2.6,
        icon: 'talk',
        promptHeight: 1.8,
        enabled: () => ctx.save.data.interlude === 'forest_invite',
        onInteract: () => ctx.seq.run(async () => {
          this.forestAara?.emote('wave');
          await ctx.dialog.say({ id: 'forest_aara_home', speaker: 'aara', text: 'Pagi, {nama}! Nino mengajak kita ke Lab. Katanya ada tempat latihan baru!' }, { lockControls: true });
          ctx.save.setInterlude('forest_lab');
          if (this.forestAara) {
            this.forestAaraFollower = new AaraFollower(this.forestAara, ctx.player);
            this.forestAaraFollower.reset();
          }
          const d = CITY_LAYOUT.lab.door;
          this.setGoal({ x: d.x, z: d.z });
          ctx.objectives.set(new THREE.Vector3(d.x, d.y, d.z + 0.9));
        }),
      });
      return;
    }
    if (state === 'forest_lab') {
      if (!this.forestAara) {
        this.forestAara = new AaraActor(this.lit, ctx.dialog);
        this.forestAara.setLevel(3);
        ctx.root.add(this.forestAara.group);
        ctx.onDispose(() => this.forestAara?.dispose());
        this.forestAaraFollower = new AaraFollower(this.forestAara, ctx.player);
        this.forestAaraFollower.reset();
      }
      const d = CITY_LAYOUT.lab.door;
      this.setGoal({ x: d.x, z: d.z });
      ctx.objectives.set(new THREE.Vector3(d.x, d.y, d.z + 0.9));
      return;
    }
    if (state === 'forest_fire_invite' || state === 'forest_fire_lab') {
      const d = CITY_LAYOUT.lab.door;
      this.setGoal({ x: d.x, z: d.z });
      ctx.objectives.set(new THREE.Vector3(d.x, d.y, d.z + 0.9));
      if (state === 'forest_fire_invite' && arrival === 'homeMorning') ctx.seq.run(async () => {
        await ctx.dialog.say({ id: 'forest_nino_urgent', speaker: 'nino', text: '{nama}, segera datang ke Lab! Ada keadaan genting di Hutan Botanica!' }, { lockControls: true });
        ctx.save.setInterlude('forest_fire_lab');
      });
      return;
    }
    if (state === 'forest_ready' || state === 'forest_fire_ready') {
      const b = CITY_LAYOUT.buildings.find((x) => x.id === CITY_LAYOUT.lab.building);
      if (!b) return;
      // The forest path starts behind the old building (opposite its south-facing front door).
      const access = { x: b.x, y: b.base, z: b.z - b.d / 2 - 2.2 };
      this.setGoal({ x: access.x, z: access.z });
      ctx.objectives.set(new THREE.Vector3(access.x, access.y, access.z));
      const marker = new THREE.Mesh(
        new THREE.TorusGeometry(1.1, 0.1, 8, 24),
        new THREE.MeshBasicMaterial({ color: state === 'forest_fire_ready' ? 0xff6b45 : 0x8fe36c, transparent: true, opacity: 0.8, toneMapped: false }),
      );
      marker.rotation.x = Math.PI / 2;
      marker.position.set(access.x, access.y + 0.08, access.z);
      ctx.root.add(marker);
      ctx.interactions.add({
        position: new THREE.Vector3(access.x, access.y, access.z),
        radius: 2.5,
        icon: 'hand',
        promptHeight: 1.8,
        enabled: () => ctx.save.data.interlude === 'forest_ready' || ctx.save.data.interlude === 'forest_fire_ready',
        onInteract: () => {
          if (ctx.save.data.interlude === 'forest_fire_ready') {
            ctx.save.setWhere('forest-rescue');
            void ctx.game.loadLevel('forest-rescue');
            return;
          }
          ctx.save.setInterlude('forest_training');
          void ctx.game.loadLevel('forest-training');
        },
      });
      this.hud.show(state === 'forest_fire_ready' ? 'Darurat — menuju kebakaran hutan' : 'Jalur menuju Hutan Botanica', state === 'forest_fire_ready' ? 0xff6b45 : 0x77c95a, true);
      return;
    }
    if (state === 'costume_return' || state === 'snake_return' || state === 'rakus_lab') {
      const d = CITY_LAYOUT.lab.door;
      this.setGoal({ x: d.x, z: d.z });
      ctx.objectives.set(new THREE.Vector3(d.x, d.y, d.z + 0.9));
      return;
    }
    const home = this.glenHomeSpot();
    const pointHome = (): void => {
      this.setGoal({ x: home.x, z: home.z });
      ctx.objectives.set(new THREE.Vector3(home.x, home.y, home.z));
    };
    // After the costume story (-> Elang) and after the Elang story (-> forest) the bed waits for one resident mission.
    const gateCh: GatedChapter | null = state === 'rakus_home' ? 'bab7' : state === 'elang_home' ? 'bab8' : null;
    if (gateCh) this.holdGate(gateCh, pointHome);
    else pointHome();
    ctx.interactions.add({
      position: new THREE.Vector3(home.x, home.y + 0.8, home.z),
      radius: 3,
      icon: 'hand',
      promptHeight: 1.7,
      enabled: () => !this.gate && (ctx.save.data.interlude === 'costume_home' || ctx.save.data.interlude === 'snake_home' || ctx.save.data.interlude === 'rakus_home' || ctx.save.data.interlude === 'elang_home' || ctx.save.data.interlude === 'forest_home'),
      onInteract: () => {
        const next = ctx.save.data.interlude === 'forest_home' ? 'forest_fire_invite' : ctx.save.data.interlude === 'elang_home' ? 'forest_invite' : ctx.save.data.interlude === 'snake_home' ? 'snake_return' : ctx.save.data.interlude === 'rakus_home' ? 'rakus_letters' : 'costume_return';
        if (next === 'rakus_letters') ctx.save.setSlot(null); // an old slot from the walk must not replace the new morning
        ctx.save.setInterlude(next);
        setArrival('kota', 'homeMorning');
        void ctx.game.loadLevel('kota');
      },
    });
  }

  /** Has the child already started this chapter (saved step)? Then its hook must not wait any more. */
  private chapterBegun(ch: GatedChapter): boolean {
    const d = this.ctx.save.data;
    switch (ch) {
      case 'bab3': return d.bab3.step !== '';
      case 'bab4': return d.bab4.step !== '' || d.bab4.clue > 0;
      case 'bab5': return d.bab5.step !== '';
      case 'bab6': return d.bab6.step !== '';
      case 'bab9': return d.bab9.step !== '' || d.bab9.clue > 0;
      case 'bab10': return d.bab10.step !== '' || d.bab10.clue > 0;
      default: return false;
    }
  }

  /** Run `start` now, or after the one required resident mission of this chapter gap ("bantu warga dulu"). */
  private holdGate(chapter: GatedChapter, start: () => void): void {
    const mission = this.d3 && !this.chapterBegun(chapter) ? cityGateMission(this.ctx.save, chapter, this.gateOpen) : null;
    if (!mission || !this.d3 || !this.d3.people.giverSpot(mission)) {
      start();
      return;
    }
    this.gate = { chapter, mission, start };
    this.ctx.game.debugInfo.cityGate = `${chapter}:${mission}`;
    this.pointGate();
    const spot = this.d3.people.giverSpot(mission);
    const label = `Bantu ${spot ? spot.name : 'warga'} dulu`;
    this.hud.show(label, 0xffc928, true);
    this.showGateBanner(`\u2B50 ${label} di tanda bintang kuning!`);
    this.ctx.seq.run(async () => {
      await this.ctx.seq.waitUntil(() => startGate.started);
      if (this.gate) await this.ctx.dialog.say({ id: CITY_GATE_LINES.bantu.id, speaker: 'nino', text: CITY_GATE_LINES.bantu.text });
    });
  }

  private showGateBanner(text: string): void {
    if (!this.gateBannerEl) {
      const el = document.createElement('div');
      el.className = 'kota-gate-banner';
      this.ctx.ui.appendChild(el);
      this.gateBannerEl = el;
      this.ctx.onDispose(() => {
        this.gateBannerEl?.remove();
        this.gateBannerEl = null;
      });
    }
    this.gateBannerEl.textContent = text;
  }

  /** Beam and map star to the resident who needs help (unless a mission is running: its own beam shows). */
  private pointGate(): void {
    const g = this.gate;
    const spot = g && this.d3 ? this.d3.people.giverSpot(g.mission) : null;
    if (!spot || (this.d3 && this.d3.people.activeId !== '')) return;
    this.setGoal({ x: spot.x, z: spot.z });
    this.ctx.objectives.set(new THREE.Vector3(spot.x, groundY(spot.x, spot.z), spot.z));
  }

  /** The residents' missions changed (started, dropped, done): release the waiting chapter hook or re-point the beam. */
  private onMissionChange(): void {
    if (!this.d3) return;
    const doneCount = this.ctx.save.data.city.missions.length;
    if (doneCount > this.completedMissions) {
      this.completedMissions = doneCount;
      this.rollWeatherAfterMission();
    }
    const activeGoal = this.d3.people.activeGoal();
    const g = this.gate;
    if (g && this.d3.people.isDone(g.mission)) {
      this.gate = null;
      this.gateBannerEl?.remove();
      this.gateBannerEl = null;
      this.ctx.game.debugInfo.cityGate = '';
      this.setGoal(null);
      this.ctx.seq.run(async () => {
        await this.ctx.dialog.say({ id: CITY_GATE_LINES.lanjut.id, speaker: 'nino', text: CITY_GATE_LINES.lanjut.text });
        g.start();
      });
      return;
    }
    if (activeGoal) {
      if (this.gateBannerEl) this.gateBannerEl.hidden = true;
      this.setGoal(activeGoal);
    } else if (g) {
      if (this.gateBannerEl) this.gateBannerEl.hidden = false;
      this.pointGate();
    } else {
      this.setGoal(null);
    }
  }

  /** D5: Chapter 4 follows Chapter 3 (also when it was finished in an earlier session). */
  private startCh4(): void {
    if (this.ch4 || this.ctx.save.isChapterDone('bab4') || this.gate?.chapter === 'bab4') return;
    this.holdGate('bab4', () => this.runCh4());
  }

  private runCh4(): void {
    this.ch4 = new Chapter4(this.ctx, {
      setGoal: (g) => this.setGoal(g),
      dropMission: () => this.d3?.people.drop(),
      placePlayer: (x, z, yaw) => this.placePlayer(x, z, yaw),
      onDone: () => {
        this.setGoal(null);
        this.rollWeatherAfterMission();
        this.startCh5();
      },
    }, this.lit);
    this.ch4.start();
  }

  /** L11b: Chapter 5 follows Chapter 4 (also when it was finished in an earlier session). */
  private startCh5(): void {
    if (this.ch5 || (this.ctx.save.isChapterDone('bab5') && this.ctx.save.data.interlude !== 'snake_lab') || this.gate?.chapter === 'bab5') return;
    this.holdGate('bab5', () => this.runCh5());
  }

  private runCh5(): void {
    this.ch5 = new Chapter5(this.ctx, {
      setGoal: (g) => this.setGoal(g),
      dropMission: () => this.d3?.people.drop(),
      placePlayer: (x, z, yaw) => this.placePlayer(x, z, yaw),
      onDone: () => {
        this.setGoal(null);
        this.rollWeatherAfterMission();
        this.d3?.people.onChange?.();
        this.startCh6();
      },
    }, this.lit);
    this.ch5.start();
  }

  /** Chapter 6 follows Chapter 5 (also when it was finished in an earlier session). */
  private startCh6(): void {
    if (this.ch6 || this.ctx.save.isChapterDone('bab6') || this.gate?.chapter === 'bab6') return;
    this.holdGate('bab6', () => this.runCh6());
  }

  private runCh6(): void {
    this.ch6 = new Chapter6(this.ctx, {
      setGoal: (g) => this.setGoal(g),
      dropMission: () => this.d3?.people.drop(),
      placePlayer: (x, z, yaw) => this.placePlayer(x, z, yaw),
      clearZone: (z) => {
        if (this.life) this.life.clearZone = z;
      },
      nightFalls: () => this.setNight(),
      onDone: () => {
        this.setGoal(null);
        this.rollWeatherAfterMission();
        this.setupHomeInterlude(null);
        this.d3?.people.onChange?.();
      },
    });
    this.ch6.start();
  }

  /** Through the old building's door into the lab (fade). */
  enterLab(): void {
    if (!this.ctx.game.controlsEnabled) return;
    void travel(this.ctx.game, 'lab', 'labEntrance');
  }

  /** Map star (null: follow the objective beam). */
  setGoal(goal: { x: number; z: number } | null): void {
    this.goalOverride = goal;
  }

  /** Story helper: stand the player on the ground at (x, z) (colliders ready first) and swing the camera behind. */
  placePlayer(x: number, z: number, yaw: number): void {
    this.riverSwim?.abort();
    this.prepareTeleport(x, z);
    this.ctx.physics.refreshQueries();
    this.ctx.player.placeAt(x, groundY(x, z), z, yaw);
    this.ctx.cameraRig.snapBehind(yaw);
  }

  prepareTeleport(x: number, z: number): void {
    this.streamer.ensureNear(x, z, STREAM.colIn);
    this.streamer.flushVisuals(x, z);
    this.dressing.update(x, z, true);
  }

  fixedUpdate(dt = 1 / 60): void {
    this.story?.fixedUpdate();
    this.ch3?.fixedUpdate(dt);
    this.ch4?.fixedUpdate(dt);
    this.ch5?.fixedUpdate(dt);
    this.ch6?.fixedUpdate(dt);
    this.letters?.fixedUpdate();
    this.elangIntro?.fixedUpdate();
    this.forestAaraFollower?.fixedUpdate(dt);
    this.d3?.fixedUpdate(dt);
    this.life?.fixedUpdate(dt);
    this.riverSwim?.fixedUpdate(dt);
    const p = this.ctx.player.position;
    if (this.doorBeam) {
      const d = CITY_LAYOUT.lab.door;
      const far = Math.hypot(p.x - d.x, p.z - d.z) > 12;
      if (far && !this.ctx.objectives.active) this.ctx.objectives.set(this.doorTarget.set(d.x, d.y, d.z + 0.9));
      else if (!far && this.ctx.objectives.active && Math.hypot(p.x - d.x, p.z - d.z) < 8) this.ctx.objectives.clear();
    }
    // Safety net: nothing near the player may be missing its colliders (teleports, respawns, very fast moves).
    if (this.streamer.ensureNear(p.x, p.z)) this.ctx.physics.refreshQueries();
  }

  update(dt: number): void {
    const p = this.ctx.player.visualPosition;
    this.t += dt;
    const PF = (n: string, t: number): number => { const w = window as any; const q = (w.__pf ??= {}); const t1 = performance.now(); q[n] = (q[n] ?? 0) + (t1 - t); return t1; };
    let T = performance.now();
    this.streamer.update(p.x, p.z); T = PF('streamer', T);
    const car = this.parkedCar;
    if (car) car.visible = (p.x - car.position.x) ** 2 + (p.z - car.position.z) ** 2 < (90 * Quality.chunkScale) ** 2;
    const camera = this.ctx.cameraRig.camera;
    this.scenery.update(camera);
    for (let i = 0; i < this.gateDetails.length; i++) {
      const gate = this.gateDetails[i];
      const range = (gate.visible ? 105 : 96) * Quality.chunkScale;
      gate.visible = camera.position.distanceToSquared(gate.parent!.position) < range * range;
    }
    this.furniture?.update(this.ctx.cameraRig.camera, p.x, p.z);
    this.brands?.update(dt);
    this.dressing.update(p.x, p.z); T = PF('dressing', T);
    this.trees.update(p.x, p.z); T = PF('trees', T);
    this.atmo.update(dt, p.x, p.y, p.z);
    this.motionParticles?.update(
      dt,
      this.ctx.player,
      this.surfaceAt(p.x, p.y, p.z),
      this.weather === 'rain',
      Boolean(this.riverSwim?.swimming || this.riverSwim?.inSea),
    );
    this.ocean?.update(dt);
    this.skyClouds?.update(dt);
    this.skySun?.update(dt, this.sunOffset, this.ctx.cameraRig.camera);
    this.volumetrics?.update(dt, p.x, p.z);
    this.finish?.update(this.ctx.player, dt);
    this.river?.update(dt);
    this.riverSwim?.update(dt);
    // Spatial procedural ambient soundscape: Pantai waves, Sungai Botanica flow, Bukit/Alun-Alun breeze & birds, underwater rumble.
    // Follow the playable shoreline, including the west and east coves north of z=40.
    const shore = Math.min(1, Math.max(0, (islandCoastDist(p.x, p.z) + 25) / 24));
    this.reefLife?.update(dt, camera, shore > 0);
    const oceanAmt = this.riverSwim?.inSea ? 1 : shore * Math.max(0, 1 - 3 * mountainRimWeight(p.x, p.z));
    let riverAmt = 0;
    if (p.z > -180 && p.z < 164) {
      const dist = Math.abs(p.x - riverCenterX(p.z)) / Math.hypot(1, riverSlopeDXDZ(p.z));
      const bank = Math.max(0, dist - riverHalfWidth(p.z));
      riverAmt = Math.max(0, 1 - bank / 22) * Math.min(1, (164 - p.z) / 16);
    }
    const natureAmt =
      p.z < -58 && p.x > 35 ? 0.85 : Math.abs(p.x) < 42 && Math.abs(p.z) < 42 ? 0.58 : oceanAmt > 0.5 ? 0.28 : 0.36;
    this.ctx.setAmbientMix(oceanAmt, riverAmt, natureAmt, this.riverSwim?.underwater ? 1 : 0);
    if (this.follower) this.follower.follow(p);
    else {
      this.sun.position.copy(p).add(this.sunOffset);
      this.sun.target.position.copy(p);
    }
    this.hud.update(dt, p.x, p.z);
    this.crowd.begin();
    this.riverLife?.update(dt);
    this.d3?.update(dt); T = PF('d3', T);
    this.busTour?.update(dt);
    this.life?.update(this.mood, this.weather); T = PF('life', T);
    this.ch3?.update(dt);
    this.ch4?.update(dt);
    this.ch5?.update(dt);
    this.ch6?.update(dt);
    this.crowd.end(); T = PF('crowdend', T);
    this.letters?.update(dt);
    this.elangIntro?.update(dt);
    this.forestAara?.update(dt);
    this.cheetahPortal?.update(dt);
    this.giraffePortal?.update(dt);
    this.sharkPortal?.update(dt);
    this.savanaGate?.update(dt);
    this.orchardGate?.update(dt);
    this.beachGate?.update(dt);
    this.zooGate?.update(dt);
    this.ch9?.update(dt);
    this.ch10?.update(dt);
    this.ch11?.update(dt);
    this.ch12?.update(dt);
    this.lampPool?.position.set(p.x, p.y + 4.5, p.z);
    this.stars?.update(dt, p.x, p.z);
    const info = this.ctx.game.debugInfo;
    if (info.avenueDeckY !== undefined) {
      const pos = this.ctx.player.position;
      info.roadClearance = pos.y - roadGroundY(pos.x, pos.z);
      info.coastDistance = islandCoastDist(pos.x, pos.z);
      info.atSea = !!this.riverSwim?.inSea;
    }
    // Door glimmer: only near the old building (one tiny additive sphere).
    const door = CITY_LAYOUT.lab.door;
    // During Chapter 1 it is "the light in the old building" that calls Glen: bigger and seen from across the town.
    const far = this.storyLight ? 160 : 45;
    const near = Math.abs(p.x - door.x) < far && Math.abs(p.z - door.z) < far;
    this.glimmer.visible = near;
    if (near) {
      const k = 0.5 + 0.5 * Math.sin(this.t * 2.2);
      this.glimmerMat.opacity = 0.18 + 0.3 * k;
      const d = this.storyLight ? Math.max(1, Math.hypot(p.x - door.x, p.z - door.z) / 25) : 1;
      this.glimmer.scale.setScalar((0.8 + 0.35 * k) * Math.min(4, d));
    }
    if (this.story) {
      this.story.update(dt);
      info.storyStep = this.story.step;
      info.routeNext = this.story.next;
      info.routeLen = this.story.route.length;
      info.trail = this.story.trailCount;
      info.jumpDone = this.story.jumpDone;
      info.jumpHint = this.story.jump.hinting;
      info.plank = this.story.jump.plankShown;
      info.atDoor = this.story.atDoor;
    }

    const s = this.streamer.stats;
    info.visLoaded = s.visLoaded;
    info.visLoading = s.visLoading;
    info.colChunks = s.colLoaded;
    info.colBodies = s.colBodies;
    info.visLoads = s.visLoads;
    info.visUnloads = s.visUnloads;
    info.colLoads = s.colLoads;
    info.colUnloads = s.colUnloads;
    info.syncLoads = s.syncLoads;
    info.maxVisLoaded = s.maxVisLoaded;
    info.maxColBodies = s.maxColBodies;
    info.chunkTris = s.chunkTris;
    const hud = this.hud.text;
    if (hud !== this.lastHud) info.hud = this.lastHud = hud;
    const d = districtAt(p.x, p.z).id;
    if (d !== this.lastDistrict) info.district = this.lastDistrict = d;
    info.labFound = this.labFound;
    info.mood = this.mood;
    info.weather = this.weather;
  }

  dispose(): void {
    // Meshes, slots and every collider live under ctx.root / the level's physics bodies: the LevelManager frees them.
  }
}
