/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';
import dotenv from 'dotenv';
dotenv.config();

// Ephemeral dev token generated once per process if RUPAK_BRIDGE_TOKEN is unset in non-production
const EPHEMERAL_DEV_BRIDGE_TOKEN = crypto.randomBytes(24).toString('hex');

export interface ServerEnv {
  PORT: number;
  NODE_ENV: string;
  GEMINI_API_KEY: string | undefined;
  APP_URL: string | undefined;
  LIVE_MODEL: string;
  FALLBACK_MODEL: string;
  DEFAULT_LIVE_MODEL: string;
  DEFAULT_TEXT_MODEL: string;
  RUPAK_BRIDGE_TOKEN: string;
  IS_BRIDGE_TOKEN_EPHEMERAL: boolean;
  DISABLE_HMR: boolean;
}

export function getServerEnv(): ServerEnv {
  const liveModel =
    process.env.LIVE_MODEL || process.env.DEFAULT_LIVE_MODEL || 'gemini-4-live';
  const fallbackModel =
    process.env.FALLBACK_MODEL || process.env.DEFAULT_TEXT_MODEL || 'gemini-4-hydrogen';
  const configuredBridgeToken = process.env.RUPAK_BRIDGE_TOKEN?.trim();

  return {
    PORT: Number(process.env.PORT) || 3000,
    NODE_ENV: process.env.NODE_ENV || 'development',
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    APP_URL: process.env.APP_URL || 'http://localhost:3000',
    LIVE_MODEL: liveModel,
    FALLBACK_MODEL: fallbackModel,
    DEFAULT_LIVE_MODEL: liveModel,
    DEFAULT_TEXT_MODEL: fallbackModel,
    RUPAK_BRIDGE_TOKEN: configuredBridgeToken || EPHEMERAL_DEV_BRIDGE_TOKEN,
    IS_BRIDGE_TOKEN_EPHEMERAL: !configuredBridgeToken,
    DISABLE_HMR: process.env.DISABLE_HMR === 'true',
  };
}

