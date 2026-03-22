#!/usr/bin/env node

/**
 * 病历测谎仪 - CLI 主入口
 * Medical Record Polygraph Detector - Main CLI Entry Point
 *
 * 整合所有模块，连接 CLI 参数解析、病历读取、分析流程和报告输出
 */

import { config } from 'dotenv';
import { readFile } from 'fs/promises';
import { join, extname, basename } from 'path';
import { readdir } from 'fs/promises';
import { existsSync } from 'fs';

// 加载环境变量
config();

// 导入所有分析模块
import { logger } from './logger.js';
import { createCli, parseCliOptions } from './cli.js';
import type { CliOptions, MedicalRecordInput, StyleFingerprint } from './types.js';

// 分析器
import { analyzeVocabulary } from './analyzers/vocabulary.js';
import { analyzeSentences } from './analyzers/sentences.js';
import { analyzeCharNgram } from './analyzers/charNgram.js';
import { generateFingerprint } from './analyzers/styleFingerprint.js';
import { analyzeTemporal } from './analyzers/temporal.js';
import { analyzeEditSimilarity } from './analyzers/editSimilarity.js';
import { analyzeSemanticConsistency } from './analyzers/semanticConsistency.js';
import { generateCrossRecordReport, groupByDoctor } from './analyzers/crossRecordCompare.js';

// 评分引擎
import { generateCredibilityReport, ScoringInput } from './scorer.js';

// 报告生成器
import { writeMarkdownReport } from './reporters/markdown.js';
import { writeJsonReport } from './reporters/json.js';

// LLM 模块
import { callLlm, hasApiKey, getApiKeyStatus } from './llm.js';

// ==================== 进度显示 ====================

/**
 * 显示进度条（简单的文字进度）
 */
function showProgress(current: number, total: number, message: string): void {
  const percent = Math.round((current / total) * 100);
  const bar = '█'.repeat(Math.floor(percent / 5)) + '░'.repeat(20 - Math.floor(percent / 5));
  logger.info(`[${bar}] ${percent}% - ${message}`);
}

// ==================== 文件读取 ====================

/**
 * 读取 JSON 文件
 */
async function readJsonFile(filePath: string): Promise<MedicalRecordInput> {
  const content = await readFile(filePath, 'utf-8');
  const parsed = JSON.parse(content);

  // 验证必需字段
  if (!parsed.id || !parsed.content) {
    throw new Error(`无效的病历格式: ${filePath}，缺少必需字段 (id, content)`);
  }

  return parsed as MedicalRecordInput;
}

/**
 * 读取目录中的所有 JSON 文件
 */
async function readDirectory(dirPath: string): Promise<MedicalRecordInput[]> {
  const entries = await readdir(dirPath, { withFileTypes: true });
  const jsonFiles = entries
    .filter(entry => entry.isFile() && extname(entry.name) === '.json')
    .map(entry => join(dirPath, entry.name));

  const records: MedicalRecordInput[] = [];

  for (const file of jsonFiles) {
    try {
      const record = await readJsonFile(file);
      records.push(record);
      logger.debug(`已读取病历文件: ${basename(file)}`);
    } catch (err) {
      logger.warn(`跳过无效文件: ${file} - ${(err as Error).message}`);
    }
  }

  return records;
}

/**
 * 加载病历数据
 */
async function loadMedicalRecords(inputPath: string): Promise<MedicalRecordInput[]> {
  if (!existsSync(inputPath)) {
    throw new Error(`输入路径不存在: ${inputPath}`);
  }

  const stats = await import('fs').then(fs => fs.promises.stat(inputPath));

  if (stats.isDirectory()) {
    return readDirectory(inputPath);
  } else if (stats.isFile() && extname(inputPath) === '.json') {
    const record = await readJsonFile(inputPath);
    return [record];
  } else {
    throw new Error(`不支持的文件类型: ${inputPath}，仅支持 .json 文件`);
  }
}

// ==================== 分析流程 ====================

/**
 * 分析单条病历的风格特征
 */
function analyzeRecordStyle(record: MedicalRecordInput): {
  vocabulary: ReturnType<typeof analyzeVocabulary>;
  sentences: ReturnType<typeof analyzeSentences>;
  charNgram: ReturnType<typeof analyzeCharNgram>;
  fingerprint: StyleFingerprint;
} {
  logger.debug(`分析病历风格: ${record.id}`);

  // 1. 词汇分析
  const vocabulary = analyzeVocabulary(record.content);

  // 2. 句子分析
  const sentences = analyzeSentences(record.content);

  // 3. 字符级 N-gram 分析
  const charNgram = analyzeCharNgram(record.content);

  // 4. 生成风格指纹
  const fingerprint = generateFingerprint(vocabulary, sentences, charNgram);

  return { vocabulary, sentences, charNgram, fingerprint };
}

/**
 * 生成 LLM 调用器（带错误处理）
 */
async function createLlmCaller(noLlm: boolean): Promise<((prompt: string, system?: string) => Promise<{ content: string; error?: string }>) | undefined> {
  if (noLlm) {
    return undefined;
  }

  if (!hasApiKey()) {
    logger.warn('ANTHROPIC_API_KEY 未设置，LLM 语义分析将被跳过');
    return undefined;
  }

  const { configured, masked } = getApiKeyStatus();
  if (configured) {
    logger.info(`LLM API Key: ${masked}`);
  }

  return async (prompt: string, _system?: string) => {
    try {
      const response = await callLlm({ prompt });
      return { content: response.content };
    } catch (err) {
      const error = err as Error;
      return { content: '', error: error.message };
    }
  };
}

/**
 * 分析单条病历
 */
async function analyzeRecord(
  record: MedicalRecordInput,
  llmCaller: ((prompt: string, system?: string) => Promise<{ content: string; error?: string }>) | undefined,
  fingerprintMap: Map<string, StyleFingerprint>,
  allRecords: MedicalRecordInput[]
): Promise<ScoringInput & { fingerprint: StyleFingerprint }> {
  const startTime = Date.now();

  // 1. 风格分析
  const { vocabulary, sentences, charNgram, fingerprint } = analyzeRecordStyle(record);
  fingerprintMap.set(record.id, fingerprint);

  // 2. 时序分析
  logger.debug(`分析病历时序: ${record.id}`);
  const temporal = analyzeTemporal(record);

  // 3. 编辑相似度分析（如果有版本历史）
  logger.debug(`分析编辑相似度: ${record.id}`);
  const editSimilarity = analyzeEditSimilarity(record);

  // 4. 语义一致性分析（如果 LLM 可用）
  let semanticConsistency;
  if (llmCaller) {
    logger.debug(`分析语义一致性: ${record.id}`);
    semanticConsistency = await analyzeSemanticConsistency(record, llmCaller);
  }

  const elapsed = Date.now() - startTime;
  logger.debug(`病历 ${record.id} 分析完成，耗时 ${elapsed}ms`);

  return {
    vocabulary,
    sentences,
    temporal,
    editSimilarity,
    semanticConsistency,
    fingerprint,
  };
}

/**
 * 跨记录比对
 */
function analyzeCrossRecord(
  records: MedicalRecordInput[],
  fingerprintMap: Map<string, StyleFingerprint>
) {
  // 按医生分组
  const doctorGroups = groupByDoctor(records, fingerprintMap);

  // 如果有多个医生的多份病历，进行跨记录比对
  let crossRecordResult;
  if (doctorGroups.size > 0) {
    logger.debug('进行跨记录风格比对...');
    crossRecordResult = generateCrossRecordReport(records, fingerprintMap);
  }

  return crossRecordResult;
}

// ==================== 主函数 ====================

/**
 * 主入口函数
 */
async function main() {
  const program = createCli();
  program.parse(process.argv);

  // 如果没有参数，显示帮助
  if (process.argv.length === 2) {
    program.help();
    return;
  }

  const options = parseCliOptions(program);

  // 设置日志级别
  if (options.verbose) {
    process.env.DEBUG = 'true';
  }

  logger.info('病历测谎仪 (Medical Record Polygraph Detector) v1.0.0');
  logger.info('='.repeat(50));

  try {
    // 1. 加载病历数据
    logger.info(`读取病历: ${options.input}`);
    const records = await loadMedicalRecords(options.input);
    logger.info(`共加载 ${records.length} 条病历`);

    if (records.length === 0) {
      logger.error('未找到有效的病历数据');
      process.exit(1);
    }

    // 2. 创建 LLM 调用器
    const llmCaller = await createLlmCaller(options.noLlm);

    // 3. 逐条分析病历
    const fingerprintMap = new Map<string, StyleFingerprint>();
    const scoringInputs: Array<{
      record: MedicalRecordInput;
      input: ScoringInput;
      fingerprint: StyleFingerprint;
    }> = [];

    for (let i = 0; i < records.length; i++) {
      const record = records[i];
      showProgress(i + 1, records.length, `分析病历: ${record.id}`);

      const result = await analyzeRecord(record, llmCaller, fingerprintMap, records);

      scoringInputs.push({
        record,
        input: {
          vocabulary: result.vocabulary,
          sentences: result.sentences,
          temporal: result.temporal,
          editSimilarity: result.editSimilarity,
          semanticConsistency: result.semanticConsistency,
        },
        fingerprint: result.fingerprint,
      });
    }

    // 4. 跨记录比对
    const crossRecordResult = analyzeCrossRecord(records, fingerprintMap);

    // 5. 生成报告
    logger.info('生成可信度评分报告...');

    const reports = scoringInputs.map(({ record, input }) => {
      const startTime = Date.now();

      // 添加跨记录比对结果
      const scoringInput: ScoringInput = {
        ...input,
        crossRecord: crossRecordResult,
      };

      const report = generateCredibilityReport(record, scoringInput, Date.now() - startTime);
      return report;
    });

    // 6. 输出报告
    if (options.output) {
      if (options.format === 'md') {
        // Markdown 报告
        for (let i = 0; i < reports.length; i++) {
          const report = reports[i];
          const outputPath = reports.length === 1
            ? options.output
            : options.output.replace(/(\.[^.]+)$/, `_${report.recordId}$1`);

          await writeMarkdownReport(report, outputPath, { detail: options.detail });
        }
      } else {
        // JSON 报告
        for (let i = 0; i < reports.length; i++) {
          const report = reports[i];
          const outputPath = reports.length === 1
            ? options.output
            : options.output.replace(/(\.[^.]+)$/, `_${report.recordId}$1`);

          await writeJsonReport(report, outputPath, { detail: options.detail });
        }
      }
    } else {
      // 无输出路径时输出到控制台（仅支持单报告）
      if (reports.length === 1) {
        if (options.format === 'md') {
          const { generateMarkdownReport } = await import('./reporters/markdown.js');
          console.log(generateMarkdownReport(reports[0], { detail: options.detail }));
        } else {
          const { generateJsonReport } = await import('./reporters/json.js');
          console.log(generateJsonReport(reports[0], { detail: options.detail }));
        }
      } else {
        logger.warn('多报告模式，请指定 --output 路径');
      }
    }

    // 7. 输出摘要
    logger.info('='.repeat(50));
    logger.info('分析完成！');

    for (const report of reports) {
      const emoji = report.level === '非常可信' ? '✅' :
                    report.level === '可信' ? '⚠️' :
                    report.level === '可疑' ? '⚠️' : '🚨';
      logger.info(`${emoji} ${report.recordId}: ${report.overallScore}/100 (${report.level})`);
    }

  } catch (err) {
    logger.error(`分析失败: ${(err as Error).message}`);
    if (options.verbose) {
      console.error(err);
    }
    process.exit(1);
  }
}

// 执行主函数
main().catch(err => {
  logger.error(`未捕获的错误: ${err}`);
  process.exit(1);
});
