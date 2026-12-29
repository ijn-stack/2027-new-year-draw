import test from 'node:test';
import assert from 'node:assert/strict';

import { createDefaultState, SCHEMA_VERSION } from '../src/core/defaults.js';
import {
  buildPrizeIndexMap,
  expectedPlayerIdForSequence,
  validateState,
} from '../src/core/schema.js';
import {
  buildConfigExportPayload,
  buildFullExportPayload,
  canStartDraw,
  commitPendingDraw,
  factoryResetState,
  getDrawsByPlayer,
  parseAndValidateImportJson,
  preparePendingDraw,
  resetCurrentGame,
  savePrizes,
  saveRemainingDrawPlan,
  togglePause,
  undoLastDraw,
  updatePlayersAndFirst,
} from '../src/core/gameService.js';
import { StorageRepository } from '../src/core/storageRepository.js';

function createMemoryStorage(options = {}) {
  const map = new Map();
  return {
    map,
    failGet: options.failGet || null,
    failSet: options.failSet || null,
    getItem(key) {
      if (this.failGet) throw this.failGet;
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      if (this.failSet) throw this.failSet;
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
  };
}

function makeDomError(name, message) {
  const err = new Error(message);
  err.name = name;
  return err;
}

test('default state is valid and matches finalized 24-round plan', () => {
  const state = createDefaultState('2026-12-29T00:00:00.000Z');
  const check = validateState(state);
  assert.equal(check.valid, true, check.errors.join('; '));
  assert.equal(state.players.length, 2);
  assert.deepEqual(
    state.prizes.map((p) => p.name),
    ['一等奖', '二等奖', '三等奖', '四等奖', '惊喜奖', '幸运奖']
  );
  assert.equal(state.drawPlan.length, 24);
  // 第 20 轮为玩家B 惊喜奖（项链）
  assert.equal(state.drawPlan[19].sequence, 20);
  assert.equal(state.drawPlan[19].playerId, 'p2');
  assert.equal(state.drawPlan[19].prizeId, 'prize-surprise');
  assert.equal(state.drawPlan[19].revealText, '专属惊喜 🎁（项链）');
  // 全部 6 个奖项都有覆盖
  const usedPrizeIds = new Set(state.drawPlan.map((d) => d.prizeId));
  assert.equal(usedPrizeIds.size, 6);
  // 重复幸运奖对应不同内容
  assert.equal(state.drawPlan[2].prizeId, state.drawPlan[4].prizeId);
  assert.notEqual(state.drawPlan[2].revealText, state.drawPlan[4].revealText);
  // 替换后的互动词存在
  assert.equal(state.drawPlan[18].revealText, '摸摸头');
  assert.equal(state.drawPlan[20].revealText, '捏捏脸');
  assert.equal(state.game.status, 'ready');
});

test('validator rejects broken invariants', () => {
  const base = createDefaultState('2026-12-29T00:00:00.000Z');

  // 玩家少于 2 人
  const badPlayers = structuredClone(base);
  badPlayers.players.pop();
  assert.equal(validateState(badPlayers).valid, false);

  // 空名称
  const blankName = structuredClone(base);
  blankName.players[0].name = '   ';
  assert.equal(validateState(blankName).valid, false);

  // 无效颜色
  const badColor = structuredClone(base);
  badColor.prizes[0].color = 'red';
  assert.equal(validateState(badColor).valid, false);

  // 不允许的外链图片
  const badImage = structuredClone(base);
  badImage.prizes[0].image = 'https://example.com/a.png';
  assert.equal(validateState(badImage).valid, false);

  // 计划序号跳跃
  const gapSeq = structuredClone(base);
  gapSeq.drawPlan[1].sequence = 3;
  assert.equal(validateState(gapSeq).valid, false);

  // 连续同一玩家
  const samePlayer = structuredClone(base);
  samePlayer.drawPlan[1].playerId = 'p1';
  assert.equal(validateState(samePlayer).valid, false);

  // 不存在的奖项引用
  const badPrize = structuredClone(base);
  badPrize.drawPlan[0].prizeId = 'not-exists';
  assert.equal(validateState(badPrize).valid, false);

  // 空白揭晓内容
  const emptyReveal = structuredClone(base);
  emptyReveal.drawPlan[0].revealText = '   ';
  assert.equal(validateState(emptyReveal).valid, false);

  // 更高 schema 版本
  const futureVersion = structuredClone(base);
  futureVersion.schemaVersion = SCHEMA_VERSION + 1;
  assert.equal(validateState(futureVersion).valid, false);

  // 持久化 status 不能存 spinning
  const transientStatus = structuredClone(base);
  transientStatus.game.status = 'spinning';
  assert.equal(validateState(transientStatus).valid, false);
});

test('full 24-round alternating draw flow completes cleanly and supports undo', () => {
  let state = createDefaultState('2026-12-29T00:00:00.000Z');
  const prizeMap = buildPrizeIndexMap(state.prizes);
  const prizeNameById = new Map(state.prizes.map((p) => [p.id, p.name]));

  for (let i = 0; i < state.drawPlan.length; i += 1) {
    const planItem = state.drawPlan[i];
    const startCheck = canStartDraw(state);
    assert.equal(startCheck.ok, true);
    assert.equal(startCheck.context.sequence, planItem.sequence);
    assert.equal(startCheck.context.player.id, planItem.playerId);

    const pendingState = preparePendingDraw(state, { drawId: `d-${planItem.sequence}` });
    assert.equal(pendingState.completedDraws.length, i);
    assert.equal(pendingState.pendingDraw.prizeIndex, prizeMap.get(planItem.prizeId));
    assert.equal(canStartDraw(pendingState).reason, 'PENDING_EXISTS');

    const committed = commitPendingDraw(pendingState, { drawId: `d-${planItem.sequence}` });
    assert.equal(committed.duplicate, false);
    assert.equal(committed.record.prizeName, prizeNameById.get(planItem.prizeId));
    assert.equal(committed.record.revealText, planItem.revealText);
    assert.equal(committed.state.pendingDraw, null);

    // 重复回调去重（幂等）
    const duplicate = commitPendingDraw(committed.state, { drawId: `d-${planItem.sequence}` });
    assert.equal(duplicate.duplicate, true);
    assert.equal(duplicate.state.completedDraws.length, i + 1);

    state = committed.state;
  }

  assert.equal(state.game.status, 'complete');
  assert.equal(canStartDraw(state).reason, 'PLAN_EXHAUSTED');
  assert.equal(getDrawsByPlayer(state, 'p1').length, 12);
  assert.equal(getDrawsByPlayer(state, 'p2').length, 12);

  // complete 状态下允许撤销最后一轮回到 ready
  const undone = undoLastDraw(state);
  assert.equal(undone.removed.sequence, 24);
  assert.equal(undone.state.game.status, 'ready');
  assert.equal(undone.state.completedDraws.length, 23);
  assert.equal(canStartDraw(undone.state).context.player.id, 'p2');
});

test('pause/resume blocks start and locks pending/complete', () => {
  let state = createDefaultState();
  state = togglePause(state, true);
  assert.equal(state.game.status, 'paused');
  assert.equal(canStartDraw(state).reason, 'PAUSED');

  state = togglePause(state, false);
  assert.equal(state.game.status, 'ready');
  assert.equal(canStartDraw(state).ok, true);

  const pending = preparePendingDraw(state, { drawId: 'lock-1' });
  assert.throws(() => togglePause(pending, true));
  assert.throws(() => undoLastDraw(pending));
});

test('config editing protects completed snapshots and referenced prizes', () => {
  let state = createDefaultState();
  const p = preparePendingDraw(state, { drawId: 'snap-1' });
  state = commitPendingDraw(p, { drawId: 'snap-1' }).state;

  // 改名不改写已完成历史快照；已开局时不允许切换首位玩家
  assert.throws(() =>
    updatePlayersAndFirst(state, { player1Name: '小明', player2Name: '小红', firstPlayerId: 'p2' })
  );
  state = updatePlayersAndFirst(state, {
    player1Name: '小明',
    player2Name: '小红',
    firstPlayerId: 'p1',
  });
  assert.equal(state.completedDraws[0].playerName, '玩家A');
  assert.equal(state.players[0].name, '小明');

  // 删除未被引用的奖项（先改计划移除其引用，或直接检查被引用奖项阻止删除）
  const withoutLucky = state.prizes.filter((item) => item.id !== 'prize-lucky');
  assert.throws(() => savePrizes(state, withoutLucky));

  // 在未完成计划里不再引用 prize-fourth 后可以安全删除（当前 #2 和 #15 仍引用它）
  assert.throws(() => savePrizes(state, state.prizes.filter((item) => item.id !== 'prize-fourth')));

  // 编辑未完成计划不会改动已完成前缀，且自动联动玩家
  const edited = saveRemainingDrawPlan(state, [
    { prizeId: 'prize-first', revealText: '亲一下' },
    { prizeId: 'prize-third', revealText: '讲笑话' },
  ]);
  assert.equal(edited.drawPlan.length, 3);
  assert.equal(edited.drawPlan[0].revealText, '好运小红包 🧧');
  assert.equal(
    edited.drawPlan[1].playerId,
    expectedPlayerIdForSequence(edited.players, edited.game.firstPlayerId, 2)
  );
  assert.equal(
    edited.drawPlan[2].playerId,
    expectedPlayerIdForSequence(edited.players, edited.game.firstPlayerId, 3)
  );

  // 此时 prize-second / prize-fourth 已不再被未完成计划引用，可删除
  const pruned = savePrizes(
    edited,
    edited.prizes.filter((item) => item.id !== 'prize-second')
  );
  assert.equal(pruned.prizes.length, 5);
});

test('first player switch before game starts re-links drawPlan players', () => {
  const state = createDefaultState();
  const switched = updatePlayersAndFirst(state, {
    player1Name: '甲',
    player2Name: '乙',
    firstPlayerId: 'p2',
  });
  assert.equal(switched.drawPlan[0].playerId, 'p2');
  assert.equal(switched.drawPlan[1].playerId, 'p1');
  assert.equal(switched.drawPlan[2].playerId, 'p2');
  assert.equal(switched.drawPlan[3].playerId, 'p1');
  assert.equal(switched.drawPlan[4].playerId, 'p2');
  assert.equal(switched.drawPlan[5].playerId, 'p1');
});

test('reset current game preserves config; factory reset restores defaults', () => {
  let state = createDefaultState();
  state = updatePlayersAndFirst(state, {
    player1Name: '自定义A',
    player2Name: '自定义B',
    firstPlayerId: 'p1',
  });
  state = commitPendingDraw(preparePendingDraw(state)).state;
  const reset = resetCurrentGame(state);
  assert.equal(reset.completedDraws.length, 0);
  assert.equal(reset.pendingDraw, null);
  assert.equal(reset.players[0].name, '自定义A');
  assert.equal(reset.drawPlan.length, 24);

  const factory = factoryResetState();
  assert.equal(factory.players[0].name, '玩家A');
});

test('export and import full backup and config template with strict validation', () => {
  let state = createDefaultState();
  state = commitPendingDraw(preparePendingDraw(state, { drawId: 'exp-1' })).state;

  const fullJson = JSON.stringify(buildFullExportPayload(state));
  const fullImported = parseAndValidateImportJson(fullJson);
  assert.equal(fullImported.backupType, 'full');
  assert.equal(fullImported.state.completedDraws.length, 1);

  const configJson = JSON.stringify(buildConfigExportPayload(state));
  const configImported = parseAndValidateImportJson(configJson);
  assert.equal(configImported.backupType, 'config');
  assert.equal(configImported.state.completedDraws.length, 0);
  assert.equal(configImported.state.drawPlan.length, 24);

  // 非法导入全部拒绝
  assert.throws(() => parseAndValidateImportJson(''));
  assert.throws(() => parseAndValidateImportJson('{not json'));
  assert.throws(() => parseAndValidateImportJson('[]'));
  assert.throws(() => parseAndValidateImportJson('x'.repeat(1024 * 1024 + 10)));
  const higher = buildFullExportPayload(state);
  higher.state.schemaVersion = 99;
  assert.throws(() => parseAndValidateImportJson(JSON.stringify(higher)));
});

test('storage repository handles quota errors, denied storage, corrupt json, and backup replace', () => {
  // 正常读写与替换前备份
  const mem = createMemoryStorage();
  const repo = new StorageRepository(mem);
  const first = repo.loadState();
  assert.equal(first.ok, true);
  assert.equal(first.isNew, true);

  const updated = commitPendingDraw(preparePendingDraw(first.state, { drawId: 'st-1' })).state;
  const replaced = repo.replaceWithBackup(updated);
  assert.equal(replaced.ok, true);
  assert.equal(replaced.hasBackup, true);
  assert.ok(repo.readBackupRaw());
  assert.equal(repo.loadState().state.completedDraws.length, 1);

  // 配额超限：失败但不破坏旧数据
  mem.failSet = makeDomError('QuotaExceededError', 'quota full');
  const quotaResult = repo.saveState(updated);
  assert.equal(quotaResult.ok, false);
  assert.equal(quotaResult.error.code, 'QUOTA_EXCEEDED');
  mem.failSet = null;
  assert.equal(repo.loadState().state.completedDraws.length, 1);

  // 禁止访问存储
  const deniedMem = createMemoryStorage({
    failGet: makeDomError('SecurityError', 'denied'),
  });
  const deniedRepo = new StorageRepository(deniedMem);
  const deniedLoad = deniedRepo.loadState();
  assert.equal(deniedLoad.ok, false);
  assert.equal(deniedLoad.error.code, 'STORAGE_DENIED');

  // 损坏 JSON：不静默覆盖，保留 rawBackup
  const corruptMem = createMemoryStorage();
  corruptMem.setItem('newyear-draw:state', '{broken');
  const corruptRepo = new StorageRepository(corruptMem);
  const corruptLoad = corruptRepo.loadState();
  assert.equal(corruptLoad.ok, false);
  assert.equal(corruptLoad.error.code, 'CORRUPTED_JSON');
  assert.equal(corruptLoad.rawBackup, '{broken');
  assert.equal(corruptMem.getItem('newyear-draw:state'), '{broken');
});
