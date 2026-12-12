# MacroPulse — Crypto Macro & Liquidity Dashboard

A mobile-first Progressive Web App (PWA) for personal market monitoring.

## Included in v1

- CoinPaprika: BTC, ETH, VET, ZIL, RENDER and APT quotes; global market cap and BTC dominance.
- FRED: WALCL (Fed total assets), WTREGEN (Treasury General Account), RRPONTSYD (overnight reverse repo) and SOFR.
- Simplified US net-liquidity proxy: WALCL − TGA − RRP.
- A transparent 0–100 heuristic regime score, with explicit missing-data handling.
- Browser notifications for score regime changes and optional alert toggles.
- PWA manifest, service worker and offline app shell.

## Important data limitations

1. The dashboard is a personal research prototype, not an investment product.
2. CoinPaprika's free plan is personal-use only; observe the provider's current terms and attribution requirements.
3. FRED's `fredgraph.csv` public graph endpoint does not expose browser CORS headers. The prototype uses the public AllOrigins raw relay. This is a third-party dependency and can fail or change; the dashboard reports unavailable data rather than fabricating values.
4. FRED data is not real-time. WALCL and WTREGEN are weekly; RRP and SOFR are published on their respective schedules. The displayed observation date is the source observation date.
5. The net-liquidity proxy aligns actual observations by date for its chart; its headline uses the latest available values from each series and is therefore not a synchronized official measure.
6. No trustworthy free daily global M2 aggregation, ETF flow series or licensed DXY feed is included in v1.
7. The score is a heuristic composite, not a probability or forecast. It currently uses only three available signal groups: direction of Fed/Treasury liquidity components, BTC 7-day return and ETH-vs-BTC 7-day relative performance. Altseason is not confirmed from one day's BTC dominance.

## Run locally

A PWA requires HTTPS or localhost. From this folder, run:

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000`.

## Install on Android

1. Publish the folder to a static HTTPS host (GitHub Pages, Cloudflare Pages or Netlify).
2. Open the published HTTPS address in Chrome on your Galaxy A55.
3. Chrome menu (⋮) → **Add to Home screen** or **Install app**.
4. Open MacroPulse from the home screen.
5. Tap **Enable notifications** if you want browser alerts.

## Refresh and alerts

- Market and macro data refresh every 15 minutes while the app is visible, and on manual refresh.
- Browser notifications are evaluated only when the dashboard is running in the foreground. Android can suspend background tabs. This version does not promise unattended 24/7 alerts.
- Service worker caches the app shell only; market data is fetched fresh.

## Suggested v2 improvements

- Add a small backend scheduled ingestion (e.g. GitHub Actions) to cache provider data and remove browser CORS relay dependence.
- Add a properly licensed global M2 aggregation and daily ETF flow provider.
- Store historical snapshots to calculate real 30/90-day trends and broad altcoin breadth.
- Add push notifications via a backend and Web Push.
- Validate API response schemas and monitor source outages.

## Sources

- CoinPaprika API: https://coinpaprika.com/developers/quickstart
- FRED: https://fred.stlouisfed.org/
- DeFiLlama API docs: https://defillama.com/docs/api
