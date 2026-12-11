const adminListEl = document.getElementById("admin-issue-list");

async function loadAdminComplaints() {
  const res = await fetch("/api/complaints");
  const data = await res.json();

  adminListEl.innerHTML = data.length === 0 ? "<p>No complaints available.</p>" : "";

  data.forEach(item => {
    const card = document.createElement("div");
    card.className = "card issue-card";
    card.innerHTML = `
      <div style="display:flex; justify-content:space-between;">
        <strong>${item.complaint_code}</strong>
        <span class="badge badge-${item.status}">${item.status}</span>
      </div>
      <h3 style="margin-top:0.4rem;">${item.category}</h3>
      <small style="color:var(--muted);">Ward: ${item.ward} • Contact: ${item.phone}</small>
      <p style="margin:0.5rem 0;">${item.description}</p>
      ${item.before_image ? `<img src="/static/uploads/${item.before_image}" />` : ""}

      <form onsubmit="updateComplaint(event, ${item.id})">
        <div class="form-group">
          <label>Update Status</label>
          <select name="status">
            <option value="Submitted" ${item.status === "Submitted" ? "selected" : ""}>Submitted</option>
            <option value="Verified" ${item.status === "Verified" ? "selected" : ""}>Verified</option>
            <option value="InProgress" ${item.status === "InProgress" ? "selected" : ""}>In Progress</option>
            <option value="Resolved" ${item.status === "Resolved" ? "selected" : ""}>Resolved</option>
          </select>
        </div>
        <div class="form-group">
          <label>Authority Remarks</label>
          <input type="text" name="admin_remarks" value="${item.admin_remarks || ""}" />
        </div>
        <div class="form-group">
          <label>Upload Resolution Proof (After Photo)</label>
          <input type="file" name="after_image" accept="image/*" />
        </div>
        <button type="submit" class="btn btn-primary" style="width:100%;">Save Update</button>
      </form>
    `;
    adminListEl.appendChild(card);
  });
}

window.updateComplaint = async (e, id) => {
  e.preventDefault();
  const formData = new FormData(e.target);
  formData.append("admin_key", document.getElementById("admin-key").value);

  const res = await fetch(`/api/complaints/${id}/status`, {
    method: "POST",
    body: formData
  });
  const data = await res.json();
  if (res.ok) {
    alert("Complaint updated!");
    loadAdminComplaints();
  } else {
    alert(data.error || "Update failed");
  }
};

loadAdminComplaints();