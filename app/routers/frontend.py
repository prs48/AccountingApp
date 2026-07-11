from pathlib import Path
from fastapi import APIRouter
from fastapi.responses import FileResponse

router = APIRouter()

BASE_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = BASE_DIR / "static"

@router.get("/items", include_in_schema=False)
def frontend_items() -> FileResponse:
    return FileResponse(STATIC_DIR / "items.html")
