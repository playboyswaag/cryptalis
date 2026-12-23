# CRYPTALIS automated monitoring

This GitHub Actions monitor checks the configured token watchlist against GoPlus and can send Telegram alerts.

## Configuration

Edit `monitor/watchlist.json`:

```json
{
  "tokens": [
    {
      "label": "Example token",
      "chainId": "1",
      "address": "0x0000000000000000000000000000000000000000"
    }
  ]
}
```

Replace the example address with the real token contract.

### Telegram alert language

Set `defaultLanguage` to one of `en`, `ru`, `es`, `de`, `fr`, `pt`, `tr`, `zh`, `ar`, or `hi`. The current default is Russian (`ru`). A token can override this with its own `"language": "en"` field. The manual Telegram test uses `defaultLanguage`.

The Mini App's browser language preference is stored on the device; the scheduled GitHub Actions monitor runs separately and cannot read that local setting. Its language is therefore configured here, independently.

Supported chain IDs:

- Ethereum: `1`
- BNB Chain: `56`
- Polygon: `137`
- Arbitrum: `42161`
- Base: `8453`
- Optimism: `10`
- Avalanche: `43114`
- zkSync Era: `324`
- Linea: `59144`

## Required GitHub Actions secrets

In the repository, open **Settings → Secrets and variables → Actions → New repository secret** and add:

- `TELEGRAM_BOT_TOKEN`: the token issued by BotFather for `@CryptalisAI_bot`.
- `TELEGRAM_CHAT_ID`: the numeric Telegram chat ID that should receive alerts.

Never put either value in source code, the watchlist, an issue, or a chat message. Open the bot in Telegram and press **Start** before testing alerts.

## Run a Telegram delivery test

After this workflow change is merged into the default branch:

1. Open **GitHub → Actions → CRYPTALIS 24/7 Token Monitor**.
2. Press **Run workflow**.
3. Enable **Send a one-time Telegram delivery test**.
4. Press **Run workflow** again.

The run sends one clearly labelled test message before checking the watchlist. A failed Telegram API request makes the workflow fail. The test option is off by default and is never enabled by the 15-minute schedule.

## Activation

The scheduled workflow runs every 15 minutes after this workflow is present on the repository's default branch. A workflow added only to a feature branch does not activate the scheduled trigger on the default branch.

GitHub may delay scheduled runs during high load. This is automated hosted monitoring, not a guaranteed exchange-grade real-time alert service.

## Alert behavior and limitations

- Checks the exact contract address returned by GoPlus; mismatched responses are rejected.
- Sends a Telegram alert when a new supported risk-signal combination appears.
- Compares DEX liquidity with the previous successful snapshot and flags a drop of 30% or more.
- Persists the latest comparison state in `monitor/state.json`.
- Logs returned risk indicators and whether an alert was sent.
- Missing GoPlus fields remain unknown; they are not treated as safe.
- A signal is an indicator, not proof of fraud. No automated scan guarantees token safety.
- GoPlus availability, API limits, and GitHub scheduled-run delays can affect coverage.
