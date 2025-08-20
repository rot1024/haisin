import type { Env, FeedMeta } from './types';
import { createInteractionResponse } from './discord';
import {
  findFeedByUrl,
  findFeedByTitle,
  findFeedById,
  getFeedMeta,
  saveFeedMeta,
  addFeedToLists,
  createUrlIndex,
  createTitleIndex,
  deleteFeedCompletely,
  getAllChannelFeeds,
  getChannelFeedIds,
} from './kv';
import { generateId, normalizeUrl, getISOString, normalizeTitle } from './util';

export async function handleFeedCommand(
  env: Env,
  channelId: string,
  arg: string
): Promise<Response> {
  const trimmedArg = arg.trim();

  if (!trimmedArg || trimmedArg === 'list') {
    return await handleListFeeds(env, channelId);
  }

  if (trimmedArg === 'help') {
    return handleHelp();
  }

  if (trimmedArg.startsWith('rm ')) {
    const target = trimmedArg.substring(3).trim();
    return await handleRemoveFeed(env, channelId, target);
  }

  if (trimmedArg.startsWith('http://') || trimmedArg.startsWith('https://')) {
    return await handleAddFeed(env, channelId, trimmedArg);
  }

  return handleHelp();
}

async function handleAddFeed(env: Env, channelId: string, url: string): Promise<Response> {
  try {
    const normalizedUrl = normalizeUrl(url);
    
    if (!isValidUrl(normalizedUrl)) {
      return Response.json(
        createInteractionResponse('無効なURLです。HTTPまたはHTTPSのURLを指定してください。', true)
      );
    }

    const existingFeedId = await findFeedByUrl(env, channelId, normalizedUrl);
    if (existingFeedId) {
      return Response.json(
        createInteractionResponse(`このフィードは既にこのチャンネルに追加されています。(ID: ${existingFeedId})`, true)
      );
    }

    const feedId = generateId();
    const now = getISOString();
    
    const meta: FeedMeta = {
      id: feedId,
      channelId,
      url: normalizedUrl,
      title: normalizedUrl,
      addedAt: now,
      recentGuids: [],
    };

    await saveFeedMeta(env, meta);
    await addFeedToLists(env, feedId, channelId);
    await createUrlIndex(env, channelId, normalizedUrl, feedId);

    return Response.json(
      createInteractionResponse(
        `フィードを追加しました。\nID: ${feedId}\nChannel: ${channelId}\nURL: ${normalizedUrl}`,
        true
      )
    );
  } catch (error) {
    console.error('Error adding feed:', error);
    return Response.json(
      createInteractionResponse('フィードの追加中にエラーが発生しました。', true)
    );
  }
}

async function handleRemoveFeed(env: Env, channelId: string, target: string): Promise<Response> {
  try {
    let feedMeta: FeedMeta | null = null;
    let feedId: string | null = null;

    if (isValidUrl(target)) {
      const normalizedUrl = normalizeUrl(target);
      feedId = await findFeedByUrl(env, channelId, normalizedUrl);
      if (feedId) {
        feedMeta = await getFeedMeta(env, feedId);
      }
    }

    if (!feedMeta) {
      feedMeta = await findFeedById(env, channelId, target);
      if (feedMeta) {
        feedId = target;
      }
    }

    if (!feedMeta) {
      const titleMatches = await findFeedsByTitle(env, channelId, target);
      
      if (titleMatches.length === 0) {
        return Response.json(
          createInteractionResponse('指定されたフィードが見つかりませんでした。', true)
        );
      }
      
      if (titleMatches.length > 1) {
        const matchList = titleMatches
          .map(m => `・ID: ${m.id} - ${m.title}`)
          .join('\n');
        return Response.json(
          createInteractionResponse(
            `複数のフィードが見つかりました。IDを指定して削除してください:\n${matchList}`,
            true
          )
        );
      }
      
      feedMeta = titleMatches[0];
      feedId = feedMeta.id;
    }

    if (!feedMeta || !feedId) {
      return Response.json(
        createInteractionResponse('指定されたフィードが見つかりませんでした。', true)
      );
    }

    await deleteFeedCompletely(env, feedId, feedMeta);

    return Response.json(
      createInteractionResponse(`フィードを削除しました。(ID: ${feedId})`, true)
    );
  } catch (error) {
    console.error('Error removing feed:', error);
    return Response.json(
      createInteractionResponse('フィードの削除中にエラーが発生しました。', true)
    );
  }
}

async function handleListFeeds(env: Env, channelId: string): Promise<Response> {
  try {
    const feeds = await getAllChannelFeeds(env, channelId);
    
    if (feeds.length === 0) {
      return Response.json(
        createInteractionResponse('このチャンネルにはフィードが登録されていません。', true)
      );
    }

    const maxDisplay = 20;
    const displayFeeds = feeds.slice(0, maxDisplay);
    
    const feedList = displayFeeds
      .map(feed => {
        const lastUpdate = feed.lastCheckedAt || '未確認';
        return [
          `ID: ${feed.id}   Title: ${feed.title}`,
          `Channel: ${feed.channelId}`,
          `URL: ${feed.url}`,
          `最終更新: ${lastUpdate}`,
          '---',
        ].join('\n');
      })
      .join('\n');

    let message = feedList;
    if (feeds.length > maxDisplay) {
      message += `\n\n他 ${feeds.length - maxDisplay} 件のフィードがあります。`;
    }

    return Response.json(createInteractionResponse(message, true));
  } catch (error) {
    console.error('Error listing feeds:', error);
    return Response.json(
      createInteractionResponse('フィード一覧の取得中にエラーが発生しました。', true)
    );
  }
}

function handleHelp(): Response {
  const helpMessage = [
    '**RSS Feed Bot - ヘルプ**',
    '',
    '`/feed https://example.com/feed` - フィード追加（このチャンネルに紐付け）',
    '`/feed rm <URL|ID|Title>` - フィード削除（このチャンネル内）',
    '`/feed` - フィード一覧（このチャンネルのフィード）',
    '`/feed help` - このヘルプ',
  ].join('\n');

  return Response.json(createInteractionResponse(helpMessage, true));
}

function isValidUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function findFeedsByTitle(env: Env, channelId: string, title: string): Promise<FeedMeta[]> {
  const normalizedSearchTitle = normalizeTitle(title);
  const channelFeedIds = await getChannelFeedIds(env, channelId);
  const matches: FeedMeta[] = [];

  for (const feedId of channelFeedIds) {
    const meta = await getFeedMeta(env, feedId);
    if (meta) {
      const normalizedFeedTitle = normalizeTitle(meta.title);
      if (normalizedFeedTitle === normalizedSearchTitle) {
        matches.push(meta);
      }
    }
  }

  return matches;
}