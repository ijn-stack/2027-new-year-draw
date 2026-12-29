import { BUILTIN_ICON_OPTIONS, LUCKY_REVEAL_PRESETS } from '../core/defaults.js';
import { expectedPlayerIdForSequence } from '../core/schema.js';
import { escapeHtml, formatShortTime } from './effects.js';

function downloadJsonFile(filename, content) {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export class AdminPage {
  constructor(rootEl, controller, { onBack }) {
    this.rootEl = rootEl;
    this.controller = controller;
    this.onBack = onBack;
    this.unlocked = false;
    this.historyFilter = 'all';
    this.feedback = null; // { type: 'ok' | 'err', text: string }
    this.prizeDraft = [];
    this.planDraft = [];
    this.draftSyncedAt = null;
    this.factoryConfirmStep = false;
    this.activePlanOffset = 0;
  }

  lock() {
    this.unlocked = false;
    this.factoryConfirmStep = false;
    this.feedback = null;
  }

  _syncDrafts(state, force = false) {
    if (force || this.draftSyncedAt !== state.updatedAt) {
      this.prizeDraft = state.prizes.map((p) => ({ ...p }));
      const completedCount = state.completedDraws.length;
      this.planDraft = state.drawPlan
        .slice(completedCount)
        .map((item) => ({ prizeId: item.prizeId, revealText: item.revealText }));
      this.draftSyncedAt = state.updatedAt;
    }
  }

  _setFeedback(type, text) {
    this.feedback = { type, text };
    this.render(this.controller.getSnapshot());
  }

  render(snapshot) {
    if (this.rootEl.hidden) return;
    if (!this.unlocked) {
      this._renderGate(snapshot);
      return;
    }
    this._syncDrafts(snapshot.state);
    this._renderPanel(snapshot);
  }

  _renderGate(snapshot) {
    this.rootEl.innerHTML = `
      <div class="admin-shell">
        <header class="admin-header">
          <button type="button" class="btn btn-sm btn-secondary" id="admin-back-btn">← 返回游戏</button>
          <h1>管理入口</h1>
        </header>
        <section class="admin-card gate-card">
          <h2>输入管理口令</h2>
          <p class="admin-note warning-note">
            提示：本机管理密码仅用于防止普通玩家误操作，<strong>无法保护预设顺序免受通过浏览器工具查看或修改</strong>。默认防误触口令可在解锁后修改。
          </p>
          <form id="admin-gate-form" class="gate-form">
            <label for="admin-passcode-input">管理口令</label>
            <input
              id="admin-passcode-input"
              type="password"
              inputmode="text"
              autocomplete="off"
              placeholder="请输入管理口令（默认 2027）"
              required
            />
            <button type="submit" class="btn btn-primary">进入管理页</button>
          </form>
          ${
            this.feedback
              ? `<div class="inline-feedback ${this.feedback.type === 'err' ? 'is-err' : 'is-ok'}">${escapeHtml(this.feedback.text)}</div>`
              : ''
          }
          ${
            snapshot.corruptedRawBackup
              ? `<div class="banner banner-error">检测到本地存档已损坏，解锁后可导出损坏原文或导入备份恢复。</div>`
              : ''
          }
        </section>
      </div>
    `;

    this.rootEl.querySelector('#admin-back-btn').addEventListener('click', () => {
      this.feedback = null;
      this.onBack();
    });
    this.rootEl.querySelector('#admin-gate-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = this.rootEl.querySelector('#admin-passcode-input').value.trim();
      const expected = snapshot.state.settings.adminPasscode;
      if (input === expected) {
        this.unlocked = true;
        this.feedback = null;
        this._syncDrafts(snapshot.state, true);
        this.render(this.controller.getSnapshot());
      } else {
        this._setFeedback('err', '口令不正确，请重试（首次默认口令为 2027）。');
      }
    });
  }

  _renderPanel(snapshot) {
    const { state } = snapshot;
    const completedCount = state.completedDraws.length;
    const hasPending = Boolean(state.pendingDraw);
    const hasCompleted = completedCount > 0;
    const isComplete = completedCount >= state.drawPlan.length;

    const lockedPrefix = state.drawPlan.slice(0, completedCount);
    const playerMap = new Map(state.players.map((p) => [p.id, p]));
    const prizeMap = new Map(state.prizes.map((p) => [p.id, p]));

    const filteredHistory =
      this.historyFilter === 'all'
        ? [...state.completedDraws].reverse()
        : [...state.completedDraws]
            .filter((r) => r.playerId === this.historyFilter)
            .reverse();

    this.rootEl.innerHTML = `
      <div class="admin-shell">
        <header class="admin-header">
          <button type="button" class="btn btn-sm btn-secondary" id="admin-back-btn">← 返回游戏</button>
          <h1>抽奖管理台</h1>
          <button type="button" class="btn btn-sm btn-secondary" id="admin-lock-btn">锁定退出</button>
        </header>

        <p class="admin-note warning-note">
          安全说明：本应用为单设备本地静态 H5，管理口令仅防普通误操作，预设结果与口令均保存在本机 <code>localStorage</code> 中，不具备防查看或防篡改保密性。
        </p>

        ${
          hasPending
            ? `<div class="banner banner-warning"><strong>当前存在未完成的第 ${state.pendingDraw.sequence} 轮抽奖：</strong>部分配置（首位玩家、删除引用奖项、当前锁定计划）已保护性锁定。请先返回游戏页完成恢复。</div>`
            : ''
        }

        ${
          this.feedback
            ? `<div class="inline-feedback ${this.feedback.type === 'err' ? 'is-err' : 'is-ok'}" role="status">${escapeHtml(this.feedback.text)}</div>`
            : ''
        }

        <!-- 1. 玩家与游戏控制 -->
        <section class="admin-card">
          <div class="card-head">
            <h2>1. 玩家与轮次控制</h2>
            <div class="status-badge">状态：${
              state.game.status === 'paused'
                ? '已暂停'
                : state.game.status === 'complete'
                  ? '已完成'
                  : '可抽奖'
            }</div>
          </div>
          <div class="form-grid">
            <label class="field">
              <span>玩家 1 名称</span>
              <input type="text" id="input-p1-name" maxlength="24" value="${escapeHtml(state.players[0].name)}" />
            </label>
            <label class="field">
              <span>玩家 2 名称</span>
              <input type="text" id="input-p2-name" maxlength="24" value="${escapeHtml(state.players[1].name)}" />
            </label>
            <label class="field">
              <span>谁先开始抽奖</span>
              <select id="select-first-player" ${hasCompleted || hasPending ? 'disabled' : ''}>
                <option value="${escapeHtml(state.players[0].id)}" ${
                  state.game.firstPlayerId === state.players[0].id ? 'selected' : ''
                }>${escapeHtml(state.players[0].name)} 先抽</option>
                <option value="${escapeHtml(state.players[1].id)}" ${
                  state.game.firstPlayerId === state.players[1].id ? 'selected' : ''
                }>${escapeHtml(state.players[1].name)} 先抽</option>
              </select>
              ${
                hasCompleted
                  ? '<small class="field-hint">已有完成记录时不可切换首位玩家，如需修改请先撤销全部记录或重置本局。</small>'
                  : ''
              }
            </label>
          </div>
          <div class="card-actions">
            <button type="button" class="btn btn-primary" id="btn-save-players">保存玩家设置</button>
            <button type="button" class="btn btn-secondary" id="btn-toggle-pause" ${
              hasPending || isComplete ? 'disabled' : ''
            }>${state.game.status === 'paused' ? '继续游戏' : '暂停游戏'}</button>
          </div>
        </section>

        <!-- 2. 转盘奖项编辑 -->
        <section class="admin-card">
          <div class="card-head">
            <h2>2. 转盘奖项配置（${this.prizeDraft.length} 个）</h2>
            <button type="button" class="btn btn-sm btn-secondary" id="btn-add-prize">+ 新增奖项</button>
          </div>
          <p class="field-hint">奖项名称决定转盘扇区文字；图标仅支持内置本地 SVG（防止离线失败或撑爆本地存储）。修改名称/颜色不会改写已完成历史快照。</p>
          <div class="prize-list">
            ${this.prizeDraft
              .map(
                (prize, idx) => `
              <div class="prize-row" data-prize-idx="${idx}">
                <input type="text" class="prize-name-input" data-field="name" maxlength="24" value="${escapeHtml(prize.name)}" placeholder="奖项名称" aria-label="奖项名称" />
                <input type="color" class="prize-color-input" data-field="color" value="${escapeHtml(prize.color)}" aria-label="扇区颜色" />
                <select class="prize-icon-select" data-field="image" aria-label="内置图标">
                  ${BUILTIN_ICON_OPTIONS.map(
                    (opt) =>
                      `<option value="${opt.id ?? ''}" ${
                        (prize.image || null) === opt.id ? 'selected' : ''
                      }>${escapeHtml(opt.label)}</option>`
                  ).join('')}
                </select>
                <button type="button" class="btn btn-sm btn-danger" data-action="delete-prize" data-idx="${idx}">删除</button>
              </div>
            `
              )
              .join('')}
          </div>
          <div class="card-actions">
            <button type="button" class="btn btn-primary" id="btn-save-prizes">保存奖项配置</button>
            <button type="button" class="btn btn-secondary" id="btn-reset-prize-draft">撤销未保存编辑</button>
          </div>
        </section>

        <!-- 3. 预设抽奖计划 -->
        <section class="admin-card">
          <div class="card-head">
            <h2>3. 预设抽奖计划（已完成 ${completedCount} / 共 ${lockedPrefix.length + this.planDraft.length} 轮）</h2>
            <div class="plan-head-btns">
              <button type="button" class="btn btn-sm btn-secondary" id="btn-add-plan">+ 追加一轮</button>
              <button type="button" class="btn btn-sm btn-secondary" id="btn-add-plan-5">+ 加 5 轮</button>
            </div>
          </div>
          <p class="field-hint">玩家由“谁先开始 + 轮次序号”自动按顺序轮流。<strong>“转盘奖项”</strong>与<strong>“最终揭晓内容”</strong>相互独立（相同奖项可对应不同揭晓内容）。</p>
          <div class="preset-chip-panel">
            <div class="preset-chip-title">快捷填入（先点选下面某一轮，再点词自动填入第 <strong id="active-plan-label">#${completedCount + Math.min(this.activePlanOffset, Math.max(0, this.planDraft.length - 1)) + 1}</strong> 轮）：</div>
            <div class="preset-chip-grid">
              ${LUCKY_REVEAL_PRESETS.map(
                (text) =>
                  `<button type="button" class="preset-chip-btn" data-quick-fill="${escapeHtml(text)}">${escapeHtml(text)}</button>`
              ).join('')}
            </div>
          </div>
          <div class="plan-table-wrap">
            ${
              lockedPrefix.length
                ? `<div class="plan-group-label">已完成轮次（已锁定只读）</div>` +
                  lockedPrefix
                    .map(
                      (item) => `
                <div class="plan-row is-locked">
                  <span class="plan-seq">#${item.sequence}</span>
                  <span class="plan-player">${escapeHtml(playerMap.get(item.playerId)?.name || item.playerId)}</span>
                  <span class="plan-prize-readonly">${escapeHtml(prizeMap.get(item.prizeId)?.name || item.prizeId)}</span>
                  <span class="plan-reveal-readonly">${escapeHtml(item.revealText)}</span>
                </div>
              `
                    )
                    .join('')
                : ''
            }
            <div class="plan-group-label">未完成轮次（可编辑）</div>
            ${
              this.planDraft.length === 0
                ? '<p class="recent-empty">当前没有未完成计划，点击“追加一轮”添加。</p>'
                : this.planDraft
                    .map((item, offset) => {
                      const seq = completedCount + offset + 1;
                      const expectedId = expectedPlayerIdForSequence(
                        state.players,
                        state.game.firstPlayerId,
                        seq
                      );
                      const expectedName = playerMap.get(expectedId)?.name || expectedId;
                      const isLockedPending = hasPending && offset === 0;
                      return `
                <div class="plan-row ${isLockedPending ? 'is-locked' : ''} ${
                  !isLockedPending && offset === this.activePlanOffset ? 'is-active-edit' : ''
                }" data-plan-offset="${offset}">
                  <div class="plan-row-meta">
                    <span class="plan-seq">#${seq}</span>
                    <span class="plan-player">${escapeHtml(expectedName)}</span>
                    <div class="plan-move-btns">
                      <button type="button" class="btn-mini btn-mini-preview" data-action="preview-plan" data-offset="${offset}">试看</button>
                      <button type="button" class="btn-mini" data-action="move-plan-up" data-offset="${offset}" ${
                        offset === 0 || isLockedPending || (hasPending && offset === 1) ? 'disabled' : ''
                      }>↑</button>
                      <button type="button" class="btn-mini" data-action="move-plan-down" data-offset="${offset}" ${
                        offset === this.planDraft.length - 1 || isLockedPending ? 'disabled' : ''
                      }>↓</button>
                      <button type="button" class="btn-mini btn-mini-danger" data-action="delete-plan" data-offset="${offset}" ${
                        isLockedPending ? 'disabled' : ''
                      }>删</button>
                    </div>
                  </div>
                  <div class="plan-row-fields">
                    <label>
                      <span>转盘奖项</span>
                      <select data-plan-field="prizeId" data-offset="${offset}" ${isLockedPending ? 'disabled' : ''}>
                        ${state.prizes
                          .map(
                            (p) =>
                              `<option value="${escapeHtml(p.id)}" ${
                                item.prizeId === p.id ? 'selected' : ''
                              }>${escapeHtml(p.name)}</option>`
                          )
                          .join('')}
                      </select>
                    </label>
                    <label>
                      <span>最终揭晓内容</span>
                      <input type="text" maxlength="120" list="lucky-reveal-presets" data-plan-field="revealText" data-offset="${offset}" value="${escapeHtml(
                        item.revealText
                      )}" placeholder="如：喝一口饮料 / 拍一拍 / 1元" ${isLockedPending ? 'disabled' : ''} />
                    </label>
                  </div>
                </div>
              `;
                    })
                    .join('')
            }
          </div>
          <datalist id="lucky-reveal-presets">
            ${LUCKY_REVEAL_PRESETS.map((text) => `<option value="${escapeHtml(text)}"></option>`).join('')}
          </datalist>
          <div class="card-actions">
            <button type="button" class="btn btn-primary" id="btn-save-plan">保存抽奖计划</button>
            <button type="button" class="btn btn-secondary" id="btn-reset-plan-draft">撤销未保存编辑</button>
          </div>
        </section>

        <!-- 4. 历史记录与撤销 -->
        <section class="admin-card">
          <div class="card-head">
            <h2>4. 抽奖历史与撤销</h2>
            <button type="button" class="btn btn-sm btn-danger" id="btn-undo-last" ${
              !hasCompleted || hasPending ? 'disabled' : ''
            }>撤销最近一次</button>
          </div>
          <div class="filter-row">
            <button type="button" class="btn-chip ${this.historyFilter === 'all' ? 'is-active' : ''}" data-filter="all">全部 (${
              state.completedDraws.length
            })</button>
            ${state.players
              .map((p) => {
                const cnt = state.completedDraws.filter((r) => r.playerId === p.id).length;
                return `<button type="button" class="btn-chip ${
                  this.historyFilter === p.id ? 'is-active' : ''
                }" data-filter="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${cnt})</button>`;
              })
              .join('')}
          </div>
          <ul class="admin-history-list">
            ${
              filteredHistory.length === 0
                ? '<li class="recent-empty">暂无符合条件的历史记录</li>'
                : filteredHistory
                    .map(
                      (r) => `
                <li class="recent-item">
                  <div class="recent-top">
                    <span class="recent-seq">#${r.sequence}</span>
                    <strong>${escapeHtml(r.playerName)}</strong>
                    <span class="recent-prize">${escapeHtml(r.prizeName)}</span>
                    <span class="recent-time">${escapeHtml(formatShortTime(r.completedAt))}</span>
                  </div>
                  <div class="recent-reveal">最终内容：${escapeHtml(r.revealText)}</div>
                </li>
              `
                    )
                    .join('')
            }
          </ul>
        </section>

        <!-- 5. 备份与导入导出 -->
        <section class="admin-card">
          <h2>5. 数据备份与导入导出</h2>
          <p class="field-hint">本地数据可能因浏览器清理缓存而丢失，开始前建议先导出完整 JSON 备份。导入失败时绝不破坏现有数据；导入成功前会自动保留上一份本地备份。</p>
          <div class="card-actions">
            <button type="button" class="btn btn-secondary" id="btn-export-full">导出完整备份</button>
            <button type="button" class="btn btn-secondary" id="btn-export-config">导出配置模板（不含历史）</button>
            <button type="button" class="btn btn-secondary" id="btn-restore-prev">恢复导入前自动备份</button>
            ${
              snapshot.corruptedRawBackup
                ? '<button type="button" class="btn btn-danger" id="btn-export-corrupted">导出损坏原文</button>'
                : ''
            }
          </div>
          <div class="import-box">
            <label class="field">
              <span>选择 JSON 文件导入（最大 1 MiB）</span>
              <input type="file" id="input-import-file" accept=".json,application/json" />
            </label>
            <label class="field">
              <span>或直接粘贴 JSON 内容导入</span>
              <textarea id="textarea-import-json" rows="4" placeholder="粘贴导出的 JSON 内容..."></textarea>
            </label>
            <button type="button" class="btn btn-primary" id="btn-import-paste">校验并导入粘贴内容</button>
          </div>
        </section>

        <!-- 6. 口令与重置 -->
        <section class="admin-card">
          <h2>6. 管理口令与重置</h2>
          <div class="inline-password-row">
            <input type="text" id="input-new-passcode" maxlength="20" value="${escapeHtml(state.settings.adminPasscode)}" placeholder="新口令" />
            <button type="button" class="btn btn-secondary" id="btn-save-passcode">更新本地口令</button>
          </div>
          <hr class="divider" />
          <div class="danger-zone">
            <div>
              <strong>重置本局进度（保留配置）</strong>
              <p class="field-hint">清空历史、进度、pending 和暂停状态；保留玩家、奖项与预设顺序。</p>
              <button type="button" class="btn btn-secondary" id="btn-reset-game">重置本局</button>
            </div>
            <div>
              <strong>恢复默认配置并清空记录（高风险）</strong>
              <p class="field-hint">会清空所有自定义玩家、奖项、计划与历史记录，建议先导出备份。</p>
              ${
                this.factoryConfirmStep
                  ? `<div class="confirm-pair">
                       <button type="button" class="btn btn-danger" id="btn-factory-confirm">确认全部清空并恢复默认</button>
                       <button type="button" class="btn btn-secondary" id="btn-factory-cancel">取消</button>
                     </div>`
                  : `<button type="button" class="btn btn-danger" id="btn-factory-reset">恢复默认配置并清空</button>`
              }
            </div>
          </div>
        </section>
      </div>
    `;

    this._bindPanelEvents(snapshot);
  }

  _bindPanelEvents(snapshot) {
    const { state } = snapshot;

    this.rootEl.querySelector('#admin-back-btn').addEventListener('click', () => {
      this.feedback = null;
      this.factoryConfirmStep = false;
      this.onBack();
    });
    this.rootEl.querySelector('#admin-lock-btn').addEventListener('click', () => {
      this.lock();
      this.render(this.controller.getSnapshot());
    });

    // 玩家与暂停
    this.rootEl.querySelector('#btn-save-players').addEventListener('click', () => {
      const player1Name = this.rootEl.querySelector('#input-p1-name').value;
      const player2Name = this.rootEl.querySelector('#input-p2-name').value;
      const firstSelect = this.rootEl.querySelector('#select-first-player');
      const firstPlayerId = firstSelect.value || state.game.firstPlayerId;
      const res = this.controller.savePlayers({ player1Name, player2Name, firstPlayerId });
      if (res.ok) {
        this._syncDrafts(this.controller.getSnapshot().state, true);
        this._setFeedback('ok', '玩家设置已保存。');
      } else {
        this._setFeedback('err', res.error.message);
      }
    });

    this.rootEl.querySelector('#btn-toggle-pause').addEventListener('click', () => {
      const nextPaused = state.game.status !== 'paused';
      const res = this.controller.setPaused(nextPaused);
      if (res.ok) {
        this._setFeedback('ok', nextPaused ? '游戏已暂停。' : '游戏已恢复。');
      } else {
        this._setFeedback('err', res.error.message);
      }
    });

    // 奖项草稿实时同步
    this.rootEl.querySelectorAll('.prize-row').forEach((row) => {
      const idx = Number(row.dataset.prizeIdx);
      row.querySelectorAll('[data-field]').forEach((el) => {
        el.addEventListener('input', () => {
          const field = el.dataset.field;
          this.prizeDraft[idx][field] =
            field === 'image' ? (el.value === '' ? null : el.value) : el.value;
        });
      });
    });

    this.rootEl.querySelector('#btn-add-prize').addEventListener('click', () => {
      const palette = ['#C62828', '#E9B44C', '#9E1B24', '#F3C969', '#B8333A', '#D9932B'];
      this.prizeDraft.push({
        id: `prize-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        name: `新奖项${this.prizeDraft.length + 1}`,
        color: palette[this.prizeDraft.length % palette.length],
        image: null,
      });
      this.render(this.controller.getSnapshot());
    });

    this.rootEl.querySelectorAll('[data-action="delete-prize"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.idx);
        this.prizeDraft.splice(idx, 1);
        this.render(this.controller.getSnapshot());
      });
    });

    this.rootEl.querySelector('#btn-save-prizes').addEventListener('click', () => {
      const res = this.controller.savePrizeList(this.prizeDraft);
      if (res.ok) {
        this._syncDrafts(this.controller.getSnapshot().state, true);
        this._setFeedback('ok', '转盘奖项配置已保存。');
      } else {
        this._setFeedback('err', res.error.message);
      }
    });

    this.rootEl.querySelector('#btn-reset-prize-draft').addEventListener('click', () => {
      this._syncDrafts(state, true);
      this._setFeedback('ok', '已恢复为已保存的奖项配置。');
    });

    // 计划草稿实时同步与活跃轮次跟踪
    const completedCount = state.completedDraws.length;
    const setActivePlanOffset = (offset) => {
      this.activePlanOffset = offset;
      const label = this.rootEl.querySelector('#active-plan-label');
      if (label) label.textContent = `#${completedCount + offset + 1}`;
      this.rootEl.querySelectorAll('.plan-row[data-plan-offset]').forEach((row) => {
        row.classList.toggle('is-active-edit', Number(row.dataset.planOffset) === offset);
      });
    };

    this.rootEl.querySelectorAll('.plan-row[data-plan-offset]').forEach((row) => {
      row.addEventListener('click', () => {
        if (!row.classList.contains('is-locked')) {
          setActivePlanOffset(Number(row.dataset.planOffset));
        }
      });
    });

    this.rootEl.querySelectorAll('[data-plan-field]').forEach((el) => {
      const eventName = el.tagName === 'SELECT' ? 'change' : 'input';
      el.addEventListener('focus', () => {
        setActivePlanOffset(Number(el.dataset.offset));
      });
      el.addEventListener(eventName, () => {
        const offset = Number(el.dataset.offset);
        this.planDraft[offset][el.dataset.planField] = el.value;
      });
    });

    // 快捷填入按钮
    this.rootEl.querySelectorAll('[data-quick-fill]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!this.planDraft.length) return;
        const safeOffset = Math.min(Math.max(0, this.activePlanOffset), this.planDraft.length - 1);
        const target = this.planDraft[safeOffset];
        if (!target) return;
        if (state.pendingDraw && safeOffset === 0) {
          this._setFeedback('err', '当前待恢复轮次已锁定，无法改写。');
          return;
        }
        const text = btn.dataset.quickFill;
        target.revealText = text;
        const inputEl = this.rootEl.querySelector(
          `input[data-plan-field="revealText"][data-offset="${safeOffset}"]`
        );
        if (inputEl) {
          inputEl.value = text;
          inputEl.focus();
        }
      });
    });

    // 试看弹窗效果（不消耗轮次）
    this.rootEl.querySelectorAll('[data-action="preview-plan"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const offset = Number(btn.dataset.offset);
        const item = this.planDraft[offset];
        if (!item) return;
        const seq = completedCount + offset + 1;
        const playerId = expectedPlayerIdForSequence(state.players, state.game.firstPlayerId, seq);
        const player = state.players.find((p) => p.id === playerId);
        const prize = state.prizes.find((p) => p.id === item.prizeId);
        this.controller.previewResultModal({
          sequence: seq,
          playerName: player?.name || '玩家',
          prizeId: prize?.id || item.prizeId,
          prizeName: prize?.name || '奖项',
          prizeColor: prize?.color || '#C62828',
          revealText: item.revealText || '（尚未填写揭晓文字）',
        });
      });
    });

    this.rootEl.querySelector('#btn-add-plan').addEventListener('click', () => {
      const firstPrizeId = state.prizes[0]?.id || '';
      this.planDraft.push({ prizeId: firstPrizeId, revealText: '' });
      this.activePlanOffset = this.planDraft.length - 1;
      this.render(this.controller.getSnapshot());
    });

    this.rootEl.querySelector('#btn-add-plan-5').addEventListener('click', () => {
      const luckyPrize =
        state.prizes.find((p) => p.id === 'prize-lucky' || p.name.includes('幸运')) ||
        state.prizes[0];
      const defaultId = luckyPrize?.id || '';
      for (let i = 0; i < 5; i += 1) {
        this.planDraft.push({ prizeId: defaultId, revealText: '' });
      }
      this.activePlanOffset = Math.max(0, this.planDraft.length - 5);
      this.render(this.controller.getSnapshot());
    });

    this.rootEl.querySelectorAll('[data-action="delete-plan"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const offset = Number(btn.dataset.offset);
        this.planDraft.splice(offset, 1);
        this.render(this.controller.getSnapshot());
      });
    });

    this.rootEl.querySelectorAll('[data-action="move-plan-up"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const offset = Number(btn.dataset.offset);
        if (offset <= 0) return;
        const temp = this.planDraft[offset - 1];
        this.planDraft[offset - 1] = this.planDraft[offset];
        this.planDraft[offset] = temp;
        this.render(this.controller.getSnapshot());
      });
    });

    this.rootEl.querySelectorAll('[data-action="move-plan-down"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const offset = Number(btn.dataset.offset);
        if (offset >= this.planDraft.length - 1) return;
        const temp = this.planDraft[offset + 1];
        this.planDraft[offset + 1] = this.planDraft[offset];
        this.planDraft[offset] = temp;
        this.render(this.controller.getSnapshot());
      });
    });

    this.rootEl.querySelector('#btn-save-plan').addEventListener('click', () => {
      const res = this.controller.savePlan(this.planDraft);
      if (res.ok) {
        this._syncDrafts(this.controller.getSnapshot().state, true);
        this._setFeedback('ok', '抽奖计划已保存并校验通过。');
      } else {
        this._setFeedback('err', res.error.message);
      }
    });

    this.rootEl.querySelector('#btn-reset-plan-draft').addEventListener('click', () => {
      this._syncDrafts(state, true);
      this._setFeedback('ok', '已恢复为已保存的抽奖计划。');
    });

    // 历史筛选与撤销
    this.rootEl.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.historyFilter = btn.dataset.filter;
        this.render(this.controller.getSnapshot());
      });
    });

    this.rootEl.querySelector('#btn-undo-last').addEventListener('click', () => {
      const res = this.controller.undoLast();
      if (res.ok) {
        this._syncDrafts(this.controller.getSnapshot().state, true);
        this._setFeedback(
          'ok',
          `已撤销第 ${res.removed.sequence} 轮（${res.removed.playerName} · ${res.removed.prizeName}），下一轮已回到该玩家。`
        );
      } else {
        this._setFeedback('err', res.error.message);
      }
    });

    // 导入导出
    this.rootEl.querySelector('#btn-export-full').addEventListener('click', () => {
      try {
        const json = this.controller.exportFullJson();
        downloadJsonFile(`newyear-2027-full-${Date.now()}.json`, json);
        this._setFeedback('ok', '已导出完整备份 JSON。');
      } catch (err) {
        this._setFeedback('err', err.message);
      }
    });

    this.rootEl.querySelector('#btn-export-config').addEventListener('click', () => {
      try {
        const json = this.controller.exportConfigJson();
        downloadJsonFile(`newyear-2027-config-${Date.now()}.json`, json);
        this._setFeedback('ok', '已导出配置模板 JSON（不含历史记录）。');
      } catch (err) {
        this._setFeedback('err', err.message);
      }
    });

    const corruptedBtn = this.rootEl.querySelector('#btn-export-corrupted');
    if (corruptedBtn) {
      corruptedBtn.addEventListener('click', () => {
        downloadJsonFile(
          `newyear-2027-corrupted-raw-${Date.now()}.txt`,
          snapshot.corruptedRawBackup
        );
      });
    }

    this.rootEl.querySelector('#btn-restore-prev').addEventListener('click', () => {
      const res = this.controller.restorePreviousBackup();
      if (res.ok) {
        this._syncDrafts(this.controller.getSnapshot().state, true);
        this._setFeedback('ok', '已恢复为上一次导入前的自动备份。');
      } else {
        this._setFeedback('err', res.error.message);
      }
    });

    const handleImportText = (text) => {
      const res = this.controller.importJson(text);
      if (res.ok) {
        this._syncDrafts(this.controller.getSnapshot().state, true);
        const typeLabel = res.backupType === 'config' ? '配置模板（历史已清空）' : '完整备份';
        this._setFeedback(
          'ok',
          `导入${typeLabel}成功！${res.hasBackup ? '导入前数据已自动备份，可随时回退。' : ''}`
        );
      } else {
        this._setFeedback('err', `导入失败，原数据未受影响：${res.error.message}`);
      }
    };

    this.rootEl.querySelector('#input-import-file').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.size > 1024 * 1024) {
        this._setFeedback('err', '导入文件超过 1 MiB 限制，原数据未受影响。');
        return;
      }
      try {
        const text = await file.text();
        handleImportText(text);
      } catch {
        this._setFeedback('err', '读取文件失败，请重试。');
      }
    });

    this.rootEl.querySelector('#btn-import-paste').addEventListener('click', () => {
      const text = this.rootEl.querySelector('#textarea-import-json').value;
      handleImportText(text);
    });

    // 口令与重置
    this.rootEl.querySelector('#btn-save-passcode').addEventListener('click', () => {
      const nextCode = this.rootEl.querySelector('#input-new-passcode').value;
      const res = this.controller.saveSettings({ adminPasscode: nextCode });
      if (res.ok) {
        this._setFeedback('ok', '本地管理口令已更新。');
      } else {
        this._setFeedback('err', res.error.message);
      }
    });

    this.rootEl.querySelector('#btn-reset-game').addEventListener('click', () => {
      const res = this.controller.resetGameOnly();
      if (res.ok) {
        this._syncDrafts(this.controller.getSnapshot().state, true);
        this._setFeedback('ok', '已重置本局进度，玩家、奖项和预设顺序均已保留。');
      } else {
        this._setFeedback('err', res.error.message);
      }
    });

    const factoryBtn = this.rootEl.querySelector('#btn-factory-reset');
    if (factoryBtn) {
      factoryBtn.addEventListener('click', () => {
        this.factoryConfirmStep = true;
        this.render(this.controller.getSnapshot());
      });
    }
    const cancelBtn = this.rootEl.querySelector('#btn-factory-cancel');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        this.factoryConfirmStep = false;
        this.render(this.controller.getSnapshot());
      });
    }
    const confirmBtn = this.rootEl.querySelector('#btn-factory-confirm');
    if (confirmBtn) {
      confirmBtn.addEventListener('click', () => {
        const res = this.controller.factoryReset();
        this.factoryConfirmStep = false;
        if (res.ok) {
          this._syncDrafts(this.controller.getSnapshot().state, true);
          this._setFeedback('ok', '已恢复默认配置并清空记录。');
        } else {
          this._setFeedback('err', res.error.message);
        }
      });
    }
  }
}
