function cleanBaseUrl(value, fallback) {
  const url = typeof value === 'string' ? value.trim() : '';
  return (url || fallback).replace(/\/+$/, '');
}

export const ONTIME_BASE_URL = cleanBaseUrl(process.env.EXPO_PUBLIC_ONTIME_BASE_URL, 'https://duotrio.stei.fun/api');

export const INTEGRATION_BASE_URL = cleanBaseUrl(process.env.EXPO_PUBLIC_INTEGRATION_BASE_URL, '');

export const ONTIME_TIMEOUT_MS = 10000;
export const INTEGRATION_TIMEOUT_MS = 20000;
export const PLACES_TIMEOUT_MS = 55000;

export const BASE_URL = ONTIME_BASE_URL;
export const REQUEST_TIMEOUT_MS = ONTIME_TIMEOUT_MS;

export const APP_VERSION = '1.0.0';
