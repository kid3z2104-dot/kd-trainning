# Integration contracts

All integrations must report capabilities proven for the configured account. The environment variables are configuration inputs, not proof of connectivity. Never scrape browser cookies or reuse hidden ChatGPT connector credentials.

## Gemini
Use Google's current official SDK/API and inspect the live model catalog. Support reference-image generation/editing; video is a separate capability. Start with the configured model names, verify availability and input/output contracts, and handle region/plan gates.
Gemini reference conditioning does not train a character LoRA. Do not expose an unsupported LoRA upload input for Gemini.
Keep keys in the backend. Preserve provider errors without logging secrets or raw base64 images.
Current documentation entry points are in sources/official-docs.md; recheck model names and deprecations at implementation.

## Magnific
The known connector supports original-photo reference libraries and generation/enhancement. A library entry with isLora=false is not training.
For the app, verify an officially supported developer API or an owner-configured MCP gateway and its authentication. A ChatGPT plugin connection is not automatically available to a separate Ubuntu app.
No invented training route, API base URL or copied session token. Show unsupported for missing capabilities.
Enhance outputs are derivatives; enhancement must not relabel them as original identity photos. Review for face drift.

## ComfyUI
Target a configured, owner-controlled server, remote or local. The common core routes are:
- GET /system_stats and /object_info for health and installed nodes.
- POST /upload/image for image inputs.
- POST /prompt for an API-format graph; persist prompt_id.
- GET /history/{prompt_id} and /view for output retrieval.
- /ws for available execution events; reconnect and fall back to history.
Check current docs and installed node schemas before implementation. Validate the graph and required checkpoint, LoRA, custom nodes and inputs before queueing.
Use an explicitly mapped workflow input schema. Do not search arbitrary JSON strings and replace node inputs heuristically.
Core inference endpoints do not provide generic LoRA training. A training custom node/remote trainer needs its own verified capability and result contract.
Only use LoRA weights with the correct base architecture. Do not place downloaded model paths outside an approved model directory.
Do not expose ComfyUI directly on the public internet; use an authenticated private endpoint. Any bearer token belongs to that configured proxy/service.

## Google Drive
Optional import/export with OAuth, durable encrypted refresh tokens and least required scopes. Import only the folder the owner selects. Validate ZIP paths, content types and decompressed limits.
App-side OAuth is independent of the account connected to ChatGPT. Do not assume access from a link alone.
