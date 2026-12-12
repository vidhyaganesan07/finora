"""Health check, app configuration summary and user preferences."""
from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..config import get_settings
from ..database import get_db
from ..llm import describe_llm
from ..market.service import build_market_provider
from ..prompts import MODES
from ..routers.chat import get_prefs
from ..schemas import PreferencesIn, PreferencesOut

router = APIRouter(prefix="/api", tags=["meta"])


@router.get("/health")
def health(db: Session = Depends(get_db)):
    settings = get_settings()
    try:
        db.execute(text("SELECT 1"))
        db_ok = True
    except Exception:  # noqa: BLE001
        db_ok = False
    market = build_market_provider(settings)
    return {
        "status": "ok" if db_ok else "degraded",
        "app": "FINORA",
        "database": "ok" if db_ok else "error",
        # Shows whether keys are *configured*; it never reveals the keys.
        "llm": describe_llm(settings),
        "market": {"configured": market.name != "none", "provider": market.name},
        "modes": {k: v["label"] for k, v in MODES.items()},
    }


@router.get("/preferences", response_model=PreferencesOut)
def read_preferences(db: Session = Depends(get_db)):
    return get_prefs(db)


@router.put("/preferences", response_model=PreferencesOut)
def update_preferences(body: PreferencesIn, db: Session = Depends(get_db)):
    prefs = get_prefs(db)
    for field, value in body.model_dump(exclude_none=True).items():
        setattr(prefs, field, value.strip() if isinstance(value, str) else value)
    db.commit()
    return prefs
