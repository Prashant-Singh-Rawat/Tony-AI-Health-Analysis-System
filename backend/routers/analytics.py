from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy.orm import Session

from database import get_db
from deps import get_current_user
import excel_analytics
import models

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


@router.get("/records")
def get_patient_analytics_records(
    scope: Literal["clinic", "personal"] = Query(default="clinic"),
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Return aggregated patient records (total patients, problem counts, per-patient check frequency,
    current vs previous analyses, learned parameter schemas) plus saved DB Excel exports list.
    """
    snapshot = excel_analytics.compute_analytics_snapshot(
        db=db,
        scope=scope,
        current_user_id=current_user.id,
    )
    exports_query = db.query(models.AnalyticsExcelExport)
    if scope == "personal":
        exports_query = exports_query.filter(models.AnalyticsExcelExport.created_by_user_id == current_user.id)
    saved_exports = (
        exports_query.order_by(models.AnalyticsExcelExport.created_at.desc())
        .limit(20)
        .all()
    )
    snapshot["saved_exports"] = [
        {
            "id": ex.id,
            "filename": ex.filename,
            "scope": ex.scope,
            "created_at": ex.created_at.isoformat() if ex.created_at else None,
            "total_patients": ex.total_patients,
            "total_analyses": ex.total_analyses,
            "summary": ex.summary_json,
            "size_bytes": len(ex.xlsx_content) if ex.xlsx_content else 0,
        }
        for ex in saved_exports
    ]
    return snapshot


@router.post("/excel/generate")
def generate_and_save_excel(
    scope: Literal["clinic", "personal"] = Query(default="clinic"),
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Generate a multi-sheet .xlsx patient analytics workbook and save it inside the database."""
    export_row = excel_analytics.save_excel_export_to_db(
        db=db,
        created_by_user_id=current_user.id,
        scope=scope,
    )
    return {
        "id": export_row.id,
        "filename": export_row.filename,
        "scope": export_row.scope,
        "created_at": export_row.created_at.isoformat() if export_row.created_at else None,
        "total_patients": export_row.total_patients,
        "total_analyses": export_row.total_analyses,
        "summary": export_row.summary_json,
        "size_bytes": len(export_row.xlsx_content) if export_row.xlsx_content else 0,
    }


@router.get("/excel/exports")
def list_saved_excel_exports(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List saved Excel analytics workbooks stored in the database."""
    rows = (
        db.query(models.AnalyticsExcelExport)
        .order_by(models.AnalyticsExcelExport.created_at.desc())
        .limit(30)
        .all()
    )
    return [
        {
            "id": ex.id,
            "filename": ex.filename,
            "scope": ex.scope,
            "created_at": ex.created_at.isoformat() if ex.created_at else None,
            "total_patients": ex.total_patients,
            "total_analyses": ex.total_analyses,
            "summary": ex.summary_json,
            "size_bytes": len(ex.xlsx_content) if ex.xlsx_content else 0,
        }
        for ex in rows
    ]


@router.get("/excel/exports/{export_id}/download")
def download_saved_excel_export(
    export_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Download an Excel (.xlsx) analytics workbook previously saved in the database."""
    export_row = (
        db.query(models.AnalyticsExcelExport)
        .filter(models.AnalyticsExcelExport.id == export_id)
        .first()
    )
    if not export_row:
        raise HTTPException(status_code=404, detail="Saved Excel export not found")
    if export_row.scope == "personal" and export_row.created_by_user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to download this personal export")

    return Response(
        content=bytes(export_row.xlsx_content),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{export_row.filename}"'},
    )
