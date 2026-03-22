/**
 * 时序异常检测模块
 * Temporal Anomaly Detection
 *
 * 解析病历修改时间戳，检测突击补写和夜间修改等可疑行为
 */

import type { MedicalRecordInput, TemporalAnomaly, IntervalStats } from '../types.js';

// ==================== 常量定义 ====================

/** 夜间时段开始时间（小时，24小时制） */
const NIGHT_START_HOUR = 22;
/** 夜间时段结束时间（小时，24小时制） */
const NIGHT_END_HOUR = 6;
/** 突击修改阈值（分钟） */
const RAPID_EDIT_THRESHOLD_MINUTES = 5;

// ==================== 时间解析 ====================

/**
 * 解析时间戳字符串为 Date 对象
 */
export function parseTimestamp(timestamp: string): Date | null {
  try {
    const date = new Date(timestamp);
    if (isNaN(date.getTime())) {
      return null;
    }
    return date;
  } catch {
    return null;
  }
}

/**
 * 验证时间戳列表
 */
export function validateTimestamps(timestamps: string[]): { valid: Date[]; invalid: number } {
  const valid: Date[] = [];
  let invalid = 0;

  for (const ts of timestamps) {
    const parsed = parseTimestamp(ts);
    if (parsed) {
      valid.push(parsed);
    } else {
      invalid++;
    }
  }

  // 按时间排序
  valid.sort((a, b) => a.getTime() - b.getTime());

  return { valid, invalid };
}

/**
 * 判断时间是否在夜间时段（22:00-06:00）
 */
function isNightTime(date: Date): boolean {
  const hour = date.getHours();
  return hour >= NIGHT_START_HOUR || hour < NIGHT_END_HOUR;
}

// ==================== 间隔统计 ====================

/**
 * 计算时间间隔（分钟）
 */
function getIntervalMinutes(date1: Date, date2: Date): number {
  return Math.abs(date2.getTime() - date1.getTime()) / (1000 * 60);
}

/**
 * 计算间隔统计
 */
function calculateIntervalStats(dates: Date[]): IntervalStats {
  if (dates.length < 2) {
    return {
      meanIntervalMinutes: 0,
      stdDevMinutes: 0,
      minIntervalMinutes: 0,
      maxIntervalMinutes: 0,
      rapidEdits: 0,
      rapidEditRatio: 0,
    };
  }

  const intervals: number[] = [];
  for (let i = 1; i < dates.length; i++) {
    intervals.push(getIntervalMinutes(dates[i - 1], dates[i]));
  }

  const totalIntervals = intervals.length;
  const sum = intervals.reduce((acc, val) => acc + val, 0);
  const mean = sum / totalIntervals;

  // 标准差
  const squaredDiffs = intervals.map((val) => Math.pow(val - mean, 2));
  const variance = squaredDiffs.reduce((acc, val) => acc + val, 0) / totalIntervals;
  const stdDev = Math.sqrt(variance);

  // 突击修改次数（间隔 < 5分钟）
  const rapidEdits = intervals.filter((interval) => interval < RAPID_EDIT_THRESHOLD_MINUTES).length;

  return {
    meanIntervalMinutes: Math.round(mean * 100) / 100,
    stdDevMinutes: Math.round(stdDev * 100) / 100,
    minIntervalMinutes: Math.round(Math.min(...intervals) * 100) / 100,
    maxIntervalMinutes: Math.round(Math.max(...intervals) * 100) / 100,
    rapidEdits,
    rapidEditRatio: Math.round((rapidEdits / totalIntervals) * 100) / 100,
  };
}

// ==================== 集中度分析 ====================

/**
 * 计算时间集中度分数
 *
 * 使用时间分布的熵来计算集中度：
 * - 如果所有修改都在很短的时间窗口内，分数越高（可疑）
 * - 如果修改均匀分布在较长时间跨度内，分数较低（正常）
 */
function calculateConcentrationScore(dates: Date[], totalTimeSpanMinutes: number): number {
  if (dates.length < 2 || totalTimeSpanMinutes === 0) {
    return 0;
  }

  // 计算每个修改在时间轴上的位置比例
  const firstTime = dates[0].getTime();
  const lastTime = dates[dates.length - 1].getTime();
  const span = lastTime - firstTime;

  if (span === 0) {
    // 所有修改在同一时刻，极度可疑
    return 1.0;
  }

  // 计算时间窗口的方差
  const positions = dates.map((d) => (d.getTime() - firstTime) / span);
  const meanPos = positions.reduce((a, b) => a + b, 0) / positions.length;
  const variance = positions.reduce((acc, pos) => acc + Math.pow(pos - meanPos, 2), 0) / positions.length;

  // 方差越小，集中度越高
  // 最大方差约为 0.25（均匀分布），最小为 0（完全集中）
  const normalizedVariance = variance / 0.25;
  const concentrationScore = 1 - normalizedVariance;

  // 结合编辑频率调整
  // 如果在很短时间内有大量编辑，更可疑
  const editsPerHour = (dates.length / totalTimeSpanMinutes) * 60;
  const frequencyFactor = Math.min(editsPerHour / 10, 1); // 假设每小时10次编辑为高频率

  return Math.round(Math.max(0, Math.min(1, concentrationScore * 0.7 + frequencyFactor * 0.3)) * 100) / 100;
}

// ==================== 时序异常分析 ====================

/**
 * 分析病历的时序异常
 */
export function analyzeTemporal(input: MedicalRecordInput): TemporalAnomaly {
  const { timestamps } = input;

  // 解析并验证时间戳
  const { valid: validDates, invalid } = validateTimestamps(timestamps);

  if (validDates.length === 0) {
    return {
      concentrationScore: 0,
      nightEditRatio: 0,
      nightEditCount: 0,
      intervalStats: {
        meanIntervalMinutes: 0,
        stdDevMinutes: 0,
        minIntervalMinutes: 0,
        maxIntervalMinutes: 0,
        rapidEdits: 0,
        rapidEditRatio: 0,
      },
      timeSpanMinutes: 0,
      editsPerHour: 0,
    };
  }

  // 计算时间跨度
  const firstTime = validDates[0].getTime();
  const lastTime = validDates[validDates.length - 1].getTime();
  const timeSpanMinutes = Math.round((lastTime - firstTime) / (1000 * 60));

  // 计算编辑频率（次/小时）
  const editsPerHour = timeSpanMinutes > 0
    ? Math.round((validDates.length / timeSpanMinutes) * 60 * 100) / 100
    : validDates.length * 60; // 如果时间跨度为0，按每分钟计算

  // 计算夜间修改
  const nightEdits = validDates.filter(isNightTime).length;
  const nightEditRatio = Math.round((nightEdits / validDates.length) * 100) / 100;

  // 计算间隔统计
  const intervalStats = calculateIntervalStats(validDates);

  // 计算集中度分数
  const concentrationScore = calculateConcentrationScore(validDates, timeSpanMinutes);

  return {
    concentrationScore,
    nightEditRatio,
    nightEditCount: nightEdits,
    intervalStats,
    timeSpanMinutes,
    editsPerHour,
  };
}

// ==================== 导出 ====================

export { analyzeTemporal as analyzeTemporalAnomaly };
