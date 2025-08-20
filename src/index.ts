import type { Env, DiscordInteraction } from './types';
import { verifyDiscordRequest, createInteractionResponse } from './discord';
import { handleFeedCommand } from './feeds';
import { runPollingAllFeeds } from './poller';

export default {
  async fetch(
    request: Request,
    env: Env,
    ctx: ExecutionContext
  ): Promise<Response> {
    if (request.method !== 'POST') {
      return new Response('Method not allowed', { status: 405 });
    }

    const { valid, interaction } = await verifyDiscordRequest(
      request,
      env.DISCORD_PUBLIC_KEY
    );

    if (!valid) {
      return new Response('Bad signature', { status: 401 });
    }

    if (!interaction) {
      return new Response('Invalid request', { status: 400 });
    }

    if (interaction.type === 1) {
      return Response.json({ type: 1 });
    }

    if (interaction.type === 2 && interaction.data?.name === 'feed') {
      const channelId = interaction.channel_id;
      if (!channelId) {
        return Response.json(
          createInteractionResponse('このコマンドはチャンネル内で実行してください。', true)
        );
      }

      const arg = (interaction.data.options?.[0]?.value ?? '').toString().trim();
      return await handleFeedCommand(env, channelId, arg);
    }

    return Response.json(
      createInteractionResponse('Unknown command', true)
    );
  },

  async scheduled(
    event: ScheduledEvent,
    env: Env,
    ctx: ExecutionContext
  ): Promise<void> {
    ctx.waitUntil(runPollingAllFeeds(env));
  },
};