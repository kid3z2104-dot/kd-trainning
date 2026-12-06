# State of work

## This repository
At inspection it contained only a short README on main. This handoff adds implementation inputs, not an existing app's source. Do not claim a production app is already present.

## Existing private character work
A connected creative account has a private kd reference profile with six original photos and a classic-no-glasses variant anchored by one original frontal photo. A prior dataset preparation selected 16 training photos and 4 held-out photos. Some held-out photos share capture sessions, so they are not fully independent validation.
These private assets are not bundled in this public repository. Ask the user to import their local archive or configure the appropriate private storage integration when implementing import.

Two AI outputs exist for review: an old-money portrait and a classic expression sheet. They are synthetic review assets, not ground truth or automatically approved identity data.
Actual LoRA training has not started and no weights have been produced.

## Environment and access
The previous managed Cloud runtime failed with github_connector_not_configured. The GitHub connector later gained access to this repository; that does not prove the old Cloud runtime recovered.
The app target is Ubuntu. The user prefers calling AI APIs rather than hosting heavy models on the app server. ComfyUI may be remote or separately managed.
Git remote: https://github.com/kid3z2104-dot/kd-trainning.git
Requested local Git email: kid3z2104@gmail.com.

## Next action
Build the app from the implementation plan. Import originals privately after authentication. Verify provider training capabilities before offering paid LoRA jobs.
