import json
import os
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional
from models import ProjectMetadata, Crack, Section, SurveyDay, Project, DuplicateProjectOptions
from database import db
from google.cloud import firestore
from google.cloud.firestore import FieldFilter

DEFAULT_SECTION_COLORS = ['#2563eb', '#dc2626', '#16a34a', '#8b5cf6', '#f59e0b', '#0ea5e9', '#db2777', '#14b8a6']
DEFAULT_DAY_COLORS = ['#2563eb', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4', '#ec4899', '#84cc16']
DEFAULT_TEMP_COLOR = '#dc2626'
DEFAULT_TEMP_SETTINGS = {
    "enabled": True,
    "color": DEFAULT_TEMP_COLOR,
    "min": "",
    "max": "",
    "dtick": "",
    "yTitle": "Temperature (<sup>o</sup>F)",
}

def get_db():
    if db is None:
        raise RuntimeError(
            "Firestore client is not initialized. Please configure serviceAccountKey.json in the server folder."
        )
    return db

def get_next_id(collection_name: str) -> int:
    client = get_db()
    try:
        docs = client.collection(collection_name).order_by("id", direction=firestore.Query.DESCENDING).limit(1).get()
        if docs:
            val = docs[0].to_dict().get("id")
            if isinstance(val, (int, float)):
                return int(val) + 1
            if isinstance(val, str) and val.isdigit():
                return int(val) + 1
    except Exception:
        pass

    # Fallback scanning if index is building or not present
    all_docs = client.collection(collection_name).get()
    max_id = 0
    for doc in all_docs:
        val = doc.to_dict().get("id")
        if isinstance(val, (int, float)) and int(val) > max_id:
            max_id = int(val)
        elif isinstance(val, str) and val.isdigit() and int(val) > max_id:
            max_id = int(val)
    return max_id + 1

def get_next_ids(collection_name: str, count: int) -> List[int]:
    start = get_next_id(collection_name)
    return list(range(start, start + count))

def batch_delete_docs(docs):
    client = get_db()
    batch = client.batch()
    count = 0
    for doc in docs:
        ref = doc.reference if hasattr(doc, "reference") else doc
        batch.delete(ref)
        count += 1
        if count >= 450:
            batch.commit()
            batch = client.batch()
            count = 0
    if count > 0:
        batch.commit()

def batch_set_docs(collection_name: str, items: List[dict]):
    if not items:
        return
    client = get_db()
    batch = client.batch()
    count = 0
    for item in items:
        ref = client.collection(collection_name).document(str(item["id"]))
        batch.set(ref, item)
        count += 1
        if count >= 450:
            batch.commit()
            batch = client.batch()
            count = 0
    if count > 0:
        batch.commit()

def load_data(project_id: int) -> ProjectMetadata:
    client = get_db()
    # Tolerance from project_metadata
    meta_docs = client.collection("project_metadata").where(filter=FieldFilter("project_id", "==", project_id)).limit(1).get()
    tolerance = 0.1
    if meta_docs:
        tolerance = meta_docs[0].to_dict().get("tolerance", 0.1)

    # Sections
    sec_docs = client.collection("sections").where(filter=FieldFilter("project_id", "==", project_id)).get()
    sections = [Section(**s.to_dict()) for s in sec_docs]
    sections.sort(key=lambda s: (s.start_station, s.id or 0))

    # Survey Days
    day_docs = client.collection("survey_days").where(filter=FieldFilter("project_id", "==", project_id)).get()
    day_dicts = [d.to_dict() for d in day_docs]
    day_dicts.sort(key=lambda x: (x.get("order_index", 0), x.get("id", 0)))
    survey_days = [SurveyDay(**d) for d in day_dicts]

    # Cracks
    crack_docs = client.collection("cracks").where(filter=FieldFilter("project_id", "==", project_id)).get()
    cracks = [Crack(**c.to_dict()) for c in crack_docs]
    cracks.sort(key=lambda c: c.distance)

    return ProjectMetadata(sections=sections, survey_days=survey_days, cracks=cracks, tolerance=tolerance, project_id=project_id)

def save_data(data: ProjectMetadata):
    client = get_db()
    
    # --- Project Metadata ---
    meta_docs = client.collection("project_metadata").where(filter=FieldFilter("project_id", "==", data.project_id)).limit(1).get()
    if meta_docs:
        meta_docs[0].reference.set({"project_id": data.project_id, "tolerance": data.tolerance}, merge=True)
    else:
        new_meta_id = get_next_id("project_metadata")
        client.collection("project_metadata").document(str(new_meta_id)).set({
            "id": new_meta_id,
            "project_id": data.project_id,
            "tolerance": data.tolerance
        })

    # --- Sections ---
    kept_section_ids = []
    if data.sections:
        for s in data.sections:
            d = json.loads(s.json())
            d["project_id"] = data.project_id
            sec_id = d.get("id")
            if sec_id is None or (isinstance(sec_id, int) and sec_id < 0):
                sec_id = get_next_id("sections")
                d["id"] = sec_id
            client.collection("sections").document(str(sec_id)).set(d)
            kept_section_ids.append(sec_id)

    # Delete removed sections for this project
    existing_secs = client.collection("sections").where(filter=FieldFilter("project_id", "==", data.project_id)).get()
    for row in existing_secs:
        s_data = row.to_dict()
        s_id = s_data.get("id")
        if s_id not in kept_section_ids:
            # Orphan associated cracks
            orphans = client.collection("cracks").where(filter=FieldFilter("section_id", "==", s_id)).where(filter=FieldFilter("project_id", "==", data.project_id)).get()
            for o in orphans:
                o.reference.update({"section_id": None})
            row.reference.delete()

    # --- Survey Days ---
    if data.survey_days:
        for d in data.survey_days:
            dd = json.loads(d.json())
            dd["project_id"] = data.project_id
            day_id = dd.get("id")
            if day_id is None or (isinstance(day_id, int) and day_id < 0):
                day_id = get_next_id("survey_days")
                dd["id"] = day_id
            client.collection("survey_days").document(str(day_id)).set(dd)

    # --- Cracks ---
    cracks_to_insert = []
    cracks_to_update = []
    for c in data.cracks:
        cd = {"distance": c.distance, "day_id": c.day_id, "section_id": c.section_id, "project_id": data.project_id}
        if c.id is not None:
            cd["id"] = c.id
            cracks_to_update.append(cd)
        else:
            cracks_to_insert.append(cd)

    if cracks_to_insert:
        new_ids = get_next_ids("cracks", len(cracks_to_insert))
        for i, cd in enumerate(cracks_to_insert):
            cd["id"] = new_ids[i]
            cracks_to_update.append(cd)

    batch = client.batch()
    count = 0
    for cd in cracks_to_update:
        ref = client.collection("cracks").document(str(cd["id"]))
        batch.set(ref, cd)
        count += 1
        if count >= 450:
            batch.commit()
            batch = client.batch()
            count = 0
    if count > 0:
        batch.commit()

def get_section_for_distance(distance: float, sections: List[Section]) -> Optional[int]:
    for section in sections:
        if section.start_station <= distance < section.end_station:
            return section.id
    for section in sections:
        if distance == section.end_station:
            return section.id
    return None

def list_projects() -> List[dict]:
    client = get_db()
    docs = client.collection("projects").get()
    projects = [d.to_dict() for d in docs]
    projects.sort(key=lambda x: str(x.get("created_at", "")), reverse=True)
    return projects

def create_project(name: str) -> dict:
    client = get_db()
    try:
        new_id = get_next_id("projects")
        created_at = datetime.now(timezone.utc).isoformat()
        project_dict = {
            "id": new_id,
            "name": name,
            "created_at": created_at
        }
        client.collection("projects").document(str(new_id)).set(project_dict)

        # Initialize metadata
        meta_id = get_next_id("project_metadata")
        meta_payload = {
            "id": meta_id,
            "project_id": new_id,
            "tolerance": 0.1
        }
        client.collection("project_metadata").document(str(meta_id)).set(meta_payload)

        return project_dict
    except Exception as e:
        print(f"DEBUG EXCEPTION in create_project: {e}")
        return {}

def update_project(project_id: int, name: str) -> dict:
    client = get_db()
    doc_ref = client.collection("projects").document(str(project_id))
    doc_ref.set({"name": name}, merge=True)
    snap = doc_ref.get()
    return snap.to_dict() if snap.exists else {}

def delete_project(project_id: int):
    client = get_db()
    # Cascading delete all collections for this project
    batch_delete_docs(client.collection("cracks").where(filter=FieldFilter("project_id", "==", project_id)).get())
    batch_delete_docs(client.collection("survey_days").where(filter=FieldFilter("project_id", "==", project_id)).get())
    batch_delete_docs(client.collection("sections").where(filter=FieldFilter("project_id", "==", project_id)).get())
    batch_delete_docs(client.collection("project_metadata").where(filter=FieldFilter("project_id", "==", project_id)).get())
    client.collection("project_temperatures").document(str(project_id)).delete()
    client.collection("projects").document(str(project_id)).delete()

def duplicate_project(project_id: int, options: Optional[DuplicateProjectOptions] = None) -> dict:
    client = get_db()
    proj_doc = client.collection("projects").document(str(project_id)).get()
    if not proj_doc.exists:
        print(f"Error: Project {project_id} not found for duplication")
        return {}

    opts = options or DuplicateProjectOptions()
    orig_proj = proj_doc.to_dict()

    custom_name = (opts.name or "").strip()
    new_name = custom_name if custom_name else f"{orig_proj.get('name', 'Project')} (Copy)"
    new_project = create_project(new_name)
    if not new_project or "id" not in new_project:
        return {}
    new_id = new_project["id"]

    # Copy tolerance if requested
    if opts.tolerance:
        orig_meta = client.collection("project_metadata").where(filter=FieldFilter("project_id", "==", project_id)).limit(1).get()
        if orig_meta:
            tolerance = orig_meta[0].to_dict().get("tolerance", 0.1)
            new_meta = client.collection("project_metadata").where(filter=FieldFilter("project_id", "==", new_id)).limit(1).get()
            if new_meta:
                new_meta[0].reference.update({"tolerance": tolerance})

    # Copy sections if requested
    old_to_new_sec = {}
    copy_limits = opts.sections and opts.section_limits
    if opts.sections:
        sec_docs = client.collection("sections").where(filter=FieldFilter("project_id", "==", project_id)).get()
        orig_sections = [Section(**s.to_dict()) for s in sec_docs]
        orig_sections.sort(key=lambda s: (s.start_station, s.id or 0))
        if orig_sections:
            new_sec_ids = get_next_ids("sections", len(orig_sections))
            sec_dicts = []
            for idx, sec in enumerate(orig_sections):
                old_id = sec.id
                sec_dict = json.loads(sec.json())
                new_sec_id = new_sec_ids[idx]
                sec_dict["id"] = new_sec_id
                sec_dict["project_id"] = new_id
                if not opts.section_limits:
                    sec_dict["start_station"] = 0.0
                    sec_dict["end_station"] = 0.0
                if not opts.colors:
                    sec_dict["color"] = DEFAULT_SECTION_COLORS[idx % len(DEFAULT_SECTION_COLORS)]
                sec_dicts.append(sec_dict)
                old_to_new_sec[old_id] = new_sec_id
            batch_set_docs("sections", sec_dicts)

    # Copy survey days if requested
    old_to_new_day = {}
    if opts.survey_days:
        day_docs = client.collection("survey_days").where(filter=FieldFilter("project_id", "==", project_id)).get()
        day_dicts_orig = [d.to_dict() for d in day_docs]
        day_dicts_orig.sort(key=lambda x: (x.get("order_index", 0), x.get("id", 0)))
        orig_days = [SurveyDay(**d) for d in day_dicts_orig]
        if orig_days:
            new_day_ids = get_next_ids("survey_days", len(orig_days))
            day_dicts = []
            for idx, day in enumerate(orig_days):
                old_day_id = day.id
                day_dict = json.loads(day.json())
                new_day_id = new_day_ids[idx]
                day_dict["id"] = new_day_id
                day_dict["project_id"] = new_id
                if not opts.colors:
                    day_dict["color"] = DEFAULT_DAY_COLORS[idx % len(DEFAULT_DAY_COLORS)]
                day_dicts.append(day_dict)
                old_to_new_day[old_day_id] = new_day_id
            batch_set_docs("survey_days", day_dicts)

    # Copy cracks if both cracks and survey_days are requested (cracks require a valid day_id)
    if opts.cracks and opts.survey_days and old_to_new_day:
        crack_docs = client.collection("cracks").where(filter=FieldFilter("project_id", "==", project_id)).get()
        orig_cracks = [Crack(**c.to_dict()) for c in crack_docs]
        orig_cracks.sort(key=lambda c: c.distance)
        crack_dicts = []
        for crack in orig_cracks:
            mapped_day_id = old_to_new_day.get(crack.day_id)
            if mapped_day_id is None:
                continue
            c_dict = json.loads(crack.json())
            c_dict["project_id"] = new_id
            c_dict["day_id"] = mapped_day_id
            c_dict["section_id"] = old_to_new_sec.get(c_dict.get("section_id")) if copy_limits else None
            crack_dicts.append(c_dict)

        if crack_dicts:
            new_crack_ids = get_next_ids("cracks", len(crack_dicts))
            for idx, cd in enumerate(crack_dicts):
                cd["id"] = new_crack_ids[idx]
            batch_set_docs("cracks", crack_dicts)

    # Copy temperature data if requested
    if opts.temperature_data:
        temp_doc = client.collection("project_temperatures").document(str(project_id)).get()
        if temp_doc.exists:
            temp_raw = temp_doc.to_dict() or {}
            if temp_raw.get("fileName") and isinstance(temp_raw.get("data"), list):
                temp_dict = dict(temp_raw)
                temp_dict["projectId"] = new_id
                temp_dict["updatedAt"] = datetime.now(timezone.utc).isoformat()
                orig_settings = temp_raw.get("settings") if isinstance(temp_raw.get("settings"), dict) else {}
                if opts.chart_settings:
                    new_settings = dict(orig_settings)
                    if not opts.colors:
                        new_settings["color"] = DEFAULT_TEMP_COLOR
                else:
                    new_settings = {
                        **DEFAULT_TEMP_SETTINGS,
                        "color": orig_settings.get("color", DEFAULT_TEMP_COLOR) if opts.colors else DEFAULT_TEMP_COLOR,
                    }
                temp_dict["settings"] = new_settings
                client.collection("project_temperatures").document(str(new_id)).set(temp_dict)

    return new_project

def detect_conflicts(new_cracks: List[float], day_id: int, tolerance: float, existing_cracks: List[Crack]) -> List[Dict[str, Any]]:
    conflicts = []
    for dist in new_cracks:
        for existing in existing_cracks:
            if abs(dist - existing.distance) <= tolerance:
                conflicts.append({
                    "new_distance": dist,
                    "existing_crack": existing,
                    "day_id": day_id
                })
                break
    return conflicts

def calculate_spacing(cracks: List[Crack]) -> List[float]:
    if not cracks:
        return []
    sorted_dists = sorted([c.distance for c in cracks])
    spacings = []
    for i in range(1, len(sorted_dists)):
        spacings.append(sorted_dists[i] - sorted_dists[i-1])
    return spacings

def export_project(project_id: int) -> dict:
    data = load_data(project_id)
    return json.loads(data.json())

def import_project(project_id: int, data_dict: dict):
    client = get_db()
    # Delete existing data for this project
    batch_delete_docs(client.collection("cracks").where(filter=FieldFilter("project_id", "==", project_id)).get())
    batch_delete_docs(client.collection("survey_days").where(filter=FieldFilter("project_id", "==", project_id)).get())
    batch_delete_docs(client.collection("sections").where(filter=FieldFilter("project_id", "==", project_id)).get())

    # Update tolerance
    tolerance = data_dict.get("tolerance", 0.1)
    meta_docs = client.collection("project_metadata").where(filter=FieldFilter("project_id", "==", project_id)).limit(1).get()
    if meta_docs:
        meta_docs[0].reference.update({"tolerance": tolerance})
    else:
        meta_id = get_next_id("project_metadata")
        client.collection("project_metadata").document(str(meta_id)).set({
            "id": meta_id,
            "project_id": project_id,
            "tolerance": tolerance
        })

    # Import sections
    old_to_new_sec = {}
    sections = data_dict.get("sections", [])
    for sec in sections:
        old_id = sec.get("id")
        sec_dict = dict(sec)
        new_sec_id = get_next_id("sections")
        sec_dict["id"] = new_sec_id
        sec_dict["project_id"] = project_id
        client.collection("sections").document(str(new_sec_id)).set(sec_dict)
        old_to_new_sec[old_id] = new_sec_id

    # Import survey days
    old_to_new_day = {}
    survey_days = data_dict.get("survey_days", [])
    for day in survey_days:
        old_day_id = day.get("id")
        day_dict = dict(day)
        new_day_id = get_next_id("survey_days")
        day_dict["id"] = new_day_id
        day_dict["project_id"] = project_id
        client.collection("survey_days").document(str(new_day_id)).set(day_dict)
        old_to_new_day[old_day_id] = new_day_id

    # Import cracks
    cracks = data_dict.get("cracks", [])
    if cracks:
        new_crack_ids = get_next_ids("cracks", len(cracks))
        batch = client.batch()
        count = 0
        for i, crack in enumerate(cracks):
            c_dict = dict(crack)
            c_dict["id"] = new_crack_ids[i]
            c_dict["project_id"] = project_id
            c_dict["section_id"] = old_to_new_sec.get(c_dict.get("section_id"))
            c_dict["day_id"] = old_to_new_day.get(c_dict.get("day_id"))
            ref = client.collection("cracks").document(str(c_dict["id"]))
            batch.set(ref, c_dict)
            count += 1
            if count >= 450:
                batch.commit()
                batch = client.batch()
                count = 0
        if count > 0:
            batch.commit()

SUPER_ADMINS = ['samuel.alalade@ttu.edu', 'alaladesambluez@gmail.com']

def is_user_authorized(email: str) -> bool:
    if not email:
        return False
    clean = email.strip().lower()
    if clean in [sa.lower() for sa in SUPER_ADMINS]:
        return True
    client = get_db()
    doc = client.collection("authorized_users").document(clean).get()
    return doc.exists

def list_authorized_users() -> List[dict]:
    client = get_db()
    docs = client.collection("authorized_users").get()
    users = [d.to_dict() for d in docs]
    for sa in SUPER_ADMINS:
        if not any(u.get("email", "").lower() == sa.lower() for u in users):
            users.insert(0, {
                "id": sa.lower(),
                "email": sa,
                "role": "admin",
                "added_by": "system",
                "added_at": "Permanent Super Admin"
            })
    users.sort(key=lambda x: x.get("email", "").lower())
    return users

def add_authorized_user(email: str, role: str = "user", added_by: str = "admin") -> dict:
    clean = email.strip().lower()
    client = get_db()
    payload = {
        "id": clean,
        "email": clean,
        "role": role,
        "added_by": added_by,
        "added_at": datetime.now(timezone.utc).isoformat()
    }
    client.collection("authorized_users").document(clean).set(payload)
    return payload

def delete_authorized_user(email: str) -> bool:
    clean = email.strip().lower()
    if clean in [sa.lower() for sa in SUPER_ADMINS]:
        raise ValueError("Permanent Super Admins cannot be removed.")
    client = get_db()
    client.collection("authorized_users").document(clean).delete()
    return True

