from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import StockMovement
from app.schemas import StockMovementCreate, StockMovementRead
from app.services import apply_stock_movement

router = APIRouter(prefix="/stock", tags=["stock"])


@router.post("/movements", response_model=StockMovementRead)
def create_stock_movement(payload: StockMovementCreate, db: Session = Depends(get_db)):
    movement = StockMovement(**payload.model_dump())
    return apply_stock_movement(db, movement)


@router.get("/movements", response_model=list[StockMovementRead])
def list_stock_movements(db: Session = Depends(get_db)):
    return db.query(StockMovement).all()
