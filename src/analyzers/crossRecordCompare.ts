/**
 * 跨记录风格比对模块
 * Cross-Record Style Comparison Module
 *
 * 对比同一医生的多份病历风格，检测代写或跨人复制
 */

import type {
  StyleFingerprint,
  CrossRecordResult,
  MedicalRecordInput
} from '../types.js';
import {
  cosineSimilarity,
  fingerprintDistance,
  computeAverageFingerprint
} from './styleFingerprint.js';

/**
 * 比对配置
 */
export interface CompareOptions {
  /** 相似度阈值，低于此值认为有代写/复制嫌疑（默认 0.7） */
  similarityThreshold?: number;
  /** 距离阈值，超过此值认为异常偏离（默认 0.3） */
  distanceThreshold?: number;
}

/**
 * 单条病历指纹记录
 */
interface RecordFingerprint {
  recordId: string;
  doctorId: string;
  fingerprint: StyleFingerprint;
}

/**
 * 计算余弦相似度（封装 styleFingerprint 中的函数）
 * @param vec1 向量1
 * @param vec2 向量2
 * @returns 余弦相似度 (0-1)
 */
export function computeCosineSimilarity(vec1: number[], vec2: number[]): number {
  return cosineSimilarity(vec1, vec2);
}

/**
 * 按医生ID分组病历指纹
 * @param records 病历输入列表
 * @param fingerprintMap 病历ID到指纹的映射
 * @returns 按医生分组的指纹列表
 */
export function groupByDoctor(
  records: MedicalRecordInput[],
  fingerprintMap: Map<string, StyleFingerprint>
): Map<string, RecordFingerprint[]> {
  const grouped = new Map<string, RecordFingerprint[]>();

  for (const record of records) {
    const fingerprint = fingerprintMap.get(record.id);
    if (!fingerprint) {
      continue;
    }

    const doctorGroup = grouped.get(record.doctorId) || [];
    doctorGroup.push({
      recordId: record.id,
      doctorId: record.doctorId,
      fingerprint
    });
    grouped.set(record.doctorId, doctorGroup);
  }

  return grouped;
}

/**
 * 比对同一医生的多份病历风格
 * @param fingerprints 同一医生的多份病历指纹
 * @param options 比对选项
 * @returns 比对结果
 */
export function compareDoctorRecords(
  fingerprints: RecordFingerprint[],
  options: CompareOptions = {}
): CrossRecordResult {
  const {
    similarityThreshold = 0.7,
    distanceThreshold = 0.3
  } = options;

  // 少于2份病历无法比对
  if (fingerprints.length < 2) {
    return {
      avgCosineSimilarity: 1,
      minCosineSimilarity: 1,
      anomalousPairs: [],
      hasGhostwriting: false
    };
  }

  // 计算所有指纹对的相似度
  const similarities: number[] = [];
  const anomalousPairs: CrossRecordResult['anomalousPairs'] = [];

  for (let i = 0; i < fingerprints.length; i++) {
    for (let j = i + 1; j < fingerprints.length; j++) {
      const similarity = cosineSimilarity(
        fingerprints[i].fingerprint.vector,
        fingerprints[j].fingerprint.vector
      );
      similarities.push(similarity);

      // 检测异常偏离
      const distance = 1 - similarity;
      if (distance > distanceThreshold) {
        anomalousPairs.push({
          recordId1: fingerprints[i].recordId,
          recordId2: fingerprints[j].recordId,
          similarity
        });
      }
    }
  }

  // 计算统计值
  const avgCosineSimilarity = similarities.reduce((a, b) => a + b, 0) / similarities.length;
  const minCosineSimilarity = Math.min(...similarities);

  // 判断是否有代写/复制嫌疑
  // 如果平均相似度过低或存在多对异常偏离，认为有嫌疑
  const hasGhostwriting = avgCosineSimilarity < similarityThreshold || anomalousPairs.length > 0;

  return {
    avgCosineSimilarity,
    minCosineSimilarity,
    anomalousPairs,
    hasGhostwriting
  };
}

/**
 * 批量比对多个医生的病历
 * @param doctorGroups 按医生分组的指纹
 * @param options 比对选项
 * @returns 所有比对结果
 */
export function compareAllDoctors(
  doctorGroups: Map<string, RecordFingerprint[]>,
  options: CompareOptions = {}
): Map<string, CrossRecordResult> {
  const results = new Map<string, CrossRecordResult>();

  for (const [doctorId, fingerprints] of doctorGroups) {
    const result = compareDoctorRecords(fingerprints, options);
    results.set(doctorId, result);
  }

  return results;
}

/**
 * 检测与基准风格的偏离
 * @param fingerprint 待检测指纹
 * @param baseline 基准风格指纹向量
 * @param threshold 阈值（默认 0.3）
 * @returns 是否异常
 */
export function detectBaselineDeviation(
  fingerprint: StyleFingerprint,
  baseline: number[],
  threshold: number = 0.3
): boolean {
  return fingerprintDistance(fingerprint, { vector: baseline } as StyleFingerprint) > threshold;
}

/**
 * 生成跨记录比对报告
 * @param records 病历列表
 * @param fingerprintMap 病历ID到指纹的映射
 * @param options 比对选项
 * @returns 比对结果
 */
export function generateCrossRecordReport(
  records: MedicalRecordInput[],
  fingerprintMap: Map<string, StyleFingerprint>,
  options: CompareOptions = {}
): CrossRecordResult {
  // 按医生分组
  const doctorGroups = groupByDoctor(records, fingerprintMap);

  // 收集所有医生的比对结果
  let totalSimilarity = 0;
  let minSimilarity = 1;
  let totalPairs = 0;
  const allAnomalousPairs: CrossRecordResult['anomalousPairs'] = [];
  let hasGhostwriting = false;

  for (const [doctorId, fingerprints] of doctorGroups) {
    if (fingerprints.length < 2) {
      continue;
    }

    const result = compareDoctorRecords(fingerprints, options);
    totalSimilarity += result.avgCosineSimilarity;
    totalPairs++;
    minSimilarity = Math.min(minSimilarity, result.minCosineSimilarity);
    allAnomalousPairs.push(...result.anomalousPairs);
    if (result.hasGhostwriting) {
      hasGhostwriting = true;
    }
  }

  // 如果没有可比的医生组，返回默认值
  if (totalPairs === 0) {
    return {
      avgCosineSimilarity: 1,
      minCosineSimilarity: 1,
      anomalousPairs: [],
      hasGhostwriting: false
    };
  }

  return {
    avgCosineSimilarity: totalSimilarity / totalPairs,
    minCosineSimilarity: minSimilarity,
    anomalousPairs: allAnomalousPairs,
    hasGhostwriting
  };
}

export default {
  computeCosineSimilarity,
  groupByDoctor,
  compareDoctorRecords,
  compareAllDoctors,
  detectBaselineDeviation,
  generateCrossRecordReport
};
