import { createDefaultState, SCHEMA_VERSION, APP_VERSION } from './defaults.js';
import {
  buildPrizeIndexMap,
  cloneState,
  expectedPlayerIdForSequence,
  isPlainObject,
  isValidHexColor,
  isValidImageField,
  migrateState,
  normalizeText,
  validateState,
} from './schema.js';

function nowIso() {
  return new Date().toISOString();
}

export function generateDrawId(sequence) {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `draw-${sequence}-${Date.now()}-${randomPart}`;
}

function makeError(code, message, details = []) {
  const err = new Error(message);
  err.code = code;
  err.details = details;
  return err;
}

function ensureValidStateOrThrow(state) {
  const check = validateState(state);
  if (!check.valid) {
    throw makeError('INVALID_STATE', check.errors.join('；'), check.errors);
  }
  return state;
}

function deriveSteadyStatus(state, preferPaused = false) {
  if (state.completedDraws.length >= state.drawPlan.length) return 'complete';
  if (preferPaused) return 'paused';
  return state.game.status === 'paused' ? 'paused' : 'ready';
}

export function getNextPlanContext(state) {
  const completedCount = state.completedDraws.length;
  const totalCount = state.drawPlan.length;
  if (completedCount >= totalCount) {
    return null;
  }
  const planItem = state.drawPlan[completedCount];
  const player = state.players.find((p) => p.id === planItem.playerId);
  const prizeIndexMap = buildPrizeIndexMap(state.prizes);
  const prizeIndex = prizeIndexMap.get(planItem.prizeId);
  const prize = prizeIndex !== undefined ? state.prizes[prizeIndex] : null;

  return {
    planItem,
    sequence: planItem.sequence,
    completedCount,
    totalCount,
    player: player || null,
    prize,
    prizeIndex: prizeIndex !== undefined ? prizeIndex : -1,
  };
}

export function getDrawsByPlayer(state, playerId) {
  return state.completedDraws.filter((record) => record.playerId === playerId);
}

export function getLastCompletedDraw(state) {
  if (!state.completedDraws.length) return null;
  return state.completedDraws[state.completedDraws.length - 1];
}

export function getRecentCompletedDraws(state, limit = 6) {
  return [...state.completedDraws].reverse().slice(0, limit);
}

export function canStartDraw(state) {
  if (state.pendingDraw) {
    return { ok: false, reason: 'PENDING_EXISTS', message: '存在未完成的抽奖，请先完成恢复。' };
  }
  if (state.completedDraws.length >= state.drawPlan.length) {
    return { ok: false, reason: 'PLAN_EXHAUSTED', message: '本局预设惊喜已全部抽完啦！' };
  }
  if (state.game.status === 'paused') {
    return { ok: false, reason: 'PAUSED', message: '当前游戏已暂停，请先点击继续。' };
  }
  const ctx = getNextPlanContext(state);
  if (!ctx || !ctx.player) {
    return { ok: false, reason: 'INVALID_PLAYER', message: '当前轮次玩家配置无效，请管理员检查。' };
  }
  if (!ctx.prize || ctx.prizeIndex < 0 || ctx.prizeIndex >= state.prizes.length) {
    return { ok: false, reason: 'INVALID_PRIZE', message: '当前轮次引用的转盘奖项不存在，请管理员修复。' };
  }
  if (!normalizeText(ctx.planItem.revealText)) {
    return { ok: false, reason: 'EMPTY_REVEAL', message: '当前轮次最终揭晓内容为空，请管理员补充。' };
  }
  return { ok: true, context: ctx };
}

/**
 * 第一阶段事务：锁定本次计划快照并写入 pendingDraw。
 * 不改变 completedDraws、不切换玩家。
 */
export function preparePendingDraw(state, options = {}) {
  const check = canStartDraw(state);
  if (!check.ok) {
    throw makeError(check.reason, check.message);
  }
  const ctx = check.context;
  const next = cloneState(state);
  const startedAt = options.now || nowIso();
  const drawId = options.drawId || generateDrawId(ctx.sequence);

  next.pendingDraw = {
    drawId,
    sequence: ctx.sequence,
    playerId: ctx.player.id,
    playerName: ctx.player.name,
    prizeId: ctx.prize.id,
    prizeName: ctx.prize.name,
    prizeColor: ctx.prize.color,
    prizeIndex: ctx.prizeIndex,
    revealText: normalizeText(ctx.planItem.revealText),
    startedAt,
  };
  next.updatedAt = startedAt;
  return ensureValidStateOrThrow(next);
}

/**
 * 第二阶段事务：将 pendingDraw 原子提交为 completedDraws 记录并清空 pendingDraw。
 * 按 drawId / sequence 幂等去重。
 */
export function commitPendingDraw(state, options = {}) {
  if (!state.pendingDraw) {
    // 幂等兜底：如果已存在该 drawId，直接返回原状态并标记 duplicate
    if (options.drawId) {
      const existing = state.completedDraws.find((r) => r.drawId === options.drawId);
      if (existing) {
        return { state: cloneState(state), record: existing, duplicate: true };
      }
    }
    throw makeError('NO_PENDING_DRAW', '没有待提交的抽奖结果');
  }

  const pending = state.pendingDraw;
  if (options.drawId && options.drawId !== pending.drawId) {
    const existing = state.completedDraws.find((r) => r.drawId === options.drawId);
    if (existing) {
      return { state: cloneState(state), record: existing, duplicate: true };
    }
    throw makeError('DRAW_ID_MISMATCH', '抽奖任务 ID 与当前待恢复记录不一致');
  }

  // 检查是否已提交（极端重入兜底）
  const already = state.completedDraws.find(
    (r) => r.drawId === pending.drawId || r.sequence === pending.sequence
  );
  if (already) {
    const cleaned = cloneState(state);
    cleaned.pendingDraw = null;
    cleaned.game.status = deriveSteadyStatus(cleaned);
    cleaned.updatedAt = options.now || nowIso();
    return { state: ensureValidStateOrThrow(cleaned), record: already, duplicate: true };
  }

  const completedAt = options.now || nowIso();
  const prizeIndexMap = buildPrizeIndexMap(state.prizes);
  const currentIndex = prizeIndexMap.get(pending.prizeId);
  const record = {
    drawId: pending.drawId,
    sequence: pending.sequence,
    playerId: pending.playerId,
    playerName: pending.playerName,
    prizeId: pending.prizeId,
    prizeName: pending.prizeName,
    prizeColor: pending.prizeColor,
    prizeIndex: currentIndex !== undefined ? currentIndex : pending.prizeIndex,
    revealText: pending.revealText,
    completedAt,
  };

  const next = cloneState(state);
  next.completedDraws.push(record);
  next.pendingDraw = null;
  next.game.status = next.completedDraws.length >= next.drawPlan.length ? 'complete' : 'ready';
  next.updatedAt = completedAt;

  return {
    state: ensureValidStateOrThrow(next),
    record,
    duplicate: false,
  };
}

export function togglePause(state, paused, now = nowIso()) {
  if (state.pendingDraw) {
    throw makeError('PENDING_LOCKED', '有正在进行或待恢复的抽奖，无法暂停/继续');
  }
  if (state.completedDraws.length >= state.drawPlan.length) {
    throw makeError('PLAN_EXHAUSTED', '本局已全部完成，无需暂停或继续');
  }
  const next = cloneState(state);
  next.game.status = paused ? 'paused' : 'ready';
  next.updatedAt = now;
  return ensureValidStateOrThrow(next);
}

export function undoLastDraw(state, now = nowIso()) {
  if (state.pendingDraw) {
    throw makeError('PENDING_LOCKED', '存在待恢复的抽奖，请先完成恢复后再撤销');
  }
  if (!state.completedDraws.length) {
    throw makeError('NOTHING_TO_UNDO', '当前没有可撤销的抽奖记录');
  }
  const next = cloneState(state);
  const removed = next.completedDraws.pop();
  next.game.status = 'ready';
  next.updatedAt = now;
  return {
    state: ensureValidStateOrThrow(next),
    removed,
  };
}

export function resetCurrentGame(state, now = nowIso()) {
  const next = cloneState(state);
  next.completedDraws = [];
  next.pendingDraw = null;
  next.game.status = next.drawPlan.length > 0 ? 'ready' : 'complete';
  next.updatedAt = now;
  return ensureValidStateOrThrow(next);
}

export function factoryResetState(now = nowIso()) {
  return createDefaultState(now);
}

export function updatePlayersAndFirst(state, { player1Name, player2Name, firstPlayerId }, now = nowIso()) {
  if (state.pendingDraw) {
    throw makeError('PENDING_LOCKED', '有正在进行或待恢复的抽奖，暂不可调整首位玩家');
  }
  const n1 = normalizeText(player1Name);
  const n2 = normalizeText(player2Name);
  if (!n1 || !n2) {
    throw makeError('INVALID_INPUT', '两名玩家名称均不能为空');
  }
  const next = cloneState(state);
  next.players[0].name = n1;
  next.players[1].name = n2;

  if (!next.players.some((p) => p.id === firstPlayerId)) {
    throw makeError('INVALID_INPUT', '首位玩家 ID 无效');
  }

  const firstChanged = next.game.firstPlayerId !== firstPlayerId;
  if (firstChanged) {
    // 已完成记录保留快照不动；若已有完成记录，仍不允许改动会破坏连续轮换约束的首位玩家
    if (next.completedDraws.length > 0) {
      throw makeError(
        'COMPLETED_LOCKED',
        '本局已产生抽奖记录，不能切换首位玩家（如需重新切换请先撤销所有记录或重置本局）'
      );
    }
    next.game.firstPlayerId = firstPlayerId;
    next.drawPlan = next.drawPlan.map((item) => ({
      ...item,
      playerId: expectedPlayerIdForSequence(next.players, firstPlayerId, item.sequence),
    }));
  }

  next.updatedAt = now;
  return ensureValidStateOrThrow(next);
}

export function updateAdminSettings(state, partialSettings, now = nowIso()) {
  const next = cloneState(state);
  if (partialSettings.adminPasscode !== undefined) {
    const code = normalizeText(partialSettings.adminPasscode);
    if (!code) throw makeError('INVALID_INPUT', '管理口令不能为空');
    next.settings.adminPasscode = code;
  }
  if (partialSettings.soundEnabled !== undefined) {
    next.settings.soundEnabled = Boolean(partialSettings.soundEnabled);
  }
  if (partialSettings.effectsEnabled !== undefined) {
    next.settings.effectsEnabled = Boolean(partialSettings.effectsEnabled);
  }
  next.updatedAt = now;
  return ensureValidStateOrThrow(next);
}

export function savePrizes(state, prizesInput, now = nowIso()) {
  if (!Array.isArray(prizesInput) || prizesInput.length < 2) {
    throw makeError('INVALID_INPUT', '转盘至少需要保留 2 个奖项');
  }

  const normalizedPrizes = prizesInput.map((item, idx) => {
    const id = normalizeText(item.id) || `prize-${Date.now()}-${idx}`;
    const name = normalizeText(item.name);
    const color = normalizeText(item.color);
    const image = item.image === '' || item.image === undefined ? null : item.image;
    if (!name) throw makeError('INVALID_INPUT', `第 ${idx + 1} 个奖项名称不能为空`);
    if (!isValidHexColor(color)) {
      throw makeError('INVALID_INPUT', `奖项“${name}”颜色格式无效，请使用 #RRGGBB`);
    }
    if (!isValidImageField(image)) {
      throw makeError('INVALID_INPUT', `奖项“${name}”图标配置不受支持`);
    }
    return { id, name, color, image };
  });

  const newPrizeIds = new Set(normalizedPrizes.map((p) => p.id));
  if (newPrizeIds.size !== normalizedPrizes.length) {
    throw makeError('INVALID_INPUT', '奖项 ID 存在重复');
  }

  // 检查 pendingDraw 是否被删除引用
  if (state.pendingDraw && !newPrizeIds.has(state.pendingDraw.prizeId)) {
    throw makeError(
      'PRIZE_IN_USE',
      `奖项“${state.pendingDraw.prizeName}”正被当前待恢复抽奖引用，无法删除`
    );
  }

  // 检查未完成计划项是否引用了被删除的奖项
  const completedCount = state.completedDraws.length;
  for (let i = completedCount; i < state.drawPlan.length; i += 1) {
    const item = state.drawPlan[i];
    if (!newPrizeIds.has(item.prizeId)) {
      const oldPrize = state.prizes.find((p) => p.id === item.prizeId);
      const label = oldPrize ? oldPrize.name : item.prizeId;
      throw makeError(
        'PRIZE_IN_USE',
        `奖项“${label}”被未完成的第 ${item.sequence} 轮计划引用，请先修改对应计划后再删除`
      );
    }
  }

  const next = cloneState(state);
  next.prizes = normalizedPrizes;
  // 同步 pendingDraw.prizeIndex（奖项内容快照不改变）
  if (next.pendingDraw) {
    const map = buildPrizeIndexMap(next.prizes);
    next.pendingDraw.prizeIndex = map.get(next.pendingDraw.prizeId);
  }
  next.updatedAt = now;
  return ensureValidStateOrThrow(next);
}

/**
 * 仅允许编辑未完成后缀，已完成项保持只读锁死。
 * 玩家 ID 根据 firstPlayerId 与序号自动联动推导。
 */
export function saveRemainingDrawPlan(state, remainingItemsInput, now = nowIso()) {
  if (!Array.isArray(remainingItemsInput)) {
    throw makeError('INVALID_INPUT', '抽奖计划必须为数组');
  }
  const completedCount = state.completedDraws.length;
  if (state.pendingDraw && remainingItemsInput.length === 0) {
    throw makeError('PENDING_LOCKED', '当前存在待恢复的抽奖，不能移除对应计划项');
  }

  const lockedPrefix = state.drawPlan.slice(0, completedCount).map((item) => ({ ...item }));
  const prizeIds = new Set(state.prizes.map((p) => p.id));

  const nextRemaining = remainingItemsInput.map((item, offset) => {
    const sequence = completedCount + offset + 1;
    const prizeId = normalizeText(item.prizeId);
    const revealText = normalizeText(item.revealText);
    if (!prizeIds.has(prizeId)) {
      throw makeError('INVALID_INPUT', `第 ${sequence} 轮选择的奖项不存在`);
    }
    if (!revealText) {
      throw makeError('INVALID_INPUT', `第 ${sequence} 轮最终揭晓内容不能为空`);
    }
    const playerId = expectedPlayerIdForSequence(state.players, state.game.firstPlayerId, sequence);
    return { sequence, playerId, prizeId, revealText };
  });

  // 如果存在 pendingDraw，不允许修改其对应那一项的 prizeId / revealText
  if (state.pendingDraw) {
    const pendingPlan = nextRemaining[0];
    if (
      !pendingPlan ||
      pendingPlan.sequence !== state.pendingDraw.sequence ||
      pendingPlan.prizeId !== state.pendingDraw.prizeId ||
      pendingPlan.playerId !== state.pendingDraw.playerId
    ) {
      throw makeError('PENDING_LOCKED', '存在待恢复的抽奖时，不能改动当前锁定轮次的奖项或玩家');
    }
  }

  const next = cloneState(state);
  next.drawPlan = [...lockedPrefix, ...nextRemaining];
  next.game.status = deriveSteadyStatus(next);
  next.updatedAt = now;
  return ensureValidStateOrThrow(next);
}

export function buildFullExportPayload(state) {
  ensureValidStateOrThrow(state);
  return {
    backupType: 'full',
    exportedAt: nowIso(),
    appVersion: APP_VERSION,
    schemaVersion: SCHEMA_VERSION,
    state: cloneState(state),
  };
}

export function buildConfigExportPayload(state) {
  ensureValidStateOrThrow(state);
  const templateState = {
    schemaVersion: SCHEMA_VERSION,
    appVersion: APP_VERSION,
    updatedAt: nowIso(),
    settings: cloneState(state.settings),
    game: {
      status: state.drawPlan.length > 0 ? 'ready' : 'complete',
      firstPlayerId: state.game.firstPlayerId,
    },
    players: cloneState(state.players),
    prizes: cloneState(state.prizes),
    drawPlan: cloneState(state.drawPlan),
    completedDraws: [],
    pendingDraw: null,
  };
  return {
    backupType: 'config',
    exportedAt: nowIso(),
    appVersion: APP_VERSION,
    schemaVersion: SCHEMA_VERSION,
    state: templateState,
  };
}

/**
 * 解析并完整校验导入 JSON（兼容带 backupType 包装或裸 state 对象）。
 */
export function parseAndValidateImportJson(jsonText) {
  if (typeof jsonText !== 'string' || !jsonText.trim()) {
    throw makeError('EMPTY_FILE', '导入内容为空');
  }
  const byteLength =
    typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(jsonText).byteLength
      : jsonText.length;
  if (byteLength > 1024 * 1024) {
    throw makeError('FILE_TOO_LARGE', '导入文件超过 1 MiB 大小限制');
  }

  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw makeError('INVALID_JSON', '文件不是合法的 JSON 格式，请检查后重试');
  }

  if (!isPlainObject(parsed)) {
    throw makeError('INVALID_FORMAT', 'JSON 根节点必须为对象');
  }

  let backupType = 'full';
  let candidate = parsed;
  if (isPlainObject(parsed.state) && (parsed.backupType === 'full' || parsed.backupType === 'config')) {
    backupType = parsed.backupType;
    candidate = parsed.state;
  }

  let migrated;
  try {
    migrated = migrateState(candidate);
  } catch (err) {
    throw makeError('MIGRATION_ERROR', err.message);
  }

  if (backupType === 'config') {
    migrated.completedDraws = [];
    migrated.pendingDraw = null;
    migrated.game = isPlainObject(migrated.game)
      ? {
          ...migrated.game,
          status: Array.isArray(migrated.drawPlan) && migrated.drawPlan.length > 0 ? 'ready' : 'complete',
        }
      : migrated.game;
  }

  const check = validateState(migrated);
  if (!check.valid) {
    throw makeError('VALIDATION_FAILED', check.errors.join('；'), check.errors);
  }

  return {
    backupType,
    state: migrated,
  };
}
