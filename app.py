import os
import sqlite3
import uuid
from datetime import datetime
from flask import Flask, render_template, request, jsonify, send_from_directory
from werkzeug.utils import secure_filename

app = Flask(__name__)
BASE_DIR = os.path.abspath(os.path.dirname(__file__))
DB_PATH = os.path.join(BASE_DIR, "grievances.db")
UPLOAD_FOLDER = os.path.join(BASE_DIR, "static", "uploads")
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

app.config["UPLOAD_FOLDER"] = UPLOAD_FOLDER
ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg", "webp"}


def allowed_file(filename):
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    with get_db() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS complaints (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                complaint_code TEXT UNIQUE NOT NULL,
                citizen_name TEXT NOT NULL,
                phone TEXT NOT NULL,
                category TEXT NOT NULL,
                ward TEXT NOT NULL,
                description TEXT NOT NULL,
                latitude REAL,
                longitude REAL,
                before_image TEXT,
                after_image TEXT,
                status TEXT DEFAULT 'Submitted',
                admin_remarks TEXT DEFAULT 'Awaiting municipal verification.',
                upvotes INTEGER DEFAULT 1,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
        """)


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/report")
def report_page():
    return render_template("report.html")


@app.route("/track")
def track_page():
    return render_template("track.html")


@app.route("/admin")
def admin_page():
    return render_template("admin.html")


@app.route("/api/complaints", methods=["GET"])
def list_complaints():
    status = request.args.get("status", "")
    category = request.args.get("category", "")
    query = "SELECT * FROM complaints WHERE 1=1"
    params = []
    if status:
        query += " AND status = ?"
        params.append(status)
    if category:
        query += " AND category = ?"
        params.append(category)
    query += " ORDER BY id DESC"

    with get_db() as conn:
        rows = conn.execute(query, params).fetchall()
    return jsonify([dict(r) for r in rows])


@app.route("/api/complaints", methods=["POST"])
def create_complaint():
    citizen_name = request.form.get("citizen_name", "").strip()
    phone = request.form.get("phone", "").strip()
    category = request.form.get("category", "").strip()
    ward = request.form.get("ward", "").strip()
    description = request.form.get("description", "").strip()
    latitude = request.form.get("latitude") or None
    longitude = request.form.get("longitude") or None

    if not all([citizen_name, phone, category, ward, description]):
        return jsonify({"error": "All required fields must be filled."}), 400

    image_filename = None
    file = request.files.get("before_image")
    if file and file.filename and allowed_file(file.filename):
        ext = file.filename.rsplit(".", 1)[1].lower()
        image_filename = f"before_{uuid.uuid4().hex[:10]}.{ext}"
        file.save(os.path.join(app.config["UPLOAD_FOLDER"], image_filename))

    code = f"GRV-{datetime.now().year}-{uuid.uuid4().hex[:5].upper()}"
    now = datetime.now().strftime("%Y-%m-%d %H:%M")

    with get_db() as conn:
        conn.execute("""
            INSERT INTO complaints (
                complaint_code, citizen_name, phone, category, ward,
                description, latitude, longitude, before_image, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            code, citizen_name, phone, category, ward,
            description, latitude, longitude, image_filename, now, now
        ))

    return jsonify({"message": "Complaint registered", "complaint_code": code}), 201


@app.route("/api/complaints/<code>", methods=["GET"])
def get_complaint(code):
    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM complaints WHERE UPPER(complaint_code) = UPPER(?)",
            (code.strip(),)
        ).fetchone()
    if not row:
        return jsonify({"error": "Complaint ID not found"}), 404
    return jsonify(dict(row))


@app.route("/api/complaints/<int:cid>/upvote", methods=["POST"])
def upvote_complaint(cid):
    with get_db() as conn:
        conn.execute("UPDATE complaints SET upvotes = upvotes + 1 WHERE id = ?", (cid,))
        row = conn.execute("SELECT upvotes FROM complaints WHERE id = ?", (cid,)).fetchone()
    if not row:
        return jsonify({"error": "Not found"}), 404
    return jsonify({"upvotes": row["upvotes"]})


@app.route("/api/complaints/<int:cid>/status", methods=["POST"])
def update_status(cid):
    admin_key = request.form.get("admin_key", "")
    if admin_key != "admin123":
        return jsonify({"error": "Invalid Admin Passcode"}), 403

    status = request.form.get("status", "Verified")
    remarks = request.form.get("admin_remarks", "").strip()
    now = datetime.now().strftime("%Y-%m-%d %H:%M")

    after_filename = None
    file = request.files.get("after_image")
    if file and file.filename and allowed_file(file.filename):
        ext = file.filename.rsplit(".", 1)[1].lower()
        after_filename = f"after_{uuid.uuid4().hex[:10]}.{ext}"
        file.save(os.path.join(app.config["UPLOAD_FOLDER"], after_filename))

    with get_db() as conn:
        if after_filename:
            conn.execute("""
                UPDATE complaints
                SET status = ?, admin_remarks = ?, after_image = ?, updated_at = ?
                WHERE id = ?
            """, (status, remarks, after_filename, now, cid))
        else:
            conn.execute("""
                UPDATE complaints
                SET status = ?, admin_remarks = ?, updated_at = ?
                WHERE id = ?
            """, (status, remarks, now, cid))

    return jsonify({"message": "Status updated"})


if __name__ == "__main__":
    init_db()
    app.run(debug=True)