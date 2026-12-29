import { DEFAULT_BLESSINGS } from './defaults.js';
import {
  buildConfigExportPayload,
  buildFullExportPayload,
  canStartDraw,
  commitPendingDraw,
  factoryResetState,
  parseAndValidateImportJson,
  preparePendingDraw,
  resetCurrentGame,
  savePrizes,
  saveRemainingDrawPlan,
  togglePause,
  undoLastDraw,
  updateAdminSettings,
  updatePlayersAndFirst,
} from './gameService.js';

/**
 * 协调状态持久化、转盘动画与 UI 瞬态（spinning / restoring / save-error / reveal）。
 */
export class DrawController {
  constructor(storageRepo) {
    this.storageRepo = storageRepo;
    this.wheelAdapter = null;
    this.listeners = new Set();

    const loaded = storageRepo.loadState();
    this.state = loaded.state;
    this.storageWarning = loaded.ok ? null : loaded.error;
    this.corruptedRawBackup = loaded.rawBackup;

    // 内存态（不持久化，防止异常刷新死锁）
    this.uiPhase = this.state.pendingDraw ? 'restoring' : 'idle';
    this.animationStalled = false;
    this.lastError = null;
    this.revealRecord = null;
    this.revealSavePending = false;
    this.revealBlessing = DEFAULT_BLESSINGS[0];
    this.activeDrawId = this.state.pendingDraw ? this.state.pendingDraw.drawId : null;
  }

  attachWheel(wheelAdapter) {
    this.wheelAdapter = wheelAdapter;
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit() {
    const snapshot = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snapshot));
  }

  getSnapshot() {
    return {
      state: this.state,
      uiPhase: this.uiPhase,
      animationStalled: this.animationStalled,
      storageWarning: this.storageWarning,
      corruptedRawBackup: this.corruptedRawBackup,
      lastError: this.lastError,
      revealRecord: this.revealRecord,
      revealSavePending: this.revealSavePending,
      revealBlessing: this.revealBlessing,
      canStart: canStartDraw(this.state),
      isBusy: this.uiPhase === 'spinning' || this.uiPhase === 'restoring' || this.uiPhase === 'save-error',
    };
  }

  clearError() {
    this.lastError = null;
    this.emit();
  }

  _persistAndCommit(nextState) {
    const result = this.storageRepo.saveState(nextState);
    if (!result.ok) {
      this.lastError = result.error;
      this.emit();
      return { ok: false, error: result.error };
    }
    this.state = nextState;
    this.storageWarning = null;
    this.lastError = null;
    this.emit();
    return { ok: true, state: nextState };
  }

  /**
   * 玩家点击“开始抽奖”：先落盘 pendingDraw，成功后再启动转盘。
   */
  startDraw() {
    if (this.uiPhase === 'spinning' || this.uiPhase === 'restoring' || this.uiPhase === 'save-error') {
      return { ok: false, message: '当前有抽奖正在进行中' };
    }
    if (this.uiPhase === 'reveal') {
      return { ok: false, message: '请先关闭当前中奖弹窗' };
    }
    if (!this.wheelAdapter) {
      return { ok: false, message: '转盘尚未就绪' };
    }

    const check = canStartDraw(this.state);
    if (!check.ok) {
      this.lastError = { code: check.reason, message: check.message };
      this.emit();
      return { ok: false, message: check.message };
    }

    let pendingState;
    try {
      pendingState = preparePendingDraw(this.state);
    } catch (err) {
      this.lastError = { code: err.code || 'PREPARE_FAILED', message: err.message };
      this.emit();
      return { ok: false, message: err.message };
    }

    // 关键事务：先持久化 pendingDraw，失败则绝不启动动画
    const saved = this._persistAndCommit(pendingState);
    if (!saved.ok) {
      return { ok: false, message: saved.error.message };
    }

    const pending = this.state.pendingDraw;
    this.activeDrawId = pending.drawId;
    this.animationStalled = false;
    this.uiPhase = 'spinning';
    this.emit();

    try {
      this.wheelAdapter.playAndStopAt(pending.prizeId, {
        drawId: pending.drawId,
        forceReducedMotion: !this.state.settings.effectsEnabled,
        soundEnabled: this.state.settings.soundEnabled,
      });
    } catch (err) {
      this.animationStalled = true;
      this.uiPhase = 'restoring';
      this.lastError = {
        code: 'WHEEL_START_FAILED',
        message: `转盘动画启动异常：${err.message}。已锁定本次结果，可点击“直接完成本次已锁定结果”。`,
      };
      this.emit();
      return { ok: false, message: err.message };
    }

    return { ok: true, drawId: pending.drawId };
  }

  /**
   * 刷新后若检测到 pendingDraw，可重放动画至同一锁定索引。
   */
  replayPendingAnimation() {
    const pending = this.state.pendingDraw;
    if (!pending || !this.wheelAdapter) return;

    this.activeDrawId = pending.drawId;
    this.animationStalled = false;
    this.uiPhase = 'restoring';
    this.lastError = null;
    this.emit();

    try {
      this.wheelAdapter.playAndStopAt(pending.prizeId, {
        drawId: pending.drawId,
        forceReducedMotion: !this.state.settings.effectsEnabled,
        soundEnabled: this.state.settings.soundEnabled,
      });
    } catch {
      this.animationStalled = true;
      this.lastError = {
        code: 'WHEEL_RESUME_FAILED',
        message: '未能重放动画，请点击“直接完成这次已锁定结果”保存并揭晓。',
      };
      this.emit();
    }
  }

  /**
   * 转盘 end 回调到达后调用。
   */
  handleSpinEnd({ drawId }) {
    if (!this.state.pendingDraw || this.state.pendingDraw.drawId !== drawId) {
      return; // 幂等防重复/过期回调
    }
    this._commitLockedPending(drawId);
  }

  handleSpinStall({ drawId }) {
    if (!this.state.pendingDraw || this.state.pendingDraw.drawId !== drawId) {
      return;
    }
    this.animationStalled = true;
    this.uiPhase = 'restoring';
    this.lastError = {
      code: 'ANIMATION_STALLED',
      message: '动画响应较慢（可能受低电量模式或切后台影响），结果已锁定。请点击“直接完成这次已锁定结果”。',
    };
    this.emit();
  }

  /**
   * 用户手动完成已锁定的 pendingDraw 或重试保存。
   */
  completePendingNow() {
    const pending = this.state.pendingDraw;
    if (!pending) return { ok: false };
    if (this.wheelAdapter) {
      this.wheelAdapter.markResolved(pending.drawId);
    }
    return this._commitLockedPending(pending.drawId);
  }

  _commitLockedPending(drawId) {
    let committed;
    try {
      committed = commitPendingDraw(this.state, { drawId });
    } catch (err) {
      this.uiPhase = 'save-error';
      this.lastError = { code: err.code || 'COMMIT_FAILED', message: err.message };
      this.emit();
      return { ok: false, message: err.message };
    }

    const saveResult = this.storageRepo.saveState(committed.state);
    if (!saveResult.ok) {
      // 保存失败：保持旧 state 和 pendingDraw 不变，不计次、不切换玩家！
      this.uiPhase = 'save-error';
      this.revealRecord = committed.record;
      this.revealSavePending = true;
      this.revealBlessing =
        DEFAULT_BLESSINGS[(committed.record.sequence - 1) % DEFAULT_BLESSINGS.length];
      this.lastError = saveResult.error;
      this.emit();
      return { ok: false, error: saveResult.error };
    }

    this.state = committed.state;
    this.activeDrawId = null;
    this.animationStalled = false;
    this.storageWarning = null;
    this.lastError = null;
    this.revealRecord = committed.record;
    this.revealSavePending = false;
    this.revealBlessing =
      DEFAULT_BLESSINGS[(committed.record.sequence - 1) % DEFAULT_BLESSINGS.length];
    this.uiPhase = 'reveal';
    this.emit();

    return { ok: true, record: committed.record, duplicate: committed.duplicate };
  }

  previewResultModal(record) {
    if (this.uiPhase === 'spinning' || this.uiPhase === 'restoring' || this.uiPhase === 'save-error') {
      return;
    }
    this.revealRecord = {
      drawId: `preview-${Date.now()}`,
      sequence: record.sequence || 1,
      playerName: record.playerName || '玩家B',
      prizeId: record.prizeId || 'prize-surprise',
      prizeName: record.prizeName || '惊喜奖',
      prizeColor: record.prizeColor || '#B32134',
      revealText: record.revealText || '专属惊喜 🎁（项链）',
      isPreview: true,
    };
    this.revealSavePending = false;
    this.revealBlessing =
      DEFAULT_BLESSINGS[((record.sequence || 1) - 1) % DEFAULT_BLESSINGS.length];
    this.uiPhase = 'reveal';
    this.emit();
  }

  closeRevealModal() {
    if (this.revealSavePending) {
      // 未保存成功时不允许悄悄关闭伪装完成
      return;
    }
    this.revealRecord = null;
    this.uiPhase = this.state.pendingDraw ? 'restoring' : 'idle';
    this.emit();
  }

  // ---- 管理与设置操作 ----

  setPaused(paused) {
    try {
      const next = togglePause(this.state, paused);
      return this._persistAndCommit(next);
    } catch (err) {
      return { ok: false, error: { code: err.code, message: err.message } };
    }
  }

  undoLast() {
    if (this.uiPhase === 'spinning' || this.uiPhase === 'save-error') {
      return { ok: false, error: { code: 'BUSY', message: '正在抽奖或存在未保存记录，暂不可撤销' } };
    }
    try {
      const { state: next, removed } = undoLastDraw(this.state);
      const saved = this._persistAndCommit(next);
      if (saved.ok && this.revealRecord?.drawId === removed.drawId) {
        this.revealRecord = null;
        this.uiPhase = 'idle';
        this.emit();
      }
      return saved.ok ? { ok: true, removed } : saved;
    } catch (err) {
      return { ok: false, error: { code: err.code, message: err.message } };
    }
  }

  resetGameOnly() {
    if (this.uiPhase === 'spinning') {
      return { ok: false, error: { code: 'BUSY', message: '抽奖动画进行中，请稍后再重置' } };
    }
    const next = resetCurrentGame(this.state);
    const saved = this._persistAndCommit(next);
    if (saved.ok) {
      this.revealRecord = null;
      this.revealSavePending = false;
      this.animationStalled = false;
      this.activeDrawId = null;
      this.uiPhase = 'idle';
      this.emit();
    }
    return saved;
  }

  factoryReset() {
    if (this.uiPhase === 'spinning') {
      return { ok: false, error: { code: 'BUSY', message: '抽奖动画进行中，请稍后再操作' } };
    }
    const next = factoryResetState();
    const saved = this._persistAndCommit(next);
    if (saved.ok) {
      this.corruptedRawBackup = null;
      this.revealRecord = null;
      this.revealSavePending = false;
      this.animationStalled = false;
      this.activeDrawId = null;
      this.uiPhase = 'idle';
      this.emit();
    }
    return saved;
  }

  savePlayers(payload) {
    try {
      const next = updatePlayersAndFirst(this.state, payload);
      return this._persistAndCommit(next);
    } catch (err) {
      return { ok: false, error: { code: err.code, message: err.message } };
    }
  }

  savePrizeList(prizesInput) {
    try {
      const next = savePrizes(this.state, prizesInput);
      return this._persistAndCommit(next);
    } catch (err) {
      return { ok: false, error: { code: err.code, message: err.message } };
    }
  }

  savePlan(remainingItemsInput) {
    try {
      const next = saveRemainingDrawPlan(this.state, remainingItemsInput);
      return this._persistAndCommit(next);
    } catch (err) {
      return { ok: false, error: { code: err.code, message: err.message } };
    }
  }

  saveSettings(partial) {
    try {
      const next = updateAdminSettings(this.state, partial);
      return this._persistAndCommit(next);
    } catch (err) {
      return { ok: false, error: { code: err.code, message: err.message } };
    }
  }

  exportFullJson() {
    return JSON.stringify(buildFullExportPayload(this.state), null, 2);
  }

  exportConfigJson() {
    return JSON.stringify(buildConfigExportPayload(this.state), null, 2);
  }

  importJson(jsonText) {
    let parsed;
    try {
      parsed = parseAndValidateImportJson(jsonText);
    } catch (err) {
      return {
        ok: false,
        error: { code: err.code || 'IMPORT_INVALID', message: err.message, details: err.details || [] },
      };
    }

    const replaced = this.storageRepo.replaceWithBackup(parsed.state);
    if (!replaced.ok) {
      return { ok: false, error: replaced.error };
    }

    this.state = parsed.state;
    this.corruptedRawBackup = null;
    this.storageWarning = null;
    this.lastError = null;
    this.revealRecord = null;
    this.revealSavePending = false;
    this.animationStalled = false;
    this.activeDrawId = this.state.pendingDraw ? this.state.pendingDraw.drawId : null;
    this.uiPhase = this.state.pendingDraw ? 'restoring' : 'idle';
    this.emit();

    return { ok: true, backupType: parsed.backupType, hasBackup: replaced.hasBackup };
  }

  restorePreviousBackup() {
    const raw = this.storageRepo.readBackupRaw();
    if (!raw) {
      return { ok: false, error: { code: 'NO_BACKUP', message: '未找到上一次导入前的自动备份' } };
    }
    return this.importJson(raw);
  }
}
