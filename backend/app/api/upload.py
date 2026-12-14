from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.responses import Response

from app.services.multimodal_parser import (
    ALLOWED_IMAGE_MIME,
    analyze_panel_image,
    build_sample_csv,
    build_sample_image,
    parse_telemetry_csv,
)

router = APIRouter(prefix="/api/upload", tags=["upload"])


@router.post("/image")
async def upload_image(file: UploadFile = File(...)):
    if file.content_type not in ALLOWED_IMAGE_MIME:
        raise HTTPException(
            status_code=400,
            detail=f"不支持的图片类型 {file.content_type}，仅支持 JPG/PNG/WebP",
        )
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="空文件")
    try:
        result = analyze_panel_image(raw)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"图像解析失败：{exc}") from exc
    return {"filename": file.filename, **result}


@router.post("/csv")
async def upload_csv(file: UploadFile = File(...)):
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="空文件")
    try:
        result = parse_telemetry_csv(raw)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"filename": file.filename, **result}


@router.get("/sample-csv")
def sample_csv():
    return Response(
        content=build_sample_csv(),
        media_type="text/csv",
        headers={
            "Content-Disposition": 'attachment; filename="sample_telemetry_24h.csv"'
        },
    )


@router.get("/sample-image/{case}")
def sample_image(case: str):
    if case not in ("dust", "hotspot"):
        raise HTTPException(status_code=400, detail="case 仅支持 dust / hotspot")
    data = build_sample_image(case)
    return Response(
        content=data,
        media_type="image/png",
        headers={
            "Content-Disposition": f'inline; filename="sample_{case}.png"'
        },
    )
