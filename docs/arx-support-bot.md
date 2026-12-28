# CRYPTALIS ARX Support Bot

ARX is a separate Telegram bot backed by the existing CRYPTALIS Cloudflare Worker and KV namespace. It uses the Cloudflare Workers AI binding for generated replies and reads the user's preferred language from the existing `subscriber:<telegram-user-id>` KV record created by the Mini App `/register` endpoint.

## Required Worker secrets

Add these secrets to the existing `cryptalis-notifications` Worker:

- `ARX_BOT_TOKEN` — token for the new `@CryptalisSupportBot`, separate from the existing CRYPTALIS notifications bot token.
- `ARX_WEBHOOK_SECRET` — a random secret of 32–64 characters used to authenticate Telegram webhook requests.
- 
The Worker already uses `MONITOR_SECRET`; the protected webhook setup endpoint reuses it. The model is configurable with the non-secret `ARX_MODEL` variable and defaults to `@cf/zai-org/glm-4.7-flash`.

Never commit these values or send them in chat.

## Deployment and webhook registration

1. Merge the ARX implementation PR after all quality checks pass. The existing GitHub Actions Worker deployment then publishes the new routes.
2. In Cloudflare, open **Workers & Pages → cryptalis-notifications → Settings → Variables and Secrets** and add the two secrets above. Also add a Workers AI binding with the variable name `AI`. Add `ARX_MODEL` as a plain-text variable only if you want to override the default.
3. After the secrets are saved and the Worker is deployed, send a **POST** request to `https://cryptalis-notifications.sirexpubgmobile.workers.dev/arx/setup` with header `Authorization: Bearer <existing MONITOR_SECRET>`. This calls Telegram `setWebhook` and registers `/arx/webhook` with the secret header.
4. Open `@CryptalisSupportBot` in Telegram and send `/start`.

The setup endpoint does not return or expose any bot/API secret. The webhook endpoint rejects requests without Telegram's configured secret header.

## Language and conversation behavior

- If the user has opened the Mini App, ARX uses the language saved by its existing `/register` flow.
- If no Mini App language exists yet, ARX falls back to Telegram's `language_code`, then English.
- Conversation context is stored per Telegram user in KV for 24 hours, with a bounded recent-message window.
- Per-user message rate limiting and Telegram update de-duplication are enabled.
- ARX does not request seed phrases, private keys, passwords, or authentication codes.
- AI replies are generated through `env.AI.run()` using the Workers AI model `@cf/zai-org/glm-4.7-flash` by default.

## Important

The bot is not live until the two secrets are configured, the `AI` binding is present, the Worker deployment is complete, and `/arx/setup` succeeds. Workers AI usage may be billable; do not assume unlimited free usage. Check the current Cloudflare plan, model availability, and usage limits before launch.
