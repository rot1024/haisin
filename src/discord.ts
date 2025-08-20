import type { DiscordInteraction, DiscordInteractionResponse } from './types';
import { verifyKey } from 'discord-interactions';
import { parseRetryAfter, sleep } from './util';

export async function verifyDiscordRequest(
  request: Request,
  publicKey: string
): Promise<{ valid: boolean; interaction?: DiscordInteraction }> {
  const signature = request.headers.get('X-Signature-Ed25519');
  const timestamp = request.headers.get('X-Signature-Timestamp');
  
  if (!signature || !timestamp) {
    return { valid: false };
  }

  const body = await request.text();
  
  const isValid = verifyKey(
    body,
    signature,
    timestamp,
    publicKey
  );
  
  if (!isValid) {
    return { valid: false };
  }

  try {
    const interaction = JSON.parse(body) as DiscordInteraction;
    return { valid: true, interaction };
  } catch {
    return { valid: false };
  }
}

export function createInteractionResponse(
  content: string,
  ephemeral: boolean = true
): DiscordInteractionResponse {
  return {
    type: 4,
    data: {
      content,
      flags: ephemeral ? 64 : 0,
    },
  };
}

export function createDeferredResponse(ephemeral: boolean = true): DiscordInteractionResponse {
  return {
    type: 5,
    data: {
      flags: ephemeral ? 64 : 0,
    },
  };
}

export async function sendChannelMessage(
  channelId: string,
  content: string,
  botToken: string
): Promise<boolean> {
  const url = `https://discord.com/api/v10/channels/${channelId}/messages`;
  
  let retries = 0;
  const maxRetries = 3;
  
  while (retries < maxRetries) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': `Bot ${botToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ content }),
      });

      if (response.ok) {
        return true;
      }

      if (response.status === 429) {
        const retryAfterHeader = response.headers.get('Retry-After');
        const data = await response.json() as { retry_after?: number };
        const retryAfter = data.retry_after || retryAfterHeader || undefined;
        const delay = parseRetryAfter(retryAfter);
        await sleep(delay);
        retries++;
        continue;
      }

      console.error(`Discord API error: ${response.status} ${response.statusText}`);
      return false;
    } catch (error) {
      console.error('Error sending Discord message:', error);
      return false;
    }
  }
  
  return false;
}

export async function updateInteractionResponse(
  token: string,
  applicationId: string,
  content: string
): Promise<void> {
  const url = `https://discord.com/api/v10/webhooks/${applicationId}/${token}/messages/@original`;
  
  await fetch(url, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ content }),
  });
}