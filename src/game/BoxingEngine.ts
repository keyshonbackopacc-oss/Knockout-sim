import * as THREE from 'three';
import {
  DifficultyConfig,
  FighterProfile,
  MAX_ROUNDS,
  NetFightEvent,
  NetRoomSnapshot,
  PUNCH_CONFIG,
  PunchType,
  RING_HALF_SIZE,
  ROUND_DURATION_SEC,
  getFighterById,
} from '../shared/fighters';
import { ArenaBuildResult, buildBoxingArena } from './arena';
import { boxingAudio } from './audio';
import {
  FighterRig,
  FirstPersonGlovesRig,
  applyPunchPose,
  createFirstPersonGloves,
  createOpponentFighterRig,
} from './fighterModel';
import { ProceduralTextureSet, createProceduralTextures } from './textures';

export interface HudSnapshot {
  phase: 'countdown' | 'fighting' | 'round_break' | 'knockdown' | 'ended';
  round: number;
  roundTime: number;
  countdown: number;
  playerName: string;
  playerFighter: FighterProfile;
  playerHp: number;
  playerMaxHp: number;
  playerStamina: number;
  playerSpecial: number;
  playerBuffTimer: number;
  playerKnockdowns: number;
  playerScore: number;
  playerLanded: number;
  playerThrown: number;
  opponentName: string;
  opponentFighter: FighterProfile;
  opponentHp: number;
  opponentMaxHp: number;
  opponentStamina: number;
  opponentSpecial: number;
  opponentBuffTimer: number;
  opponentKnockdowns: number;
  opponentScore: number;
  knockdownTarget: 'none' | 'player' | 'opponent';
  knockdownCount: number;
  recoveryProgress: number;
  recoveryNeeded: number;
  bannerText: string | null;
  bannerColor: string;
  damageFlash: number;
  specialFlash: number;
  specialFlashColor: string;
  comboCount: number;
  distance: number;
  guarding: boolean;
  winner: 'player' | 'opponent' | null;
  method: 'KO' | 'TKO' | 'DEC' | 'FORFEIT' | null;
}

export interface BoutResultPayload {
  mode: 'offline' | 'online';
  difficulty: DifficultyConfig['id'] | 'live';
  opponentName: string;
  playerFighterId: FighterProfile['id'];
  result: 'win' | 'loss';
  method: 'KO' | 'TKO' | 'DEC' | 'FORFEIT';
  rounds: number;
  landed: number;
  thrown: number;
  knockdownsScored: number;
}

export interface OnlineTransportCallbacks {
  myPlayerId: string;
  sendMove: (x: number, z: number, yaw: number, guarding: boolean, slip: -1 | 0 | 1 | 2) => void;
  sendPunch: (punch: PunchType) => void;
  sendSpecial: () => void;
  sendRecover: () => void;
}

interface EngineOptions {
  container: HTMLElement;
  mode: 'offline' | 'online';
  playerName: string;
  playerFighter: FighterProfile;
  opponentName: string;
  opponentFighter: FighterProfile;
  difficulty?: DifficultyConfig;
  online?: OnlineTransportCallbacks;
  onHudUpdate: (hud: HudSnapshot) => void;
  onBoutEnded: (result: BoutResultPayload) => void;
}

interface SweatParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

// Reusable module-scope math objects (zero GC in loop)
const _dummy = new THREE.Object3D();
const _targetVec = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class BoxingEngine {
  private opts: EngineOptions;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private arena: ArenaBuildResult;
  private opponentRig: FighterRig;
  private fpGloves: FirstPersonGlovesRig;
  private sweatMesh: THREE.InstancedMesh;
  private sweatParticles: SweatParticle[] = [];
  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private elapsed = 0;
  private lastHudPush = 0;
  private lastNetMoveSend = 0;
  private endedEmitted = false;

  // Player kinematic & combat state
  private px = 0;
  private pz = 1.05;
  private pYaw = 0;
  private pHp = 120;
  private pMaxHp = 120;
  private pStamina = 100;
  private pSpecial = 25;
  private pBuffTimer = 0;
  private pGuarding = false;
  private pSlip: -1 | 0 | 1 | 2 = 0;
  private pSlipTimer = 0;
  private pPunch: PunchType | null = null;
  private pPunchTimer = 0;
  private pPunchDuration = 0.25;
  private pPunchResolved = false;
  private pPunchQueue: Array<{ punch: PunchType; delay: number }> = [];
  private pStunTimer = 0;
  private pKnockdowns = 0;
  private pScore = 0;
  private pLanded = 0;
  private pThrown = 0;
  private pCombo = 0;
  private pComboTimer = 0;

  // Opponent kinematic & combat state
  private ox = 0;
  private oz = -1.05;
  private oNetTargetX = 0;
  private oNetTargetZ = -1.05;
  private oYaw = Math.PI;
  private oHp = 120;
  private oMaxHp = 120;
  private oStamina = 100;
  private oSpecial = 20;
  private oBuffTimer = 0;
  private oGuarding = false;
  private oSlip: -1 | 0 | 1 | 2 = 0;
  private oSlipTimer = 0;
  private oPunch: PunchType | null = null;
  private oPunchTimer = 0;
  private oPunchDuration = 0.28;
  private oPunchResolved = false;
  private oPunchQueue: Array<{ punch: PunchType; delay: number }> = [];
  private oStunTimer = 0;
  private oHitRecoil = 0;
  private oHitSide = 0;
  private oKnockdowns = 0;
  private oScore = 0;

  // AI brain state
  private aiDecisionTimer = 0.5;
  private aiStrafeDir = 1;
  private aiStrafeTimer = 1.6;
  private aiGuardTimer = 0;

  // Match flow state
  private phase: HudSnapshot['phase'] = 'countdown';
  private round = 1;
  private roundTime = ROUND_DURATION_SEC;
  private countdown = 3.0;
  private breakTimer = 0;
  private knockdownTarget: 'none' | 'player' | 'opponent' = 'none';
  private knockdownCount = 0;
  private knockdownTimer = 0;
  private recoveryProgress = 0;
  private winner: 'player' | 'opponent' | null = null;
  private method: HudSnapshot['method'] = null;

  // Juice / feedback state
  private shakeIntensity = 0;
  private hitStopTimer = 0;
  private ropeShake = 0;
  private damageFlash = 0;
  private specialFlash = 0;
  private specialFlashColor = '#D8B566';
  private bannerText: string | null = 'GET READY';
  private bannerColor = '#D8B566';
  private bannerTimer = 1.6;

  // Input flags
  private keys = new Set<string>();
  private joyX = 0;
  private joyZ = 0;
  private resizeHandler: () => void;
  private keyDownHandler: (e: KeyboardEvent) => void;
  private keyUpHandler: (e: KeyboardEvent) => void;
  private contextMenuHandler: (e: MouseEvent) => void;
  private pointerDownHandler: (e: PointerEvent) => void;

  constructor(opts: EngineOptions) {
    this.opts = opts;
    this.isSoftwareGl = detectSoftwareGl();

    this.pMaxHp = Math.round(92 + opts.playerFighter.stats.chin * 0.48);
    this.pHp = this.pMaxHp;
    const diffHpMult = opts.difficulty ? opts.difficulty.hpMult : 1.0;
    this.oMaxHp = Math.round((90 + opts.opponentFighter.stats.chin * 0.45) * diffHpMult);
    this.oHp = this.oMaxHp;

    // Renderer setup matching software-WebGL guard rules
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    const isMobile = /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent);
    const maxDpr = this.isSoftwareGl ? 1 : isMobile ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(opts.container.clientWidth || window.innerWidth, opts.container.clientHeight || window.innerHeight);
    opts.container.innerHTML = '';
    opts.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const aspect = (opts.container.clientWidth || window.innerWidth) / Math.max(1, opts.container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(64, aspect, 0.08, 90);
    this.camera.position.set(this.px, 1.56, this.pz);
    this.scene.add(this.camera);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso, isMobile);
    this.arena = buildBoxingArena(this.scene, this.renderer, this.textures, this.isSoftwareGl, isMobile);

    this.opponentRig = createOpponentFighterRig(opts.opponentFighter, this.textures);
    this.opponentRig.root.position.set(this.ox, 0, this.oz);
    this.scene.add(this.opponentRig.root);

    this.fpGloves = createFirstPersonGloves(opts.playerFighter, this.textures);
    this.camera.add(this.fpGloves.root);

    // Pre-allocated glossy sweat droplet InstancedMesh catching overhead arena spotlights
    const dropGeo = new THREE.SphereGeometry(0.013, 8, 6);
    const dropMat = new THREE.MeshStandardMaterial({
      color: 0xf4f9ff,
      roughness: 0.08,
      metalness: 0.25,
      emissive: 0x3a4a5e,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.85,
    });
    this.sweatMesh = new THREE.InstancedMesh(dropGeo, dropMat, 24);
    this.sweatMesh.frustumCulled = false;
    this.sweatMesh.count = 0;
    this.scene.add(this.sweatMesh);

    boxingAudio.startFightMusic();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Input listeners
    this.resizeHandler = () => {
      const w = Math.max(1, opts.container.clientWidth);
      const h = Math.max(1, opts.container.clientHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };

    this.keyDownHandler = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      boxingAudio.unlock();
      if (e.repeat) return;
      this.keys.add(e.code);

      if (this.phase === 'knockdown' && this.knockdownTarget === 'player') {
        this.triggerRecover();
        return;
      }

      if (e.code === 'KeyJ') this.triggerPunch('jab');
      else if (e.code === 'KeyK') this.triggerPunch('cross');
      else if (e.code === 'KeyQ' || e.code === 'KeyZ') this.triggerPunch('left_hook');
      else if (e.code === 'KeyE' || e.code === 'KeyC') this.triggerPunch('right_hook');
      else if (e.code === 'KeyF' || e.code === 'KeyX') this.triggerPunch('uppercut');
      else if (e.code === 'KeyR') this.triggerSpecial();
      else if (e.code === 'Digit1') this.triggerSlip(-1);
      else if (e.code === 'Digit2') this.triggerSlip(1);
      else if (e.code === 'ControlLeft' || e.code === 'ControlRight' || e.code === 'Digit3') this.triggerSlip(2);
    };

    this.keyUpHandler = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };

    this.contextMenuHandler = (e: MouseEvent) => e.preventDefault();

    this.pointerDownHandler = (e: PointerEvent) => {
      if (e.target !== this.renderer.domElement) return;
      boxingAudio.unlock();
      if (this.phase === 'knockdown' && this.knockdownTarget === 'player') {
        this.triggerRecover();
        return;
      }
      if (e.button === 0) {
        this.triggerPunch(e.shiftKey ? 'left_hook' : 'jab');
      } else if (e.button === 2) {
        this.triggerPunch(e.shiftKey ? 'right_hook' : 'cross');
      }
    };

    window.addEventListener('resize', this.resizeHandler);
    window.addEventListener('keydown', this.keyDownHandler);
    window.addEventListener('keyup', this.keyUpHandler);
    this.renderer.domElement.addEventListener('contextmenu', this.contextMenuHandler);
    this.renderer.domElement.addEventListener('pointerdown', this.pointerDownHandler);

    this.lastTime = performance.now();
    this.pushHud(true);
    this.tick();
  }

  public triggerPunch(punch: PunchType): void {
    if (this.phase !== 'fighting' || this.pPunch || this.pStunTimer > 0) return;
    const cfg = PUNCH_CONFIG[punch];
    if (this.pStamina < cfg.staminaCost * 0.5) return;

    const reignSpeed = this.pBuffTimer > 0 && this.opts.playerFighter.special.type === 'reign' ? 0.78 : 1.0;
    const fighterSpeed = 1 - (this.opts.playerFighter.stats.speed - 65) * 0.0055;
    const totalDur = (cfg.windupSec + cfg.activeSec + cfg.recoverySec) * fighterSpeed * reignSpeed;

    this.pPunch = punch;
    this.pPunchTimer = 0;
    this.pPunchDuration = totalDur;
    this.pPunchResolved = false;
    this.pStamina = Math.max(0, this.pStamina - cfg.staminaCost);
    this.pThrown += 1;
    boxingAudio.playWhoosh(cfg.isHeavy);

    if (this.opts.mode === 'online' && this.opts.online) {
      this.opts.online.sendPunch(punch);
    }
  }

  public triggerSlip(dir: -1 | 1 | 2): void {
    if (this.phase !== 'fighting' || this.pSlipTimer > 0) return;
    this.pSlip = dir;
    this.pSlipTimer = dir === 2 ? 0.42 : 0.34;
    this.pStamina = Math.max(0, this.pStamina - 4);
    boxingAudio.playSlip();
  }

  public setGuard(active: boolean): void {
    this.pGuarding = active;
  }

  public setMoveVector(x: number, z: number): void {
    this.joyX = THREE.MathUtils.clamp(x, -1, 1);
    this.joyZ = THREE.MathUtils.clamp(z, -1, 1);
  }

  public triggerSpecial(): void {
    if (this.phase !== 'fighting' || this.pSpecial < 100) return;
    const sp = this.opts.playerFighter.special;
    this.pSpecial = 0;
    this.specialFlash = 0.7;
    this.specialFlashColor = sp.accentHex;
    this.showBanner(sp.name.toUpperCase(), sp.accentHex, 1.35);
    boxingAudio.playSpecial();

    if (this.opts.mode === 'online' && this.opts.online) {
      this.opts.online.sendSpecial();
      return;
    }

    // Offline immediate execution of unique fighter special ability
    const dist = Math.hypot(this.ox - this.px, this.oz - this.pz);
    if (sp.type === 'flurry') {
      this.pPunchQueue = [
        { punch: 'jab', delay: 0.01 },
        { punch: 'cross', delay: 0.14 },
        { punch: 'jab', delay: 0.28 },
      ];
    } else if (sp.type === 'armor') {
      this.pBuffTimer = sp.durationSec;
      this.pHp = Math.min(this.pMaxHp, this.pHp + 12);
    } else if (sp.type === 'reign') {
      this.pBuffTimer = sp.durationSec;
      this.pHp = Math.min(this.pMaxHp, this.pHp + 10);
      this.pStamina = Math.min(100, this.pStamina + 34);
    } else if (sp.type === 'counter') {
      this.triggerSlip(-1);
      this.pPunch = 'left_hook';
      this.pPunchTimer = 0;
      this.pPunchDuration = 0.28;
      this.pPunchResolved = true;
      if (dist <= 3.0) {
        this.applyOfflineDamageToOpponent(28, 'left_hook', true);
      }
    } else if (sp.type === 'dash_strike') {
      // Lunge forward closing distance dramatically
      const nx = (this.ox - this.px) / Math.max(0.1, dist);
      const nz = (this.oz - this.pz) / Math.max(0.1, dist);
      this.px = THREE.MathUtils.clamp(this.px + nx * 0.55, -RING_HALF_SIZE, RING_HALF_SIZE);
      this.pz = THREE.MathUtils.clamp(this.pz + nz * 0.55, -RING_HALF_SIZE, RING_HALF_SIZE);
      this.pPunch = 'cross';
      this.pPunchTimer = 0;
      this.pPunchDuration = 0.25;
      this.pPunchResolved = true;
      if (dist <= 3.6) {
        this.applyOfflineDamageToOpponent(25, 'cross', true);
      }
    } else if (sp.type === 'haymaker') {
      this.pPunch = 'right_hook';
      this.pPunchTimer = 0;
      this.pPunchDuration = 0.38;
      this.pPunchResolved = true;
      if (dist <= 2.9) {
        this.applyOfflineDamageToOpponent(35, 'right_hook', true);
        this.ropeShake = 1.0;
      }
    }
  }

  public triggerRecover(): void {
    if (this.phase !== 'knockdown' || this.knockdownTarget !== 'player') return;
    if (this.opts.mode === 'online' && this.opts.online) {
      this.opts.online.sendRecover();
      return;
    }
    this.recoveryProgress += 1;
    const needed = 6 + this.pKnockdowns * 3;
    if (this.recoveryProgress >= needed) {
      this.pHp = Math.round(this.pMaxHp * (this.pKnockdowns === 1 ? 0.58 : 0.38));
      this.pStamina = 68;
      this.phase = 'fighting';
      this.knockdownTarget = 'none';
      this.showBanner('BACK UP!', '#25A06E', 1.1);
      boxingAudio.swellCrowd(0.18, 1.1);
    }
  }

  public applyServerSnapshot(snap: NetRoomSnapshot): void {
    if (this.opts.mode !== 'online' || !this.opts.online) return;
    const myId = this.opts.online.myPlayerId;
    const me = snap.fighters.find((f) => f && f.id === myId) ?? snap.fighters[0];
    const opp = snap.fighters.find((f) => f && f.id !== myId) ?? null;

    this.phase = snap.phase === 'waiting' ? 'countdown' : snap.phase;
    this.round = snap.round;
    this.roundTime = snap.roundTime;
    this.countdown = snap.countdown;
    this.knockdownCount = snap.knockdownCount;
    this.knockdownTarget = !snap.knockdownTargetId
      ? 'none'
      : snap.knockdownTargetId === myId
        ? 'player'
        : 'opponent';

    if (me) {
      this.pHp = me.hp;
      this.pMaxHp = me.maxHp;
      this.pStamina = me.stamina;
      this.pSpecial = me.specialCharge ?? this.pSpecial;
      this.pBuffTimer = me.specialBuffTimer ?? 0;
      this.pKnockdowns = me.knockdowns;
      this.pScore = me.score;
      this.pLanded = me.landed;
      this.pThrown = me.thrown;
    }

    if (opp) {
      this.oNetTargetX = opp.x;
      this.oNetTargetZ = opp.z;
      this.oHp = opp.hp;
      this.oMaxHp = opp.maxHp;
      this.oStamina = opp.stamina;
      this.oSpecial = opp.specialCharge ?? 0;
      this.oBuffTimer = opp.specialBuffTimer ?? 0;
      this.oGuarding = opp.guarding;
      this.oSlip = opp.slip;
      this.oKnockdowns = opp.knockdowns;
      this.oScore = opp.score;
    }

    if (snap.phase === 'ended' && !this.endedEmitted) {
      this.endedEmitted = true;
      this.winner = snap.winnerId === myId ? 'player' : 'opponent';
      this.method = snap.method;
      this.showBanner(
        this.winner === 'player' ? `VICTORY · ${snap.method}` : `DEFEAT · ${snap.method}`,
        this.winner === 'player' ? '#D8B566' : '#C82333',
        4,
      );
      this.opts.onBoutEnded({
        mode: 'online',
        difficulty: 'live',
        opponentName: this.opts.opponentName,
        playerFighterId: this.opts.playerFighter.id,
        result: this.winner === 'player' ? 'win' : 'loss',
        method: snap.method ?? 'DEC',
        rounds: snap.round,
        landed: this.pLanded,
        thrown: this.pThrown,
        knockdownsScored: this.oKnockdowns,
      });
    }
  }

  public applyServerEvent(ev: NetFightEvent): void {
    if (this.opts.mode !== 'online' || !this.opts.online) return;
    const myId = this.opts.online.myPlayerId;

    if (ev.type === 'bell') {
      boxingAudio.playBell(2);
      this.showBanner(`ROUND ${ev.round ?? this.round}`, '#D8B566', 1.2);
    } else if (ev.type === 'punch' && ev.attackerId !== myId && ev.punch) {
      this.oPunch = ev.punch;
      this.oPunchTimer = 0;
      this.oPunchDuration = 0.28;
      boxingAudio.playWhoosh(ev.punch !== 'jab');
    } else if (ev.type === 'hit' || ev.type === 'counter') {
      const isCounter = ev.type === 'counter' || Boolean(ev.isCounter);
      if (ev.targetId === myId) {
        boxingAudio.playHit(ev.punch ?? 'jab', isCounter, true);
        this.damageFlash = isCounter ? 0.85 : 0.55;
        this.shakeIntensity = Math.max(this.shakeIntensity, isCounter ? 0.14 : 0.08);
        this.pCombo = 0;
      } else {
        boxingAudio.playHit(ev.punch ?? 'jab', isCounter, false);
        this.oHitRecoil = isCounter ? 1.0 : 0.65;
        this.oHitSide = ev.punch === 'left_hook' ? 1 : ev.punch === 'right_hook' ? -1 : 0;
        this.shakeIntensity = Math.max(this.shakeIntensity, isCounter ? 0.09 : 0.045);
        this.spawnSweatBurst(this.ox, 1.56, this.oz, isCounter ? 14 : 8);
        this.pCombo += 1;
        this.pComboTimer = 2.4;
        if (isCounter) this.showBanner('COUNTER!', '#D8B566', 0.85);
      }
    } else if (ev.type === 'block') {
      boxingAudio.playBlock();
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.025);
    } else if (ev.type === 'slip') {
      boxingAudio.playSlip();
      if (ev.targetId === myId) this.showBanner('SLIPPED!', '#5E8FD1', 0.65);
    } else if (ev.type === 'special') {
      boxingAudio.playSpecial();
      if (ev.attackerId !== myId) {
        const oppSp = getFighterById(this.opts.opponentFighter.id).special;
        this.showBanner(`${this.opts.opponentName}: ${ev.specialName ?? oppSp.name}`, oppSp.accentHex, 1.2);
      }
    } else if (ev.type === 'knockdown') {
      boxingAudio.playKnockdown();
      this.ropeShake = 1.0;
      this.showBanner('KNOCKDOWN!', '#C82333', 1.6);
    } else if (ev.type === 'ko') {
      boxingAudio.playBell(3);
      boxingAudio.playKnockdown();
    }
  }

  private showBanner(text: string, color: string, duration: number): void {
    this.bannerText = text;
    this.bannerColor = color;
    this.bannerTimer = duration;
  }

  private spawnSweatBurst(x: number, y: number, z: number, count: number): void {
    for (let i = 0; i < count; i++) {
      if (this.sweatParticles.length >= 24) break;
      this.sweatParticles.push({
        x: x + (Math.random() - 0.5) * 0.14,
        y: y + (Math.random() - 0.5) * 0.12,
        z: z + (Math.random() - 0.5) * 0.14,
        vx: (Math.random() - 0.5) * 3.2,
        vy: 0.8 + Math.random() * 2.1,
        vz: (Math.random() - 0.5) * 3.2,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.35,
      });
    }
  }

  private applyOfflineDamageToOpponent(rawDmg: number, punch: PunchType, forceBreakGuard = false): void {
    const atk = this.opts.playerFighter;
    const def = this.opts.opponentFighter;
    const dist = Math.hypot(this.ox - this.px, this.oz - this.pz);
    const range = PUNCH_CONFIG[punch].range + (atk.stats.reach - 70) * 0.008;
    if (!forceBreakGuard && dist > range) return;

    // Opponent slip evasion
    if (!forceBreakGuard && (this.oSlip === -1 || this.oSlip === 1) && (punch === 'jab' || punch === 'cross')) {
      boxingAudio.playSlip();
      this.oSpecial = Math.min(100, this.oSpecial + 12);
      this.showBanner('MISSED', '#9BA3B0', 0.55);
      return;
    }

    const powerMult = (0.8 + atk.stats.power / 155) * (this.pBuffTimer > 0 && atk.special.type === 'reign' ? 1.4 : 1.0);
    const chinResist = 1 - (def.stats.chin - 65) * 0.0038;
    const armorMult = this.oBuffTimer > 0 && def.special.type === 'armor' ? 0.4 : 1.0;
    const isCounter = this.oPunch !== null && !this.oGuarding;
    let dmg = rawDmg * powerMult * chinResist * armorMult * (isCounter ? 1.45 : 1.0);

    const ignoreGuard = forceBreakGuard || (this.pBuffTimer > 0 && atk.special.type === 'armor') || punch === 'uppercut';
    if (this.oGuarding && !ignoreGuard) {
      dmg *= 0.32;
      this.oHp = Math.max(1, this.oHp - dmg);
      this.oStamina = Math.max(0, this.oStamina - 9);
      this.pSpecial = Math.min(100, this.pSpecial + 5);
      boxingAudio.playBlock();
      this.oHitRecoil = 0.25;
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.025);
      return;
    }

    if (this.oGuarding && punch === 'uppercut' && !forceBreakGuard) {
      dmg *= 0.65;
    }

    this.oHp = Math.max(0, this.oHp - dmg);
    this.oStunTimer = Math.max(this.oStunTimer, isCounter ? 0.38 : PUNCH_CONFIG[punch].isHeavy ? 0.24 : 0.14);
    this.oHitRecoil = isCounter || forceBreakGuard ? 1.0 : PUNCH_CONFIG[punch].isHeavy ? 0.72 : 0.45;
    this.oHitSide = punch === 'left_hook' ? 1 : punch === 'right_hook' ? -1 : (Math.random() - 0.5) * 0.4;
    this.pLanded += 1;
    this.pScore += Math.round(dmg * (isCounter ? 2.2 : 1.4));
    this.pCombo += 1;
    this.pComboTimer = 2.5;
    this.pSpecial = Math.min(100, this.pSpecial + (isCounter ? 18 : PUNCH_CONFIG[punch].isHeavy ? 13 : 9));
    this.oSpecial = Math.min(100, this.oSpecial + 7);

    boxingAudio.playHit(punch, isCounter || forceBreakGuard, false);
    this.spawnSweatBurst(this.ox, 1.56, this.oz, isCounter || forceBreakGuard ? 16 : 9);
    this.shakeIntensity = Math.max(this.shakeIntensity, isCounter || forceBreakGuard ? 0.11 : 0.045);
    if (isCounter || forceBreakGuard) {
      this.hitStopTimer = 0.042;
      if (isCounter && !forceBreakGuard) this.showBanner('COUNTER!', '#D8B566', 0.85);
    }

    if (this.oHp <= 0) {
      this.triggerOfflineKnockdown('opponent');
    }
  }

  private applyOfflineDamageToPlayer(punch: PunchType): void {
    const diff = this.opts.difficulty!;
    const atk = this.opts.opponentFighter;
    const def = this.opts.playerFighter;
    const dist = Math.hypot(this.ox - this.px, this.oz - this.pz);
    const range = PUNCH_CONFIG[punch].range + (atk.stats.reach - 70) * 0.008;
    if (dist > range) return;

    // Player slip evasion
    if ((punch === 'jab' || punch === 'cross') && (this.pSlip === -1 || this.pSlip === 1)) {
      boxingAudio.playSlip();
      this.pSpecial = Math.min(100, this.pSpecial + 16);
      this.showBanner('SLIPPED!', '#5E8FD1', 0.7);
      return;
    }
    if ((punch === 'left_hook' || punch === 'right_hook') && this.pSlip === 2) {
      boxingAudio.playSlip();
      this.pSpecial = Math.min(100, this.pSpecial + 18);
      this.showBanner('DUCKED!', '#5E8FD1', 0.7);
      return;
    }

    const powerMult = (0.78 + atk.stats.power / 160) * diff.damageMult * (this.oBuffTimer > 0 && atk.special.type === 'reign' ? 1.3 : 1.0);
    const chinResist = 1 - (def.stats.chin - 65) * 0.004;
    const armorMult = this.pBuffTimer > 0 && def.special.type === 'armor' ? 0.4 : 1.0;
    let dmg = PUNCH_CONFIG[punch].damage * powerMult * chinResist * armorMult;

    if (this.pGuarding && punch !== 'uppercut') {
      dmg *= 0.28;
      this.pHp = Math.max(1, this.pHp - dmg);
      this.pStamina = Math.max(0, this.pStamina - 8);
      this.pSpecial = Math.min(100, this.pSpecial + 8);
      boxingAudio.playBlock();
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.032);
      return;
    }

    if (this.pGuarding && punch === 'uppercut') {
      dmg *= 0.62;
    }

    this.pHp = Math.max(0, this.pHp - dmg);
    this.pStunTimer = Math.max(this.pStunTimer, PUNCH_CONFIG[punch].isHeavy ? 0.2 : 0.1);
    this.oScore += Math.round(dmg * 1.4);
    this.pCombo = 0;
    this.damageFlash = PUNCH_CONFIG[punch].isHeavy ? 0.72 : 0.42;
    this.shakeIntensity = Math.max(this.shakeIntensity, PUNCH_CONFIG[punch].isHeavy ? 0.12 : 0.065);
    this.pSpecial = Math.min(100, this.pSpecial + 6);
    boxingAudio.playHit(punch, false, true);

    if (this.pHp <= 0) {
      this.triggerOfflineKnockdown('player');
    }
  }

  private triggerOfflineKnockdown(target: 'player' | 'opponent'): void {
    boxingAudio.playKnockdown();
    this.ropeShake = 1.0;
    this.knockdownTarget = target;
    this.knockdownCount = 0;
    this.knockdownTimer = 0;
    this.recoveryProgress = 0;

    if (target === 'opponent') {
      this.oKnockdowns += 1;
      if (this.oKnockdowns >= 3) {
        this.finishOfflineBout('player', 'TKO');
        return;
      }
      this.phase = 'knockdown';
      this.showBanner('DOWN HE GOES!', '#D8B566', 1.6);
    } else {
      this.pKnockdowns += 1;
      if (this.pKnockdowns >= 3) {
        this.finishOfflineBout('opponent', 'TKO');
        return;
      }
      this.phase = 'knockdown';
      this.showBanner('TAP ANY KEY TO RISE', '#C82333', 2.0);
    }
  }

  private finishOfflineBout(winner: 'player' | 'opponent', method: 'KO' | 'TKO' | 'DEC'): void {
    if (this.endedEmitted) return;
    this.endedEmitted = true;
    this.phase = 'ended';
    this.winner = winner;
    this.method = method;
    boxingAudio.playBell(3);
    this.showBanner(
      winner === 'player' ? `VICTORY · ${method}` : `DEFEAT · ${method}`,
      winner === 'player' ? '#D8B566' : '#C82333',
      5,
    );
    this.opts.onBoutEnded({
      mode: 'offline',
      difficulty: this.opts.difficulty!.id,
      opponentName: this.opts.opponentName,
      playerFighterId: this.opts.playerFighter.id,
      result: winner === 'player' ? 'win' : 'loss',
      method,
      rounds: this.round,
      landed: this.pLanded,
      thrown: this.pThrown,
      knockdownsScored: this.oKnockdowns,
    });
  }

  private updateOfflineAI(dt: number): void {
    const diff = this.opts.difficulty!;
    const dx = this.px - this.ox;
    const dz = this.pz - this.oz;
    const dist = Math.hypot(dx, dz) || 0.001;
    const nx = dx / dist;
    const nz = dz / dist;

    this.aiStrafeTimer -= dt;
    if (this.aiStrafeTimer <= 0) {
      this.aiStrafeDir = Math.random() > 0.5 ? 1 : -1;
      this.aiStrafeTimer = 1.1 + Math.random() * 1.4;
    }

    // Smooth intelligent footwork maintaining boxing range
    const desiredDist = 1.62;
    const moveSpeed = 1.75 + diff.aggression * 0.7;
    if (this.oStunTimer <= 0 && !this.oPunch) {
      if (dist > desiredDist + 0.18) {
        this.ox += nx * moveSpeed * dt;
        this.oz += nz * moveSpeed * dt;
      } else if (dist < 1.18) {
        this.ox -= nx * moveSpeed * 0.8 * dt;
        this.oz -= nz * moveSpeed * 0.8 * dt;
      }
      // Subtle circling
      this.ox += -nz * this.aiStrafeDir * 0.75 * dt;
      this.oz += nx * this.aiStrafeDir * 0.75 * dt;
    }

    this.ox = THREE.MathUtils.clamp(this.ox, -RING_HALF_SIZE, RING_HALF_SIZE);
    this.oz = THREE.MathUtils.clamp(this.oz, -RING_HALF_SIZE, RING_HALF_SIZE);

    // Defensive reaction when player swings
    if (this.pPunch && this.pPunchTimer < 0.08 && !this.oPunch && this.oStunTimer <= 0) {
      const r = Math.random();
      if (r < diff.dodgeChance * dt * 10 && this.oSlipTimer <= 0) {
        this.oSlip = Math.random() > 0.5 ? 1 : -1;
        this.oSlipTimer = 0.36;
      } else if (r < (diff.dodgeChance + diff.blockChance) * dt * 10) {
        this.aiGuardTimer = 0.42 + Math.random() * 0.3;
      }
    }

    this.aiGuardTimer = Math.max(0, this.aiGuardTimer - dt);
    this.oGuarding = this.aiGuardTimer > 0 && !this.oPunch;

    // Drain queued AI combo punches
    if (this.oPunchQueue.length > 0 && !this.oPunch) {
      this.oPunchQueue[0].delay -= dt;
      if (this.oPunchQueue[0].delay <= 0) {
        const next = this.oPunchQueue.shift()!;
        this.startOpponentPunch(next.punch);
      }
    }

    // AI offensive decisions
    this.aiDecisionTimer -= dt;
    if (this.aiDecisionTimer <= 0 && !this.oPunch && this.oStunTimer <= 0) {
      this.aiDecisionTimer = (diff.reactionMs / 1000) * (0.75 + Math.random() * 0.65);

      if (this.oSpecial >= 100 && dist < 2.6 && Math.random() < 0.55) {
        this.oSpecial = 0;
        const sp = this.opts.opponentFighter.special;
        this.showBanner(`${this.opts.opponentName}: ${sp.name}`, sp.accentHex, 1.15);
        boxingAudio.playSpecial();
        if (sp.type === 'armor' || sp.type === 'reign') {
          this.oBuffTimer = sp.durationSec;
          this.oHp = Math.min(this.oMaxHp, this.oHp + 10);
        } else {
          this.startOpponentPunch(sp.type === 'haymaker' ? 'right_hook' : 'cross');
        }
        return;
      }

      if (dist <= 2.35 && this.oStamina > 18 && Math.random() < diff.aggression) {
        const r = Math.random();
        const lead: PunchType =
          r < 0.42 ? 'jab' : r < 0.68 ? 'cross' : r < 0.82 ? 'left_hook' : r < 0.94 ? 'right_hook' : 'uppercut';
        this.startOpponentPunch(lead);
        if (Math.random() < diff.comboChance) {
          this.oPunchQueue.push({
            punch: Math.random() > 0.45 ? 'cross' : 'right_hook',
            delay: 0.16,
          });
        }
      }
    }
  }

  private startOpponentPunch(punch: PunchType): void {
    const cfg = PUNCH_CONFIG[punch];
    this.oPunch = punch;
    this.oPunchTimer = 0;
    const speedFactor = 1 - (this.opts.opponentFighter.stats.speed - 65) * 0.0045;
    this.oPunchDuration = (cfg.windupSec + cfg.activeSec + cfg.recoverySec) * speedFactor * 1.15;
    this.oPunchResolved = false;
    this.oStamina = Math.max(0, this.oStamina - cfg.staminaCost * 0.85);
    boxingAudio.playWhoosh(cfg.isHeavy);
  }

  private stepSimulation(dt: number): void {
    this.elapsed += dt;

    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= dt;
      return;
    }

    // Decay feedback timers
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 0.48);
    this.ropeShake = Math.max(0, this.ropeShake - dt * 2.2);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.1);
    this.specialFlash = Math.max(0, this.specialFlash - dt * 1.6);
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0 && this.phase === 'fighting') this.bannerText = null;
    }
    if (this.pComboTimer > 0) {
      this.pComboTimer -= dt;
      if (this.pComboTimer <= 0) this.pCombo = 0;
    }

    // Handle offline match phases
    if (this.opts.mode === 'offline') {
      if (this.phase === 'countdown') {
        this.countdown -= dt;
        this.bannerText = this.countdown > 0.2 ? String(Math.ceil(this.countdown)) : 'FIGHT!';
        if (this.countdown <= 0) {
          this.phase = 'fighting';
          this.bannerTimer = 0.6;
          boxingAudio.playBell(1);
        }
      } else if (this.phase === 'fighting') {
        this.roundTime -= dt;
        if (this.roundTime <= 0) {
          this.roundTime = 0;
          boxingAudio.playBell(2);
          if (this.round >= MAX_ROUNDS) {
            this.finishOfflineBout(this.pScore >= this.oScore ? 'player' : 'opponent', 'DEC');
          } else {
            this.phase = 'round_break';
            this.breakTimer = 3.2;
            this.showBanner(`END OF ROUND ${this.round}`, '#D8B566', 3.0);
          }
        }
      } else if (this.phase === 'round_break') {
        this.breakTimer -= dt;
        if (this.breakTimer <= 0) {
          this.round += 1;
          this.roundTime = ROUND_DURATION_SEC;
          this.phase = 'fighting';
          this.pStamina = Math.min(100, this.pStamina + 48);
          this.oStamina = Math.min(100, this.oStamina + 48);
          this.pHp = Math.min(this.pMaxHp, this.pHp + this.pMaxHp * 0.14);
          this.oHp = Math.min(this.oMaxHp, this.oHp + this.oMaxHp * 0.14);
          this.px = 0;
          this.pz = 1.05;
          this.ox = 0;
          this.oz = -1.05;
          this.showBanner(`ROUND ${this.round}`, '#D8B566', 1.1);
          boxingAudio.playBell(1);
        }
      } else if (this.phase === 'knockdown') {
        this.knockdownTimer += dt;
        const nextCount = Math.min(10, Math.floor(this.knockdownTimer / 0.85) + 1);
        if (nextCount > this.knockdownCount) {
          this.knockdownCount = nextCount;
          boxingAudio.playCount();
          this.bannerText = String(this.knockdownCount);
        }
        if (this.knockdownTarget === 'opponent') {
          const getUpThreshold = this.oKnockdowns === 1 ? 5 : 8;
          if (this.knockdownCount >= getUpThreshold && Math.random() < dt * 2.2) {
            this.oHp = Math.round(this.oMaxHp * (this.oKnockdowns === 1 ? 0.56 : 0.36));
            this.oStamina = 70;
            this.phase = 'fighting';
            this.knockdownTarget = 'none';
            this.showBanner('HE BEATS THE COUNT!', '#E6E9EF', 1.0);
          }
        }
        if (this.knockdownCount >= 10) {
          this.finishOfflineBout(this.knockdownTarget === 'opponent' ? 'player' : 'opponent', 'KO');
        }
      }
    }

    // Player movement (always snappy & responsive!)
    if (this.phase === 'fighting' || this.phase === 'countdown') {
      const forwardX = Math.sin(this.pYaw);
      const forwardZ = Math.cos(this.pYaw);
      const rightX = Math.cos(this.pYaw);
      const rightZ = -Math.sin(this.pYaw);

      let mx = -this.joyX;
      let mz = this.joyZ;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx += 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx -= 1;

      if (this.phase === 'fighting' && (Math.abs(mx) > 0.05 || Math.abs(mz) > 0.05)) {
        const len = Math.max(1, Math.hypot(mx, mz));
        const speed = 2.65 * (this.pGuarding ? 0.65 : 1.0);
        this.px += ((forwardX * mz + rightX * mx) / len) * speed * dt;
        this.pz += ((forwardZ * mz + rightZ * mx) / len) * speed * dt;
      }

      // Guard held by Shift or Space
      const keyGuard = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('Space');
      if (keyGuard) this.pGuarding = true;
      else if (!this.keys.has('KeyG')) this.pGuarding = false;

      // Clamp to ring
      this.px = THREE.MathUtils.clamp(this.px, -RING_HALF_SIZE, RING_HALF_SIZE);
      this.pz = THREE.MathUtils.clamp(this.pz, -RING_HALF_SIZE, RING_HALF_SIZE);

      // Keep fighters separated
      const sepDx = this.px - this.ox;
      const sepDz = this.pz - this.oz;
      const sepDist = Math.hypot(sepDx, sepDz) || 0.001;
      if (sepDist < 1.06) {
        const push = 1.06 - sepDist;
        this.px = THREE.MathUtils.clamp(this.px + (sepDx / sepDist) * push, -RING_HALF_SIZE, RING_HALF_SIZE);
        this.pz = THREE.MathUtils.clamp(this.pz + (sepDz / sepDist) * push, -RING_HALF_SIZE, RING_HALF_SIZE);
      }

      // Always face opponent smoothly
      this.pYaw = Math.atan2(this.px - this.ox, this.pz - this.oz);
      this.oYaw = Math.atan2(this.px - this.ox, this.pz - this.oz);
    }

    // Drain player flurry special queue
    if (this.pPunchQueue.length > 0 && !this.pPunch) {
      this.pPunchQueue[0].delay -= dt;
      if (this.pPunchQueue[0].delay <= 0) {
        const next = this.pPunchQueue.shift()!;
        this.triggerPunch(next.punch);
      }
    }

    // Timers & regeneration
    this.pSlipTimer = Math.max(0, this.pSlipTimer - dt);
    if (this.pSlipTimer <= 0) this.pSlip = 0;
    this.oSlipTimer = Math.max(0, this.oSlipTimer - dt);
    if (this.oSlipTimer <= 0) this.oSlip = 0;

    this.pStunTimer = Math.max(0, this.pStunTimer - dt);
    this.oStunTimer = Math.max(0, this.oStunTimer - dt);
    this.pBuffTimer = Math.max(0, this.pBuffTimer - dt);
    this.oBuffTimer = Math.max(0, this.oBuffTimer - dt);
    this.oHitRecoil = Math.max(0, this.oHitRecoil - dt * 3.8);

    if (this.opts.mode === 'offline' && this.phase === 'fighting') {
      const pRegen = (11.5 + this.opts.playerFighter.stats.stamina * 0.08) * (this.pGuarding ? 0.45 : 1.0);
      this.pStamina = Math.min(100, this.pStamina + pRegen * dt);
      this.oStamina = Math.min(100, this.oStamina + 13 * dt);
      this.pSpecial = Math.min(100, this.pSpecial + 2.6 * dt);
      this.oSpecial = Math.min(100, this.oSpecial + 2.1 * dt);
      this.updateOfflineAI(dt);
    } else if (this.opts.mode === 'online') {
      // Smooth interpolation of remote opponent
      this.ox = THREE.MathUtils.damp(this.ox, this.oNetTargetX, 14, dt);
      this.oz = THREE.MathUtils.damp(this.oz, this.oNetTargetZ, 14, dt);
      // Send throttled local move packets (~25Hz)
      const nowMs = performance.now();
      if (this.opts.online && nowMs - this.lastNetMoveSend >= 40) {
        this.lastNetMoveSend = nowMs;
        this.opts.online.sendMove(this.px, this.pz, this.pYaw, this.pGuarding, this.pSlip);
      }
    }

    // Advance player punch animation & hit check
    if (this.pPunch) {
      this.pPunchTimer += dt;
      const t = this.pPunchTimer / this.pPunchDuration;
      if (this.opts.mode === 'offline' && !this.pPunchResolved && t >= 0.34) {
        this.pPunchResolved = true;
        this.applyOfflineDamageToOpponent(PUNCH_CONFIG[this.pPunch].damage, this.pPunch);
      }
      if (t >= 1) {
        this.pPunch = null;
        this.pPunchTimer = 0;
      }
    }

    // Advance opponent punch animation & hit check
    if (this.oPunch) {
      this.oPunchTimer += dt;
      const t = this.oPunchTimer / this.oPunchDuration;
      if (this.opts.mode === 'offline' && !this.oPunchResolved && t >= 0.42) {
        this.oPunchResolved = true;
        this.applyOfflineDamageToPlayer(this.oPunch);
      }
      if (t >= 1) {
        this.oPunch = null;
        this.oPunchTimer = 0;
      }
    }

    this.updateVisuals(dt);
    this.arena.update(this.elapsed, this.ropeShake);
    this.updateSweatParticles(dt);

    const now = performance.now();
    if (now - this.lastHudPush >= 120) {
      this.lastHudPush = now;
      this.pushHud(false);
    }
  }

  private updateVisuals(dt: number): void {
    // 1. Update Camera (first-person head bob, slip tilt, knockdown drop, micro shake)
    const bob = Math.sin(this.elapsed * 5.2) * 0.018;
    const slipX = this.pSlip === -1 ? -0.34 : this.pSlip === 1 ? 0.34 : 0;
    const slipDrop = this.pSlip === 2 ? -0.32 : this.pSlip !== 0 ? -0.06 : 0;
    const downDrop = this.phase === 'knockdown' && this.knockdownTarget === 'player' ? -0.92 : 0;

    const shakeX = (Math.random() - 0.5) * this.shakeIntensity;
    const shakeY = (Math.random() - 0.5) * this.shakeIntensity;

    const camRightX = Math.cos(this.pYaw);
    const camRightZ = -Math.sin(this.pYaw);

    this.camera.position.x = THREE.MathUtils.damp(
      this.camera.position.x,
      this.px + camRightX * slipX + shakeX,
      16,
      dt,
    );
    this.camera.position.z = THREE.MathUtils.damp(
      this.camera.position.z,
      this.pz + camRightZ * slipX,
      16,
      dt,
    );
    this.camera.position.y = THREE.MathUtils.damp(
      this.camera.position.y,
      1.58 + bob + slipDrop + downDrop + shakeY,
      12,
      dt,
    );

    _targetVec.set(
      this.ox,
      this.phase === 'knockdown' && this.knockdownTarget === 'opponent' ? 0.65 : 1.48,
      this.oz,
    );
    this.camera.lookAt(_targetVec);
    this.camera.rotation.z += this.pSlip === -1 ? 0.12 : this.pSlip === 1 ? -0.12 : 0;

    // Subtle cinematic FOV punch zoom for visceral impact without nausea
    const targetFov =
      this.specialFlash > 0.2
        ? 60.5
        : this.oHitRecoil > 0.65
          ? 61.5
          : this.pPunch
            ? 62.6
            : 64;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 11, dt);
      this.camera.updateProjectionMatrix();
    }

    // 2. First-Person Gloves kinematics (weighted sway + crisp knuckle turnover)
    const gBobX = Math.cos(this.elapsed * 4.4) * 0.012;
    const gBobY = Math.sin(this.elapsed * 8.8) * 0.01;
    const guardRaise = this.pGuarding ? 0.14 : 0;
    const guardClose = this.pGuarding ? 0.14 : 0;

    const pFatigue = 1 - Math.max(0, Math.min(1, this.pHp / Math.max(1, this.pMaxHp)));
    this.fpGloves.skinMat.clearcoat = 0.4 + pFatigue * 0.45;
    this.fpGloves.skinMat.roughness = 0.56 - pFatigue * 0.2;

    this.fpGloves.leftArm.position.set(-0.27 + guardClose + gBobX, -0.23 + guardRaise + gBobY, -0.5);
    this.fpGloves.rightArm.position.set(0.27 - guardClose - gBobX, -0.22 + guardRaise + gBobY, -0.47);
    this.fpGloves.leftArm.rotation.set(this.pGuarding ? 0.25 : 0, 0, this.pGuarding ? -0.22 : 0);
    this.fpGloves.rightArm.rotation.set(this.pGuarding ? 0.25 : 0, 0, this.pGuarding ? 0.22 : 0);

    if (this.pPunch) {
      const pProg = Math.min(1, this.pPunchTimer / this.pPunchDuration);
      const ext = pProg < 0.36 ? Math.sin((pProg / 0.36) * Math.PI * 0.5) : Math.cos(((pProg - 0.36) / 0.64) * Math.PI * 0.5);
      if (this.pPunch === 'jab') {
        this.fpGloves.leftArm.position.set(-0.24 + ext * 0.2, -0.18 + ext * 0.12, -0.5 - ext * 0.64);
        this.fpGloves.leftArm.rotation.z = -ext * 0.42;
      } else if (this.pPunch === 'cross') {
        this.fpGloves.rightArm.position.set(0.25 - ext * 0.22, -0.17 + ext * 0.12, -0.47 - ext * 0.7);
        this.fpGloves.rightArm.rotation.z = ext * 0.48;
      } else if (this.pPunch === 'left_hook') {
        this.fpGloves.leftArm.position.set(-0.42 + ext * 0.44, -0.12 + ext * 0.08, -0.52 - ext * 0.42);
        this.fpGloves.leftArm.rotation.y = -ext * 0.88;
        this.fpGloves.leftArm.rotation.z = -ext * 0.35;
      } else if (this.pPunch === 'right_hook') {
        this.fpGloves.rightArm.position.set(0.42 - ext * 0.44, -0.12 + ext * 0.08, -0.5 - ext * 0.44);
        this.fpGloves.rightArm.rotation.y = ext * 0.88;
        this.fpGloves.rightArm.rotation.z = ext * 0.35;
      } else if (this.pPunch === 'uppercut') {
        this.fpGloves.rightArm.position.set(0.14 - ext * 0.1, -0.34 + ext * 0.44, -0.48 - ext * 0.46);
        this.fpGloves.rightArm.rotation.x = ext * 0.58;
      }
    }

    // 3. Opponent 3D Rig kinematics + breathing + sweat + live facial expressions!
    const rig = this.opponentRig;
    rig.root.position.set(this.ox, 0, this.oz);
    rig.root.rotation.y = this.oYaw;

    const isOppDown = this.phase === 'knockdown' && this.knockdownTarget === 'opponent';
    rig.hips.rotation.x = THREE.MathUtils.damp(rig.hips.rotation.x, isOppDown ? -Math.PI * 0.48 : 0, 7, dt);
    rig.hips.position.y = THREE.MathUtils.damp(
      rig.hips.position.y,
      isOppDown ? 0.22 : 0.94 + Math.abs(Math.sin(this.elapsed * 5.6)) * 0.032,
      10,
      dt,
    );

    // Dynamic sweat sheen across torso, limbs, AND face as bout intensifies
    const fatigue = 1 - Math.max(0, Math.min(1, this.oHp / Math.max(1, this.oMaxHp)));
    const coat = 0.34 + fatigue * 0.52;
    const skinRoughVal = 0.6 - fatigue * 0.26;
    rig.skinMat.clearcoat = coat;
    rig.skinMat.roughness = skinRoughVal;
    rig.torsoSkinMat.clearcoat = coat + 0.06;
    rig.torsoSkinMat.roughness = skinRoughVal - 0.04;
    rig.face.faceSkinMat.clearcoat = coat + 0.04;
    rig.face.faceSkinMat.roughness = skinRoughVal - 0.04;

    // Progressive facial flush / bruising reddening as opponent absorbs damage
    const flushMix = Math.min(1, fatigue * 0.68 + this.oHitRecoil * 0.5);
    rig.face.faceSkinMat.color.lerpColors(rig.face.baseSkinColor, rig.face.flushColor, flushMix);

    // Live chest breathing expansion (faster & deeper when fatigued!)
    const breathPhase = Math.sin(this.elapsed * (3.2 + fatigue * 3.8));
    const breathAmp = 0.012 + fatigue * 0.02;
    rig.torso.scale.set(1 + breathPhase * breathAmp, 1 + breathPhase * breathAmp * 0.45, 1 + breathPhase * breathAmp * 1.15);

    // LIVE FACIAL EXPRESSIONS (Exertion, Wincing on Impact, Heavy Breathing, Blinking!)
    const face = rig.face;
    const isAttacking = this.oPunch !== null;
    const isHurt = this.oHitRecoil > 0.16;
    const naturalBlink = Math.sin(this.elapsed * 1.1) > 0.992;

    const targetLidY =
      isOppDown || isHurt || naturalBlink
        ? 0.019
        : isAttacking
          ? 0.024
          : 0.028 - fatigue * 0.0025;
    face.upperLidL.position.y = THREE.MathUtils.damp(face.upperLidL.position.y, targetLidY, 18, dt);
    face.upperLidR.position.y = THREE.MathUtils.damp(face.upperLidR.position.y, targetLidY, 18, dt);

    const browDrop = isHurt ? -0.005 : isAttacking ? -0.006 : fatigue * -0.002;
    const browAng = isHurt ? 0.28 : isAttacking ? 0.3 : 0.14;
    face.leftBrow.position.y = THREE.MathUtils.damp(face.leftBrow.position.y, 0.039 + browDrop, 16, dt);
    face.rightBrow.position.y = THREE.MathUtils.damp(face.rightBrow.position.y, 0.039 + browDrop, 16, dt);
    face.leftBrow.rotation.z = THREE.MathUtils.damp(face.leftBrow.rotation.z, Math.PI / 2 - browAng, 16, dt);
    face.rightBrow.rotation.z = THREE.MathUtils.damp(face.rightBrow.rotation.z, Math.PI / 2 + browAng, 16, dt);

    const jawOpen = isOppDown
      ? 0.16
      : isHurt
        ? 0.28 * this.oHitRecoil
        : isAttacking
          ? 0.18
          : fatigue * (0.06 + Math.max(0, breathPhase) * 0.09);
    face.jawGroup.rotation.x = THREE.MathUtils.damp(face.jawGroup.rotation.x, jawOpen, 18, dt);
    face.jawGroup.rotation.z = THREE.MathUtils.damp(
      face.jawGroup.rotation.z,
      isHurt ? this.oHitSide * 0.16 : 0,
      18,
      dt,
    );

    // Special buff aura ring on opponent
    const auraMat = rig.specialAura.material as THREE.MeshBasicMaterial;
    auraMat.opacity = this.oBuffTimer > 0 ? 0.55 + Math.sin(this.elapsed * 10) * 0.18 : 0;

    // Base athletic guard stance with smooth head recoil damping
    const oGuardLift = this.oGuarding ? -0.38 : 0;
    rig.torso.rotation.x = THREE.MathUtils.damp(rig.torso.rotation.x, this.oHitRecoil * -0.24, 14, dt);
    rig.torso.rotation.y = THREE.MathUtils.damp(rig.torso.rotation.y, Math.sin(this.elapsed * 2.2) * 0.06, 12, dt);
    rig.torso.rotation.z = THREE.MathUtils.damp(
      rig.torso.rotation.z,
      this.oSlip === -1 ? -0.24 : this.oSlip === 1 ? 0.24 : this.oHitRecoil * this.oHitSide * 0.25,
      14,
      dt,
    );
    rig.head.rotation.x = THREE.MathUtils.damp(rig.head.rotation.x, this.oHitRecoil * -0.45 + (this.oGuarding ? 0.12 : 0), 16, dt);
    rig.head.rotation.y = THREE.MathUtils.damp(rig.head.rotation.y, this.oHitRecoil * this.oHitSide * 0.52, 16, dt);
    rig.head.rotation.z = THREE.MathUtils.damp(rig.head.rotation.z, this.oHitRecoil * this.oHitSide * 0.18, 16, dt);

    rig.leftShoulder.rotation.set(-0.42 + oGuardLift, 0.22, 0.18);
    rig.leftElbow.rotation.set(-1.35 + (this.oGuarding ? -0.25 : 0), 0, 0);
    rig.rightShoulder.rotation.set(-0.42 + oGuardLift, -0.22, -0.18);
    rig.rightElbow.rotation.set(-1.35 + (this.oGuarding ? -0.25 : 0), 0, 0);

    // Subtle footwork leg bounce
    rig.leftLeg.rotation.x = Math.sin(this.elapsed * 5.6) * 0.055;
    rig.rightLeg.rotation.x = -Math.sin(this.elapsed * 5.6) * 0.055;

    if (this.oPunch) {
      applyPunchPose(rig, this.oPunch, this.oPunchTimer / this.oPunchDuration);
    }
  }

  private updateSweatParticles(dt: number): void {
    let alive = 0;
    for (let i = 0; i < this.sweatParticles.length; i++) {
      const p = this.sweatParticles[i];
      p.life += dt;
      if (p.life >= p.maxLife) continue;
      p.vy -= 7.8 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const s = 1 - p.life / p.maxLife;
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      this.sweatMesh.setMatrixAt(alive, _dummy.matrix);
      this.sweatParticles[alive] = p;
      alive++;
    }
    this.sweatParticles.length = alive;
    this.sweatMesh.count = alive;
    this.sweatMesh.instanceMatrix.needsUpdate = true;
  }

  private pushHud(force: boolean): void {
    if (!force && this.disposed) return;
    this.opts.onHudUpdate({
      phase: this.phase,
      round: this.round,
      roundTime: this.roundTime,
      countdown: this.countdown,
      playerName: this.opts.playerName,
      playerFighter: this.opts.playerFighter,
      playerHp: Math.max(0, this.pHp),
      playerMaxHp: this.pMaxHp,
      playerStamina: this.pStamina,
      playerSpecial: this.pSpecial,
      playerBuffTimer: this.pBuffTimer,
      playerKnockdowns: this.pKnockdowns,
      playerScore: this.pScore,
      playerLanded: this.pLanded,
      playerThrown: this.pThrown,
      opponentName: this.opts.opponentName,
      opponentFighter: this.opts.opponentFighter,
      opponentHp: Math.max(0, this.oHp),
      opponentMaxHp: this.oMaxHp,
      opponentStamina: this.oStamina,
      opponentSpecial: this.oSpecial,
      opponentBuffTimer: this.oBuffTimer,
      opponentKnockdowns: this.oKnockdowns,
      opponentScore: this.oScore,
      knockdownTarget: this.knockdownTarget,
      knockdownCount: this.knockdownCount,
      recoveryProgress: this.recoveryProgress,
      recoveryNeeded: 6 + this.pKnockdowns * 3,
      bannerText: this.bannerText,
      bannerColor: this.bannerColor,
      damageFlash: this.damageFlash,
      specialFlash: this.specialFlash,
      specialFlashColor: this.specialFlashColor,
      comboCount: this.pCombo,
      distance: Number(Math.hypot(this.ox - this.px, this.oz - this.pz).toFixed(2)),
      guarding: this.pGuarding,
      winner: this.winner,
      method: this.method,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    this.stepSimulation(dt);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    boxingAudio.stopFightMusic();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.resizeHandler);
    window.removeEventListener('keydown', this.keyDownHandler);
    window.removeEventListener('keyup', this.keyUpHandler);
    this.renderer.domElement.removeEventListener('contextmenu', this.contextMenuHandler);
    this.renderer.domElement.removeEventListener('pointerdown', this.pointerDownHandler);
    this.opponentRig.dispose();
    this.fpGloves.dispose();
    this.arena.dispose();
    this.textures.dispose();
    this.sweatMesh.geometry.dispose();
    (this.sweatMesh.material as THREE.Material).dispose();
    this.renderer.dispose();
  }
}
