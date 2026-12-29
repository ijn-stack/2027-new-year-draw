import {
  APP_VERSION,
  DEFAULT_ADMIN_PASSCODE,
  SCHEMA_VERSION,
  VALID_ICON_IDS,
} from './defaults.js';

const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const VALID_GAME_STATUS = new Set(['ready', 'paused', 'complete']);
const MAX_PRIZES = 16;
const MAX_PLAN_ITEMS = 200;
const MAX_NAME_LENGTH = 24;
const MAX_REVEAL_LENGTH = 120;
const MAX_PASSCODE_LENGTH = 20;

export function cloneState(state) {
  if (typeof structuredClone === 'function') {
    return structuredClone(state);
  }
  return JSON.parse(JSON.stringify(state));
}

export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

export function isValidHexColor(color) {
  return typeof color === 'string' && HEX_COLOR_RE.test(color.trim());
}

export function isValidImageField(image) {
  if (image === null || image === undefined || image === '') return true;
  if (typeof image !== 'string') return false;
  return VALID_ICON_IDS.has(image);
}

export function expectedPlayerIdForSequence(players, firstPlayerId, sequence) {
  if (!Array.isArray(players) || players.length !== 2) return null;
  const firstIdx = players.findIndex((p) => p && p.id === firstPlayerId);
  if (firstIdx === -1) return null;
  const secondIdx = firstIdx === 0 ? 1 : 0;
  return sequence % 2 === 1 ? players[firstIdx].id : players[secondIdx].id;
}

export function buildPrizeIndexMap(prizes) {
  const map = new Map();
  if (!Array.isArray(prizes)) return map;
  prizes.forEach((prize, index) => {
    if (prize && typeof prize.id === 'string') {
      map.set(prize.id, index);
    }
  });
  return map;
}

export function validateState(state) {
  const errors = [];

  if (!isPlainObject(state)) {
    return { valid: false, errors: ['状态数据必须为 JSON 对象'] };
  }

  if (!Number.isInteger(state.schemaVersion) || state.schemaVersion < 1) {
    errors.push('schemaVersion 必须为正整数');
  } else if (state.schemaVersion > SCHEMA_VERSION) {
    errors.push(
      `不支持更高的存档版本 schemaVersion=${state.schemaVersion}（当前支持版本 ${SCHEMA_VERSION}）`
    );
  }

  if (typeof state.updatedAt !== 'string' || !state.updatedAt.trim()) {
    errors.push('updatedAt 必须为有效时间戳字符串');
  }

  // settings (optional for minimal v1 imports, validated if present)
  if (state.settings !== undefined) {
    if (!isPlainObject(state.settings)) {
      errors.push('settings 必须为对象');
    } else {
      const code = normalizeText(state.settings.adminPasscode);
      if (!code) {
        errors.push('管理口令不能为空');
      } else if (code.length > MAX_PASSCODE_LENGTH) {
        errors.push(`管理口令长度不能超过 ${MAX_PASSCODE_LENGTH} 个字符`);
      }
      if (
        state.settings.soundEnabled !== undefined &&
        typeof state.settings.soundEnabled !== 'boolean'
      ) {
        errors.push('settings.soundEnabled 必须为布尔值');
      }
      if (
        state.settings.effectsEnabled !== undefined &&
        typeof state.settings.effectsEnabled !== 'boolean'
      ) {
        errors.push('settings.effectsEnabled 必须为布尔值');
      }
    }
  }

  // players
  const playerIds = new Set();
  if (!Array.isArray(state.players) || state.players.length !== 2) {
    errors.push('players 必须恰好包含两名玩家');
  } else {
    state.players.forEach((player, idx) => {
      if (!isPlainObject(player)) {
        errors.push(`玩家 #${idx + 1} 格式不正确`);
        return;
      }
      const id = normalizeText(player.id);
      const name = normalizeText(player.name);
      if (!id) errors.push(`玩家 #${idx + 1} 缺少 ID`);
      if (playerIds.has(id)) errors.push(`玩家 ID 重复：${id}`);
      playerIds.add(id);
      if (!name) errors.push(`玩家 #${idx + 1} 名称不能为空`);
      if (name.length > MAX_NAME_LENGTH) {
        errors.push(`玩家名称长度不能超过 ${MAX_NAME_LENGTH} 个字符`);
      }
    });
  }

  // game
  if (!isPlainObject(state.game)) {
    errors.push('game 字段必须为对象');
  } else {
    if (!VALID_GAME_STATUS.has(state.game.status)) {
      errors.push(`game.status 无效：${String(state.game.status)}（仅允许 ready / paused / complete）`);
    }
    if (!playerIds.has(state.game.firstPlayerId)) {
      errors.push('game.firstPlayerId 必须指向现有玩家');
    }
  }

  // prizes
  const prizeMap = new Map();
  if (!Array.isArray(state.prizes) || state.prizes.length < 2) {
    errors.push('prizes 至少需要包含 2 个有效奖项');
  } else if (state.prizes.length > MAX_PRIZES) {
    errors.push(`prizes 数量不能超过 ${MAX_PRIZES}`);
  } else {
    state.prizes.forEach((prize, idx) => {
      if (!isPlainObject(prize)) {
        errors.push(`奖项 #${idx + 1} 格式不正确`);
        return;
      }
      const id = normalizeText(prize.id);
      const name = normalizeText(prize.name);
      if (!id) errors.push(`奖项 #${idx + 1} 缺少 ID`);
      if (prizeMap.has(id)) errors.push(`奖项 ID 重复：${id}`);
      prizeMap.set(id, prize);
      if (!name) errors.push(`奖项 #${idx + 1} 名称不能为空`);
      if (name.length > MAX_NAME_LENGTH) {
        errors.push(`奖项“${name}”名称长度不能超过 ${MAX_NAME_LENGTH} 个字符`);
      }
      if (!isValidHexColor(prize.color)) {
        errors.push(`奖项“${name || idx + 1}”颜色格式无效（需为 #RRGGBB 或 #RGB）`);
      }
      if (!isValidImageField(prize.image)) {
        errors.push(`奖项“${name || idx + 1}”图标配置不受支持（第一版仅允许内置图标或留空）`);
      }
    });
  }

  // drawPlan
  if (!Array.isArray(state.drawPlan)) {
    errors.push('drawPlan 必须为数组');
  } else if (state.drawPlan.length > MAX_PLAN_ITEMS) {
    errors.push(`drawPlan 最多支持 ${MAX_PLAN_ITEMS} 条计划`);
  } else {
    state.drawPlan.forEach((item, idx) => {
      if (!isPlainObject(item)) {
        errors.push(`计划项 #${idx + 1} 格式不正确`);
        return;
      }
      const expectedSeq = idx + 1;
      if (item.sequence !== expectedSeq) {
        errors.push(`计划序号必须从 1 开始连续递增（期望 ${expectedSeq}，实际 ${String(item.sequence)}）`);
      }
      if (!playerIds.has(item.playerId)) {
        errors.push(`第 ${expectedSeq} 轮引用了不存在的玩家 ID：${String(item.playerId)}`);
      } else if (state.game && playerIds.has(state.game.firstPlayerId)) {
        const expectedPlayer = expectedPlayerIdForSequence(
          state.players,
          state.game.firstPlayerId,
          expectedSeq
        );
        if (expectedPlayer && item.playerId !== expectedPlayer) {
          errors.push(`第 ${expectedSeq} 轮玩家与轮换顺序不一致`);
        }
      }
      if (!prizeMap.has(item.prizeId)) {
        errors.push(`第 ${expectedSeq} 轮引用了不存在的奖项 ID：${String(item.prizeId)}`);
      }
      const revealText = normalizeText(item.revealText);
      if (!revealText) {
        errors.push(`第 ${expectedSeq} 轮最终揭晓内容不能为空`);
      } else if (revealText.length > MAX_REVEAL_LENGTH) {
        errors.push(`第 ${expectedSeq} 轮最终揭晓内容不能超过 ${MAX_REVEAL_LENGTH} 个字符`);
      }
    });
  }

  // completedDraws
  const seenDrawIds = new Set();
  if (!Array.isArray(state.completedDraws)) {
    errors.push('completedDraws 必须为数组');
  } else if (Array.isArray(state.drawPlan) && state.completedDraws.length > state.drawPlan.length) {
    errors.push('已完成记录数不能超过抽奖计划总数');
  } else {
    state.completedDraws.forEach((record, idx) => {
      if (!isPlainObject(record)) {
        errors.push(`历史记录 #${idx + 1} 格式不正确`);
        return;
      }
      const expectedSeq = idx + 1;
      const drawId = normalizeText(record.drawId);
      if (!drawId) errors.push(`历史记录 #${expectedSeq} 缺少 drawId`);
      if (seenDrawIds.has(drawId)) errors.push(`历史记录 drawId 重复：${drawId}`);
      seenDrawIds.add(drawId);
      if (record.sequence !== expectedSeq) {
        errors.push(`历史记录序号必须是连续前缀（期望 ${expectedSeq}，实际 ${String(record.sequence)}）`);
      }
      if (!normalizeText(record.playerId) || !normalizeText(record.playerName)) {
        errors.push(`历史记录 #${expectedSeq} 缺少玩家快照`);
      }
      if (!normalizeText(record.prizeId) || !normalizeText(record.prizeName)) {
        errors.push(`历史记录 #${expectedSeq} 缺少奖项快照`);
      }
      if (!normalizeText(record.revealText)) {
        errors.push(`历史记录 #${expectedSeq} 缺少最终揭晓内容快照`);
      }
      if (typeof record.completedAt !== 'string' || !record.completedAt.trim()) {
        errors.push(`历史记录 #${expectedSeq} 缺少完成时间`);
      }
    });
  }

  // pendingDraw
  if (state.pendingDraw !== null && state.pendingDraw !== undefined) {
    const p = state.pendingDraw;
    if (!isPlainObject(p)) {
      errors.push('pendingDraw 必须为对象或 null');
    } else if (Array.isArray(state.completedDraws) && Array.isArray(state.drawPlan)) {
      const expectedSeq = state.completedDraws.length + 1;
      const planItem = state.drawPlan[state.completedDraws.length];
      if (!planItem) {
        errors.push('存在 pendingDraw 但没有对应的未完成计划项');
      } else {
        const drawId = normalizeText(p.drawId);
        if (!drawId) errors.push('pendingDraw 缺少 drawId');
        if (seenDrawIds.has(drawId)) errors.push(`pendingDraw.drawId 与已完成记录冲突：${drawId}`);
        if (p.sequence !== expectedSeq) {
          errors.push(`pendingDraw 序号必须为 ${expectedSeq}，实际为 ${String(p.sequence)}`);
        }
        if (p.playerId !== planItem.playerId) {
          errors.push('pendingDraw 玩家与当前计划项不一致');
        }
        if (p.prizeId !== planItem.prizeId) {
          errors.push('pendingDraw 奖项与当前计划项不一致');
        }
        if (!normalizeText(p.revealText)) {
          errors.push('pendingDraw 缺少最终揭晓内容');
        }
        const prizeIndexMap = buildPrizeIndexMap(state.prizes);
        if (!prizeIndexMap.has(p.prizeId)) {
          errors.push('pendingDraw 引用的奖项已不存在');
        }
      }
    }
  }

  // game.status consistency check with plan exhaustion
  if (
    isPlainObject(state.game) &&
    Array.isArray(state.drawPlan) &&
    Array.isArray(state.completedDraws)
  ) {
    const isExhausted = state.completedDraws.length >= state.drawPlan.length;
    if (isExhausted && state.game.status !== 'complete') {
      errors.push('计划已全部完成时 game.status 必须为 complete');
    }
    if (!isExhausted && state.game.status === 'complete') {
      errors.push('仍有未完成计划时 game.status 不能为 complete');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function migrateState(raw) {
  if (!isPlainObject(raw)) {
    throw new Error('存档格式无效：根对象必须是 JSON 对象');
  }
  const version = raw.schemaVersion;
  if (!Number.isInteger(version) || version < 1) {
    throw new Error('存档格式无效：缺少有效的 schemaVersion');
  }
  if (version > SCHEMA_VERSION) {
    throw new Error(
      `发现更高版本的存档（schemaVersion=${version}），当前应用仅支持 v${SCHEMA_VERSION}，请勿覆盖原数据`
    );
  }

  const migrated = cloneState(raw);
  // Normalize optional v1 defaults safely without overwriting user data
  if (!isPlainObject(migrated.settings)) {
    migrated.settings = {
      adminPasscode: DEFAULT_ADMIN_PASSCODE,
      soundEnabled: true,
      effectsEnabled: true,
    };
  } else {
    migrated.settings = {
      adminPasscode: normalizeText(migrated.settings.adminPasscode) || DEFAULT_ADMIN_PASSCODE,
      soundEnabled: migrated.settings.soundEnabled !== false,
      effectsEnabled: migrated.settings.effectsEnabled !== false,
    };
  }

  if (typeof migrated.appVersion !== 'string' || !migrated.appVersion.trim()) {
    migrated.appVersion = APP_VERSION;
  }
  if (migrated.pendingDraw === undefined) {
    migrated.pendingDraw = null;
  }

  // Normalize trimmed text fields for prizes
  if (Array.isArray(migrated.prizes)) {
    migrated.prizes = migrated.prizes.map((p) =>
      isPlainObject(p)
        ? {
            id: normalizeText(p.id),
            name: normalizeText(p.name),
            color: normalizeText(p.color),
            image: p.image === '' || p.image === undefined ? null : p.image,
          }
        : p
    );
  }

  if (Array.isArray(migrated.players)) {
    migrated.players = migrated.players.map((p) =>
      isPlainObject(p) ? { id: normalizeText(p.id), name: normalizeText(p.name) } : p
    );
  }

  if (Array.isArray(migrated.drawPlan)) {
    migrated.drawPlan = migrated.drawPlan.map((item) =>
      isPlainObject(item)
        ? {
            sequence: item.sequence,
            playerId: normalizeText(item.playerId),
            prizeId: normalizeText(item.prizeId),
            revealText: normalizeText(item.revealText),
          }
        : item
    );
  }

  return migrated;
}
