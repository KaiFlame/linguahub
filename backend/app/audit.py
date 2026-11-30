import json
import logging
from datetime import UTC, datetime

from fastapi import Request

logger = logging.getLogger("uvicorn.error")


def audit(request: Request, event: str) -> None:
    logger.info(
        "%s",
        json.dumps(
            {
                "event": event,
                "request_id": request.state.request_id,
                "timestamp": datetime.now(UTC).isoformat(),
            },
            separators=(",", ":"),
        ),
    )
