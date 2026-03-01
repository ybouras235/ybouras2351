"""Redis cache helper functions."""
from typing import Optional
from app.database import get_redis


async def cache_set(key: str, value: str, ttl_seconds: int) -> None:
    redis = await get_redis()
    await redis.setex(key, ttl_seconds, value)


async def cache_get(key: str) -> Optional[str]:
    redis = await get_redis()
    return await redis.get(key)


async def cache_delete(key: str) -> None:
    redis = await get_redis()
    await redis.delete(key)


async def cache_exists(key: str) -> bool:
    redis = await get_redis()
    return await redis.exists(key) == 1


async def cache_increment(key: str, ttl_seconds: Optional[int] = None) -> int:
    redis = await get_redis()
    count = await redis.incr(key)
    if count == 1 and ttl_seconds:
        await redis.expire(key, ttl_seconds)
    return count


async def cache_ttl(key: str) -> int:
    redis = await get_redis()
    return await redis.ttl(key)
