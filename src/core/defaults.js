export const SCHEMA_VERSION = 1;
export const APP_VERSION = '0.1.0';
export const STORAGE_KEY = 'newyear-draw:state';
export const BACKUP_STORAGE_KEY = 'newyear-draw:backup';
export const MAX_IMPORT_BYTES = 1024 * 1024; // 1 MiB
export const DEFAULT_ADMIN_PASSCODE = '2027';

export const BUILTIN_ICON_OPTIONS = Object.freeze([
  { id: null, label: '无图标（仅文字）' },
  { id: 'goat', label: '小羊' },
  { id: 'lantern', label: '灯笼' },
  { id: 'ingot', label: '元宝' },
  { id: 'cloud', label: '祥云' },
  { id: 'firework', label: '烟花' },
  { id: 'star', label: '福星' },
]);

export const VALID_ICON_IDS = new Set(
  BUILTIN_ICON_OPTIONS.map((item) => item.id).filter((id) => id !== null)
);

export const DEFAULT_BLESSINGS = Object.freeze([
  '喜迎2027羊年，岁岁平安，好运连连！',
  '新年新气象，羊年大吉，笑口常开！',
  '阖家欢聚，惊喜加倍，2027顺遂安康！',
  '愿2027每一天都温暖明亮，喜气洋洋！',
]);

export const LUCKY_REVEAL_PRESETS = Object.freeze([
  '喝一口饮料',
  '拍一拍',
  '摸摸头',
  '捏捏脸',
  '扭一扭',
  '贴一贴',
  '来一发',
  '跳舞',
  '1元',
  '5元',
  '谢谢参与',
  '现金大奖一份 🧧',
  '新年大红包 🧧',
  '好运小红包 🧧',
  '暖心小红包 🧧',
  '专属惊喜 🎁（项链）',
]);

export function createDefaultState(now = new Date().toISOString()) {
  return {
    schemaVersion: SCHEMA_VERSION,
    appVersion: APP_VERSION,
    updatedAt: now,
    settings: {
      adminPasscode: DEFAULT_ADMIN_PASSCODE,
      soundEnabled: true,
      effectsEnabled: true,
    },
    game: {
      status: 'ready',
      firstPlayerId: 'p1',
    },
    players: [
      { id: 'p1', name: '玩家A' },
      { id: 'p2', name: '玩家B' },
    ],
    prizes: [
      { id: 'prize-first', name: '一等奖', color: '#C62828', image: null },
      { id: 'prize-second', name: '二等奖', color: '#F0BC4E', image: null },
      { id: 'prize-third', name: '三等奖', color: '#9E1B24', image: null },
      { id: 'prize-fourth', name: '四等奖', color: '#F7D275', image: null },
      { id: 'prize-surprise', name: '惊喜奖', color: '#B32134', image: null },
      { id: 'prize-lucky', name: '幸运奖', color: '#E09A2B', image: null },
    ],
    drawPlan: [
      { sequence: 1, playerId: 'p1', prizeId: 'prize-third', revealText: '好运小红包 🧧' },
      { sequence: 2, playerId: 'p2', prizeId: 'prize-fourth', revealText: '暖心小红包 🧧' },
      { sequence: 3, playerId: 'p1', prizeId: 'prize-lucky', revealText: '1元' },
      { sequence: 4, playerId: 'p2', prizeId: 'prize-lucky', revealText: '喝一口饮料' },
      { sequence: 5, playerId: 'p1', prizeId: 'prize-lucky', revealText: '拍一拍' },
      { sequence: 6, playerId: 'p2', prizeId: 'prize-lucky', revealText: '喝一口饮料' },
      { sequence: 7, playerId: 'p1', prizeId: 'prize-lucky', revealText: '扭一扭' },
      { sequence: 8, playerId: 'p2', prizeId: 'prize-second', revealText: '新年大红包 🧧' },
      { sequence: 9, playerId: 'p1', prizeId: 'prize-lucky', revealText: '贴一贴' },
      { sequence: 10, playerId: 'p2', prizeId: 'prize-lucky', revealText: '喝一口饮料' },
      { sequence: 11, playerId: 'p1', prizeId: 'prize-lucky', revealText: '5元' },
      { sequence: 12, playerId: 'p2', prizeId: 'prize-lucky', revealText: '来一发' },
      { sequence: 13, playerId: 'p1', prizeId: 'prize-lucky', revealText: '喝一口饮料' },
      { sequence: 14, playerId: 'p2', prizeId: 'prize-first', revealText: '现金大奖一份 🧧' },
      { sequence: 15, playerId: 'p1', prizeId: 'prize-fourth', revealText: '暖心小红包 🧧' },
      { sequence: 16, playerId: 'p2', prizeId: 'prize-lucky', revealText: '喝一口饮料' },
      { sequence: 17, playerId: 'p1', prizeId: 'prize-first', revealText: '现金大奖一份 🧧' },
      { sequence: 18, playerId: 'p2', prizeId: 'prize-first', revealText: '现金大奖一份 🧧' },
      { sequence: 19, playerId: 'p1', prizeId: 'prize-lucky', revealText: '摸摸头' },
      { sequence: 20, playerId: 'p2', prizeId: 'prize-surprise', revealText: '专属惊喜 🎁（项链）' },
      { sequence: 21, playerId: 'p1', prizeId: 'prize-lucky', revealText: '捏捏脸' },
      { sequence: 22, playerId: 'p2', prizeId: 'prize-lucky', revealText: '跳舞' },
      { sequence: 23, playerId: 'p1', prizeId: 'prize-lucky', revealText: '谢谢参与' },
      { sequence: 24, playerId: 'p2', prizeId: 'prize-third', revealText: '好运小红包 🧧' },
    ],
    completedDraws: [],
    pendingDraw: null,
  };
}
