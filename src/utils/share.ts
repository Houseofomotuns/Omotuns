export const STORE_SHARE_URL = 'https://houseofomotuns.com';

export function buildProductShareText(product: { name: string; price: number }): string {
  const formattedPrice = Math.max(0, Number(product.price) || 0).toLocaleString('en-NG');
  return `${product.name} - NGN ${formattedPrice} Shop here: ${STORE_SHARE_URL}`;
}

export async function copyShareTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const tempInput = document.createElement('textarea');
    tempInput.value = text;
    tempInput.style.position = 'fixed';
    tempInput.style.opacity = '0';
    document.body.appendChild(tempInput);
    tempInput.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(tempInput);
    return ok;
  } catch {
    return false;
  }
}

export async function triggerProductShare(
  product: { name: string; price: number },
  showToast: (text: string, tone?: 'success' | 'error' | 'info') => void
): Promise<void> {
  const shareText = buildProductShareText(product);

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ text: shareText });
      return;
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
    }
  }

  const copied = await copyShareTextToClipboard(shareText);
  if (copied) {
    showToast('Copied to clipboard', 'success');
  } else {
    showToast('Could not copy share text', 'error');
  }
}
