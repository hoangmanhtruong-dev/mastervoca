// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CURRICULUM_HUBS } from '@/config/curriculum';
import {
  MS_STORE_PRODUCT_ID,
  MS_STORE_URL,
  SITE_NAME,
  SITE_URL,
  buildSiteUrl,
  buildStoreUrl,
} from '@/config/site';
import robots, { dynamic as robotsDynamic } from '@/app/robots';
import sitemap, { dynamic as sitemapDynamic } from '@/app/sitemap';
import manifest, { dynamic as manifestDynamic } from '@/app/manifest';
import { JsonLd, buildRootJsonLd } from '@/components/seo/JsonLd';
import { PwaRegister } from '@/components/pwa/PwaRegister';
import {
  getAllGamesSeo,
  getAllTopicsSeo,
  getAllWordsSeo,
} from '@/lib/seo/catalog';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
  delete (window as unknown as Record<string, unknown>).__TAURI__;
});

describe('site config', () => {
  it('exports canonical brand and store constants', () => {
    expect(SITE_NAME).toBe('MasterVoca');
    expect(SITE_URL).toMatch(/^https?:\/\/[^/]+$/);
    expect(MS_STORE_PRODUCT_ID).toBe('9NNJ9VXMGX2B');
    expect(MS_STORE_URL).toBe(
      'https://apps.microsoft.com/detail/9NNJ9VXMGX2B',
    );
  });

  it('builds Microsoft Store URL with hl=vi-vn, gl=VN, and cid', () => {
    const url = new URL(buildStoreUrl('web_hero'));
    expect(`${url.origin}${url.pathname}`).toBe(MS_STORE_URL);
    expect(url.searchParams.get('hl')).toBe('vi-vn');
    expect(url.searchParams.get('gl')).toBe('VN');
    expect(url.searchParams.get('cid')).toBe('web_hero');
  });

  it('builds site URL with normalized path and optional UTM params', () => {
    expect(buildSiteUrl('/')).toBe(`${SITE_URL}/`);
    expect(buildSiteUrl('privacy/')).toBe(`${SITE_URL}/privacy/`);

    const withUtm = new URL(
      buildSiteUrl('/terms/', {
        utm_source: 'share',
        utm_medium: 'web',
        utm_campaign: 'kids',
      }),
    );
    expect(`${withUtm.origin}${withUtm.pathname}`).toBe(`${SITE_URL}/terms/`);
    expect(withUtm.searchParams.get('utm_source')).toBe('share');
    expect(withUtm.searchParams.get('utm_medium')).toBe('web');
    expect(withUtm.searchParams.get('utm_campaign')).toBe('kids');
  });
});

describe('robots()', () => {
  it('uses force-static and allows / with sitemap reference', () => {
    expect(robotsDynamic).toBe('force-static');
    const result = robots();
    expect(result.sitemap).toBe(`${SITE_URL}/sitemap.xml`);
    const rules = Array.isArray(result.rules) ? result.rules[0] : result.rules;
    expect(rules.userAgent).toBe('*');
    expect(rules.allow).toBe('/');
  });
});

describe('sitemap()', () => {
  it('uses force-static and returns full programmatic SEO sitemap with trailing-slash URLs', () => {
    expect(sitemapDynamic).toBe('force-static');
    const topics = getAllTopicsSeo();
    const games = getAllGamesSeo();
    const words = getAllWordsSeo();

    const entries = sitemap();
    const urls = entries.map((e) => e.url);
    const urlSet = new Set(urls);

    expect(urls.length).toBe(7 + CURRICULUM_HUBS.length + topics.length + games.length + words.length);
    expect(urlSet.size).toBe(urls.length);
    expect(urls.length).toBeGreaterThanOrEqual(1450);

    expect(urlSet.has(`${SITE_URL}/`)).toBe(true);
    expect(urlSet.has(`${SITE_URL}/tu-vung/`)).toBe(true);
    expect(urlSet.has(`${SITE_URL}/chuong-trinh/`)).toBe(true);
    expect(urlSet.has(`${SITE_URL}/tro-choi/`)).toBe(true);
    expect(urlSet.has(`${SITE_URL}/tu-dien/`)).toBe(true);
    expect(urlSet.has(`${SITE_URL}/privacy/`)).toBe(true);
    expect(urlSet.has(`${SITE_URL}/terms/`)).toBe(true);

    expect(urlSet.has(`${SITE_URL}/chuong-trinh/${CURRICULUM_HUBS[0].slug}/`)).toBe(true);
    expect(urlSet.has(`${SITE_URL}/tu-vung/${topics[0].slug}/`)).toBe(true);
    expect(urlSet.has(`${SITE_URL}/tro-choi/${games[0].slug}/`)).toBe(true);
    expect(urlSet.has(`${SITE_URL}/tu-dien/${words[0].slug}/`)).toBe(true);

    for (const url of urls) {
      expect(url.endsWith('/')).toBe(true);
    }
  });
});

describe('manifest()', () => {
  it('uses force-static and returns valid PWA manifest fields', () => {
    expect(manifestDynamic).toBe('force-static');
    const m = manifest();
    expect(m.short_name).toBe('MasterVoca');
    expect(m.name).toContain('MasterVoca');
    expect(m.start_url).toBe('/?source=pwa');
    expect(m.display).toBe('standalone');
    expect(m.lang).toBe('vi');

    const iconSrcs = (m.icons ?? []).map((i) => i.src);
    expect(iconSrcs).toContain('/icons/icon-192.png');
    expect(iconSrcs).toContain('/icons/icon-512.png');
  });
});

describe('JsonLd', () => {
  it('buildRootJsonLd includes EducationalApplication (0-10 age, 0 VND) and Organization', () => {
    const data = buildRootJsonLd();
    expect(data['@context']).toBe('https://schema.org');
    const graph = data['@graph'] as Array<Record<string, unknown>>;
    expect(Array.isArray(graph)).toBe(true);

    const app = graph.find((node) => node['@type'] === 'EducationalApplication');
    expect(app).toBeDefined();
    expect(app?.name).toBe('MasterVoca');

    const audience = app?.audience as Record<string, unknown>;
    expect(audience?.suggestedMinAge).toBe(0);
    expect(audience?.suggestedMaxAge).toBe(10);

    const offers = app?.offers as Record<string, unknown>;
    expect(offers?.price).toBe('0');
    expect(offers?.priceCurrency).toBe('VND');

    const org = graph.find((node) => node['@type'] === 'Organization');
    expect(org).toBeDefined();
    expect(org?.alternateName).toBe('MasterVoca');
  });

  it('renders a valid application/ld+json script tag', () => {
    const { container } = render(React.createElement(JsonLd));
    const script = container.querySelector('script[type="application/ld+json"]');
    expect(script).not.toBeNull();
    const parsed = JSON.parse(script?.textContent ?? '{}');
    expect(parsed['@context']).toBe('https://schema.org');
    expect(Array.isArray(parsed['@graph'])).toBe(true);
  });
});

describe('PwaRegister', () => {
  it('registers /sw.js on web browsers when not in Tauri', () => {
    const register = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { register },
    });

    render(React.createElement(PwaRegister));
    expect(register).toHaveBeenCalledWith('/sw.js', { scope: '/' });
  });

  it('skips registration when running inside Tauri', () => {
    const register = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { register },
    });
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};

    render(React.createElement(PwaRegister));
    expect(register).not.toHaveBeenCalled();
  });
});

describe('static SEO & PWA assets', () => {
  it('has required icons, OG image, and service worker on disk', () => {
    const root = process.cwd();
    const requiredFiles = [
      'public/sw.js',
      'public/icons/icon-192.png',
      'public/icons/icon-512.png',
      'public/icons/apple-touch-icon.png',
      'public/og/default.png',
    ];
    for (const rel of requiredFiles) {
      const full = path.join(root, rel);
      expect(fs.existsSync(full), `Missing ${rel}`).toBe(true);
      expect(fs.statSync(full).size).toBeGreaterThan(0);
    }
  });
});
