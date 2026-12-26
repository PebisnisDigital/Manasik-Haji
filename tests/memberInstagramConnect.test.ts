import { describe, expect, it } from 'vitest';
import { instagramAuthorizationUrl } from '../src/memberThreads.ts';

describe('Instagram OAuth destination', () => {
  it('allows the verified official Instagram HTTPS hosts', () => {
    for (const host of ['instagram.com', 'www.instagram.com', 'api.instagram.com']) {
      const url = 'https://' + host + '/oauth/authorize?test=1';
      expect(instagramAuthorizationUrl(url)).toBe(url);
    }
  });
  it('rejects insecure or deceptive authorization destinations', () => {
    for (const url of [undefined, '', 'http://www.instagram.com/oauth/authorize',
      'https://instagram.com.evil.example/oauth/authorize', 'https://evil.example/@instagram.com',
      'https://evil.example@instagram.com/oauth/authorize', 'https://instagram.com:444/oauth/authorize',
      'javascript:alert(1)', '/oauth/authorize']) {
      expect(() => instagramAuthorizationUrl(url)).toThrow();
    }
  });
});
