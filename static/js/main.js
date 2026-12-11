// 1. PUBLIC DASHBOARD FEED & MAP
const issueListEl = document.getElementById("issue-list");
const feedMapEl = document.getElementById("feed-map");

if (issueListEl && feedMapEl) {
  const feedMap = L.map("feed-map").setView([13.1518, 77.6095], 13);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors"
  }).addTo(feedMap);
  let markersLayer = L.layerGroup().addTo(feedMap);

  async function loadIssues(status = "") {
    const res = await fetch(`/api/complaints?status=${encodeURIComponent(status)}`);
    const data = await res.json();

    document.getElementById("stat-total").textContent = data.length;
    document.getElementById("stat-progress").textContent = data.filter(i => i.status === "InProgress" || i.status === "Verified").length;
    document.getElementById("stat-resolved").textContent = data.filter(i => i.status === "Resolved").length;

    markersLayer.clearLayers();
    issueListEl.innerHTML = data.length === 0 ? "<p>No grievances reported yet.</p>" : "";

    data.forEach(item => {
      if (item.latitude && item.longitude) {
        L.marker([item.latitude, item.longitude])
          .bindPopup(`<b>${item.category}</b><br>${item.ward}<br>Status: ${item.status}`)
          .addTo(markersLayer);
      }

      const imgHtml = item.before_image
        ? `<img src="/static/uploads/${item.before_image}" alt="Issue photo" />`
        : "";

      const card = document.createElement("div");
      card.className = "card issue-card";
      card.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <strong>${item.complaint_code}</strong>
          <span class="badge badge-${item.status}">${item.status}</span>
        </div>
        <h3 style="margin-top:0.4rem;">${item.category}</h3>
        <small style="color:var(--muted);">Ward: ${item.ward} • ${item.created_at}</small>
        ${imgHtml}
        <p style="margin:0.5rem 0;">${item.description}</p>
        <button class="btn btn-outline" onclick="upvoteIssue(${item.id}, this)">▲ Upvote (${item.upvotes})</button>
      `;
      issueListEl.appendChild(card);
    });
  }

  window.upvoteIssue = async (id, btn) => {
    const res = await fetch(`/api/complaints/${id}/upvote`, { method: "POST" });
    const data = await res.json();
    if (data.upvotes) btn.textContent = `▲ Upvote (${data.upvotes})`;
  };

  document.getElementById("filter-status").addEventListener("change", (e) => {
    loadIssues(e.target.value);
  });

  loadIssues();
}

// 2. REPORT ISSUE MAP PICKER & FORM SUBMISSION
const reportForm = document.getElementById("report-form");
if (reportForm) {
  const defaultCoords = [13.1518, 77.6095]; // Bengaluru / Yelahanka default
  const map = L.map("map").setView(defaultCoords, 14);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors"
  }).addTo(map);

  let marker = L.marker(defaultCoords, { draggable: true }).addTo(map);
  const latInput = document.getElementById("latitude");
  const lngInput = document.getElementById("longitude");

  function setCoords(lat, lng) {
    latInput.value = lat.toFixed(6);
    lngInput.value = lng.toFixed(6);
    marker.setLatLng([lat, lng]);
    map.setView([lat, lng], 15);
  }
  setCoords(defaultCoords[0], defaultCoords[1]);

  map.on("click", (e) => setCoords(e.latlng.lat, e.latlng.lng));
  marker.on("dragend", () => {
    const pos = marker.getLatLng();
    setCoords(pos.lat, pos.lng);
  });

  document.getElementById("gps-btn").addEventListener("click", () => {
    if (!navigator.geolocation) return alert("Geolocation not supported.");
    navigator.geolocation.getCurrentPosition(
      (pos) => setCoords(pos.coords.latitude, pos.coords.longitude),
      () => alert("Could not fetch GPS. Please click directly on the map.")
    );
  });

  reportForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const formData = new FormData(reportForm);
    const res = await fetch("/api/complaints", { method: "POST", body: formData });
    const data = await res.json();
    const feedback = document.getElementById("form-feedback");

    if (res.ok) {
      feedback.innerHTML = `<div class="alert alert-success">Submitted successfully! Your Tracking ID is <strong>${data.complaint_code}</strong>. Save this ID to track progress.</div>`;
      reportForm.reset();
    } else {
      feedback.innerHTML = `<div class="alert alert-error">${data.error}</div>`;
    }
  });
}

// 3. TRACK STATUS PAGE
const trackBtn = document.getElementById("track-btn");
if (trackBtn) {
  trackBtn.addEventListener("click", async () => {
    const code = document.getElementById("track-code").value.trim();
    const resultEl = document.getElementById("track-result");
    if (!code) return;

    const res = await fetch(`/api/complaints/${encodeURIComponent(code)}`);
    const data = await res.json();

    if (!res.ok) {
      resultEl.innerHTML = `<div class="alert alert-error">${data.error}</div>`;
      return;
    }

    const beforeImg = data.before_image ? `<div><strong>Before Photo:</strong><br><img src="/static/uploads/${data.before_image}" style="width:100%; border-radius:8px; margin-top:0.4rem;"></div>` : "";
    const afterImg = data.after_image ? `<div><strong>After Resolution Proof:</strong><br><img src="/static/uploads/${data.after_image}" style="width:100%; border-radius:8px; margin-top:0.4rem;"></div>` : "";

    resultEl.innerHTML = `
      <div class="card">
        <div style="display:flex; justify-content:space-between;">
          <h3>${data.category} (${data.complaint_code})</h3>
          <span class="badge badge-${data.status}">${data.status}</span>
        </div>
        <p style="margin:0.5rem 0;"><strong>Ward:</strong> ${data.ward} | <strong>Reported by:</strong> ${data.citizen_name}</p>
        <p><strong>Description:</strong> ${data.description}</p>
        <p style="margin-top:0.5rem; color:var(--primary);"><strong>Authority Remarks:</strong> ${data.admin_remarks}</p>
        <div class="grid-2" style="margin-top:1rem;">${beforeImg}${afterImg}</div>
      </div>
    `;
  });
}