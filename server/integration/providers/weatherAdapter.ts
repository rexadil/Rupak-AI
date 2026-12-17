/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { IntegrationAdapter } from './adapterInterface';
import {
  IntegrationCategory,
  IntegrationAuthMethod,
  IntegrationContext,
  IntegrationResult,
} from '../../../shared/types/integration';
import { ResultVerifier } from '../verification/resultVerifier';

export interface WeatherArgs {
  location?: string;
  latitude?: number;
  longitude?: number;
}

export interface WeatherReport {
  location: string;
  temperatureC: number;
  humidityPct: number;
  windSpeedKmh: number;
  weatherCode: number;
  conditionDescription: string;
  conditionBn: string;
  forecastDate: string;
}

export class WeatherAdapter implements IntegrationAdapter<WeatherArgs, WeatherReport> {
  public readonly integrationId = 'integration:weather';
  public readonly category: IntegrationCategory = 'WEATHER';
  public readonly providerId = 'open_meteo';
  public readonly displayNameBn = 'আবহাওয়া পূর্বাভাস';
  public readonly displayNameEn = 'Real-time Meteorological Data';
  public readonly authMethod: IntegrationAuthMethod = 'NONE';
  public readonly defaultTimeoutMs = 5000;
  public readonly supportedOperations = ['current_weather', 'forecast'];
  public readonly requiredPermissions = ['READ_ONLY'];

  // Geocoding dictionary for popular Bangladesh regions
  private static BANGLADESH_CITIES: Record<string, { lat: number; lon: number; nameBn: string }> = {
    dhaka: { lat: 23.8103, lon: 90.4125, nameBn: 'ঢাকা' },
    chittagong: { lat: 22.3569, lon: 91.7832, nameBn: 'চট্টগ্রাম' },
    sylhet: { lat: 24.8949, lon: 91.8687, nameBn: 'সিলেট' },
    rajshahi: { lat: 24.3745, lon: 88.6042, nameBn: 'রাজশাহী' },
    khulna: { lat: 22.8456, lon: 89.5403, nameBn: 'খুলনা' },
    barisal: { lat: 22.701, lon: 90.3535, nameBn: 'বরিশাল' },
    rangpur: { lat: 25.7439, lon: 89.2752, nameBn: 'রংপুর' },
    mymensingh: { lat: 24.7471, lon: 90.4203, nameBn: 'ময়মনসিংহ' },
    cumilla: { lat: 23.4682, lon: 91.1788, nameBn: 'কুমিল্লা' },
    coxsbazar: { lat: 21.4272, lon: 92.0058, nameBn: 'কক্সবাজার' },
  };

  public isConfigured(): boolean {
    return true; // Open-Meteo is a public open meteorological API
  }

  public getMissingCredentials(): string[] {
    return [];
  }

  public async checkHealth(): Promise<{ healthy: boolean; latencyMs: number; error?: string }> {
    const start = Date.now();
    try {
      const resp = await fetch('https://api.open-meteo.com/v1/forecast?latitude=23.8103&longitude=90.4125&current=temperature_2m', {
        signal: AbortSignal.timeout(3000),
      });
      return { healthy: resp.ok, latencyMs: Date.now() - start };
    } catch (err: any) {
      return { healthy: false, latencyMs: Date.now() - start, error: err.message };
    }
  }

  private mapWeatherCode(code: number): { en: string; bn: string } {
    if (code === 0) return { en: 'Clear sky', bn: 'পরিষ্কার আকাশ' };
    if (code === 1 || code === 2) return { en: 'Partly cloudy', bn: 'আংশিক মেঘলা' };
    if (code === 3) return { en: 'Overcast', bn: 'মেঘাচ্ছন্ন' };
    if (code >= 45 && code <= 48) return { en: 'Foggy', bn: 'কুয়াশাচ্ছন্ন' };
    if (code >= 51 && code <= 55) return { en: 'Drizzle', bn: 'ঝিরিঝিরি বৃষ্টি' };
    if (code >= 61 && code <= 65) return { en: 'Rain', bn: 'বৃষ্টি' };
    if (code >= 80 && code <= 82) return { en: 'Rain showers', bn: 'বর্ষণ' };
    if (code >= 95) return { en: 'Thunderstorm', bn: 'বজ্রঝড়' };
    return { en: 'Fair conditions', bn: 'স্বাভাবিক আবহাওয়া' };
  }

  public async execute(
    operation: string,
    args: WeatherArgs,
    context: IntegrationContext
  ): Promise<IntegrationResult<WeatherReport>> {
    const startTime = Date.now();
    const locKey = (args.location || 'dhaka').toLowerCase().replace(/[^a-z]/g, '');
    const city = WeatherAdapter.BANGLADESH_CITIES[locKey] || WeatherAdapter.BANGLADESH_CITIES.dhaka;

    const lat = args.latitude ?? city.lat;
    const lon = args.longitude ?? city.lon;
    const displayName = args.location || city.nameBn;

    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&timezone=Asia%2FDhaka`;

    try {
      const resp = await fetch(url, { signal: AbortSignal.timeout(this.defaultTimeoutMs) });
      if (!resp.ok) {
        throw new Error(`Open-Meteo returned HTTP status ${resp.status}`);
      }

      const json = await resp.json();
      const current = json.current;

      if (!current) {
        throw new Error('Missing current meteorological data in Open-Meteo response');
      }

      const weatherCondition = this.mapWeatherCode(current.weather_code ?? 0);

      const report: WeatherReport = {
        location: displayName,
        temperatureC: current.temperature_2m ?? 28,
        humidityPct: current.relative_humidity_2m ?? 65,
        windSpeedKmh: current.wind_speed_10m ?? 10,
        weatherCode: current.weather_code ?? 0,
        conditionDescription: weatherCondition.en,
        conditionBn: weatherCondition.bn,
        forecastDate: current.time || new Date().toISOString(),
      };

      return {
        success: true,
        data: report,
        provenance: ResultVerifier.createProvenance(
          'EXTERNAL_SOURCE',
          'Open-Meteo Meteorological Service',
          this.providerId,
          url,
          { coordinates: `${lat},${lon}` }
        ),
        latencyMs: Date.now() - startTime,
        retryCount: 0,
      };
    } catch (err: any) {
      return {
        success: false,
        error: `আবহাওয়া তথ্য পেতে সমস্যা হয়েছে: ${err.message}`,
        errorClass: err.name === 'TimeoutError' ? 'TIMEOUT_ERROR' : 'PROVIDER_ERROR',
        provenance: ResultVerifier.createProvenance('EXTERNAL_SOURCE', 'Open-Meteo', this.providerId, url, { isVerified: false }),
        latencyMs: Date.now() - startTime,
        retryCount: 0,
      };
    }
  }
}
