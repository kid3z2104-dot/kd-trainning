"""Register prepared applications as services for the current Ubuntu user."""
import argparse
import shutil
import subprocess
import sys
from pathlib import Path


def quote(value):
    value = str(value)
    if any(char in value for char in "\r\n\0"):
        raise ValueError("Invalid character in service argument")
    return '"' + value.replace("\\", "\\\\").replace('"', '\\"').replace("%", "%%").replace("$", "$$") + '"'


def service(name, root, command, env=False):
    if not root.is_dir() or not Path(command[0]).is_file():
        raise ValueError(f"Missing app directory or executable for {name}: {root}")
    settings = [
        "[Unit]", f"Description={name}", "", "[Service]",
        f"WorkingDirectory={quote(root)}",
        "ExecStart=" + " ".join(map(quote, command)),
        "Restart=on-failure", "RestartSec=3",
        "Environment=PYTHONDONTWRITEBYTECODE=1",
    ]
    if env:
        env_path = str(root / ".env").replace("%", "%%")
        if any(char in env_path for char in "\r\n\0"):
            raise ValueError("Invalid environment file path")
        settings.append(f"EnvironmentFile=-{env_path}")
    return "\n".join([*settings, "", "[Install]", "WantedBy=default.target", ""])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--studio", type=Path, help="wallprint-studio-3d-pro source root")
    parser.add_argument("--worker", type=Path, help="native print worker source root")
    parser.add_argument("--comfyui", type=Path, help="ComfyUI source root")
    args = parser.parse_args()
    if sys.platform != "linux" or not shutil.which("systemctl"):
        parser.error("Requires Linux with systemd.")
    subprocess.run(["systemctl", "--user", "show-environment"], stdout=subprocess.DEVNULL, check=True)

    root = Path(__file__).resolve().parent
    units = {
        "linux-app-dashboard.service": service("Linux App Dashboard", root, [sys.executable, root / "server.py"]),
    }
    if args.studio:
        studio = args.studio.resolve()
        backend = studio / "backend"
        if not (studio / "frontend/dist/index.html").is_file() or not (backend / "main.py").is_file():
            parser.error("Wallprint Studio requires backend/main.py and a built frontend/dist/index.html.")
        units["wallprint-studio.service"] = service(
            "Wallprint Studio 3D Pro", backend, [backend / ".venv/bin/python", "main.py"], env=True
        )
    if args.worker:
        worker = args.worker.resolve()
        if not (worker / "server.py").is_file() or not (worker / ".env").is_file():
            parser.error("Print worker requires server.py and a private .env with PRINT_ENGINE_TOKEN.")
        units["wallprint-worker.service"] = service(
            "Native print worker", worker,
            [worker / ".venv/bin/python", "-m", "uvicorn", "server:app", "--host", "127.0.0.1", "--port", "8080"],
            env=True,
        )
    if args.comfyui:
        comfyui = args.comfyui.resolve()
        if not (comfyui / "main.py").is_file():
            parser.error("ComfyUI requires main.py.")
        units["comfyui.service"] = service(
            "ComfyUI", comfyui, [comfyui / ".venv/bin/python", "main.py", "--listen", "127.0.0.1", "--port", "8188"]
        )

    unit_dir = Path.home() / ".config/systemd/user"
    for name, content in units.items():
        target = unit_dir / name
        if target.is_symlink() or (target.exists() and target.read_text(encoding="utf-8") != content):
            parser.error(f"Existing service differs, update it explicitly: {target}")
    unit_dir.mkdir(parents=True, exist_ok=True)
    for name, content in units.items():
        (unit_dir / name).write_text(content, encoding="utf-8")
    subprocess.run(["systemctl", "--user", "daemon-reload"], check=True)
    subprocess.run(["systemctl", "--user", "enable", "--now", "linux-app-dashboard.service"], check=True)
    print("Registered:", ", ".join(units))
    print("Dashboard: http://127.0.0.1:8765")


if __name__ == "__main__":
    main()
