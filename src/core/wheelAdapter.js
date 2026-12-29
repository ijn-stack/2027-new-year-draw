import { LuckyWheel } from 'lucky-canvas';
import { getPrizeIconDataUri } from '../ui/icons.js';
import { playTickSound, unlockAudio } from '../ui/effects.js';

function pickContrastTextColor(hex) {
  const clean = String(hex || '').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean;
  if (full.length !== 6) return '#FFF9ED';
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#6E1418' : '#FFF8E8';
}

function buildWheelPrizes(prizes) {
  return prizes.map((prize) => {
    const textColor = pickContrastTextColor(prize.color);
    const iconUri = getPrizeIconDataUri(prize.image);
    const fonts = [
      {
        text: prize.name,
        top: iconUri ? '14%' : '21%',
        fontColor: textColor,
        fontSize: prizes.length > 8 ? '13px' : '17px',
        fontWeight: '800',
        wordWrap: true,
        lengthLimit: '86%',
        lineClamp: 2,
      },
    ];
    // 绝不设置 range 概率字段：所有停止结果完全由 stop(index) 驱动
    const config = {
      background: prize.color,
      fonts,
    };
    if (iconUri) {
      config.imgs = [
        {
          src: iconUri,
          width: '28px',
          height: '28px',
          top: '48%',
        },
      ];
    }
    return config;
  });
}

function buildWheelButtons(disabled = false) {
  return [
    { radius: '40%', background: '#7B1117' },
    { radius: '35%', background: '#F7D275' },
    { radius: '31%', background: '#C62828', pointer: true },
    {
      radius: '28%',
      background: disabled ? '#9E7E5B' : '#D4302A',
      fonts: [
        {
          text: disabled ? '抽奖中' : '开始',
          top: '-10px',
          fontColor: '#FFF9EB',
          fontSize: '16px',
          fontWeight: '800',
        },
      ],
    },
  ];
}

function detectReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * 封装单个可复用的 LuckyWheel 实例。
 * 注意：lucky-canvas@1.7.27 无 destroy() 方法，构造时会注册 window resize / MutationObserver，
 * 因此页面内仅创建一次实例并复用更新配置。
 */
export class WheelAdapter {
  constructor(containerEl, { onCenterClick, onSpinEnd, onSpinStall }) {
    this.containerEl = containerEl;
    this.onCenterClick = onCenterClick;
    this.onSpinEnd = onSpinEnd;
    this.onSpinStall = onSpinStall;
    this.wheel = null;
    this.currentSize = 304;
    this.prizes = [];
    this.activeSpin = null; // { drawId, targetIndex, targetPrizeId, resolved, soundEnabled }
    this.lastSectorStep = -1;
    this.stopTimer = null;
    this.watchdogTimer = null;
  }

  computeSize() {
    const cardWidth =
      this.containerEl?.closest('.wheel-card')?.clientWidth ||
      window.innerWidth ||
      360;
    // 扣除卡片左右内边距 (28px) 与跑马灯外框 (32px) 及一点留白
    const clamped = Math.max(248, Math.min(312, Math.floor(cardWidth - 68)));
    return clamped;
  }

  mount(prizes, disabled = false) {
    this.prizes = [...prizes];
    this.currentSize = this.computeSize();

    if (this.wheel) {
      this.update(prizes, disabled);
      return;
    }

    const sizePx = `${this.currentSize}px`;
    this.containerEl.innerHTML = '';

    const adapter = this;
    this.wheel = new LuckyWheel(
      {
        el: '',
        divElement: this.containerEl,
        flag: 'WEB',
        afterDraw() {
          // 旋转时每经过一个扇区发出清脆“哒”声，减速时自然变慢
          if (!adapter.activeSpin || adapter.activeSpin.resolved) return;
          const deg = Number(this.rotateDeg || 0);
          const sectorDeg = Number(this.prizeDeg || 60);
          if (sectorDeg <= 0) return;
          const step = Math.floor(deg / sectorDeg);
          if (step !== adapter.lastSectorStep) {
            adapter.lastSectorStep = step;
            playTickSound(adapter.activeSpin.soundEnabled);
          }
        },
      },
      {
        width: sizePx,
        height: sizePx,
        blocks: [
          { padding: '8px', background: '#7F1419' },
          { padding: '4px', background: '#F3C969' },
        ],
        prizes: buildWheelPrizes(this.prizes),
        buttons: buildWheelButtons(disabled),
        defaultConfig: {
          gutter: '2px',
          offsetDegree: 0,
          stopRange: 0, // 严格停在扇区正中，避免压线争议
          speed: 19,
          accelerationTime: 1600,
          decelerationTime: 2400,
        },
        defaultStyle: {
          fontStyle: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", sans-serif',
          fontWeight: '800',
        },
        start: () => {
          if (typeof this.onCenterClick === 'function') {
            this.onCenterClick();
          }
        },
        end: (returnedPrize) => {
          this._handleEnd(returnedPrize);
        },
      }
    );
  }

  update(prizes, disabled = false) {
    this.prizes = [...prizes];
    if (!this.wheel) {
      this.mount(prizes, disabled);
      return;
    }
    const nextSize = this.computeSize();
    if (Math.abs(nextSize - this.currentSize) >= 4) {
      this.currentSize = nextSize;
      this.wheel.width = `${nextSize}px`;
      this.wheel.height = `${nextSize}px`;
    }
    this.wheel.prizes = buildWheelPrizes(this.prizes);
    this.wheel.buttons = buildWheelButtons(disabled);
    if (typeof this.wheel.draw === 'function') {
      this.wheel.draw();
    }
  }

  setCenterDisabled(disabled) {
    if (!this.wheel) return;
    this.wheel.buttons = buildWheelButtons(disabled);
    if (typeof this.wheel.draw === 'function') {
      this.wheel.draw();
    }
  }

  _clearTimers() {
    if (this.stopTimer) {
      clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    if (this.watchdogTimer) {
      clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  playAndStopAt(prizeId, { drawId, forceReducedMotion = false, soundEnabled = true }) {
    if (!this.wheel) {
      throw new Error('转盘尚未初始化');
    }
    const targetIndex = this.prizes.findIndex((p) => p.id === prizeId);
    if (!Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex >= this.prizes.length) {
      throw new Error(`找不到有效的奖项索引：${prizeId}`);
    }

    this._clearTimers();
    unlockAudio(soundEnabled);

    const reduced = forceReducedMotion || detectReducedMotion();
    const accelerationTime = reduced ? 240 : 1400;
    const decelerationTime = reduced ? 280 : 2200;
    const holdBeforeStopMs = reduced ? 80 : 520;

    // 每次仅写入有效正值，避免 lucky-canvas 首帧 FPS=l/t 出现 0 除异常
    this.wheel.defaultConfig = {
      gutter: '2px',
      offsetDegree: 0,
      stopRange: 0,
      speed: reduced ? 12 : 19,
      accelerationTime,
      decelerationTime,
    };

    this.lastSectorStep = -1;
    this.activeSpin = {
      drawId,
      targetIndex,
      targetPrizeId: prizeId,
      resolved: false,
      soundEnabled,
    };

    this.setCenterDisabled(true);
    this.wheel.play();

    this.stopTimer = setTimeout(() => {
      try {
        if (!this.activeSpin || this.activeSpin.drawId !== drawId || this.activeSpin.resolved) {
          return;
        }
        this.wheel.stop(targetIndex);
      } catch {
        this._triggerStall(drawId);
      }
    }, holdBeforeStopMs);

    // iOS Safari 低电量模式 / 后台切换节流 rAF 看门狗
    const watchdogMs = accelerationTime + decelerationTime + holdBeforeStopMs + 4000;
    this.watchdogTimer = setTimeout(() => {
      this._triggerStall(drawId);
    }, watchdogMs);

    return targetIndex;
  }

  _triggerStall(drawId) {
    if (!this.activeSpin || this.activeSpin.drawId !== drawId || this.activeSpin.resolved) {
      return;
    }
    this._clearTimers();
    if (typeof this.onSpinStall === 'function') {
      this.onSpinStall({
        drawId,
        targetIndex: this.activeSpin.targetIndex,
        targetPrizeId: this.activeSpin.targetPrizeId,
      });
    }
  }

  _handleEnd(returnedPrize) {
    if (!this.activeSpin || this.activeSpin.resolved) {
      return;
    }
    const spin = this.activeSpin;
    spin.resolved = true;
    this._clearTimers();
    this.setCenterDisabled(false);

    const expectedPrize = this.prizes[spin.targetIndex];
    const returnedText = returnedPrize?.fonts?.[0]?.text ?? null;
    const matched = expectedPrize ? returnedText === expectedPrize.name : false;

    this.activeSpin = null;
    if (typeof this.onSpinEnd === 'function') {
      this.onSpinEnd({
        drawId: spin.drawId,
        targetIndex: spin.targetIndex,
        targetPrizeId: spin.targetPrizeId,
        returnedText,
        matched,
      });
    }
  }

  markResolved(drawId) {
    if (this.activeSpin && this.activeSpin.drawId === drawId) {
      this.activeSpin.resolved = true;
      this.activeSpin = null;
      this._clearTimers();
      this.setCenterDisabled(false);
    }
  }
}
