import type { FeedEntry } from './types';
import { parseFeed as parseRssFeed } from 'htmlparser2';
import { sha1 } from './util';

export async function parseFeed(content: string): Promise<{
  title: string;
  entries: FeedEntry[];
}> {
  try {
    const feed = parseRssFeed(content);
    
    if (!feed) {
      throw new Error('Failed to parse feed: Invalid feed format');
    }

    const title = feed.title || 'Unknown Feed';
    const entries: FeedEntry[] = [];

    if (feed.items) {
      for (const item of feed.items) {
        const itemTitle = item.title || '';
        const link = item.link || '';
        
        if (itemTitle && link) {
          entries.push({
            guid: item.id || undefined,
            title: itemTitle,
            link,
            publishedAt: item.pubDate ? new Date(item.pubDate).toISOString() : undefined,
            description: item.description || undefined,
          });
        }
      }
    }

    return { title, entries };
  } catch (error) {
    throw new Error(`Failed to parse feed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

export async function getEntryId(entry: FeedEntry): Promise<string> {
  if (entry.guid) {
    return entry.guid;
  }
  
  if (entry.link) {
    return entry.link;
  }

  const hashInput = `${entry.title}:${entry.publishedAt || ''}`;
  return await sha1(hashInput);
}

export function sortEntriesByDate(entries: FeedEntry[]): FeedEntry[] {
  return entries.sort((a, b) => {
    if (!a.publishedAt && !b.publishedAt) return 0;
    if (!a.publishedAt) return 1;
    if (!b.publishedAt) return -1;
    return new Date(a.publishedAt).getTime() - new Date(b.publishedAt).getTime();
  });
}