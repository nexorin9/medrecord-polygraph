import chalk from 'chalk';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface Logger {
  debug: (message: string, ...args: unknown[]) => void;
  info: (message: string, ...args: unknown[]) => void;
  warn: (message: string, ...args: unknown[]) => void;
  error: (message: string, ...args: unknown[]) => void;
}

const DEBUG = chalk.gray('[DEBUG]');
const INFO = chalk.blue('[INFO]');
const WARN = chalk.yellow('[WARN]');
const ERROR = chalk.red('[ERROR]');

function formatMessage(level: LogLevel, message: string, args: unknown[]): string {
  const timestamp = chalk.gray(new Date().toISOString());
  const levelTag = level === 'debug' ? DEBUG : level === 'info' ? INFO : level === 'warn' ? WARN : ERROR;
  const rest = args.length > 0 ? ' ' + args.map(a => String(a)).join(' ') : '';
  return `${timestamp} ${levelTag} ${message}${rest}`;
}

export const logger: Logger = {
  debug(message: string, ...args: unknown[]): void {
    if (process.env.DEBUG === 'true' || process.env.DEBUG === '1') {
      console.log(formatMessage('debug', message, args));
    }
  },
  info(message: string, ...args: unknown[]): void {
    console.log(formatMessage('info', message, args));
  },
  warn(message: string, ...args: unknown[]): void {
    console.warn(formatMessage('warn', message, args));
  },
  error(message: string, ...args: unknown[]): void {
    console.error(formatMessage('error', message, args));
  }
};

export default logger;
