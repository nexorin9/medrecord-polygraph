/**
 * JSON 报告生成器
 * Medical Record Polygraph Detector - JSON Report Generator
 *
 * 将分析结果生成为结构化的 JSON 格式报告
 */

import type {
  CredibilityReport,
  CredibilityLevel,
  WarningSegment,
  VocabularyFeatures,
  SentenceFeatures,
  TemporalAnomaly,
  CrossRecordResult,
  EditSimilarityResult,
  SemanticConsistencyResult,
  SemanticInconsistency,
} from '../types.js';
import { logger } from '../logger.js';

// ==================== 辅助函数 ====================

/**
 * 将 CredibilityLevel 转换为数值等级
 */
function levelToNumber(level: CredibilityLevel): number {
  switch (level) {
    case '非常可信':
      return 4;
    case '可信':
      return 3;
    case '可疑':
      return 2;
    case '高风险':
      return 1;
  }
}

/**
 * 将警告类型转换为中文描述
 */
function warningTypeToChinese(type: WarningSegment['warningType']): string {
  const map: Record<string, string> = {
    copy_paste: '复制粘贴行为',
    time_anomaly: '时序异常',
    style_change: '风格突变',
    semantic_conflict: '语义矛盾',
  };
  return map[type] || type;
}

/**
 * 将语义不一致类型转换为中文描述
 */
function inconsistencyTypeToChinese(type: SemanticInconsistency['type']): string {
  const map: Record<string, string> = {
    diagnosis_conflict: '诊断矛盾',
    timeline_conflict: '时间线矛盾',
    symptom_contradiction: '症状矛盾',
    medication_conflict: '用药矛盾',
  };
  return map[type] || type;
}

// ==================== 报告结构定义 ====================

/**
 * JSON 报告输出结构（清洗后的版本）
 */
interface JsonReport {
  meta: {
    recordId: string;
    analyzedAt: string;
    analysisTimeMs: number;
    toolVersion: string;
  };
  credibility: {
    overallScore: number;
    level: CredibilityLevel;
    levelValue: number;
    styleScore: number;
    temporalScore: number;
    crossRecordScore?: number;
    semanticScore?: number;
  };
  warnings: {
    count: number;
    items: Array<{
      type: string;
      typeLabel: string;
      description: string;
      text: string;
      startIndex: number;
      endIndex: number;
    }>;
  };
  details: {
    vocabulary: VocabularyFeatures;
    sentences?: SentenceFeatures;
    temporal: TemporalAnomaly;
    crossRecord?: CrossRecordResult;
    editSimilarity?: EditSimilarityResult;
    semanticConsistency?: SemanticConsistencyResult;
  };
}

/**
 * 紧凑版 JSON 报告（最小化输出）
 */
interface CompactJsonReport {
  id: string;
  score: number;
  level: CredibilityLevel;
  warnings: number;
  style: number;
  temporal: number;
  crossRecord?: number;
  semantic?: number;
  analyzedAt: string;
  analysisTimeMs: number;
}

// ==================== 数据转换函数 ====================

/**
 * 转换词汇特征为 JSON 兼容格式
 */
function transformVocabulary(vocab: VocabularyFeatures): VocabularyFeatures {
  return { ...vocab };
}

/**
 * 转换句子特征为 JSON 兼容格式
 */
function transformSentences(sentences: SentenceFeatures): SentenceFeatures {
  return { ...sentences };
}

/**
 * 转换时序特征为 JSON 兼容格式
 */
function transformTemporal(temporal: TemporalAnomaly): TemporalAnomaly {
  return { ...temporal };
}

/**
 * 转换跨记录结果为 JSON 兼容格式
 */
function transformCrossRecord(crossRecord?: CrossRecordResult): CrossRecordResult | undefined {
  if (!crossRecord) return undefined;
  return { ...crossRecord };
}

/**
 * 转换编辑相似度结果为 JSON 兼容格式
 */
function transformEditSimilarity(editSimilarity?: EditSimilarityResult): EditSimilarityResult | undefined {
  if (!editSimilarity) return undefined;
  return { ...editSimilarity };
}

/**
 * 转换语义一致性结果为 JSON 兼容格式
 */
function transformSemanticConsistency(
  semantic?: SemanticConsistencyResult
): SemanticConsistencyResult | undefined {
  if (!semantic) return undefined;
  return {
    ...semantic,
    inconsistencies: semantic.inconsistencies.map((item) => ({
      ...item,
      typeLabel: inconsistencyTypeToChinese(item.type),
    })),
  };
}

/**
 * 转换警告列表为 JSON 兼容格式
 */
function transformWarnings(warnings: WarningSegment[]): JsonReport['warnings'] {
  return {
    count: warnings.length,
    items: warnings.map((w) => ({
      type: w.warningType,
      typeLabel: warningTypeToChinese(w.warningType),
      description: w.description,
      text: w.text,
      startIndex: w.startIndex,
      endIndex: w.endIndex,
    })),
  };
}

/**
 * 构建完整 JSON 报告
 */
function buildJsonReport(report: CredibilityReport, detail: 'simple' | 'normal' | 'detailed'): JsonReport {
  const jsonReport: JsonReport = {
    meta: {
      recordId: report.recordId,
      analyzedAt: report.analyzedAt,
      analysisTimeMs: report.analysisTimeMs,
      toolVersion: '1.0.0',
    },
    credibility: {
      overallScore: report.overallScore,
      level: report.level,
      levelValue: levelToNumber(report.level),
      styleScore: report.styleScore,
      temporalScore: report.temporalScore,
      crossRecordScore: report.crossRecordScore,
      semanticScore: report.semanticScore,
    },
    warnings: transformWarnings(report.warnings),
    details: {
      vocabulary: transformVocabulary(report.details.vocabulary),
      temporal: transformTemporal(report.details.temporal),
    },
  };

  // normal 和 detailed 模式添加句子分析
  if (detail !== 'simple') {
    jsonReport.details.sentences = transformSentences(report.details.sentences);
  }

  // detailed 模式添加更多详情
  if (detail === 'detailed') {
    jsonReport.details.crossRecord = transformCrossRecord(report.details.crossRecord);
    jsonReport.details.editSimilarity = transformEditSimilarity(report.details.editSimilarity);
    jsonReport.details.semanticConsistency = transformSemanticConsistency(
      report.details.semanticConsistency
    );
  }

  return jsonReport;
}

/**
 * 构建紧凑版 JSON 报告
 */
function buildCompactJsonReport(report: CredibilityReport): CompactJsonReport {
  return {
    id: report.recordId,
    score: report.overallScore,
    level: report.level,
    warnings: report.warnings.length,
    style: report.styleScore,
    temporal: report.temporalScore,
    crossRecord: report.crossRecordScore,
    semantic: report.semanticScore,
    analyzedAt: report.analyzedAt,
    analysisTimeMs: report.analysisTimeMs,
  };
}

// ==================== 主报告生成函数 ====================

/**
 * 生成完整 JSON 报告
 */
export function generateJsonReport(
  report: CredibilityReport,
  options: {
    detail?: 'simple' | 'normal' | 'detailed';
    compact?: boolean;
  } = {}
): string {
  const { detail = 'normal', compact = false } = options;

  logger.debug('开始生成 JSON 报告...');

  let jsonString: string;

  if (compact) {
    const compactReport = buildCompactJsonReport(report);
    jsonString = JSON.stringify(compactReport);
  } else {
    const jsonReport = buildJsonReport(report, detail);
    jsonString = JSON.stringify(jsonReport, null, 2);
  }

  logger.debug('JSON 报告生成完成');
  return jsonString;
}

/**
 * 将 JSON 报告写入文件
 */
export async function writeJsonReport(
  report: CredibilityReport,
  outputPath: string,
  options: {
    detail?: 'simple' | 'normal' | 'detailed';
    compact?: boolean;
  } = {}
): Promise<void> {
  const json = generateJsonReport(report, options);

  // 使用动态 import 避免顶层 await 问题
  const fs = await import('fs/promises');
  await fs.writeFile(outputPath, json, 'utf-8');

  logger.info(`JSON 报告已保存到: ${outputPath}`);
}

/**
 * 解析 JSON 报告文件
 */
export async function readJsonReport(inputPath: string): Promise<CredibilityReport> {
  const fs = await import('fs/promises');
  const content = await fs.readFile(inputPath, 'utf-8');
  const parsed = JSON.parse(content);

  // 验证必需字段
  if (!parsed.meta || !parsed.credibility || !parsed.details) {
    throw new Error('无效的 JSON 报告格式');
  }

  // 返回 CredibilityReport 格式（供后续处理）
  return parsed as unknown as CredibilityReport;
}

export default {
  generateJsonReport,
  writeJsonReport,
  readJsonReport,
};
