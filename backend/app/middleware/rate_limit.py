"""Redis-based rate limiting middleware."""
from fastapi import Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from app.core.cache import cache_increment, cache_ttl
from app.config import settings

# Route-specific limits: (max_requests, window_seconds)
RATE_LIMITS: dict[str, tuple[int, int]] = {
    "/api/v1/auth/login":         (settings.RATE_LIMIT_LOGIN_MAX, settings.RATE_LIMIT_LOGIN_WINDOW),
    "/api/v1/auth/register":      (3, 3600),
    "/api/v1/auth/resend-otp":    (settings.RATE_LIMIT_OTP_MAX, settings.RATE_LIMIT_OTP_WINDOW),
    "/api/v1/auth/forgot-password": (3, 3600),
}


class RateLimitMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> Response:
        path = request.url.path
        limit_config = RATE_LIMITS.get(path)

        if limit_config:
            max_requests, window_seconds = limit_config
            # Identify client by IP (respect X-Forwarded-For behind Nginx)
            forwarded_for = request.headers.get("X-Forwarded-For")
            client_ip = forwarded_for.split(",")[0].strip() if forwarded_for else (
                request.client.host if request.client else "unknown"
            )
            key = f"rate:{path}:{client_ip}"

            count = await cache_increment(key, ttl_seconds=window_seconds)
            if count > max_requests:
                retry_after = await cache_ttl(key)
                return JSONResponse(
                    status_code=429,
                    content={
                        "error": True,
                        "status_code": 429,
                        "detail": "Too many requests. Please try again later.",
                    },
                    headers={"Retry-After": str(max(retry_after, 1))},
                )

        return await call_next(request)
