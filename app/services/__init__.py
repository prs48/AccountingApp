from pathlib import Path
import importlib.util
import inspect
from . import item_service

# Load the original services.py file directly to avoid import recursion.
_services_path = Path(__file__).resolve().parent.parent / "services.py"
spec = importlib.util.spec_from_file_location("_legacy_app_services", str(_services_path))
_legacy_services = importlib.util.module_from_spec(spec)
spec.loader.exec_module(_legacy_services)

# Re-export functions and attributes from legacy services
for _name, _obj in inspect.getmembers(_legacy_services):
	if not _name.startswith("_"):
		globals()[_name] = _obj

# Include the new item_service under the package namespace
globals()["item_service"] = item_service

__all__ = [name for name in globals().keys() if not name.startswith("_")]
