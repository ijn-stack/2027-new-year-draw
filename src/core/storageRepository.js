import {
  BACKUP_STORAGE_KEY,
  createDefaultState,
  STORAGE_KEY,
} from './defaults.js';
import { migrateState, validateState } from './schema.js';

function getDefaultStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function classifyStorageError(err) {
  const name = err && err.name ? err.name : '';
  const message = err && err.message ? err.message : String(err);
  if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED') {
    return {
      code: 'QUOTA_EXCEEDED',
      message: '浏览器本地存储空间已满，无法保存。请导出 JSON 备份或清理旧站点数据后重试。',
      rawMessage: message,
    };
  }
  if (name === 'SecurityError') {
    return {
      code: 'STORAGE_DENIED',
      message: '当前浏览器禁止访问本地存储（可能处于无痕或隐私限制模式），无法保存进度。',
      rawMessage: message,
    };
  }
  return {
    code: 'STORAGE_ERROR',
    message: `本地存储写入失败：${message}`,
    rawMessage: message,
  };
}

export class StorageRepository {
  constructor(storage = getDefaultStorage(), key = STORAGE_KEY, backupKey = BACKUP_STORAGE_KEY) {
    this.storage = storage;
    this.key = key;
    this.backupKey = backupKey;
  }

  isAvailable() {
    return Boolean(
      this.storage &&
        typeof this.storage.getItem === 'function' &&
        typeof this.storage.setItem === 'function'
    );
  }

  /**
   * 加载并校验本地状态。
   * 返回 { ok, state, isNew, error, rawBackup }，不静默吞错覆盖损坏存档。
   */
  loadState() {
    if (!this.isAvailable()) {
      return {
        ok: false,
        state: createDefaultState(),
        isNew: true,
        error: {
          code: 'STORAGE_UNAVAILABLE',
          message: '当前环境不可用 localStorage，游戏进度将无法跨刷新保存。',
        },
        rawBackup: null,
      };
    }

    let raw = null;
    try {
      raw = this.storage.getItem(this.key);
    } catch (err) {
      return {
        ok: false,
        state: createDefaultState(),
        isNew: true,
        error: classifyStorageError(err),
        rawBackup: null,
      };
    }

    if (raw === null) {
      const initial = createDefaultState();
      const saveResult = this.saveState(initial);
      return {
        ok: saveResult.ok,
        state: initial,
        isNew: true,
        error: saveResult.ok ? null : saveResult.error,
        rawBackup: null,
      };
    }

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return {
        ok: false,
        state: createDefaultState(),
        isNew: false,
        error: {
          code: 'CORRUPTED_JSON',
          message: '检测到本地存档已损坏（无法解析 JSON）。已保留原始数据，可通过管理页导出原文或导入备份恢复。',
        },
        rawBackup: raw,
      };
    }

    let migrated;
    try {
      migrated = migrateState(parsed);
    } catch (err) {
      return {
        ok: false,
        state: createDefaultState(),
        isNew: false,
        error: {
          code: 'SCHEMA_MISMATCH',
          message: err.message,
        },
        rawBackup: raw,
      };
    }

    const check = validateState(migrated);
    if (!check.valid) {
      return {
        ok: false,
        state: createDefaultState(),
        isNew: false,
        error: {
          code: 'INVALID_DATA',
          message: `本地存档校验未通过：${check.errors.join('；')}`,
          details: check.errors,
        },
        rawBackup: raw,
      };
    }

    return {
      ok: true,
      state: migrated,
      isNew: false,
      error: null,
      rawBackup: null,
    };
  }

  /**
   * 原子单 key 写入：校验不变量 -> JSON.stringify -> setItem
   */
  saveState(state) {
    const check = validateState(state);
    if (!check.valid) {
      return {
        ok: false,
        error: {
          code: 'INVALID_STATE',
          message: `状态校验未通过，已拒绝写入：${check.errors.join('；')}`,
          details: check.errors,
        },
      };
    }

    if (!this.isAvailable()) {
      return {
        ok: false,
        error: {
          code: 'STORAGE_UNAVAILABLE',
          message: '当前环境不可用 localStorage，无法保存。',
        },
      };
    }

    let serialized;
    try {
      serialized = JSON.stringify(state);
    } catch (err) {
      return {
        ok: false,
        error: {
          code: 'SERIALIZE_ERROR',
          message: `状态序列化失败：${err.message}`,
        },
      };
    }

    try {
      this.storage.setItem(this.key, serialized);
      return { ok: true, error: null };
    } catch (err) {
      return {
        ok: false,
        error: classifyStorageError(err),
      };
    }
  }

  /**
   * 导入前备份当前原状态至 backupKey，再原子替换主 key。
   */
  replaceWithBackup(nextState) {
    const check = validateState(nextState);
    if (!check.valid) {
      return {
        ok: false,
        error: {
          code: 'INVALID_STATE',
          message: `导入数据校验未通过：${check.errors.join('；')}`,
          details: check.errors,
        },
      };
    }
    if (!this.isAvailable()) {
      return {
        ok: false,
        error: {
          code: 'STORAGE_UNAVAILABLE',
          message: '当前环境不可用 localStorage，无法写入导入数据。',
        },
      };
    }

    try {
      const previous = this.storage.getItem(this.key);
      if (previous !== null) {
        this.storage.setItem(this.backupKey, previous);
      }
      this.storage.setItem(this.key, JSON.stringify(nextState));
      return { ok: true, hasBackup: previous !== null, error: null };
    } catch (err) {
      return { ok: false, error: classifyStorageError(err) };
    }
  }

  readBackupRaw() {
    if (!this.isAvailable()) return null;
    try {
      return this.storage.getItem(this.backupKey);
    } catch {
      return null;
    }
  }

  readCurrentRaw() {
    if (!this.isAvailable()) return null;
    try {
      return this.storage.getItem(this.key);
    } catch {
      return null;
    }
  }
}
