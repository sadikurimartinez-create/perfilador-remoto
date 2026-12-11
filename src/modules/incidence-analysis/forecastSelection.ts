import type {ExecutionSpec} from './executionTypes';
export function forecastsFor(spec:ExecutionSpec){const result=[...(spec.forecasts||[])];if(spec.forecast&&!result.some(f=>f.sourceId===spec.forecast!.sourceId))result.unshift(spec.forecast);return result;}
