export const CREATOR_ADMIN_EMAIL = 'lucaskazex@gmail.com';

export function isCreatorAdminEmail(email: string | null | undefined, emailVerified?: boolean): boolean {
  if (!email) return false;
  return email.toLowerCase() === CREATOR_ADMIN_EMAIL.toLowerCase() && (emailVerified === undefined ? true : emailVerified);
}

export type FighterId =
  | 'marcus_cole'
  | 'viktor_petrov'
  | 'mateo_morales'
  | 'devon_brooks'
  | 'kofi_adebayo'
  | 'lorenzo_vance';

export type DifficultyId = 'rookie' | 'contender' | 'champion' | 'legend';

export type PunchType = 'jab' | 'cross' | 'left_hook' | 'right_hook' | 'uppercut';

export interface FighterStats {
  power: number;   // 1-100: damage output
  speed: number;   // 1-100: punch speed & recovery
  chin: number;    // 1-100: max HP & knockdown resistance
  stamina: number; // 1-100: endurance & regen
  reach: number;   // 1-100: hit range
}

export interface FighterAppearance {
  skinHex: number;
  skinShadowHex: number;
  hairHex: number;
  hairStyle: 'buzz' | 'fade' | 'slick' | 'braids';
  trunksHex: number;
  trunksAccentHex: number;
  waistbandHex: number;
  gloveHex: number;
  gloveTrimHex: number;
  bootHex: number;
  heightScale: number;
  widthScale: number;
}

export interface FighterSpecialAbility {
  id: string;
  name: string;
  tagline: string;
  description: string;
  accentHex: string;
  type: 'flurry' | 'armor' | 'counter' | 'dash_strike' | 'haymaker' | 'reign';
  durationSec: number;
}

export interface FighterProfile {
  id: FighterId;
  name: string;
  nickname: string;
  hometown: string;
  division: string;
  stance: 'Orthodox' | 'Southpaw';
  style: string;
  price: number;
  bio: string;
  portraitUrl: string;
  stats: FighterStats;
  special: FighterSpecialAbility;
  appearance: FighterAppearance;
}

export const FIGHTERS: FighterProfile[] = [
  {
    id: 'marcus_cole',
    name: 'Marcus Cole',
    nickname: 'The Kid',
    hometown: 'Detroit, USA',
    division: 'Welterweight',
    stance: 'Orthodox',
    style: 'Balanced Boxer',
    price: 0,
    bio: 'Crisp fundamentals, disciplined high guard, and snappy jab rhythm built in Detroit gym basements.',
    portraitUrl: '/src/assets/images/fighter_marcus_cole_1798599282329.jpg',
    stats: { power: 68, speed: 78, chin: 72, stamina: 80, reach: 74 },
    special: {
      id: 'snap_flurry',
      name: 'Snap Flurry',
      tagline: '3-hit rapid combo',
      description: 'Fires an explosive jab-cross-jab flurry with lightning speed and guard pressure.',
      accentHex: '#E0403E',
      type: 'flurry',
      durationSec: 0.65,
    },
    appearance: {
      skinHex: 0x8d5a3b,
      skinShadowHex: 0x623a23,
      hairHex: 0x161414,
      hairStyle: 'fade',
      trunksHex: 0x152544,
      trunksAccentHex: 0xe6e9ef,
      waistbandHex: 0xe6e9ef,
      gloveHex: 0xa62626,
      gloveTrimHex: 0xd8c3a5,
      bootHex: 0x141820,
      heightScale: 1.0,
      widthScale: 1.0,
    },
  },
  {
    id: 'viktor_petrov',
    name: 'Viktor Petrov',
    nickname: 'Iron Jaw',
    hometown: 'Yekaterinburg, RUS',
    division: 'Heavyweight',
    stance: 'Orthodox',
    style: 'Pressure Brawler',
    price: 450,
    bio: 'Relentless forward march with a granite chin and heavy straight right hands designed to wear down rivals.',
    portraitUrl: '/src/assets/images/fighter_viktor_petrov_1798599281593.jpg',
    stats: { power: 84, speed: 66, chin: 88, stamina: 74, reach: 78 },
    special: {
      id: 'iron_wall',
      name: 'Iron Wall',
      tagline: 'Armored chin surge',
      description: 'Reduces incoming damage by 60%, restores +12 HP, and blasts through blocks for 4.5s.',
      accentHex: '#B83344',
      type: 'armor',
      durationSec: 4.5,
    },
    appearance: {
      skinHex: 0xd6a686,
      skinShadowHex: 0xa87556,
      hairHex: 0x3b312a,
      hairStyle: 'buzz',
      trunksHex: 0x681421,
      trunksAccentHex: 0x15171c,
      waistbandHex: 0x261216,
      gloveHex: 0x191b1f,
      gloveTrimHex: 0x3d414a,
      bootHex: 0x141619,
      heightScale: 1.03,
      widthScale: 1.1,
    },
  },
  {
    id: 'mateo_morales',
    name: 'Mateo Morales',
    nickname: 'El Cobra',
    hometown: 'Guadalajara, MEX',
    division: 'Middleweight',
    stance: 'Orthodox',
    style: 'Counter Puncher',
    price: 900,
    bio: 'Coiled Mexican counter-puncher famed for razor-sharp slip hooks and brutal uppercuts inside the pocket.',
    portraitUrl: '/src/assets/images/fighter_mateo_reyes_1798599282712.jpg',
    stats: { power: 82, speed: 86, chin: 78, stamina: 84, reach: 76 },
    special: {
      id: 'viper_counter',
      name: 'Viper Counter',
      tagline: 'Slip & lethal hook',
      description: 'Weaves sharply off the line and snaps back with a crippling counter hook that stuns.',
      accentHex: '#25A06E',
      type: 'counter',
      durationSec: 0.7,
    },
    appearance: {
      skinHex: 0xc28a63,
      skinShadowHex: 0x915e3f,
      hairHex: 0x181312,
      hairStyle: 'fade',
      trunksHex: 0x11583e,
      trunksAccentHex: 0xc8a34d,
      waistbandHex: 0xd4b05c,
      gloveHex: 0x204d3b,
      gloveTrimHex: 0xd4af58,
      bootHex: 0x16241f,
      heightScale: 0.99,
      widthScale: 1.02,
    },
  },
  {
    id: 'devon_brooks',
    name: 'Devon Brooks',
    nickname: 'Phantom',
    hometown: 'Brooklyn, USA',
    division: 'Light Heavyweight',
    stance: 'Southpaw',
    style: 'Out-Boxer',
    price: 1600,
    bio: 'Long-range southpaw technician who fights behind a blistering lead hand and evasive head movement.',
    portraitUrl: '/src/assets/images/fighter_devon_brooks_1798599281490.jpg',
    stats: { power: 78, speed: 92, chin: 82, stamina: 90, reach: 88 },
    special: {
      id: 'ghost_step',
      name: 'Ghost Step',
      tagline: 'Dash & phantom straight',
      description: 'Snaps into a blinding dash strike with extended reach that pierces straight past guard.',
      accentHex: '#5E8FD1',
      type: 'dash_strike',
      durationSec: 0.55,
    },
    appearance: {
      skinHex: 0x5c3724,
      skinShadowHex: 0x3b2215,
      hairHex: 0x110f0e,
      hairStyle: 'braids',
      trunksHex: 0x2a2f38,
      trunksAccentHex: 0xb7bdc7,
      waistbandHex: 0xb7bdc7,
      gloveHex: 0x1f3657,
      gloveTrimHex: 0xc9b99c,
      bootHex: 0x1a1f27,
      heightScale: 1.04,
      widthScale: 0.98,
    },
  },
  {
    id: 'kofi_adebayo',
    name: 'Kofi Adebayo',
    nickname: 'Titan',
    hometown: 'Lagos, NGR',
    division: 'Heavyweight',
    stance: 'Orthodox',
    style: 'Knockout Artist',
    price: 2800,
    bio: 'Explosive Lagos powerhouse whose looping hooks and uppercuts rattle the canvas and end bouts early.',
    portraitUrl: '/src/assets/images/fighter_kofi_mensah_1798599282479.jpg',
    stats: { power: 95, speed: 80, chin: 90, stamina: 86, reach: 86 },
    special: {
      id: 'lagos_hammer',
      name: 'Lagos Hammer',
      tagline: 'Guard-shattering bomb',
      description: 'Drops a seismic overhand haymaker dealing massive knockout damage right through guard.',
      accentHex: '#E09F3E',
      type: 'haymaker',
      durationSec: 0.75,
    },
    appearance: {
      skinHex: 0x4b2c1c,
      skinShadowHex: 0x2e190f,
      hairHex: 0x0e0c0c,
      hairStyle: 'buzz',
      trunksHex: 0x163274,
      trunksAccentHex: 0xd99b2a,
      waistbandHex: 0x1d3f8f,
      gloveHex: 0x6c1d2b,
      gloveTrimHex: 0xcab090,
      bootHex: 0x151e34,
      heightScale: 1.06,
      widthScale: 1.12,
    },
  },
  {
    id: 'lorenzo_vance',
    name: 'Lorenzo Vance',
    nickname: 'El Rey',
    hometown: 'Las Vegas, USA',
    division: 'Undisputed',
    stance: 'Orthodox',
    style: 'Complete Champion',
    price: 5000,
    bio: 'Undisputed pound-for-pound king combining championship timing, lethal power, and iron stamina.',
    portraitUrl: '/src/assets/images/fighter_lorenzo_vance_1798599282891.jpg',
    stats: { power: 94, speed: 94, chin: 94, stamina: 94, reach: 90 },
    special: {
      id: 'champions_reign',
      name: "Champion's Reign",
      tagline: 'Power & speed surge',
      description: 'Restores +10 HP and +30 stamina while boosting power by 40% and speed by 25% for 5s.',
      accentHex: '#D8B566',
      type: 'reign',
      durationSec: 5.0,
    },
    appearance: {
      skinHex: 0xc49270,
      skinShadowHex: 0x8f6244,
      hairHex: 0x141110,
      hairStyle: 'slick',
      trunksHex: 0x141518,
      trunksAccentHex: 0xd8b566,
      waistbandHex: 0x1b1c20,
      gloveHex: 0x1c1d21,
      gloveTrimHex: 0xdab768,
      bootHex: 0x121316,
      heightScale: 1.02,
      widthScale: 1.05,
    },
  },
];

export const FIGHTER_MAP: Record<FighterId, FighterProfile> = FIGHTERS.reduce(
  (acc, f) => {
    acc[f.id] = f;
    return acc;
  },
  {} as Record<FighterId, FighterProfile>,
);

export function getFighterById(id: string | undefined | null): FighterProfile {
  if (id && id in FIGHTER_MAP) {
    return FIGHTER_MAP[id as FighterId];
  }
  return FIGHTERS[0];
}

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  subtitle: string;
  opponentFighterId: FighterId;
  reactionMs: number;
  aggression: number;     // 0-1
  blockChance: number;    // 0-1
  dodgeChance: number;    // 0-1
  comboChance: number;    // 0-1
  damageMult: number;
  hpMult: number;
  winPurse: number;
  koBonus: number;
  lossPurse: number;
}

export const DIFFICULTIES: DifficultyConfig[] = [
  {
    id: 'rookie',
    label: 'Rookie',
    subtitle: 'Club circuit warm-up',
    opponentFighterId: 'marcus_cole',
    reactionMs: 740,
    aggression: 0.36,
    blockChance: 0.22,
    dodgeChance: 0.14,
    comboChance: 0.18,
    damageMult: 0.72,
    hpMult: 0.85,
    winPurse: 200,
    koBonus: 100,
    lossPurse: 50,
  },
  {
    id: 'contender',
    label: 'Contender',
    subtitle: 'Ranked regional bout',
    opponentFighterId: 'viktor_petrov',
    reactionMs: 520,
    aggression: 0.56,
    blockChance: 0.42,
    dodgeChance: 0.28,
    comboChance: 0.38,
    damageMult: 0.96,
    hpMult: 1.0,
    winPurse: 450,
    koBonus: 200,
    lossPurse: 90,
  },
  {
    id: 'champion',
    label: 'Champion',
    subtitle: 'Title eliminator clash',
    opponentFighterId: 'mateo_morales',
    reactionMs: 360,
    aggression: 0.72,
    blockChance: 0.58,
    dodgeChance: 0.42,
    comboChance: 0.58,
    damageMult: 1.18,
    hpMult: 1.15,
    winPurse: 900,
    koBonus: 400,
    lossPurse: 150,
  },
  {
    id: 'legend',
    label: 'Legend',
    subtitle: 'Undisputed title defense',
    opponentFighterId: 'lorenzo_vance',
    reactionMs: 240,
    aggression: 0.86,
    blockChance: 0.70,
    dodgeChance: 0.54,
    comboChance: 0.76,
    damageMult: 1.38,
    hpMult: 1.3,
    winPurse: 1800,
    koBonus: 700,
    lossPurse: 250,
  },
];

export const DIFFICULTY_MAP: Record<DifficultyId, DifficultyConfig> = DIFFICULTIES.reduce(
  (acc, d) => {
    acc[d.id] = d;
    return acc;
  },
  {} as Record<DifficultyId, DifficultyConfig>,
);

export const ONLINE_WIN_PURSE = 850;
export const ONLINE_KO_BONUS = 350;
export const ONLINE_LOSS_PURSE = 175;

export const PUNCH_CONFIG: Record<
  PunchType,
  {
    label: string;
    damage: number;
    staminaCost: number;
    windupSec: number;
    activeSec: number;
    recoverySec: number;
    range: number;
    guardBreak: number;
    arm: 'left' | 'right';
    isHeavy: boolean;
  }
> = {
  jab: {
    label: 'Jab',
    damage: 7.5,
    staminaCost: 6,
    windupSec: 0.05,
    activeSec: 0.08,
    recoverySec: 0.14,
    range: 2.35,
    guardBreak: 0.15,
    arm: 'left',
    isHeavy: false,
  },
  cross: {
    label: 'Cross',
    damage: 13.5,
    staminaCost: 11,
    windupSec: 0.08,
    activeSec: 0.09,
    recoverySec: 0.22,
    range: 2.45,
    guardBreak: 0.28,
    arm: 'right',
    isHeavy: true,
  },
  left_hook: {
    label: 'Left Hook',
    damage: 15,
    staminaCost: 13,
    windupSec: 0.10,
    activeSec: 0.09,
    recoverySec: 0.25,
    range: 2.15,
    guardBreak: 0.35,
    arm: 'left',
    isHeavy: true,
  },
  right_hook: {
    label: 'Right Hook',
    damage: 16.5,
    staminaCost: 14,
    windupSec: 0.11,
    activeSec: 0.09,
    recoverySec: 0.27,
    range: 2.15,
    guardBreak: 0.38,
    arm: 'right',
    isHeavy: true,
  },
  uppercut: {
    label: 'Uppercut',
    damage: 19,
    staminaCost: 17,
    windupSec: 0.13,
    activeSec: 0.10,
    recoverySec: 0.32,
    range: 1.98,
    guardBreak: 0.65,
    arm: 'right',
    isHeavy: true,
  },
};

// Ring half-size in world units (meters)
export const RING_HALF_SIZE = 2.45;
export const ROUND_DURATION_SEC = 90;
export const MAX_ROUNDS = 3;

// Shared WebSocket multiplayer types
export interface LobbyRoomSummary {
  code: string;
  hostName: string;
  hostFighterId: FighterId;
  players: number;
  status: 'waiting' | 'fighting';
}

export interface NetFighterState {
  id: string;
  name: string;
  fighterId: FighterId;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  stamina: number;
  specialCharge: number; // 0-100
  specialBuffTimer: number; // >0 while armor/reign buff is active
  guarding: boolean;
  slip: -1 | 0 | 1 | 2; // -1 left, 0 none, 1 right, 2 duck
  knockdowns: number;
  downTimer: number; // >0 while knocked down
  stunTimer: number;
  score: number;
  landed: number;
  thrown: number;
}

export interface NetRoomSnapshot {
  code: string;
  phase: 'waiting' | 'countdown' | 'fighting' | 'round_break' | 'knockdown' | 'ended';
  round: number;
  roundTime: number;
  countdown: number;
  knockdownTargetId: string | null;
  knockdownCount: number;
  winnerId: string | null;
  method: 'KO' | 'TKO' | 'DEC' | 'FORFEIT' | null;
  fighters: [NetFighterState, NetFighterState | null];
}

export interface NetFightEvent {
  type: 'punch' | 'hit' | 'block' | 'slip' | 'counter' | 'knockdown' | 'getup' | 'bell' | 'ko' | 'special';
  attackerId?: string;
  targetId?: string;
  punch?: PunchType;
  specialName?: string;
  specialType?: FighterSpecialAbility['type'];
  damage?: number;
  isCounter?: boolean;
  round?: number;
  winnerId?: string;
  method?: 'KO' | 'TKO' | 'DEC' | 'FORFEIT';
}

export type ClientMessage =
  | { type: 'hello'; name: string; fighterId: FighterId }
  | { type: 'list_rooms' }
  | { type: 'quick_match'; name: string; fighterId: FighterId }
  | { type: 'create_room'; name: string; fighterId: FighterId }
  | { type: 'join_room'; code: string; name: string; fighterId: FighterId }
  | { type: 'leave_room' }
  | { type: 'input_move'; x: number; z: number; yaw: number; guarding: boolean; slip: -1 | 0 | 1 | 2 }
  | { type: 'input_punch'; punch: PunchType }
  | { type: 'input_special' }
  | { type: 'input_recover' };

export type ServerMessage =
  | { type: 'welcome'; playerId: string; onlineCount: number }
  | { type: 'lobby_update'; onlineCount: number; rooms: LobbyRoomSummary[] }
  | { type: 'room_joined'; code: string; slot: 0 | 1; snapshot: NetRoomSnapshot }
  | { type: 'room_state'; snapshot: NetRoomSnapshot }
  | { type: 'fight_event'; event: NetFightEvent }
  | { type: 'error'; message: string };
