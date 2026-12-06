export type GameMode = 'dummy' | 'bot';

export type ElementStanceId = 'earth' | 'water' | 'wind' | 'fire' | 'lightning';
export type ElementType = ElementStanceId | 'void';

export type SkillSlot = 'basic' | 'skill1' | 'skill2' | 'skill3';

export type StatusEffectType =
  | 'armor_break'
  | 'rooted'
  | 'stunned'
  | 'slowed'
  | 'heal_reduce'
  | 'shocked'
  | 'burning'
  | 'drowning';

export const STATUS_LABELS: Record<StatusEffectType, string> = {
  armor_break: 'เกราะแตก',
  rooted: 'ตรึง',
  stunned: 'มึนงง',
  slowed: 'ลดความเร็ว',
  heal_reduce: 'ลดฮีล',
  shocked: 'ช็อก',
  burning: 'เผาไหม้',
  drowning: 'ขาดอากาศ',
};

export interface ElementSkillDefinition {
  slot: 'skill1' | 'skill2' | 'skill3';
  hotkey: '1' | '2' | '3';
  name: string;
  thaiName: string;
  subtitle: string;
  cooldown: number;
  castDuration: number;
  impactDelay: number;
  baseDamage: number;
  damageVariance: number;
  critChance: number;
  critMultiplier: number;
  hits: number;
  multiHitInterval?: number;
  range: number;
  aoeRadius: number;
}

export interface ElementStanceConfig {
  id: ElementStanceId;
  hotkey: string;
  thaiName: string;
  thaiTitle: string;
  englishTitle: string;
  weaponName: string;
  accentHex: string;
  glowHex: string;
  hexColor: number;
  glowColor: number;
  skills: [ElementSkillDefinition, ElementSkillDefinition, ElementSkillDefinition];
}

export const BASIC_ATTACK_CONFIG = {
  slot: 'basic' as const,
  hotkey: 'Click',
  thaiName: 'โจมตีปกติ',
  cooldown: 0.38,
  castDuration: 0.44,
  impactDelay: 0.15,
  baseDamage: 165,
  damageVariance: 26,
  critChance: 0.22,
  critMultiplier: 1.75,
  range: 4.8,
  aoeRadius: 2.4,
};

export const ELEMENT_STANCES: ElementStanceConfig[] = [
  {
    id: 'earth',
    hotkey: 'Z',
    thaiName: 'ดิน',
    thaiTitle: 'ธรณีบดขยี้',
    englishTitle: 'Terra-Crusher',
    weaponName: 'ค้อนศิลาทลายภพ',
    accentHex: '#eab308',
    glowHex: '#fef08a',
    hexColor: 0xeab308,
    glowColor: 0xfef08a,
    skills: [
      {
        slot: 'skill1',
        hotkey: '1',
        name: 'Fissure Cleave',
        thaiName: 'รอยแยกธรณีถล่ม',
        subtitle: 'กระแทกค้อนฉีกแผ่นดินเป็นร่องแร่ร้อน ศัตรูร่วงลงร่องและเกราะแตก',
        cooldown: 4.5,
        castDuration: 0.92,
        impactDelay: 0.36,
        baseDamage: 560,
        damageVariance: 70,
        critChance: 0.28,
        critMultiplier: 1.9,
        hits: 2,
        multiHitInterval: 0.16,
        range: 14,
        aoeRadius: 4.2,
      },
      {
        slot: 'skill2',
        hotkey: '2',
        name: 'Monolith Crush',
        thaiName: 'กำแพงศิลาบดทับ',
        subtitle: 'ผุดแท่งหินยักษ์ล้อมรอบแล้วบีบอัด บดขยี้และตรึงศัตรูกับที่',
        cooldown: 6.0,
        castDuration: 0.95,
        impactDelay: 0.52,
        baseDamage: 740,
        damageVariance: 85,
        critChance: 0.3,
        critMultiplier: 1.95,
        hits: 1,
        range: 14,
        aoeRadius: 4.5,
      },
      {
        slot: 'skill3',
        hotkey: '3',
        name: 'Cataclysmic Fault',
        thaiName: 'เปลือกโลกถล่มทลาย',
        subtitle: 'กระโดดทุบพื้นยุบตัวเป็นหลุมยักษ์ ดูดศัตรูลงก้นหลุมและติดมึนงง',
        cooldown: 8.5,
        castDuration: 1.25,
        impactDelay: 0.56,
        baseDamage: 420,
        damageVariance: 55,
        critChance: 0.34,
        critMultiplier: 2.05,
        hits: 3,
        multiHitInterval: 0.24,
        range: 15,
        aoeRadius: 7.2,
      },
    ],
  },
  {
    id: 'water',
    hotkey: 'X',
    thaiName: 'น้ำ',
    thaiTitle: 'สมุทรกลืนวิญญาณ',
    englishTitle: 'Abyssal Maw',
    weaponName: 'หอกตรีศูลก้นสมุทร',
    accentHex: '#38bdf8',
    glowHex: '#bae6fd',
    hexColor: 0x0ea5e9,
    glowColor: 0xbae6fd,
    skills: [
      {
        slot: 'skill1',
        hotkey: '1',
        name: 'Leviathan Surge',
        thaiName: 'คมเขี้ยวคลื่นยักษ์',
        subtitle: 'ฟาดหอกปล่อยคลื่นรูปปากฉลาม กดศัตรูจมน้ำและลดความเร็วอย่างหนัก',
        cooldown: 4.5,
        castDuration: 0.85,
        impactDelay: 0.28,
        baseDamage: 320,
        damageVariance: 40,
        critChance: 0.28,
        critMultiplier: 1.85,
        hits: 2,
        multiHitInterval: 0.14,
        range: 14,
        aoeRadius: 4.4,
      },
      {
        slot: 'skill2',
        hotkey: '2',
        name: 'Abyssal Vortex',
        thaiName: 'หลุมดำแห่งท้องทะเล',
        subtitle: 'ปักหอกสร้างวังน้ำวนยักษ์ ดูดศัตรูเข้าศูนย์กลางยิ่งใกล้ยิ่งแรง',
        cooldown: 6.5,
        castDuration: 0.9,
        impactDelay: 0.32,
        baseDamage: 185,
        damageVariance: 24,
        critChance: 0.3,
        critMultiplier: 1.85,
        hits: 5,
        multiHitInterval: 0.42,
        range: 14,
        aoeRadius: 5.8,
      },
      {
        slot: 'skill3',
        hotkey: '3',
        name: 'Tidal Oblivion',
        thaiName: 'มหาสมุทรกลืนฉาก',
        subtitle: 'เรียกกำแพงน้ำดำถาโถม กลืนสนามรบเป็นก้นสมุทร ถอดบัฟและขาดอากาศ',
        cooldown: 9.0,
        castDuration: 1.15,
        impactDelay: 0.48,
        baseDamage: 260,
        damageVariance: 35,
        critChance: 0.35,
        critMultiplier: 2.0,
        hits: 5,
        multiHitInterval: 0.48,
        range: 16,
        aoeRadius: 8.5,
      },
    ],
  },
  {
    id: 'wind',
    hotkey: 'C',
    thaiName: 'ลม',
    thaiTitle: 'สุญญากาศตัดนภา',
    englishTitle: 'Heaven-Severing Gale',
    weaponName: 'ดาบวายุเฉือนมิติ',
    accentHex: '#10b981',
    glowHex: '#a7f3d0',
    hexColor: 0x10b981,
    glowColor: 0xd1fae5,
    skills: [
      {
        slot: 'skill1',
        hotkey: '1',
        name: 'Sonic Razor',
        thaiName: 'คลื่นมีดเฉือนอากาศ',
        subtitle: 'ตวัดดาบปล่อยคลื่นใบมีดลมเหนือเสียงหลายชั้น ทะลุเกราะเป็นเส้นตรง',
        cooldown: 4.0,
        castDuration: 0.72,
        impactDelay: 0.22,
        baseDamage: 215,
        damageVariance: 28,
        critChance: 0.36,
        critMultiplier: 1.95,
        hits: 4,
        multiHitInterval: 0.08,
        range: 15,
        aoeRadius: 3.8,
      },
      {
        slot: 'skill2',
        hotkey: '2',
        name: 'Tempest Maelstrom',
        thaiName: 'พายุทอร์นาโดฉีกฟ้า',
        subtitle: 'หมุนตัวสร้างพายุหมุนยักษ์ ดูดลอยกลางอากาศ กรีดเฉือนแล้วกระแทกลงพื้น',
        cooldown: 6.2,
        castDuration: 1.0,
        impactDelay: 0.3,
        baseDamage: 195,
        damageVariance: 25,
        critChance: 0.32,
        critMultiplier: 1.9,
        hits: 5,
        multiHitInterval: 0.24,
        range: 14,
        aoeRadius: 5.5,
      },
      {
        slot: 'skill3',
        hotkey: '3',
        name: 'Void Severance',
        thaiName: 'รอยแยกสุญญากาศ',
        subtitle: 'พุ่งผ่านศัตรูในพริบตาทิ้งรอยกรีดกลางอากาศ ก่อนดูดระเบิดตัดพร้อมกัน',
        cooldown: 8.5,
        castDuration: 0.95,
        impactDelay: 0.88,
        baseDamage: 245,
        damageVariance: 32,
        critChance: 0.42,
        critMultiplier: 2.15,
        hits: 6,
        multiHitInterval: 0.07,
        range: 16,
        aoeRadius: 6.8,
      },
    ],
  },
  {
    id: 'fire',
    hotkey: 'V',
    thaiName: 'ไฟ',
    thaiTitle: 'สุริยันเผาผลาญ',
    englishTitle: 'Solaris Executioner',
    weaponName: 'ดาบใหญ่เพลิงสุริยัน',
    accentHex: '#f97316',
    glowHex: '#fef08a',
    hexColor: 0xf97316,
    glowColor: 0xfef08a,
    skills: [
      {
        slot: 'skill1',
        hotkey: '1',
        name: 'Solar Crescent',
        thaiName: 'คลื่นเพลิงสุริยะ',
        subtitle: 'ฟาดดาบปล่อยคลื่นไฟพระจันทร์เสี้ยว ทิ้งโซนไฟไหม้และลดการฮีลรุนแรง',
        cooldown: 4.4,
        castDuration: 0.86,
        impactDelay: 0.32,
        baseDamage: 340,
        damageVariance: 42,
        critChance: 0.3,
        critMultiplier: 1.9,
        hits: 3,
        multiHitInterval: 0.55,
        range: 14,
        aoeRadius: 4.5,
      },
      {
        slot: 'skill2',
        hotkey: '2',
        name: 'Pyroclastic Pillar',
        thaiName: 'เสาเพลิงล้างมลทิน',
        subtitle: 'ปักดาบลงพื้น ระเบิดเสาไฟยักษ์จากใต้ดิน ละลายเกราะป้องกันเป้าหมาย',
        cooldown: 6.0,
        castDuration: 0.96,
        impactDelay: 0.4,
        baseDamage: 620,
        damageVariance: 78,
        critChance: 0.32,
        critMultiplier: 2.0,
        hits: 2,
        multiHitInterval: 0.22,
        range: 15,
        aoeRadius: 4.6,
      },
      {
        slot: 'skill3',
        hotkey: '3',
        name: 'Supernova Impact',
        thaiName: 'ดวงอาทิตย์ตกดิน',
        subtitle: 'ทะยานทิ้งลูกไฟสุริยันระเบิดเป็นทะเลเพลิงสีขาว ล้างบัฟและเผาต่อเนื่อง',
        cooldown: 9.2,
        castDuration: 1.25,
        impactDelay: 0.62,
        baseDamage: 380,
        damageVariance: 55,
        critChance: 0.36,
        critMultiplier: 2.1,
        hits: 4,
        multiHitInterval: 0.45,
        range: 16,
        aoeRadius: 8.2,
      },
    ],
  },
  {
    id: 'lightning',
    hotkey: 'B',
    thaiName: 'สายฟ้า',
    thaiTitle: 'อัสนีบาตพิพากษา',
    englishTitle: 'Judgment Tempest',
    weaponName: 'หอกอัสนีพิพากษา',
    accentHex: '#a855f7',
    glowHex: '#e9d5ff',
    hexColor: 0xa855f7,
    glowColor: 0xe9d5ff,
    skills: [
      {
        slot: 'skill1',
        hotkey: '1',
        name: 'Lightning Lance',
        thaiName: 'หอกสายฟ้าผ่าทะลุ',
        subtitle: 'พุ่งทะลุศัตรูด้วยความเร็วแสง ทิ้งรอยไหม้ไฟฟ้าที่ระเบิดซ้ำทันที',
        cooldown: 4.0,
        castDuration: 0.68,
        impactDelay: 0.16,
        baseDamage: 460,
        damageVariance: 56,
        critChance: 0.35,
        critMultiplier: 2.0,
        hits: 2,
        multiHitInterval: 0.38,
        range: 15,
        aoeRadius: 3.8,
      },
      {
        slot: 'skill2',
        hotkey: '2',
        name: 'Chain Tempest',
        thaiName: 'โซ่ฟ้าแลบพิพากษา',
        subtitle: 'ปล่อยไฟฟ้าแรงสูงชิ่งต่อเนื่องไม่จำกัด ทำให้ศัตรูติดช็อกขยับติดขัด',
        cooldown: 5.5,
        castDuration: 0.88,
        impactDelay: 0.28,
        baseDamage: 240,
        damageVariance: 32,
        critChance: 0.36,
        critMultiplier: 1.95,
        hits: 5,
        multiHitInterval: 0.14,
        range: 16,
        aoeRadius: 6.5,
      },
      {
        slot: 'skill3',
        hotkey: '3',
        name: 'Heaven-Splitting Thunder',
        thaiName: 'พายุอัสนีถล่มสวรรค์',
        subtitle: 'เรียกเมฆพายุคลุมฟ้า ผ่าสายฟ้ายักษ์ซ้ำๆ ขยายรัศมีช็อกทั่วสนามรบ',
        cooldown: 9.0,
        castDuration: 1.12,
        impactDelay: 0.4,
        baseDamage: 295,
        damageVariance: 42,
        critChance: 0.38,
        critMultiplier: 2.15,
        hits: 6,
        multiHitInterval: 0.36,
        range: 17,
        aoeRadius: 8.5,
      },
    ],
  },
];

export function getElementStance(id: ElementStanceId): ElementStanceConfig {
  return ELEMENT_STANCES.find((e) => e.id === id) || ELEMENT_STANCES[0];
}

export interface FloatingDamage {
  id: number;
  x: number;
  y: number;
  amount: number;
  isCrit: boolean;
  element: ElementType;
  isGodMode?: boolean;
  isPlayerHit?: boolean;
  label?: string;
}

export interface TargetHudStatus {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  totalDamage: number;
  dps: number;
  comboCount: number;
  lastElement: ElementType | null;
  activeStatuses: StatusEffectType[];
}

export interface HudSnapshot {
  mode: GameMode;
  modeSelected: boolean;
  activeElement: ElementStanceId;
  cooldowns: Record<SkillSlot, number>;
  activeSkill: SkillSlot | null;
  targetDummy: TargetHudStatus;
  playerHp: number;
  playerMaxHp: number;
  matchResult: 'none' | 'victory' | 'defeat';
  totalArenaDamage: number;
  dps: number;
  comboCount: number;
  highestHit: number;
  lockOn: boolean;
  godModeActive: boolean;
  godModeRemaining: number;
  godModeDuration: number;
  godModeCooldown: number;
  godModeMaxCooldown: number;
  cutsceneActive: boolean;
  cutscenePhase: 'none' | 'awakening' | 'ascension' | 'eruption';
  cutsceneProgress: number;
}
