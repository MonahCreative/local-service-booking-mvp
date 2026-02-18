async function apiGet(url) {
  const res = await fetch(url);
  const json = await res.json();
  if (!json.ok) throw new Error(json.message || "Request failed");
  return json.data;
}

async function apiPost(url, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const json = await res.json();
  if (!json.ok) throw new Error(json.message || "Request failed");
  return json.data;
}

function qs(name) {
  return new URLSearchParams(window.location.search).get(name);
}

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

// ---- index.html: list services
async function loadServices() {
  const el = document.getElementById("services");
  if (!el) return;

  try {
    const services = await apiGet("/api/services");
    if (!services.length) {
      el.innerHTML = `<div class="card">No services available</div>`;
      return;
    }
    el.innerHTML = services.map(s => `
      <div class="card">
        <h3>${escapeHtml(s.name)}</h3>
        <p class="small">${escapeHtml(s.description)}</p>
        <a class="btn" href="/providers.html?serviceId=${encodeURIComponent(s.id)}">View Providers</a>
      </div>
    `).join("");
  } catch (e) {
    el.innerHTML = `<div class="error">${escapeHtml(e.message)}</div>`;
  }
}

// ---- providers.html: list providers
async function loadProviders() {
  const el = document.getElementById("providers");
  if (!el) return;

  const serviceId = qs("serviceId");
  const searchBox = document.getElementById("q");

  async function render(q) {
    try {
      const url = new URL(window.location.origin + "/api/providers");
      if (serviceId) url.searchParams.set("serviceId", serviceId);
      if (q) url.searchParams.set("q", q);
      const providers = await apiGet(url.pathname + url.search);

      if (!providers.length) {
        el.innerHTML = `<div class="card">No providers found.</div>`;
        return;
      }

      el.innerHTML = providers.map(p => `
        <div class="card">
          <h3>${escapeHtml(p.name)}</h3>
          <div class="small">${escapeHtml(p.location)} • ${escapeHtml(p.phone)}</div>
          <p class="small">${escapeHtml(p.description || "")}</p>
          <a class="btn" href="/provider.html?id=${encodeURIComponent(p.id)}">View Details</a>
        </div>
      `).join("");
    } catch (e) {
      el.innerHTML = `<div class="error">${escapeHtml(e.message)}</div>`;
    }
  }

  if (searchBox) {
    searchBox.addEventListener("input", () => render(searchBox.value.trim()));
  }

  render("");
}

// ---- provider.html: provider details
async function loadProviderDetails() {
  const el = document.getElementById("providerDetails");
  if (!el) return;

  const id = qs("id");
  if (!id) {
    el.innerHTML = `<div class="error">Missing provider id</div>`;
    return;
  }

  try {
    const p = await apiGet(`/api/providers/${encodeURIComponent(id)}`);
    el.innerHTML = `
      <div class="card">
        <h2>${escapeHtml(p.name)}</h2>
        <div class="small">${escapeHtml(p.location)} • ${escapeHtml(p.phone)}</div>
        <div class="small">Service: <b>${escapeHtml(p.service?.name || "")}</b></div>
        <p>${escapeHtml(p.description || "")}</p>
        <a class="btn" href="/request.html?providerId=${encodeURIComponent(p.id)}">Request Service</a>
        <a class="btn secondary" href="javascript:history.back()">Back</a>
      </div>
    `;
  } catch (e) {
    el.innerHTML = `<div class="error">${escapeHtml(e.message)}</div>`;
  }
}

// ---- request.html: create request
async function initRequestForm() {
  const form = document.getElementById("requestForm");
  if (!form) return;

  const providerId = qs("providerId");
  document.getElementById("providerId").value = providerId || "";

  const notice = document.getElementById("notice");

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    notice.innerHTML = "";

    const payload = {
      providerId: document.getElementById("providerId").value.trim(),
      customerName: document.getElementById("customerName").value.trim(),
      customerPhone: document.getElementById("customerPhone").value.trim(),
      customerLocation: document.getElementById("customerLocation").value.trim(),
      message: document.getElementById("message").value.trim()
    };

    try {
      const saved = await apiPost("/api/requests", payload);
      notice.innerHTML = `<div class="notice">Request submitted! Status: <b>${escapeHtml(saved.status)}</b></div>`;
      form.reset();
      document.getElementById("providerId").value = payload.providerId;
    } catch (e) {
      notice.innerHTML = `<div class="error">${escapeHtml(e.message)}</div>`;
    }
  });
}

// ---- admin-providers.html: add provider
async function initAdminProviderForm() {
  const form = document.getElementById("providerForm");
  if (!form) return;

  const servicesSelect = document.getElementById("serviceId");
  const notice = document.getElementById("notice");

  // load services dropdown
  try {
    const services = await apiGet("/api/services");
    servicesSelect.innerHTML = services.map(s =>
      `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`
    ).join("");
  } catch (e) {
    notice.innerHTML = `<div class="error">${escapeHtml(e.message)}</div>`;
  }

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    notice.innerHTML = "";

    const payload = {
      name: document.getElementById("name").value.trim(),
      phone: document.getElementById("phone").value.trim(),
      location: document.getElementById("location").value.trim(),
      serviceId: document.getElementById("serviceId").value.trim(),
      description: document.getElementById("description").value.trim()
    };

    try {
      const created = await apiPost("/api/providers", payload);
      notice.innerHTML = `<div class="notice">Provider added: <b>${escapeHtml(created.name)}</b></div>`;
      form.reset();
    } catch (e) {
      notice.innerHTML = `<div class="error">${escapeHtml(e.message)}</div>`;
    }
  });
}

// ---- admin-requests.html: view requests
async function loadAdminRequests() {
  const tbody = document.getElementById("requestsBody");
  if (!tbody) return;

  try {
    const requests = await apiGet("/api/requests");
    if (!requests.length) {
      tbody.innerHTML = `<tr><td colspan="7">No requests yet</td></tr>`;
      return;
    }

    tbody.innerHTML = requests.map(r => `
      <tr>
        <td>${escapeHtml(r.customerName)}</td>
        <td>${escapeHtml(r.customerPhone)}</td>
        <td>${escapeHtml(r.customerLocation)}</td>
        <td>${escapeHtml(r.providerName)}</td>
        <td>${escapeHtml(r.serviceName)}</td>
        <td><span class="badge pending">${escapeHtml(r.status)}</span></td>
        <td class="small">${escapeHtml(new Date(r.createdAt).toLocaleString())}</td>
      </tr>
    `).join("");
  } catch (e) {
    tbody.innerHTML = `<tr><td colspan="7">${escapeHtml(e.message)}</td></tr>`;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  loadServices();
  loadProviders();
  loadProviderDetails();
  initRequestForm();
  initAdminProviderForm();
  loadAdminRequests();
});
