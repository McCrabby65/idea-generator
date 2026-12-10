# Isekai Idea Forge

A static web app that generates random isekai fantasy story ideas using the AI provider of your choice. It is plain HTML, CSS and JavaScript with no build step, so it runs as-is on GitHub Pages.

## Features

- **Many providers:** OpenAI, Anthropic Claude, xAI Grok, Google Gemini, Mistral, DeepSeek, Groq and OpenRouter. It also works with local servers (Ollama, LM Studio) and any custom OpenAI-compatible endpoint.
- **Settings stay in your browser:** The provider, API key, model, host/port (for local servers), temperature and max tokens are saved in `localStorage`. Each provider keeps its own key and model, so you can switch between them without re-entering anything.
- **Fetch list** pulls the current model names from the provider. **Test** sends a one-line message to check that the connection works.
- **Controls:** Pick the tone, how the protagonist arrives, their former life and their cheat/power, or leave any of them on 🎲 Random.
- **Dice-rolled ingredients:** Each generation includes a world quirk, a complication and an object that the AI has to work in. Because these are rolled in the browser, ideas stay varied instead of drifting back to the same premise.
- **Expand premise:** Turns an idea into a one-page series plan: three acts, a chapter-one beat sheet, themes, motifs and where later books could go.
- **Favorites:** Star ideas to keep them in this browser, then download them all as a Markdown file.

## Deploy to GitHub Pages

1. Copy every file in this folder into the root of the repository (for example `McCrabby65/idea-generator`), keeping the `css/` and `js/` folders. Then commit and push.
2. On GitHub, open **Settings → Pages**.
3. Under **Build and deployment**, set Source to **Deploy from a branch**, Branch to `main` and folder to `/ (root)`. Click **Save**.
4. After a minute or so the site will be live at `https://mccrabby65.github.io/idea-generator/`.

The `.nojekyll` file tells GitHub Pages to serve the files exactly as they are.

## Run locally

ES modules don't load from `file://`, so serve the folder:

```bash
python3 -m http.server 8080
# then open http://localhost:8080
```

## Provider notes

| Provider | Notes |
|---|---|
| OpenAI | Works directly from the browser. For reasoning models (o-series, gpt-5), temperature is left out automatically. Give them a generous Max tokens (8000+). |
| Anthropic Claude | Sends the `anthropic-dangerous-direct-browser-access` header, which Anthropic requires for calls made from a web page. |
| Google Gemini | Uses the `x-goog-api-key` header and asks for JSON output. |
| xAI Grok, Mistral, DeepSeek, Groq, OpenRouter | OpenAI-compatible `/chat/completions`. |
| Ollama | Ollama must accept requests from the page's origin. Start it with `OLLAMA_ORIGINS="https://mccrabby65.github.io" ollama serve`. The default port is 11434. |
| LM Studio | Turn on the local server and enable CORS in its server settings. The default port is 1234. |
| Custom | Any OpenAI-compatible base URL ending in `/v1`. |

Calling `http://localhost` from an `https://` GitHub Pages site works in Chrome, Edge and Firefox. Safari may block it; if so, run the app locally instead.

## Security

API keys are stored unencrypted in this browser's `localStorage`. They are sent only to the provider you selected, but anyone with access to this browser profile could read them. Use keys with spending limits, and click **Forget all keys** in Settings when you're on a shared computer.

## Files

```
index.html        page layout and dialogs
css/styles.css    styling
js/app.js         UI, prompts, rendering, favorites
js/providers.js   provider catalog and API adapters (OpenAI-style, Anthropic, Gemini)
js/storage.js     localStorage settings and favorites
js/tables.js      random tables for options and ingredients
```
