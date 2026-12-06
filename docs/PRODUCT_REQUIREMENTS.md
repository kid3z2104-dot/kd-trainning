# Product requirements

## Outcome
An authenticated Vietnamese dashboard on Ubuntu lets the owner curate character originals, select a consistent appearance, generate review images/video, train a real LoRA where supported and export approved work.

## Main screens
1. Dashboard: characters, active jobs, real costs, provider health, recent review outputs.
2. Character: editable name, variants, original references, source provenance, consent record and private external links.
3. Assets: upload JPG/PNG/WebP/HEIC and local ZIP; previews, duplicates, blur/occlusion warnings, capture groups and explicit role selection.
4. Dataset: select approved originals, captions and group-aware split; exclusions explained; freeze immutable versions.
5. Training: verified compatible trainers, quote, configuration, approval, provider job tracking, artifacts, evaluation and model approval.
6. Studio: choose reference mode or a compatible trained LoRA, pose/style/scene separately, prompt, seed and provider. Quote before expensive actions.
7. Review: compare with original references, approve/reject, record defects and targeted corrections.
8. Integrations: Gemini, Magnific, ComfyUI and optional Drive; connected/unconfigured/unsupported/error states.
9. Usage: estimated, reserved, billed/refunded and unknown charges with provider units.

## Behavior
- Never show a cosmetic connected badge or fake progress.
- Role labels are visible on every reference; generated outputs stay generated.
- Prevent click repetition from creating duplicate paid jobs.
- Disabled actions explain the missing capability or setup.
- Missing credentials do not block upload/curation, offline exports or app development.
- Mobile layout must work at 360px with accessible labels, keyboard focus and readable Vietnamese.
- Default to one requested output; no hidden batch generation.

## Visual direction
Warm ivory #F3EFE7, charcoal #20241F, muted olive #344B40, restrained brass #9C7E42. Use brass sparingly with accessible text contrast. Editorial serif headings and system sans UI, clean spacing, image-focused review. No invented testimonials, quality scores or accuracy claims.

## Scope boundary
Initial release is a character studio, not a TikTok auto-publisher. Video generation is capability-gated. Training and image generation are different modes with independent status and costs.
