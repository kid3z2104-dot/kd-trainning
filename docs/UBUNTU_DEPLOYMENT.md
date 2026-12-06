# Ubuntu deployment

Target Ubuntu 24.04 LTS or 26.04 LTS after verifying dependency support. API-only app mode requires no GPU. A separate ComfyUI/GPU endpoint can be remote.

## Before building
Run bash scripts/check_ubuntu.sh for a non-mutating prerequisite report. Install supported Git, Node LTS and Docker Engine/Compose from their official documentation as needed. Do not pipe unknown install scripts into a shell.
Use a non-root app account. Keep environment files mode 600 and persistent data on backed-up volumes.

## After Antigravity implements the app
1. Clone this repository and checkout the implementation branch/revision.
2. Copy .env.example to .env locally, enter secrets and generate a strong session secret with an appropriate secure tool.
3. Build the implemented Docker Compose stack, apply migrations, create the owner account and start services.
4. Verify /health and /ready, dashboard login, upload, one authorized provider path and restart durability.
5. Bind development preview to loopback. Use an authenticated HTTPS reverse proxy for remote access. Expose neither PostgreSQL/Redis nor ComfyUI publicly.

This handoff does not include a compose.yaml or application source yet. Antigravity must create and verify them before startup commands can be reported as runnable.

## ComfyUI networking
For a native Ubuntu web process, a local ComfyUI may use http://127.0.0.1:8188.
Inside Docker, localhost points to the container. For ComfyUI on the host, explicitly configure host.docker.internal with host-gateway or an equivalent documented network route and use that hostname. A remote endpoint uses its private HTTPS URL.
Do not confuse a successful /system_stats response with installed workflow/model compatibility.

## Git identity
Inside this repo only:
git config user.email "kid3z2104@gmail.com"
Set user.name to the owner's desired Git name. Authenticate using the owner's configured SSH/OAuth connection. Never put passwords or keys in remote URLs.
Remote: https://github.com/kid3z2104-dot/kd-trainning.git.

## Delivery gate
Give the actual host/port/domain only after checking the running app. No invented production link. Source code published on GitHub is not a running deployment.
