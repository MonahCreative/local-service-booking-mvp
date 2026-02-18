const path = require("path");
const express = require("express");
const app = express();

const { readJson, writeJson, makeId } = require("./src/utils/fileDb");

const DATA_DIR = path.join(__dirname, "data");
const SERVICES_FILE = path.join(DATA_DIR, "services.json");
const PROVIDERS_FILE = path.join(DATA_DIR, "providers.json");
const REQUESTS_FILE = path.join(DATA_DIR, "requests.json");

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ---------- API: Services ----------
app.get("/api/services", async (req, res) => {
  try {
    const services = await readJson(SERVICES_FILE, []);
    res.json({ ok: true, data: services });
  } catch (e) {
    res.status(500).json({ ok: false, message: "Failed to load services" });
  }
});

// ---------- API: Providers ----------
app.get("/api/providers", async (req, res) => {
  try {
    const providers = await readJson(PROVIDERS_FILE, []);
    const { serviceId, q } = req.query;

    let filtered = providers;

    if (serviceId) filtered = filtered.filter(p => String(p.serviceId) === String(serviceId));

    // optional simple search by name/location/service text
    if (q && String(q).trim()) {
      const s = String(q).toLowerCase();
      filtered = filtered.filter(p =>
        (p.name || "").toLowerCase().includes(s) ||
        (p.location || "").toLowerCase().includes(s) ||
        (p.description || "").toLowerCase().includes(s)
      );
    }

    res.json({ ok: true, data: filtered });
  } catch (e) {
    res.status(500).json({ ok: false, message: "Failed to load providers" });
  }
});

app.get("/api/providers/:id", async (req, res) => {
  try {
    const providers = await readJson(PROVIDERS_FILE, []);
    const services = await readJson(SERVICES_FILE, []);

    const provider = providers.find(p => String(p.id) === String(req.params.id));
    if (!provider) return res.status(404).json({ ok: false, message: "Provider not found" });

    const service = services.find(s => String(s.id) === String(provider.serviceId)) || null;

    res.json({ ok: true, data: { ...provider, service } });
  } catch (e) {
    res.status(500).json({ ok: false, message: "Failed to load provider details" });
  }
});

// Admin add provider (US-06)
app.post("/api/providers", async (req, res) => {
  try {
    const { name, phone, location, serviceId, description } = req.body;

    if (!name || !phone || !location || !serviceId) {
      return res.status(400).json({ ok: false, message: "name, phone, location, serviceId are required" });
    }

    const providers = await readJson(PROVIDERS_FILE, []);
    const services = await readJson(SERVICES_FILE, []);
    const serviceExists = services.some(s => String(s.id) === String(serviceId));
    if (!serviceExists) return res.status(400).json({ ok: false, message: "Invalid serviceId" });

    const newProvider = {
      id: makeId("prov"),
      name: String(name).trim(),
      phone: String(phone).trim(),
      location: String(location).trim(),
      serviceId: String(serviceId),
      description: description ? String(description).trim() : "",
      createdAt: new Date().toISOString()
    };

    providers.unshift(newProvider);
    await writeJson(PROVIDERS_FILE, providers);

    res.status(201).json({ ok: true, data: newProvider });
  } catch (e) {
    res.status(500).json({ ok: false, message: "Failed to create provider" });
  }
});

// ---------- API: Requests ----------
app.post("/api/requests", async (req, res) => {
  try {
    const { providerId, customerName, customerPhone, customerLocation, message } = req.body;

    if (!providerId || !customerName || !customerPhone) {
      return res.status(400).json({
        ok: false,
        message: "providerId, customerName, customerPhone are required"
      });
    }

    const providers = await readJson(PROVIDERS_FILE, []);
    const provider = providers.find(p => String(p.id) === String(providerId));
    if (!provider) return res.status(400).json({ ok: false, message: "Invalid providerId" });

    const requests = await readJson(REQUESTS_FILE, []);

    const newRequest = {
      id: makeId("req"),
      providerId: String(providerId),
      customerName: String(customerName).trim(),
      customerPhone: String(customerPhone).trim(),
      customerLocation: customerLocation ? String(customerLocation).trim() : "",
      message: message ? String(message).trim() : "",
      status: "pending",
      createdAt: new Date().toISOString()
    };

    requests.unshift(newRequest);
    await writeJson(REQUESTS_FILE, requests);

    res.status(201).json({ ok: true, data: newRequest });
  } catch (e) {
    res.status(500).json({ ok: false, message: "Failed to create request" });
  }
});

// Admin view requests (US-07)
app.get("/api/requests", async (req, res) => {
  try {
    const requests = await readJson(REQUESTS_FILE, []);
    const providers = await readJson(PROVIDERS_FILE, []);
    const services = await readJson(SERVICES_FILE, []);

    const enriched = requests.map(r => {
      const p = providers.find(x => String(x.id) === String(r.providerId)) || null;
      const s = p ? services.find(y => String(y.id) === String(p.serviceId)) : null;
      return {
        ...r,
        providerName: p?.name || "",
        providerPhone: p?.phone || "",
        serviceName: s?.name || ""
      };
    });

    res.json({ ok: true, data: enriched });
  } catch (e) {
    res.status(500).json({ ok: false, message: "Failed to load requests" });
  }
});

// Health check
app.get("/api/ping", (req, res) => res.json({ ok: true, message: "Server is alive" }));

// SPA-like fallback (optional): send index
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`MVP running on http://localhost:${PORT}`));
