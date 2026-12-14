import type { Express, Request, Response } from 'express';
import type { SpotifyPlaylistSummary, SpotifyTrackSummary } from '../game/musicCatalog.ts';

const YT_LIST_ID_RE = /^[A-Za-z0-9_-]{6,80}$/;
const YT_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .trim();
}

function extractXmlTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = re.exec(block);
  return m?.[1] ? decodeXmlEntities(m[1]) : '';
}

function extractAttr(block: string, tag: string, attr: string): string {
  const re = new RegExp(`<${tag}[^>]*\\b${attr}=["']([^"']+)["'][^>]*>`, 'i');
  const m = re.exec(block);
  return m?.[1] ? decodeXmlEntities(m[1]) : '';
}

function sanitizeHttpsUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^https:\/\//i.test(trimmed)) return null;
  return trimmed.slice(0, 400);
}

interface ParsedFeedResult {
  title: string;
  author: string;
  tracks: SpotifyTrackSummary[];
}

function parseYouTubePlaylistFeed(xml: string, listTitleFallback: string): ParsedFeedResult | null {
  if (!xml || !xml.includes('<feed')) return null;

  // Strip entries first so header <title>/<author> belongs to the feed, not first video
  const firstEntryIdx = xml.indexOf('<entry>');
  const headerXml = firstEntryIdx >= 0 ? xml.slice(0, firstEntryIdx) : xml;

  const feedTitle = extractXmlTag(headerXml, 'title') || listTitleFallback;
  const feedAuthorBlock = /<author>([\s\S]*?)<\/author>/i.exec(headerXml)?.[1] || '';
  const feedAuthor = extractXmlTag(feedAuthorBlock, 'name') || 'YouTube Music';

  const tracks: SpotifyTrackSummary[] = [];
  const entryRe = /<entry>([\s\S]*?)<\/entry>/gi;
  let match: RegExpExecArray | null;
  while ((match = entryRe.exec(xml)) !== null && tracks.length < 30) {
    const entry = match[1];
    const videoId = extractXmlTag(entry, 'yt:videoId');
    if (!YT_VIDEO_ID_RE.test(videoId)) continue;
    const title = extractXmlTag(entry, 'title') || `Track ${tracks.length + 1}`;
    const authorBlock = /<author>([\s\S]*?)<\/author>/i.exec(entry)?.[1] || '';
    const artist = extractXmlTag(authorBlock, 'name') || feedAuthor || 'YouTube Music';
    const thumb =
      sanitizeHttpsUrl(extractAttr(entry, 'media:thumbnail', 'url')) ||
      `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

    tracks.push({
      id: `ytv_${videoId}`,
      uri: `https://music.youtube.com/watch?v=${videoId}`,
      name: title.slice(0, 160),
      artist: artist.slice(0, 140),
      album: feedTitle.slice(0, 140) || 'YouTube Music',
      albumArt: thumb,
      durationMs: 0,
      previewUrl: null,
      provider: 'ytmusic',
      videoId,
    });
  }

  return {
    title: feedTitle,
    author: feedAuthor,
    tracks,
  };
}

export function registerYtMusicRoutes(app: Express): void {
  // SSRF-safe YouTube / YouTube Music public playlist & track metadata resolver (no OAuth or API key needed)
  app.get('/api/ytmusic/playlist', async (req: Request, res: Response) => {
    const rawListId = typeof req.query.listId === 'string' ? req.query.listId.trim() : '';
    const rawVideoId = typeof req.query.videoId === 'string' ? req.query.videoId.trim() : '';

    const listId = YT_LIST_ID_RE.test(rawListId) ? rawListId : '';
    const videoId = YT_VIDEO_ID_RE.test(rawVideoId) ? rawVideoId : '';

    if (!listId && !videoId) {
      res.status(400).json({ error: 'Valid YouTube Music playlist ID or video ID is required.' });
      return;
    }

    const id = listId ? `ytm_${listId}` : `ytv_${videoId}`;
    const canonicalUrl = listId
      ? `https://www.youtube.com/playlist?list=${encodeURIComponent(listId)}`
      : `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
    const ytMusicUri = listId
      ? `https://music.youtube.com/playlist?list=${encodeURIComponent(listId)}`
      : `https://music.youtube.com/watch?v=${encodeURIComponent(videoId)}`;

    const fallbackName = listId
      ? `YT Music Playlist (${listId.slice(0, 8)})`
      : `YT Music Track (${videoId})`;

    let name = fallbackName;
    let ownerName = 'YouTube Music';
    let imageUrl: string | null = videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null;
    let tracks: SpotifyTrackSummary[] = [];

    try {
      const feedPromise = listId
        ? fetch(`https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(listId)}`, {
            signal: AbortSignal.timeout(5500),
          })
            .then((r) => (r.ok ? r.text() : ''))
            .catch(() => '')
        : Promise.resolve('');

      const oembedTarget =
        listId && videoId
          ? `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&list=${encodeURIComponent(listId)}`
          : canonicalUrl;
      const oembedPromise = fetch(
        `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(oembedTarget)}`,
        { signal: AbortSignal.timeout(5500) }
      )
        .then((r) => (r.ok ? (r.json() as Promise<{ title?: string; author_name?: string; thumbnail_url?: string }>) : null))
        .catch(() => null);

      const [feedXml, oembed] = await Promise.all([feedPromise, oembedPromise]);

      if (oembed) {
        if (typeof oembed.title === 'string' && oembed.title.trim()) {
          name = oembed.title.trim().slice(0, 160);
        }
        if (typeof oembed.author_name === 'string' && oembed.author_name.trim()) {
          ownerName = oembed.author_name.trim().slice(0, 120);
        }
        const oemThumb = sanitizeHttpsUrl(oembed.thumbnail_url);
        if (oemThumb) {
          imageUrl = oemThumb;
        }
      }

      if (feedXml) {
        const parsedFeed = parseYouTubePlaylistFeed(feedXml, fallbackName);
        if (parsedFeed) {
          if (parsedFeed.title && name === fallbackName) {
            name = parsedFeed.title.slice(0, 160);
          }
          if (parsedFeed.author && ownerName === 'YouTube Music') {
            ownerName = parsedFeed.author.slice(0, 120);
          }
          tracks = parsedFeed.tracks;
          if (!imageUrl && tracks[0]?.albumArt) {
            imageUrl = tracks[0].albumArt;
          }
        }
      }

      // Single video link without playlist tracks: include track itself so detail view can replay it
      if (!listId && videoId && tracks.length === 0) {
        tracks = [
          {
            id: `ytv_${videoId}`,
            uri: ytMusicUri,
            name,
            artist: ownerName,
            album: 'YouTube Music',
            albumArt: imageUrl,
            durationMs: 0,
            previewUrl: null,
            provider: 'ytmusic',
            videoId,
          },
        ];
      }
    } catch {
      // Return safe fallback metadata
    }

    const playlist: SpotifyPlaylistSummary = {
      id,
      uri: ytMusicUri,
      name,
      trackCount: tracks.length,
      imageUrl,
      ownerName,
      provider: 'ytmusic',
      ...(listId ? { listId } : {}),
      ...(videoId || tracks[0]?.videoId ? { videoId: videoId || tracks[0]?.videoId } : {}),
    };

    res.json({ playlist, tracks });
  });
}
