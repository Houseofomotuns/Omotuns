export type ParsedVideo =
  | {
      kind: 'mp4';
      src: string;
      originalUrl: string;
    }
  | {
      kind: 'youtube';
      id: string;
      embedUrl: string;
      originalUrl: string;
    }
  | {
      kind: 'tiktok';
      id: string;
      embedUrl: string;
      originalUrl: string;
    }
  | {
      kind: 'instagram';
      id: string;
      embedUrl: string;
      originalUrl: string;
    }
  | {
      kind: 'external';
      platform: string;
      originalUrl: string;
    };

export function parseProductVideo(rawUrl?: string | null): ParsedVideo | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;

  // YouTube: watch?v=, youtu.be/, shorts/, embed/
  const ytMatch = trimmed.match(
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,20})/i
  );
  if (ytMatch?.[1]) {
    const id = ytMatch[1];
    return {
      kind: 'youtube',
      id,
      embedUrl: `https://www.youtube.com/embed/${id}?autoplay=1&mute=1&playsinline=1&loop=1&playlist=${id}&enablejsapi=1&rel=0`,
      originalUrl: trimmed,
    };
  }

  // TikTok: /video/<digits>
  if (/tiktok\.com/i.test(trimmed)) {
    const ttMatch = trimmed.match(/\/video\/(\d+)/i);
    if (ttMatch?.[1]) {
      const id = ttMatch[1];
      return {
        kind: 'tiktok',
        id,
        embedUrl: `https://www.tiktok.com/embed/v2/${id}`,
        originalUrl: trimmed,
      };
    }
    return {
      kind: 'external',
      platform: 'TikTok',
      originalUrl: trimmed,
    };
  }

  // Instagram: /reel/<shortcode>, /reels/<shortcode>, /p/<shortcode>, /tv/<shortcode>
  if (/instagram\.com/i.test(trimmed)) {
    const igMatch = trimmed.match(/instagram\.com\/(reel|reels|p|tv)\/([A-Za-z0-9_-]+)/i);
    if (igMatch?.[2]) {
      const kindSeg = igMatch[1].toLowerCase() === 'p' ? 'p' : 'reel';
      const id = igMatch[2];
      return {
        kind: 'instagram',
        id,
        embedUrl: `https://www.instagram.com/${kindSeg}/${id}/embed`,
        originalUrl: trimmed,
      };
    }
    return {
      kind: 'external',
      platform: 'Instagram',
      originalUrl: trimmed,
    };
  }

  return {
    kind: 'mp4',
    src: trimmed,
    originalUrl: trimmed,
  };
}
