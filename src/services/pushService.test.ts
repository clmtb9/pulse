import { describe, expect, it } from 'vitest';
import { urlBase64ToUint8Array } from './pushService';

describe('urlBase64ToUint8Array', () => {
  it('decodes URL-safe base64 without padding into exact bytes', () => {
    // "Pulse-65!" -> UHVsc2UtNjUh
    const bytes = urlBase64ToUint8Array('UHVsc2UtNjUh');
    const decoded = new TextDecoder().decode(bytes);
    expect(decoded).toBe('Pulse-65!');
  });

  it('handles - and _ URL-safe characters and missing = padding', () => {
    // [251, 255, 254] -> standard base64 "+//+" -> urlsafe "-__-"
    const bytes = urlBase64ToUint8Array('-__-');
    expect(Array.from(bytes)).toEqual([251, 255, 254]);
  });
});
