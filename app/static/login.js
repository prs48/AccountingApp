const byId = (id) => document.getElementById(id);

function setStatus(message, isError = false) {
  const box = byId("statusBox");
  box.textContent = message;
  box.classList.toggle("error", isError);
}

async function apiPost(path, body) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail || `Request failed: ${res.status}`);
  }
  return res.json();
}

async function login() {
  const username = byId("username").value.trim();
  const password = byId("password").value;
  if (!username || !password) {
    throw new Error("Username and password are required");
  }

  const data = await apiPost("/auth/login", { username, password });
  sessionStorage.setItem("auth_token", data.access_token);
  sessionStorage.setItem(
    "auth_user",
    JSON.stringify({
      username: data.username,
      role: data.role,
      full_name: data.full_name,
    })
  );
  window.location.href = "/dashboard";
}

function bind() {
  byId("loginBtn").addEventListener("click", async () => {
    try {
      setStatus("Signing in...");
      await login();
    } catch (err) {
      setStatus(err.message, true);
    }
  });

  byId("password").addEventListener("keydown", async (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      try {
        setStatus("Signing in...");
        await login();
      } catch (err) {
        setStatus(err.message, true);
      }
    }
  });
}

bind();
