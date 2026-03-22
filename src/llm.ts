/**
 * LLM API 集成模块
 * 封装与 Anthropic API 的调用，支持缓存和并发控制
 */

import axios, { AxiosInstance } from 'axios';
import crypto from 'crypto';
import { config } from 'dotenv';

// 加载环境变量
config();

/**
 * LLM 请求配置
 */
export interface LlmRequest {
  /** 提示词 */
  prompt: string;
  /** 模型名称（默认 claude-3-5-sonnet） */
  model?: string;
  /** 最大令牌数 */
  maxTokens?: number;
  /** 温度参数 */
  temperature?: number;
}

/**
 * LLM 响应结果
 */
export interface LlmResponse {
  /** 响应文本 */
  content: string;
  /** 使用的模型 */
  model: string;
  /** 消耗的令牌数 */
  usage: {
    inputTokens: number;
    outputTokens: number;
  };
  /** 缓存命中 */
  cached: boolean;
}

/**
 * LLM 错误结果
 */
export interface LlmError {
  /** 错误信息 */
  message: string;
  /** 错误类型 */
  type: 'api_error' | 'rate_limit' | 'auth_error' | 'network_error' | 'parse_error';
  /** 原始错误 */
  originalError?: Error;
}

// API 配置
const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages';
const DEFAULT_MODEL = 'claude-3-5-sonnet-20241022';
const DEFAULT_MAX_TOKENS = 1024;
const DEFAULT_TEMPERATURE = 0.7;

// 并发控制配置
const MAX_CONCURRENT_REQUESTS = 5;

// 简单内存缓存
const cache = new Map<string, { response: LlmResponse; timestamp: number }>();
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 分钟缓存

// 并发控制信号量
let currentRequests = 0;
const requestQueue: Array<() => void> = [];

/**
 * 获取 API Key
 */
function getApiKey(): string | undefined {
  return process.env.ANTHROPIC_API_KEY;
}

/**
 * 检查 API Key 是否有效
 */
export function hasApiKey(): boolean {
  const key = getApiKey();
  return Boolean(key && key.length > 0 && key !== 'your_api_key_here');
}

/**
 * 计算文本哈希（用于缓存 key）
 */
function computeHash(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex').substring(0, 32);
}

/**
 * 从缓存获取响应
 */
function getFromCache(prompt: string): LlmResponse | null {
  const key = computeHash(prompt);
  const cached = cache.get(key);
  if (cached) {
    if (Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return { ...cached.response, cached: true };
    }
    cache.delete(key);
  }
  return null;
}

/**
 * 存入缓存
 */
function setCache(prompt: string, response: LlmResponse): void {
  const key = computeHash(prompt);
  cache.set(key, { response, timestamp: Date.now() });
}

/**
 * 获取信号量（等待直到可以发起请求）
 */
async function acquireSemaphore(): Promise<void> {
  if (currentRequests < MAX_CONCURRENT_REQUESTS) {
    currentRequests++;
    return;
  }

  return new Promise<void>((resolve) => {
    requestQueue.push(() => {
      currentRequests++;
      resolve();
    });
  });
}

/**
 * 释放信号量
 */
function releaseSemaphore(): void {
  currentRequests--;
  const next = requestQueue.shift();
  if (next) {
    next();
  }
}

/**
 * 创建 HTTP 客户端
 */
function createClient(): AxiosInstance {
  const apiKey = getApiKey();
  return axios.create({
    baseURL: ANTHROPIC_API_URL,
    timeout: 60000,
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
  });
}

/**
 * 解析 API 响应
 */
function parseResponse(data: any): LlmResponse {
  if (!data || !data.content || !Array.isArray(data.content)) {
    throw new Error('Invalid API response format');
  }

  const textContent = data.content.find((c: any) => c.type === 'text');
  if (!textContent) {
    throw new Error('No text content in API response');
  }

  return {
    content: textContent.text,
    model: data.model || DEFAULT_MODEL,
    usage: {
      inputTokens: data.usage?.input_tokens || 0,
      outputTokens: data.usage?.output_tokens || 0,
    },
    cached: false,
  };
}

/**
 * 解析错误响应
 */
function parseError(error: any): LlmError {
  if (error.response) {
    const status = error.response.status;
    if (status === 401 || status === 403) {
      return {
        message: error.response.data?.error?.message || 'API 认证失败',
        type: 'auth_error',
        originalError: error,
      };
    }
    if (status === 429) {
      return {
        message: 'API 请求频率超限',
        type: 'rate_limit',
        originalError: error,
      };
    }
    return {
      message: error.response.data?.error?.message || `API 错误: ${status}`,
      type: 'api_error',
      originalError: error,
    };
  }

  if (error.request) {
    return {
      message: '网络连接失败',
      type: 'network_error',
      originalError: error,
    };
  }

  return {
    message: error.message || '未知错误',
    type: 'parse_error',
    originalError: error,
  };
}

/**
 * 调用 LLM API
 * @param request LLM 请求配置
 * @returns LLM 响应结果
 */
export async function callLlm(request: LlmRequest): Promise<LlmResponse> {
  const prompt = request.prompt;
  const model = request.model || DEFAULT_MODEL;
  const maxTokens = request.maxTokens || DEFAULT_MAX_TOKENS;
  const temperature = request.temperature || DEFAULT_TEMPERATURE;

  // 检查缓存
  const cached = getFromCache(prompt);
  if (cached) {
    return cached;
  }

  // 获取信号量
  await acquireSemaphore();

  try {
    // 检查 API Key
    if (!hasApiKey()) {
      throw {
        message: 'ANTHROPIC_API_KEY 未设置或无效',
        type: 'auth_error' as const,
      };
    }

    const client = createClient();

    const response = await client.post('', {
      model,
      max_tokens: maxTokens,
      temperature,
      messages: [
        {
          role: 'user',
          content: prompt,
        },
      ],
    });

    const llmResponse = parseResponse(response.data);
    setCache(prompt, llmResponse);
    return llmResponse;
  } catch (error: any) {
    // 如果是已知错误类型，直接抛出
    if (error.type) {
      throw error;
    }
    throw parseError(error);
  } finally {
    releaseSemaphore();
  }
}

/**
 * 调用 LLM 并返回结果或错误
 * @param request LLM 请求配置
 * @returns 成功返回 LlmResponse，失败返回 LlmError
 */
export async function callLlmSafe(request: LlmRequest): Promise<{ success: true; data: LlmResponse } | { success: false; error: LlmError }> {
  try {
    const data = await callLlm(request);
    return { success: true, data };
  } catch (error: any) {
    const llmError: LlmError = error.type ? error : parseError(error);
    return { success: false, error: llmError };
  }
}

/**
 * 清除缓存
 */
export function clearCache(): void {
  cache.clear();
}

/**
 * 获取缓存统计
 */
export function getCacheStats(): { size: number; keys: number } {
  return {
    size: cache.size,
    keys: cache.size,
  };
}

/**
 * 获取当前并发请求数
 */
export function getCurrentConcurrency(): number {
  return currentRequests;
}

/**
 * 获取 API Key 状态
 */
export function getApiKeyStatus(): { configured: boolean; masked: string } {
  const key = getApiKey();
  const configured = Boolean(key && key.length > 0 && key !== 'your_api_key_here');
  const masked = key ? `${key.substring(0, 8)}...${key.substring(key.length - 4)}` : '';
  return { configured, masked };
}

// 导出信号量常量
export { MAX_CONCURRENT_REQUESTS };
