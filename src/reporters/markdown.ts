/**
 * Markdown 报告生成器
 * Medical Record Polygraph Detector - Markdown Report Generator
 *
 * 将分析结果生成为可读的 Markdown 格式报告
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
} from '../types.js';
import { logger } from '../logger.js';

// ==================== 工具函数 ====================

/**
 * 获取评级的 Emoji 标识
 */
function getLevelEmoji(level: CredibilityLevel): string {
  switch (level) {
    case '非常可信':
      return '✅';
    case '可信':
      return '⚠️';
    case '可疑':
      return '⚠️';
    case '高风险':
      return '🚨';
  }
}

/**
 * 获取警告类型的 Emoji 标识
 */
function getWarningTypeEmoji(type: WarningSegment['warningType']): string {
  switch (type) {
    case 'copy_paste':
      return '📋';
    case 'time_anomaly':
      return '⏰';
    case 'style_change':
      return '👤';
    case 'semantic_conflict':
      return '❌';
  }
}

/**
 * 获取评级颜色描述
 */
function getLevelColor(level: CredibilityLevel): string {
  switch (level) {
    case '非常可信':
      return 'green';
    case '可信':
      return 'yellow';
    case '可疑':
      return 'orange';
    case '高风险':
      return 'red';
  }
}

// ==================== 报告头部 ====================

/**
 * 生成报告头部信息
 */
function generateReportHeader(report: CredibilityReport): string {
  const lines: string[] = [
    '# 🏥 病历可信度分析报告',
    '',
    '---',
    '',
    '## 📋 基本信息',
    '',
    '| 项目 | 内容 |',
    '|------|------|',
    `| 病历ID | \`${report.recordId}\` |`,
    `| 分析时间 | ${new Date(report.analyzedAt).toLocaleString('zh-CN')} |`,
    `| 分析耗时 | ${(report.analysisTimeMs / 1000).toFixed(2)} 秒 |`,
    '',
  ];
  return lines.join('\n');
}

// ==================== 评分摘要 ====================

/**
 * 生成评分摘要
 */
function generateScoreSummary(report: CredibilityReport): string {
  const lines: string[] = [
    '## 📊 可信度评分',
    '',
    `### 综合评分: **${report.overallScore}/100** ${getLevelEmoji(report.level)}`,
    '',
    `**评级**: ${report.level}`,
    '',
    '### 各维度分数',
    '',
    '| 维度 | 分数 | 说明 |',
    '|------|------|------|',
    `| 文本风格 | ${report.styleScore}/100 | 词汇丰富度、句子结构 |`,
    `| 时序分析 | ${report.temporalScore}/100 | 修改时间分布 |`,
  ];

  if (report.crossRecordScore !== undefined) {
    lines.push(`| 跨记录比对 | ${report.crossRecordScore}/100 | 同一医生风格一致性 |`);
  }

  if (report.semanticScore !== undefined) {
    lines.push(`| 语义一致性 | ${report.semanticScore}/100 | 逻辑矛盾检测 |`);
  }

  lines.push('');
  return lines.join('\n');
}

// ==================== 词汇分析详情 ====================

/**
 * 生成词汇分析详情
 */
function generateVocabularyDetails(vocab: VocabularyFeatures): string {
  const lines: string[] = [
    '### 词汇分析',
    '',
    '| 指标 | 数值 | 说明 |',
    '|------|------|------|',
    `| Type-Token Ratio | ${vocab.ttr.toFixed(4)} | 词汇多样性，正常约 0.4-0.6 |`,
    `| 词汇丰富度 | ${(vocab.vocabularyRichness * 100).toFixed(1)}% | 不同词数/总词数 |`,
    `| Hapax Legomena 比例 | ${(vocab.hapaxLegomenaRatio * 100).toFixed(1)}% | 只出现一次的词/总词数 |`,
    `| 总词数 | ${vocab.totalTokens} | 病历总词数 |`,
    `| 不同词数 | ${vocab.uniqueTokens} | 独立词汇数量 |`,
    '',
  ];

  // 添加词汇质量评估
  let vocabAssessment = '**词汇质量评估**: ';
  if (vocab.ttr < 0.3) {
    vocabAssessment += '⚠️ TTR 偏低，可能存在词汇重复过多或复制粘贴';
  } else if (vocab.ttr > 0.7) {
    vocabAssessment += '⚠️ TTR 偏高，可能存在生造词或乱码';
  } else {
    vocabAssessment += '✅ TTR 正常';
  }

  if (vocab.hapaxLegomenaRatio < 0.3) {
    vocabAssessment += '，⚠️ Hapax 比例偏低，词汇变化少';
  } else if (vocab.hapaxLegomenaRatio > 0.7) {
    vocabAssessment += '，⚠️ Hapax 比例偏高，词汇过于分散';
  } else {
    vocabAssessment += '，✅ Hapax 比例正常';
  }

  lines.push(vocabAssessment, '');
  return lines.join('\n');
}

// ==================== 句子分析详情 ====================

/**
 * 生成句子分析详情
 */
function generateSentenceDetails(sentences: SentenceFeatures): string {
  const lines: string[] = [
    '### 句子分析',
    '',
    '| 指标 | 数值 | 说明 |',
    '|------|------|------|',
    `| 平均句子长度 | ${sentences.avgSentenceLength.toFixed(1)} 字符 | 正常约 15-35 字符 |`,
    `| 句子总数 | ${sentences.totalSentences} | 病历句子数量 |`,
    `| 主动句比例 | ${(sentences.activeSentenceRatio * 100).toFixed(1)}% | 正常应 > 70% |`,
    `| 被动句比例 | ${(sentences.passiveSentenceRatio * 100).toFixed(1)}% | 医学书写常用被动语态 |`,
    `| 医疗术语密度 | ${(sentences.medicalTermDensity * 100).toFixed(1)}% | 医疗词数/总词数 |`,
    `| 医疗术语数量 | ${sentences.medicalTermCount} | 识别到的医疗词汇数 |`,
    '',
  ];

  // 添加句子质量评估
  let sentenceAssessment = '**句子质量评估**: ';
  if (sentences.avgSentenceLength < 10) {
    sentenceAssessment += '⚠️ 平均句子过短，可能不完整或复制粘贴';
  } else if (sentences.avgSentenceLength > 50) {
    sentenceAssessment += '⚠️ 平均句子过长，可能存在复杂句式';
  } else {
    sentenceAssessment += '✅ 句子长度正常';
  }

  if (sentences.activeSentenceRatio < 0.5) {
    sentenceAssessment += '，⚠️ 主动句比例偏低';
  } else {
    sentenceAssessment += '，✅ 主动句比例正常';
  }

  lines.push(sentenceAssessment, '');
  return lines.join('\n');
}

// ==================== 时序分析详情 ====================

/**
 * 生成时序分析详情
 */
function generateTemporalDetails(temporal: TemporalAnomaly): string {
  const lines: string[] = [
    '### 时序分析',
    '',
    '#### 编辑时间分布',
    '',
    '| 指标 | 数值 | 说明 |',
    '|------|------|------|',
    `| 夜间修改比例 | ${(temporal.nightEditRatio * 100).toFixed(1)}% | 22:00-06:00 期间的修改 |`,
    `| 夜间修改次数 | ${temporal.nightEditCount} 次 | 异常时段的修改 |`,
    `| 时间跨度 | ${(temporal.timeSpanMinutes / 60).toFixed(2)} 小时 | 总编辑时间跨度 |`,
    `| 编辑频率 | ${temporal.editsPerHour.toFixed(2)} 次/小时 | 平均每小时编辑次数 |`,
    '',
    '#### 修改间隔统计',
    '',
    '| 指标 | 数值 | 说明 |',
    '|------|------|------|',
    `| 平均间隔 | ${temporal.intervalStats.meanIntervalMinutes.toFixed(1)} 分钟 | |`,
    `| 标准差 | ${temporal.intervalStats.stdDevMinutes.toFixed(1)} 分钟 | |`,
    `| 最小间隔 | ${temporal.intervalStats.minIntervalMinutes.toFixed(1)} 分钟 | |`,
    `| 最大间隔 | ${temporal.intervalStats.maxIntervalMinutes.toFixed(1)} 分钟 | |`,
    `| 突击修改次数 | ${temporal.intervalStats.rapidEdits} 次 | 间隔 < 5 分钟的修改 |`,
    `| 突击修改比例 | ${(temporal.intervalStats.rapidEditRatio * 100).toFixed(1)}% | |`,
    '',
  ];

  // 添加时序质量评估
  let temporalAssessment = '**时序质量评估**: ';
  const issues: string[] = [];

  if (temporal.nightEditRatio > 0.3) {
    issues.push(`夜间修改比例过高 (${(temporal.nightEditRatio * 100).toFixed(1)}%)`);
  }
  if (temporal.concentrationScore > 0.7) {
    issues.push(`修改时间过于集中 (${(temporal.concentrationScore * 100).toFixed(1)}%)`);
  }
  if (temporal.intervalStats.rapidEditRatio > 0.3) {
    issues.push(`突击修改比例过高 (${(temporal.intervalStats.rapidEditRatio * 100).toFixed(1)}%)`);
  }

  if (issues.length === 0) {
    temporalAssessment += '✅ 时序分布正常';
  } else {
    temporalAssessment += '⚠️ 发现以下问题: ' + issues.join('、');
  }

  lines.push(temporalAssessment, '');
  return lines.join('\n');
}

// ==================== 跨记录比对详情 ====================

/**
 * 生成跨记录比对详情
 */
function generateCrossRecordDetails(crossRecord?: CrossRecordResult): string {
  if (!crossRecord) {
    return '';
  }

  const lines: string[] = [
    '### 跨记录比对',
    '',
    '| 指标 | 数值 | 说明 |',
    '|------|------|------|',
    `| 平均余弦相似度 | ${(crossRecord.avgCosineSimilarity * 100).toFixed(1)}% | 同一医生风格相似度 |`,
    `| 最低相似度 | ${(crossRecord.minCosineSimilarity * 100).toFixed(1)}% | 最异常的风格偏差 |`,
    `| 代写嫌疑 | ${crossRecord.hasGhostwriting ? '⚠️ 存在' : '✅ 未检测到'} | |`,
    '',
  ];

  if (crossRecord.anomalousPairs.length > 0) {
    lines.push('#### 异常记录对', '');
    lines.push('| 记录1 | 记录2 | 相似度 |');
    lines.push('|-------|-------|--------|');
    for (const pair of crossRecord.anomalousPairs) {
      lines.push(`| \`${pair.recordId1}\` | \`${pair.recordId2}\` | ${(pair.similarity * 100).toFixed(1)}% |`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

// ==================== 编辑相似度详情 ====================

/**
 * 生成编辑相似度详情
 */
function generateEditSimilarityDetails(editSimilarity?: EditSimilarityResult): string {
  if (!editSimilarity) {
    return '';
  }

  const lines: string[] = [
    '### 编辑相似度分析',
    '',
    '| 指标 | 数值 | 说明 |',
    '|------|------|------|',
    `| 最大相似度 | ${(editSimilarity.maxSimilarity * 100).toFixed(1)}% | 版本间最高相似度 |`,
    `| 平均相似度 | ${(editSimilarity.avgSimilarity * 100).toFixed(1)}% | 版本间平均相似度 |`,
    `| 复制粘贴嫌疑 | ${editSimilarity.hasCopyPaste ? '⚠️ 存在' : '✅ 未检测到'} | |`,
    '',
  ];

  if (editSimilarity.highSimilarityPairs.length > 0) {
    lines.push('#### 高相似度版本对（相似度 > 85%）', '');
    lines.push('| 版本1 | 版本2 | 相似度 |');
    lines.push('|-------|-------|--------|');
    for (const pair of editSimilarity.highSimilarityPairs) {
      lines.push(`| ${pair.versionIndex1} | ${pair.versionIndex2} | ${(pair.similarity * 100).toFixed(1)}% |`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

// ==================== 语义一致性详情 ====================

/**
 * 生成语义一致性详情
 */
function generateSemanticDetails(semantic?: SemanticConsistencyResult): string {
  if (!semantic) {
    return '';
  }

  const lines: string[] = [
    '### 语义一致性分析',
    '',
    `**LLM 评分**: ${semantic.llmScore}/100`,
    '',
    `**逻辑矛盾**: ${semantic.hasLogicalConflict ? '⚠️ 检测到' : '✅ 未检测到'}`,
    '',
  ];

  if (semantic.error) {
    lines.push(`**错误信息**: ${semantic.error}`, '');
  }

  if (semantic.inconsistencies.length > 0) {
    lines.push('#### 检测到的矛盾', '');
    lines.push('| 类型 | 描述 | 严重程度 | 相关文本 |');
    lines.push('|------|------|----------|----------|');
    for (const item of semantic.inconsistencies) {
      const typeNames: Record<string, string> = {
        diagnosis_conflict: '诊断矛盾',
        timeline_conflict: '时间线矛盾',
        symptom_contradiction: '症状矛盾',
        medication_conflict: '用药矛盾',
      };
      const severityBar = '█'.repeat(Math.round(item.severity * 5)) + '░'.repeat(5 - Math.round(item.severity * 5));
      lines.push(
        `| ${typeNames[item.type] || item.type} | ${item.description} | ${severityBar} (${(item.severity * 100).toFixed(0)}%) | \`${item.relatedText.substring(0, 30)}...\` |`
      );
    }
    lines.push('');
  }

  return lines.join('\n');
}

// ==================== 告警片段列表 ====================

/**
 * 生成告警片段列表
 */
function generateWarningsList(warnings: WarningSegment[]): string {
  if (warnings.length === 0) {
    return '## ⚠️ 告警信息\n\n✅ 未检测到可疑行为\n';
  }

  const lines: string[] = [
    '## ⚠️ 告警信息',
    '',
    `检测到 **${warnings.length}** 项可疑行为:`,
    '',
  ];

  const warningsByType: Record<string, WarningSegment[]> = {};
  for (const warning of warnings) {
    if (!warningsByType[warning.warningType]) {
      warningsByType[warning.warningType] = [];
    }
    warningsByType[warning.warningType].push(warning);
  }

  for (const [type, items] of Object.entries(warningsByType)) {
    const typeNames: Record<string, string> = {
      copy_paste: '📋 复制粘贴行为',
      time_anomaly: '⏰ 时序异常',
      style_change: '👤 风格突变',
      semantic_conflict: '❌ 语义矛盾',
    };
    lines.push(`### ${typeNames[type] || type}`, '');
    for (const item of items) {
      lines.push(`- ${item.description}`);
      if (item.text.length > 0) {
        lines.push(`  > "${item.text.substring(0, 100)}${item.text.length > 100 ? '...' : ''}"`);
      }
    }
    lines.push('');
  }

  return lines.join('\n');
}

// ==================== 详细分析结果 ====================

/**
 * 生成详细分析结果
 */
function generateDetailedAnalysis(report: CredibilityReport, detail: 'simple' | 'normal' | 'detailed'): string {
  const lines: string[] = [
    '---',
    '',
    '## 📈 详细分析结果',
    '',
  ];

  // 词汇分析 - 始终显示
  lines.push(generateVocabularyDetails(report.details.vocabulary));

  // 句子分析 - normal 和 detailed 显示
  if (detail !== 'simple') {
    lines.push(generateSentenceDetails(report.details.sentences));
  }

  // 时序分析 - 始终显示
  lines.push(generateTemporalDetails(report.details.temporal));

  // 跨记录比对 - detailed 显示
  if (detail === 'detailed' && report.details.crossRecord) {
    lines.push(generateCrossRecordDetails(report.details.crossRecord));
  }

  // 编辑相似度 - detailed 显示
  if (detail === 'detailed' && report.details.editSimilarity) {
    lines.push(generateEditSimilarityDetails(report.details.editSimilarity));
  }

  // 语义一致性 - normal 和 detailed 显示
  if (detail !== 'simple' && report.details.semanticConsistency) {
    lines.push(generateSemanticDetails(report.details.semanticConsistency));
  }

  return lines.join('\n');
}

// ==================== 报告页脚 ====================

/**
 * 生成报告页脚
 */
function generateReportFooter(): string {
  return [
    '---',
    '',
    '## 📝 报告说明',
    '',
    '本报告由 **病历测谎仪 (Medical Record Polygraph Detector)** 自动生成。',
    '',
    '### 评分标准',
    '',
    '- **90-100 分**: 非常可信 - 病历符合正常书写规范',
    '- **70-89 分**: 可信 - 存在轻微异常但不影响可信度',
    '- **50-69 分**: 可疑 - 检测到多项异常，建议人工复核',
    '- **50 分以下**: 高风险 - 存在明显造假嫌疑',
    '',
    '### 免责声明',
    '',
    '本工具仅供参考，不能作为法律或医学判断的唯一依据。',
    '建议结合实际情况，由专业人员进行最终判断。',
    '',
    '---',
    '',
    `*报告生成时间: ${new Date().toLocaleString('zh-CN')}*`,
  ].join('\n');
}

// ==================== 主报告生成函数 ====================

/**
 * 生成完整的 Markdown 报告
 */
export function generateMarkdownReport(
  report: CredibilityReport,
  options: {
    detail?: 'simple' | 'normal' | 'detailed';
  } = {}
): string {
  const { detail = 'normal' } = options;

  logger.debug('开始生成 Markdown 报告...');

  const sections: string[] = [];

  // 1. 报告头部
  sections.push(generateReportHeader(report));

  // 2. 评分摘要
  sections.push(generateScoreSummary(report));

  // 3. 告警信息
  sections.push(generateWarningsList(report.warnings));

  // 4. 详细分析
  sections.push(generateDetailedAnalysis(report, detail));

  // 5. 报告页脚
  sections.push(generateReportFooter());

  const markdown = sections.join('\n');
  logger.debug('Markdown 报告生成完成');

  return markdown;
}

/**
 * 将 Markdown 报告写入文件
 */
export async function writeMarkdownReport(
  report: CredibilityReport,
  outputPath: string,
  options: {
    detail?: 'simple' | 'normal' | 'detailed';
  } = {}
): Promise<void> {
  const markdown = generateMarkdownReport(report, options);

  // 使用动态 import 避免顶层 await 问题
  const fs = await import('fs/promises');
  await fs.writeFile(outputPath, markdown, 'utf-8');

  logger.info(`报告已保存到: ${outputPath}`);
}

export default {
  generateMarkdownReport,
  writeMarkdownReport,
};
