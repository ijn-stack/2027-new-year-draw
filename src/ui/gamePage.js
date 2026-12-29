import { getDrawsByPlayer, getNextPlanContext, getRecentCompletedDraws } from '../core/gameService.js';
import { WheelAdapter } from '../core/wheelAdapter.js';
import { escapeHtml, formatShortTime, playSoundCheck, unlockAudio } from './effects.js';
import { getLanternSvg, getSheepMascotSvg } from './icons.js';

export class GamePage {
  constructor(rootEl, controller, { onOpenAdmin }) {
    this.rootEl = rootEl;
    this.controller = controller;
    this.onOpenAdmin = onOpenAdmin;
    this.wheelMounted = false;
    this.resizeTimer = null;

    this.rootEl.innerHTML = `
      <div class="game-shell">
        <header class="hero-header">
          <div class="hero-lantern hero-lantern-left">${getLanternSvg()}</div>
          <div class="hero-lantern hero-lantern-right">${getLanternSvg()}</div>
          <h1 class="hero-title">喜迎2027羊年</h1>
          <p class="hero-subtitle">新年惊喜抽奖 · 转出好运，直接揭晓</p>
          <div class="mascot-wrap">${getSheepMascotSvg()}</div>
        </header>

        <div id="game-alerts" class="alert-stack"></div>

        <section class="turn-card" id="game-turn-card" aria-live="polite"></section>

        <section class="wheel-card">
          <div class="wheel-stage" id="wheel-stage">
            <div class="wheel-marquee" aria-hidden="true">
              ${Array.from({ length: 16 }, (_, i) => `<span class="marquee-bulb ${i % 2 === 0 ? 'is-even' : 'is-odd'}" style="--angle:${i * 22.5}deg"></span>`).join('')}
            </div>
            <div class="wheel-mount" id="wheel-mount" aria-label="新年幸运转盘"></div>
          </div>
          <button type="button" class="btn btn-primary btn-start" id="btn-start-draw">
            开始抽奖
          </button>
          <p class="wheel-hint" id="wheel-hint">点击按钮或转盘中心即可开始</p>
        </section>

        <section class="history-card">
          <div class="section-head">
            <h2 class="section-title">最近中奖记录</h2>
            <div class="player-counts" id="player-counts"></div>
          </div>
          <ul class="recent-list" id="recent-list"></ul>
        </section>

        <footer class="game-footer">
          <div class="footer-controls">
            <button type="button" class="btn-chip" id="btn-toggle-fullscreen">全屏展示</button>
            <button type="button" class="btn-chip" id="btn-toggle-sound">音效：开</button>
            <button type="button" class="btn-chip" id="btn-toggle-effects">动效：开</button>
          </div>
          <div class="footer-meta">
            <span>本地单设备保存 · 家庭新年娱乐</span>
            <button type="button" class="btn-admin-link" id="btn-open-admin">管理</button>
          </div>
          <p class="footer-toast" id="footer-toast" hidden></p>
        </footer>
      </div>
    `;

    this.alertsEl = this.rootEl.querySelector('#game-alerts');
    this.turnCardEl = this.rootEl.querySelector('#game-turn-card');
    this.wheelStageEl = this.rootEl.querySelector('#wheel-stage');
    this.wheelMountEl = this.rootEl.querySelector('#wheel-mount');
    this.startBtn = this.rootEl.querySelector('#btn-start-draw');
    this.wheelHintEl = this.rootEl.querySelector('#wheel-hint');
    this.playerCountsEl = this.rootEl.querySelector('#player-counts');
    this.recentListEl = this.rootEl.querySelector('#recent-list');
    this.fullscreenBtn = this.rootEl.querySelector('#btn-toggle-fullscreen');
    this.soundBtn = this.rootEl.querySelector('#btn-toggle-sound');
    this.effectsBtn = this.rootEl.querySelector('#btn-toggle-effects');
    this.adminBtn = this.rootEl.querySelector('#btn-open-admin');
    this.toastEl = this.rootEl.querySelector('#footer-toast');

    this.wheelAdapter = new WheelAdapter(this.wheelMountEl, {
      onCenterClick: () => this.controller.startDraw(),
      onSpinEnd: (payload) => this.controller.handleSpinEnd(payload),
      onSpinStall: (payload) => this.controller.handleSpinStall(payload),
    });
    this.controller.attachWheel(this.wheelAdapter);

    this.startBtn.addEventListener('click', () => {
      this.controller.startDraw();
    });
    this.adminBtn.addEventListener('click', () => {
      if (typeof this.onOpenAdmin === 'function') this.onOpenAdmin();
    });
    this.soundBtn.addEventListener('click', () => {
      const current = this.controller.getSnapshot().state.settings.soundEnabled;
      const enabling = !current;
      if (enabling) unlockAudio(true);
      const result = this.controller.saveSettings({ soundEnabled: enabling });
      if (enabling && result.ok) {
        const supported = playSoundCheck(true);
        this._showToast(
          supported
            ? '已播放音效测试声。若没听到，请检查手机媒体音量和静音设置。'
            : '当前浏览器无法播放网页音效，请检查 Safari 音频权限或换浏览器测试。'
        );
      }
    });
    this.effectsBtn.addEventListener('click', () => {
      const current = this.controller.getSnapshot().state.settings.effectsEnabled;
      this.controller.saveSettings({ effectsEnabled: !current });
    });
    this.fullscreenBtn.addEventListener('click', () => this._handleFullscreen());

    window.addEventListener('resize', () => {
      if (this.resizeTimer) clearTimeout(this.resizeTimer);
      this.resizeTimer = setTimeout(() => {
        if (!this.rootEl.hidden && this.controller.getSnapshot().uiPhase !== 'spinning') {
          const snap = this.controller.getSnapshot();
          this.wheelAdapter.update(snap.state.prizes, this._isWheelButtonDisabled(snap));
        }
      }, 200);
    });
  }

  _showToast(message) {
    this.toastEl.hidden = false;
    this.toastEl.textContent = message;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.toastEl.hidden = true;
    }, 3200);
  }

  async _handleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return;
      }
      const el = document.documentElement;
      if (typeof el.requestFullscreen === 'function') {
        await el.requestFullscreen();
      } else {
        this._showToast('当前浏览器不支持网页全屏，可直接下滑收起地址栏体验。');
      }
    } catch {
      this._showToast('全屏请求被浏览器限制，普通页面下可正常抽奖。');
    }
  }

  _isWheelButtonDisabled(snapshot) {
    return (
      snapshot.isBusy ||
      snapshot.uiPhase === 'reveal' ||
      !snapshot.canStart.ok
    );
  }

  render(snapshot) {
    const { state, uiPhase, animationStalled, storageWarning, lastError, canStart } = snapshot;

    // 仅在游戏页可见且未旋转时更新转盘配置，防止打断动画
    if (!this.wheelMounted) {
      this.wheelAdapter.mount(state.prizes, this._isWheelButtonDisabled(snapshot));
      this.wheelMounted = true;
    } else if (uiPhase !== 'spinning' && !this.rootEl.hidden) {
      this.wheelAdapter.update(state.prizes, this._isWheelButtonDisabled(snapshot));
    }
    this.wheelStageEl.style.setProperty('--bulb-radius', `${Math.round(this.wheelAdapter.currentSize / 2 + 8)}px`);

    // 顶部提示与恢复横幅
    const alertHtml = [];
    if (storageWarning) {
      alertHtml.push(`
        <div class="banner banner-error">
          <strong>本地存储异常：</strong>${escapeHtml(storageWarning.message)}
          <div class="banner-sub">可点击页脚“管理”导出原始数据或导入 JSON 备份恢复。</div>
        </div>
      `);
    }

    if (state.pendingDraw) {
      const p = state.pendingDraw;
      alertHtml.push(`
        <div class="banner banner-warning">
          <strong>检测到未完成的第 ${p.sequence} 轮抽奖（${escapeHtml(p.playerName)}）</strong>
          <div class="banner-sub">
            ${
              animationStalled
                ? '动画未及时完成，结果已安全锁定，不会重新抽取。'
                : '本次结果已锁定，正在等待完成。为防重复抽奖，恢复完成前无法开始下一轮。'
            }
          </div>
          <div class="banner-actions">
            <button type="button" class="btn btn-sm btn-secondary" id="btn-replay-pending">重放动画</button>
            <button type="button" class="btn btn-sm btn-primary" id="btn-complete-pending">直接完成本次结果</button>
          </div>
        </div>
      `);
    }

    if (lastError && uiPhase !== 'save-error') {
      alertHtml.push(`
        <div class="banner banner-error">
          <span>${escapeHtml(lastError.message)}</span>
          <button type="button" class="btn-inline-dismiss" id="btn-dismiss-error">知道了</button>
        </div>
      `);
    }

    this.alertsEl.innerHTML = alertHtml.join('');

    const replayBtn = this.alertsEl.querySelector('#btn-replay-pending');
    if (replayBtn) {
      replayBtn.addEventListener('click', () => this.controller.replayPendingAnimation());
    }
    const completeBtn = this.alertsEl.querySelector('#btn-complete-pending');
    if (completeBtn) {
      completeBtn.addEventListener('click', () => this.controller.completePendingNow());
    }
    const dismissBtn = this.alertsEl.querySelector('#btn-dismiss-error');
    if (dismissBtn) {
      dismissBtn.addEventListener('click', () => this.controller.clearError());
    }

    // 当前轮次与玩家卡片
    const totalCount = state.drawPlan.length;
    const completedCount = state.completedDraws.length;
    const nextCtx = getNextPlanContext(state);

    if (state.pendingDraw) {
      this.turnCardEl.innerHTML = `
        <div class="turn-progress">第 ${state.pendingDraw.sequence} / ${totalCount} 轮 · 结果已锁定</div>
        <div class="turn-player">${escapeHtml(state.pendingDraw.playerName)}</div>
        <div class="turn-status">等待保存并揭晓本轮惊喜</div>
      `;
    } else if (completedCount >= totalCount) {
      this.turnCardEl.innerHTML = `
        <div class="turn-progress">共 ${totalCount} 轮 · 已全部完成</div>
        <div class="turn-player">2027 新年惊喜圆满收官 🎉</div>
        <div class="turn-status">可在管理页查看完整记录或重置本局</div>
      `;
    } else if (state.game.status === 'paused') {
      this.turnCardEl.innerHTML = `
        <div class="turn-progress">第 ${nextCtx.sequence} / ${totalCount} 轮 · 已暂停</div>
        <div class="turn-player">下一位：${escapeHtml(nextCtx.player?.name || '未知玩家')}</div>
        <div class="turn-status">游戏已暂停，请联系管理员点击“继续”</div>
      `;
    } else {
      this.turnCardEl.innerHTML = `
        <div class="turn-progress">第 ${nextCtx.sequence} / ${totalCount} 轮 · 已完成 ${completedCount} 轮</div>
        <div class="turn-player">轮到：${escapeHtml(nextCtx.player?.name || '未知玩家')}</div>
        <div class="turn-status">祝你转出好手气，直接揭晓惊喜！</div>
      `;
    }

    // 开始按钮状态 & 跑马灯速度联动
    this.wheelStageEl.classList.toggle('is-spinning', uiPhase === 'spinning' || (uiPhase === 'restoring' && !animationStalled));
    const disabled = this._isWheelButtonDisabled(snapshot);
    this.startBtn.disabled = disabled;
    if (uiPhase === 'spinning') {
      this.startBtn.textContent = '转盘旋转中…';
      this.wheelHintEl.textContent = '正在锁定惊喜，请稍候…';
    } else if (state.pendingDraw) {
      this.startBtn.textContent = '请先完成当前恢复';
      this.wheelHintEl.textContent = '结果已锁定，请在上方横幅完成恢复';
    } else if (completedCount >= totalCount) {
      this.startBtn.textContent = '本局已全部完成';
      this.wheelHintEl.textContent = '所有预设惊喜已抽完';
    } else if (state.game.status === 'paused') {
      this.startBtn.textContent = '已暂停';
      this.wheelHintEl.textContent = '请等待管理员恢复游戏';
    } else {
      this.startBtn.textContent = '开始抽奖';
      this.wheelHintEl.textContent = '点击按钮或转盘中心即可开始';
    }

    // 玩家计数与最近中奖记录
    this.playerCountsEl.innerHTML = state.players
      .map((p) => {
        const count = getDrawsByPlayer(state, p.id).length;
        return `<span class="count-pill">${escapeHtml(p.name)} ${count}次</span>`;
      })
      .join('');

    const recent = getRecentCompletedDraws(state, 6);
    if (!recent.length) {
      this.recentListEl.innerHTML = '<li class="recent-empty">还没有抽奖记录，快开启第一轮吧！</li>';
    } else {
      this.recentListEl.innerHTML = recent
        .map(
          (r) => `
          <li class="recent-item">
            <div class="recent-top">
              <span class="recent-seq">#${r.sequence}</span>
              <strong class="recent-player">${escapeHtml(r.playerName)}</strong>
              <span class="recent-prize">
                <span class="prize-dot" style="background:${escapeHtml(r.prizeColor || '#C62828')}"></span>
                ${escapeHtml(r.prizeName)}
              </span>
              <span class="recent-time">${escapeHtml(formatShortTime(r.completedAt))}</span>
            </div>
            <div class="recent-reveal">揭晓：${escapeHtml(r.revealText)}</div>
          </li>
        `
        )
        .join('');
    }

    // 页脚按钮状态
    this.soundBtn.textContent = `音效：${state.settings.soundEnabled ? '开' : '关'}`;
    this.effectsBtn.textContent = `动效：${state.settings.effectsEnabled ? '开' : '关'}`;
    if (document.fullscreenElement) {
      this.fullscreenBtn.textContent = '退出全屏';
    } else {
      this.fullscreenBtn.textContent = '全屏展示';
    }
  }
}
