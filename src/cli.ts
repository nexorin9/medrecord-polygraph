/**
 * CLI 参数解析模块
 * Medical Record Polygraph Detector - CLI Argument Parsing
 */

import { Command } from 'commander';
import type { CliOptions } from './types.js';
import { logger } from './logger.js';

export function createCli(): Command {
  const program = new Command();

  program
    .name('medrecord-polygraph')
    .description('用文本风格分析、时序异常检测和LLM语义一致性检测，发现电子病历中的伪造内容')
    .version('1.0.0')
    .option('-i, --input <path>', '输入文件或目录路径（支持 JSON 格式）', '')
    .option('-o, --output <path>', '输出文件路径')
    .option('-f, --format <format>', '输出格式: md 或 json', 'md')
    .option('-d, --detail <level>', '详细程度: simple, normal 或 detailed', 'normal')
    .option('--no-llm', '跳过 LLM 语义分析')
    .option('-v, --verbose', '显示详细日志')
    .option('-t, --threshold <score>', '可信度阈值（0-100）', undefined);

  return program;
}

export function parseCliOptions(program: Command): CliOptions {
  const opts = program.opts();

  const format = opts.format as 'md' | 'json';
  if (format !== 'md' && format !== 'json') {
    logger.error('格式必须为 md 或 json');
    process.exit(1);
  }

  const detail = opts.detail as 'simple' | 'normal' | 'detailed';
  if (!['simple', 'normal', 'detailed'].includes(detail)) {
    logger.error('详细程度必须为 simple, normal 或 detailed');
    process.exit(1);
  }

  if (!opts.input) {
    logger.error('缺少必需参数 --input');
    logger.info('使用 --help 查看帮助');
    process.exit(1);
  }

  const cliOptions: CliOptions = {
    input: opts.input,
    output: opts.output,
    format,
    detail,
    noLlm: !opts.llm,
    verbose: opts.verbose,
    threshold: opts.threshold !== undefined ? Number(opts.threshold) : undefined,
  };

  if (cliOptions.threshold !== undefined) {
    if (isNaN(cliOptions.threshold) || cliOptions.threshold < 0 || cliOptions.threshold > 100) {
      logger.error('阈值必须在 0-100 之间');
      process.exit(1);
    }
  }

  return cliOptions;
}

export { program } from 'commander';
