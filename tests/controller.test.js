import test from 'node:test';
import assert from 'node:assert/strict';

import { DrawController } from '../src/core/drawController.js';
import { StorageRepository } from '../src/core/storageRepository.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    map,
    failSet: null,
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      if (this.failSet) throw this.failSet;
      map.set(key, String(value));
    },
  };
}

function createFakeWheel() {
  return {
    playCount: 0,
    lastCall: null,
    resolvedIds: [],
    playAndStopAt(prizeId, opts) {
      this.playCount += 1;
      this.lastCall = { prizeId, drawId: opts.drawId };
    },
    markResolved(drawId) {
      this.resolvedIds.push(drawId);
    },
  };
}

test('DrawController aborts spin if pendingDraw save fails', () => {
  const mem = createMemoryStorage();
  const repo = new StorageRepository(mem);
  const controller = new DrawController(repo);
  const wheel = createFakeWheel();
  controller.attachWheel(wheel);

  const err = new Error('quota');
  err.name = 'QuotaExceededError';
  mem.failSet = err;

  const res = controller.startDraw();
  assert.equal(res.ok, false);
  assert.equal(wheel.playCount, 0);
  assert.equal(controller.state.pendingDraw, null);
  assert.equal(controller.state.completedDraws.length, 0);
  assert.equal(controller.uiPhase, 'idle');
});

test('DrawController handles save-error after spin end and retries cleanly without double count', () => {
  const mem = createMemoryStorage();
  const repo = new StorageRepository(mem);
  const controller = new DrawController(repo);
  const wheel = createFakeWheel();
  controller.attachWheel(wheel);

  const started = controller.startDraw();
  assert.equal(started.ok, true);
  assert.equal(wheel.playCount, 1);
  assert.equal(controller.uiPhase, 'spinning');

  // 重复点击被锁定
  const doubleClick = controller.startDraw();
  assert.equal(doubleClick.ok, false);
  assert.equal(wheel.playCount, 1);

  // 模拟动画结束时第二次保存失败
  const err = new Error('disk full');
  err.name = 'QuotaExceededError';
  mem.failSet = err;
  controller.handleSpinEnd({ drawId: started.drawId });

  assert.equal(controller.uiPhase, 'save-error');
  assert.equal(controller.revealSavePending, true);
  assert.equal(controller.state.completedDraws.length, 0);
  assert.equal(controller.state.pendingDraw.drawId, started.drawId);

  // 未保存成功时不能关闭弹窗伪装完成
  controller.closeRevealModal();
  assert.equal(controller.uiPhase, 'save-error');

  // 恢复存储后重试保存
  mem.failSet = null;
  const retried = controller.completePendingNow();
  assert.equal(retried.ok, true);
  assert.equal(controller.uiPhase, 'reveal');
  assert.equal(controller.revealSavePending, false);
  assert.equal(controller.state.completedDraws.length, 1);
  assert.equal(controller.state.pendingDraw, null);

  // 再次收到过期 end 回调被幂等忽略
  controller.handleSpinEnd({ drawId: started.drawId });
  assert.equal(controller.state.completedDraws.length, 1);
});

test('DrawController restores pendingDraw after simulated page reload', () => {
  const mem = createMemoryStorage();
  const repo1 = new StorageRepository(mem);
  const c1 = new DrawController(repo1);
  const wheel1 = createFakeWheel();
  c1.attachWheel(wheel1);

  const started = c1.startDraw();
  assert.equal(started.ok, true);

  // 模拟刷新页面：重新创建 StorageRepository + DrawController
  const repo2 = new StorageRepository(mem);
  const c2 = new DrawController(repo2);
  const wheel2 = createFakeWheel();
  c2.attachWheel(wheel2);

  assert.equal(c2.uiPhase, 'restoring');
  assert.equal(c2.state.pendingDraw.drawId, started.drawId);
  assert.equal(c2.startDraw().ok, false);

  c2.replayPendingAnimation();
  assert.equal(wheel2.playCount, 1);
  assert.equal(wheel2.lastCall.drawId, started.drawId);
  assert.equal(wheel2.lastCall.prizeId, 'prize-third');

  // 动画超时卡住时允许直接完成同一个 pending
  c2.handleSpinStall({ drawId: started.drawId });
  assert.equal(c2.animationStalled, true);
  const finished = c2.completePendingNow();
  assert.equal(finished.ok, true);
  assert.equal(c2.state.completedDraws.length, 1);
  assert.equal(c2.state.completedDraws[0].revealText, '好运小红包 🧧');
  assert.equal(c2.state.pendingDraw, null);
});
