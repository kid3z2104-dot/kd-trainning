const list = document.querySelector("#apps");
const message = document.querySelector("#message");
const refresh = document.querySelector("#refresh");
const labels = {
  active: "Đang chạy", inactive: "Đã dừng", failed: "Lỗi dịch vụ",
  activating: "Đang khởi động", deactivating: "Đang dừng",
  unavailable: "Không đọc được systemd", unconfigured: "Chưa có dịch vụ"
};
const commands = { start: "Chạy", stop: "Dừng", restart: "Khởi động lại" };

async function request(path, method = "GET") {
  const response = await fetch(path, { method, signal: AbortSignal.timeout(65000) });
  const body = await response.json();
  if (!response.ok) throw Error(body.error || "Yêu cầu thất bại.");
  return body;
}

function render(app) {
  const row = document.createElement("article");
  row.dataset.state = app.status;
  const details = document.createElement("div");
  for (const [tag, text] of [["h3", app.name], ["p", app.note], ["small", labels[app.status] || app.status]]) {
    const el = document.createElement(tag);
    el.textContent = text;
    details.append(el);
  }
  row.append(details);
  if (app.unit && !["unconfigured", "unavailable"].includes(app.status)) {
    const buttons = document.createElement("div");
    buttons.className = "actions";
    for (const [action, label] of Object.entries(commands)) {
      const button = document.createElement("button");
      button.textContent = label;
      button.setAttribute("aria-label", label + " " + app.name);
      button.addEventListener("click", () => update(() => request("/api/apps/" + app.id + "/" + action, "POST")));
      buttons.append(button);
    }
    row.append(buttons);
  }
  return row;
}

async function update(action) {
  if (refresh.disabled) return;
  refresh.disabled = true;
  list.querySelectorAll("button").forEach(button => { button.disabled = true; });
  message.textContent = action ? "Đang gửi lệnh…" : "Đang cập nhật…";
  let feedback = "";
  try {
    if (action) {
      try {
        await action();
        feedback = "Đã gửi lệnh.";
      } catch (error) {
        feedback = error.message;
      }
    }
    const { apps, diskFree, diskTotal } = await request("/api/apps");
    list.replaceChildren(...apps.map(render));
    document.querySelector("#running").textContent = apps.filter(app => app.status === "active").length;
    document.querySelector("#disk").textContent =
      (diskFree / 1024 ** 3).toFixed(1) + " / " + (diskTotal / 1024 ** 3).toFixed(1) + " GiB";
    message.textContent = feedback || (apps.length ? "" : "Chưa có ứng dụng trong cấu hình.");
  } catch (error) {
    message.textContent = [feedback, error.message, "Bấm Cập nhật để thử lại."].filter(Boolean).join(" ");
  } finally {
    refresh.disabled = false;
    list.querySelectorAll("button").forEach(button => { button.disabled = false; });
  }
}

refresh.addEventListener("click", () => update());
update();

