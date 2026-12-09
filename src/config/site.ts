export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://mastervoca.vn'
).replace(/\/$/, '');

export const SITE_NAME = 'MasterVoca';

export const MS_STORE_PRODUCT_ID = '9NNJ9VXMGX2B';

export const MS_STORE_URL = `https://apps.microsoft.com/detail/${MS_STORE_PRODUCT_ID}`;

export function buildStoreUrl(cid: string): string {
  const params = new URLSearchParams({
    hl: 'vi-vn',
    gl: 'VN',
    cid,
  });
  return `${MS_STORE_URL}?${params.toString()}`;
}

export function buildSiteUrl(
  path: string,
  utm?: Record<string, string>,
): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(normalizedPath, `${SITE_URL}/`);

  if (utm) {
    for (const [key, value] of Object.entries(utm)) {
      if (value !== '') {
        url.searchParams.set(key, value);
      }
    }
  }

  return url.toString();
}
