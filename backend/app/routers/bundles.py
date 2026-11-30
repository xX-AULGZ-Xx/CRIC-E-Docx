"""API endpoints for สผ. Procurement Bundles and Teaching/Post-Teaching Document Bundles."""

from __future__ import annotations

import uuid
from pathlib import Path
from typing import Any

from fastapi import APIRouter, File, Header, HTTPException, UploadFile
from pydantic import BaseModel

from app.config import ATTACHMENTS_DIR, RENDERED_DIR
from app.db import db
from app.engine.division_forms_engine import FORM_TITLES, generate_division_form
from app.engine.qa_tools_engine import inspect_qa_tool_schema, list_qa_tools, render_qa_tool
from app.engine.sp_engine import generate_sp_bundle
from app.engine.teaching_engine import (
    generate_course_syllabus,
    generate_lesson_plan,
    generate_online_teaching_report,
    generate_post_teaching_normal,
)
from app.routers.auth import resolve_current_user
from app.routers.settings import get_effective_integrations, get_effective_org_profile
from app.services.notifier import notify_workflow_event

router = APIRouter(prefix="/v1/bundles", tags=["bundles"])


class BundleRenderRequest(BaseModel):
    doc_type: str | None = None
    payload: dict[str, Any]
    convert_pdf: bool = True
    preview_key: str | None = None


class BundleSaveRequest(BaseModel):
    id: str | None = None
    doc_type: str | None = None
    subject: str | None = None
    division_code: str = "ฝว."
    payload: dict[str, Any]
    convert_pdf: bool = True


class BundleSubmitRequest(BaseModel):
    reviewer_email: str | None = None
    approver_email: str = "director@cric.ac.th"


def _safe_prefix(prefix_raw: str | None, fallback: str) -> str:
    if not prefix_raw:
        return fallback
    cleaned = "".join(c for c in prefix_raw if c.isalnum() or c in ("-", "_"))[:24]
    return f"preview_{cleaned or fallback}"


def _run_teaching_generator(doc_type: str, payload: dict[str, Any], prefix: str, org_profile: dict[str, Any], convert_pdf: bool) -> dict[str, Any]:
    if doc_type == "course_syllabus":
        return generate_course_syllabus(payload, RENDERED_DIR, prefix, org_profile, convert_pdf=convert_pdf)
    if doc_type == "lesson_plan":
        return generate_lesson_plan(payload, RENDERED_DIR, prefix, org_profile, convert_pdf=convert_pdf)
    if doc_type == "post_teaching_normal":
        return generate_post_teaching_normal(payload, RENDERED_DIR, prefix, org_profile, convert_pdf=convert_pdf)
    if doc_type == "post_teaching_online":
        return generate_online_teaching_report(payload, RENDERED_DIR, prefix, org_profile, convert_pdf=convert_pdf)
    raise HTTPException(status_code=400, detail=f"ไม่รองรับประเภทเอกสารการสอน: {doc_type}")


def _attach_instructor_signature(payload: dict[str, Any], user: dict[str, Any]) -> dict[str, Any]:
    out = dict(payload)
    if out.get("include_instructor_signature", True):
        sig_path = str(user.get("signature_storage_path") or "").strip()
        if sig_path and Path(sig_path).exists():
            sigs = dict(out.get("signatures") or {})
            sigs.setdefault("instructor", sig_path)
            out["signatures"] = sigs
    return out


def _save_bundle_document(
    user: dict[str, Any],
    doc_id: str | None,
    doc_type: str,
    subject: str,
    division_code: str,
    payload: dict[str, Any],
    render_res: dict[str, Any],
) -> dict[str, Any]:
    new_id = doc_id or str(uuid.uuid4())
    bundle_files = render_res.get("bundle_files") or []
    first = bundle_files[0] if bundle_files else {}
    stored_payload = {
        **payload,
        "type": doc_type,
        "bundle_files": bundle_files,
        "zip_url": render_res.get("zip_url", ""),
        "zip_filename": render_res.get("zip_filename", ""),
        "merged_pdf_url": render_res.get("merged_pdf_url", ""),
        "merged_pdf_filename": render_res.get("merged_pdf_filename", ""),
    }
    actor_tag = str(user.get("email") or user.get("username") or user.get("id") or "user")
    doc = db.save_document(
        {
            "id": new_id,
            "doc_type": doc_type,
            "division_code": division_code,
            "doc_number": str(payload.get("doc_number") or ""),
            "is_circular": False,
            "speed_level": "",
            "secrecy_level": "",
            "font_family": "TH Sarabun New",
            "subject": subject,
            "payload_json": stored_payload,
            "status": "draft",
            "docx_path": first.get("file_url") or render_res.get("zip_url") or "",
            "pdf_path": render_res.get("merged_pdf_url") or first.get("pdf_url") or "",
            "created_by": actor_tag,
        }
    )
    db.add_audit_log(new_id, actor_tag, "bundle_saved", {"doc_type": doc_type, "files": len(bundle_files)})
    doc["page_image_urls"] = first.get("page_image_urls") or []
    return doc


@router.post("/sp/render")
def render_sp_bundle(req: BundleRenderRequest, x_user_email: str | None = Header(default=None)):
    resolve_current_user(x_user_email)
    org_profile = get_effective_org_profile()
    prefix = _safe_prefix(req.preview_key, uuid.uuid4().hex[:8])
    return generate_sp_bundle(req.payload, RENDERED_DIR, prefix, org_profile, convert_pdf=req.convert_pdf)


@router.post("/sp/save")
def save_sp_bundle(req: BundleSaveRequest, x_user_email: str | None = Header(default=None)):
    user = resolve_current_user(x_user_email)
    doc_id = req.id or str(uuid.uuid4())
    org_profile = get_effective_org_profile()
    render_res = generate_sp_bundle(req.payload, RENDERED_DIR, f"doc_{doc_id}", org_profile, convert_pdf=req.convert_pdf)
    subject = req.subject or f"ชุดจัดซื้อวัสดุฝึก: {req.payload.get('project_name') or 'โครงการใหม่'}"
    doc = _save_bundle_document(user, doc_id, "sp_bundle", subject, req.division_code, req.payload, render_res)
    return {"document": doc, "render": render_res}


@router.post("/teaching/render")
def render_teaching_bundle(req: BundleRenderRequest, x_user_email: str | None = Header(default=None)):
    user = resolve_current_user(x_user_email)
    org_profile = get_effective_org_profile()
    doc_type = req.doc_type or str(req.payload.get("type") or "course_syllabus")
    prefix = _safe_prefix(req.preview_key, uuid.uuid4().hex[:8])
    enriched = _attach_instructor_signature(req.payload, user)
    return _run_teaching_generator(doc_type, enriched, prefix, org_profile, convert_pdf=req.convert_pdf)


@router.post("/teaching/save")
def save_teaching_bundle(req: BundleSaveRequest, x_user_email: str | None = Header(default=None)):
    user = resolve_current_user(x_user_email)
    doc_id = req.id or str(uuid.uuid4())
    org_profile = get_effective_org_profile()
    doc_type = req.doc_type or str(req.payload.get("type") or "course_syllabus")
    enriched = _attach_instructor_signature(req.payload, user)
    render_res = _run_teaching_generator(doc_type, enriched, f"doc_{doc_id}", org_profile, convert_pdf=req.convert_pdf)
    default_titles = {
        "course_syllabus": f"กำหนดการสอน {req.payload.get('course_code', '')} {req.payload.get('course_name', '')}".strip(),
        "lesson_plan": f"แผนการจัดการเรียนรู้ {req.payload.get('course_code', '')} {req.payload.get('course_name', '')}".strip(),
        "post_teaching_normal": f"รายงานบันทึกหลังการสอน สัปดาห์ที่ {req.payload.get('week_start', 1)}-{req.payload.get('week_end', 4)}",
        "post_teaching_online": f"รายงานการสอนออนไลน์ สัปดาห์ที่ {req.payload.get('week_number', 1)}",
    }
    subject = req.subject or default_titles.get(doc_type, "เอกสารงานสอน")
    doc = _save_bundle_document(user, doc_id, doc_type, subject, req.division_code, enriched, render_res)
    return {"document": doc, "render": render_res}


@router.post("/teaching/upload-photo")
async def upload_teaching_photo(file: UploadFile = File(...), x_user_email: str | None = Header(default=None)):
    user = resolve_current_user(x_user_email)
    ext = Path(file.filename or "").suffix.lower()
    if ext not in (".jpg", ".jpeg", ".png", ".webp"):
        raise HTTPException(status_code=400, detail="รองรับเฉพาะไฟล์ภาพ .jpg, .jpeg, .png หรือ .webp เท่านั้น")
    data = await file.read()
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="ขนาดรูปภาพต้องไม่เกิน 10 MB")
    fname = f"teach_{uuid.uuid4().hex[:12]}{ext}"
    ATTACHMENTS_DIR.mkdir(parents=True, exist_ok=True)
    target = ATTACHMENTS_DIR / fname
    target.write_bytes(data)
    db.add_audit_log(None, str(user.get("email") or "user"), "teaching_photo_uploaded", {"filename": fname})
    return {"filename": fname, "original_name": file.filename}


class DivisionFormRequest(BaseModel):
    id: str | None = None
    form_type: str
    payload: dict[str, Any] = {}
    convert_pdf: bool = True
    preview_key: str | None = None
    subject: str = ""
    division_code: str = "ฝบ."


def _format_form_render_response(res: dict[str, Any]) -> dict[str, Any]:
    docx_p: Path = res["docx_path"]
    pdf_p: Path | None = res.get("pdf_path")
    png_ps: list[Path] = res.get("png_paths") or []
    return {
        "form_type": res["form_type"],
        "title": res["title"],
        "docx_filename": docx_p.name,
        "docx_url": f"/v1/files/rendered/{docx_p.name}",
        "pdf_filename": pdf_p.name if pdf_p else None,
        "pdf_url": f"/v1/files/rendered/{pdf_p.name}" if pdf_p else None,
        "page_image_urls": [f"/v1/files/rendered/{p.name}" for p in png_ps],
        "docx_path": str(docx_p),
        "pdf_path": str(pdf_p) if pdf_p else "",
    }


@router.get("/division-links")
def get_division_external_links():
    integ = get_effective_integrations()
    return {
        "links": {
            "repair_system_url": integ.get("repair_system_url", ""),
            "short_course_url": integ.get("short_course_url", ""),
            "student_screening_url": integ.get("student_screening_url", ""),
            "project_system_url": integ.get("project_system_url", "https://plan.cric.ac.th"),
            "evaluation_system_url": integ.get("evaluation_system_url", ""),
        }
    }


@router.post("/forms/render")
def render_division_form_preview(req: DivisionFormRequest, x_user_email: str | None = Header(default=None)):
    user = resolve_current_user(x_user_email)
    if req.form_type not in FORM_TITLES:
        raise HTTPException(status_code=400, detail=f"ไม่รองรับแบบฟอร์มประเภท {req.form_type}")
    org_profile = get_effective_org_profile()
    key = "".join(ch for ch in (req.preview_key or uuid.uuid4().hex[:8]) if ch.isalnum() or ch in ("_", "-"))
    enriched = _attach_instructor_signature(req.payload, user)
    res = generate_division_form(req.form_type, enriched, RENDERED_DIR, f"preview_{key}", org_profile, convert_pdf=req.convert_pdf)
    return _format_form_render_response(res)


@router.post("/forms/save")
def save_division_form_document(req: DivisionFormRequest, x_user_email: str | None = Header(default=None)):
    user = resolve_current_user(x_user_email)
    if req.form_type not in FORM_TITLES:
        raise HTTPException(status_code=400, detail=f"ไม่รองรับแบบฟอร์มประเภท {req.form_type}")
    org_profile = get_effective_org_profile()
    user_email = str(user.get("email") or user.get("username") or "user")
    doc_id = str(uuid.uuid4())
    if req.id:
        existing = db.get_document(req.id)
        if existing:
            if existing.get("created_by") != user_email and user.get("role") not in ("admin", "saraban_admin", "director"):
                raise HTTPException(status_code=403, detail="ไม่มีสิทธิ์แก้ไขเอกสารฉบับนี้")
            doc_id = existing["id"]
    enriched = _attach_instructor_signature(req.payload, user)
    res = generate_division_form(req.form_type, enriched, RENDERED_DIR, f"doc_{doc_id}", org_profile, convert_pdf=req.convert_pdf)
    fmt = _format_form_render_response(res)
    subject = req.subject or str(req.payload.get("subject") or req.payload.get("project_name") or req.payload.get("plan_name") or req.payload.get("purpose") or FORM_TITLES[req.form_type])
    doc = db.save_document(
        {
            "id": doc_id,
            "doc_type": req.form_type,
            "division_code": req.division_code or "ฝบ.",
            "doc_number": str(req.payload.get("doc_number") or ""),
            "is_circular": False,
            "speed_level": "ปกติ",
            "secrecy_level": "ปกติ",
            "font_family": "TH Sarabun New",
            "subject": subject,
            "payload_json": enriched,
            "status": "draft",
            "docx_path": fmt["docx_path"],
            "pdf_path": fmt["pdf_path"],
            "created_by": str(user.get("email") or user.get("username") or "user"),
        }
    )
    db.add_audit_log(doc_id, str(user.get("email") or "user"), "saved_draft", {"doc_type": req.form_type})
    return {"document": doc, "render": fmt}


class QaToolRenderRequest(BaseModel):
    payload: dict[str, Any] = {}
    convert_pdf: bool = True
    preview_key: str | None = None
    subject: str = ""


@router.get("/qa-tools")
def get_qa_tools_catalog():
    return {"tools": list_qa_tools()}


@router.get("/qa-tools/{code}")
def get_qa_tool_detail(code: str):
    try:
        return inspect_qa_tool_schema(code)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/qa-tools/{code}/render")
def render_qa_tool_preview(code: str, req: QaToolRenderRequest, x_user_email: str | None = Header(default=None)):
    user = resolve_current_user(x_user_email)
    org_profile = get_effective_org_profile()
    key = "".join(ch for ch in (req.preview_key or uuid.uuid4().hex[:8]) if ch.isalnum() or ch in ("_", "-"))
    enriched = _attach_instructor_signature(req.payload, user)
    try:
        res = render_qa_tool(code, enriched, RENDERED_DIR, f"preview_{key}", org_profile, convert_pdf=req.convert_pdf)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    docx_p: Path = res["docx_path"]
    pdf_p: Path | None = res.get("pdf_path")
    png_ps: list[Path] = res.get("png_paths") or []
    return {
        "code": res["code"],
        "title": res["title"],
        "docx_filename": docx_p.name,
        "docx_url": f"/v1/files/rendered/{docx_p.name}",
        "pdf_filename": pdf_p.name if pdf_p else None,
        "pdf_url": f"/v1/files/rendered/{pdf_p.name}" if pdf_p else None,
        "page_image_urls": [f"/v1/files/rendered/{p.name}" for p in png_ps],
    }


@router.post("/qa-tools/{code}/save")
def save_qa_tool_document(code: str, req: QaToolRenderRequest, x_user_email: str | None = Header(default=None)):
    user = resolve_current_user(x_user_email)
    org_profile = get_effective_org_profile()
    doc_id = str(uuid.uuid4())
    enriched = _attach_instructor_signature(req.payload, user)
    try:
        res = render_qa_tool(code, enriched, RENDERED_DIR, f"doc_{doc_id}", org_profile, convert_pdf=req.convert_pdf)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    docx_p: Path = res["docx_path"]
    pdf_p: Path | None = res.get("pdf_path")
    doc = db.save_document(
        {
            "id": doc_id,
            "doc_type": f"qa_{code}",
            "division_code": res["division_code"],
            "doc_number": "",
            "is_circular": False,
            "speed_level": "ปกติ",
            "secrecy_level": "ปกติ",
            "font_family": "TH Sarabun New",
            "subject": req.subject or res["title"],
            "payload_json": enriched,
            "status": "draft",
            "docx_path": str(docx_p),
            "pdf_path": str(pdf_p) if pdf_p else "",
            "created_by": str(user.get("email") or user.get("username") or "user"),
        }
    )
    db.add_audit_log(doc_id, str(user.get("email") or "user"), "saved_draft", {"doc_type": f"qa_{code}"})
    return {
        "document": doc,
        "render": {
            "docx_url": f"/v1/files/rendered/{docx_p.name}",
            "pdf_url": f"/v1/files/rendered/{pdf_p.name}" if pdf_p else None,
            "page_image_urls": [f"/v1/files/rendered/{p.name}" for p in (res.get("png_paths") or [])],
        },
    }


@router.post("/{doc_id}/submit")
def submit_bundle_workflow(doc_id: str, body: BundleSubmitRequest, x_user_email: str | None = Header(default=None)):
    user = resolve_current_user(x_user_email)
    doc = db.get_document(doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail="ไม่พบเอกสารชุดที่ระบุ")
    steps: list[dict[str, str]] = []
    if body.reviewer_email:
        reviewer = db.get_user_by_email(body.reviewer_email)
        steps.append({"assignee_email": body.reviewer_email, "assignee_role": (reviewer or {}).get("role", "deputy_director")})
    approver = db.get_user_by_email(body.approver_email)
    steps.append({"assignee_email": body.approver_email, "assignee_role": (approver or {}).get("role", "director")})
    db.replace_approval_steps(doc_id, steps)
    new_status = "pending_review" if body.reviewer_email else "pending_approval"
    db.save_document({**doc, "status": new_status})
    actor_tag = str(user.get("email") or user.get("username") or "user")
    db.add_audit_log(doc_id, actor_tag, "submitted", {"steps": steps})
    updated = db.get_document(doc_id)
    if updated:
        notify_workflow_event("submitted", updated, actor_tag)
    return {"document": updated}


DIVISION_CODES = ("ฝบ.", "ฝว.", "ฝก.", "ฝย.")

DEFAULT_DIVISION_MASTER: dict[str, dict[str, Any]] = {
    "ฝบ.": {
        "vehicles": [
            {
                "id": "veh-van-01",
                "vehicle_type": "รถยนต์ราชการ (รถตู้)",
                "license_plate": "นข 1234 เชียงราย",
                "driver_name": "",
                "active": True,
                "note": "รถตู้โดยสาร 11 ที่นั่ง",
            },
            {
                "id": "veh-pickup-01",
                "vehicle_type": "รถยนต์ราชการ (รถกระบะ 4 ประตู)",
                "license_plate": "กฉ 5678 เชียงราย",
                "driver_name": "",
                "active": True,
                "note": "รถกระบะบรรทุก/เดินทาง",
            },
        ],
        "repair_locations": [
            "อาคารอำนวยการ",
            "ห้องประชุมกันเกรา",
            "แผนกวิชาเทคโนโลยีธุรกิจดิจิทัล",
            "แผนกวิชาช่างยนต์",
        ],
    },
    "ฝว.": {
        "companies": [],
        "default_semester": "2/2569",
        "default_overload_rate": 200,
    },
    "ฝก.": {
        "student_groups": ["ปวช.1", "ปวช.2", "ปวช.3", "ปวส.1", "ปวส.2"],
        "support_templates": [
            "ติดตามดูแลด้านการมาเรียนและให้คำปรึกษารายบุคคล",
            "ประสานงานแนะแนวและพิจารณาทุนการศึกษา",
        ],
    },
    "ฝย.": {
        "budget_year_be": 2570,
        "projects": [],
    },
}


def _can_edit_division(user: dict[str, Any], division_code: str) -> bool:
    role = str(user.get("role") or "")
    if role in ("admin", "saraban_admin", "director"):
        return True
    user_divs = {str(d).strip() for d in (user.get("division_codes") or []) if str(d).strip()}
    if user.get("division_code"):
        user_divs.add(str(user["division_code"]).strip())
    head_units = [str(u).strip() for u in (user.get("head_units") or []) if str(u).strip()]
    return division_code in user_divs and (role == "deputy_director" or len(head_units) > 0)


def _load_division_master() -> dict[str, dict[str, Any]]:
    stored = db.get_setting_json("division_master_data", {}) or {}
    merged: dict[str, dict[str, Any]] = {}
    for code, defaults in DEFAULT_DIVISION_MASTER.items():
        saved_block = stored.get(code) if isinstance(stored.get(code), dict) else {}
        merged[code] = {**defaults, **saved_block}
    return merged


@router.get("/division-master")
def get_division_master_data(x_user_email: str | None = Header(default=None)):
    user = resolve_current_user(x_user_email)
    data = _load_division_master()
    editable = [c for c in DIVISION_CODES if _can_edit_division(user, c)]
    return {"data": data, "editable_divisions": editable}


@router.put("/division-master/{division_code}")
def update_division_master_data(
    division_code: str,
    body: dict[str, Any],
    x_user_email: str | None = Header(default=None),
):
    user = resolve_current_user(x_user_email)
    if division_code not in DEFAULT_DIVISION_MASTER:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสฝ่าย {division_code}")
    if not _can_edit_division(user, division_code):
        raise HTTPException(status_code=403, detail=f"เฉพาะรองฯ ฝ่าย หัวหน้างานในฝ่าย {division_code} หรือผู้ดูแลระบบเท่านั้นที่แก้ไขข้อมูลได้")
    current = _load_division_master()
    allowed_keys = set(DEFAULT_DIVISION_MASTER[division_code].keys())
    updated_block = dict(current[division_code])
    for k, v in body.items():
        if k in allowed_keys:
            updated_block[k] = v
    current[division_code] = updated_block
    actor = str(user.get("email") or user.get("username") or "user")
    db.set_setting("division_master_data", current, actor)
    db.add_audit_log(None, actor, "division_master_updated", {"division_code": division_code})
    return {"ok": True, "division_code": division_code, "data": updated_block}

