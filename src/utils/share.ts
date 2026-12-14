import { SUPABASE_URL } from '../lib/supabase';

const DEFAULT_CANONICAL_ORIGIN = 'https://houseofomotuns.com';

export function getProductSharePreviewUrl(productId: string): string {
  const encodedId = encodeURIComponent(productId);
  const env = (import.meta as { env?: Record<string, string | undefined> }).env || {};

  const explicitPreviewBase = (env.VITE_SHARE_PREVIEW_URL || '').trim().replace(/\/+$/, '');
  if (explicitPreviewBase && !explicitPreviewBase.includes('YOUR-PROJECT')) {
    return `${explicitPreviewBase}?id=${encodedId}`;
  }

  const supabaseBase = SUPABASE_URL.trim().replace(/\/+$/, '');
  if (supabaseBase && !supabaseBase.includes('YOUR-PROJECT')) {
    return `${supabaseBase}/functions/v1/share-preview?id=${encodedId}`;
  }

  if (typeof window !== 'undefined' && window.location.origin) {
    const origin = window.location.origin;
    if (origin.includes('houseofomotuns.com') || origin.includes('netlify.app')) {
      return `${DEFAULT_CANONICAL_ORIGIN}/share-preview?id=${encodedId}`;
    }
    return `${origin}/share-preview?id=${encodedId}`;
  }

  return `${DEFAULT_CANONICAL_ORIGIN}/share-preview?id=${encodedId}`;
}

export async function copyShareUrlToClipboard(url: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(url);
      return true;
    }
    const tempInput = document.createElement('input');
    tempInput.value = url;
    document.body.appendChild(tempInput);
    tempInput.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(tempInput);
    return ok;
  } catch {
    return false;
  }
}

export function isMobileShareDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  return (
    window.matchMedia('(pointer: coarse)').matches ||
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
  );
}

export async function triggerProductShare(
  productId: string,
  showToast: (text: string, tone?: 'success' | 'error' | 'info') => void
): Promise<string> {
  const shareLink = getProductSharePreviewUrl(productId);

  if (isMobileShareDevice() && typeof navigator.share === 'function') {
    try {
      await navigator.share({ url: shareLink });
      return shareLink;
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return shareLink;
      }
    }
  }

  const copied = await copyShareUrlToClipboard(shareLink);
  if (copied) {
    showToast('Link copied', 'success');
  } else {
    showToast('Could not copy link', 'error');
  }
  return shareLink;
}
