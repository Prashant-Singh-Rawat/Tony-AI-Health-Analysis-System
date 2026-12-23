from datetime import datetime, timezone
import logging
import math
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, HTTPException
import httpx

import config
import schemas

router = APIRouter(tags=["hospitals"])
logger = logging.getLogger(__name__)


def haversine(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Return distance in km between two GPS coordinates."""
    earth_radius_km = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(d_lon / 2) ** 2
    )
    return round(earth_radius_km * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 2)


OVERPASS_ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
]

GOOGLE_PLACES_NEARBY_URL = "https://places.googleapis.com/v1/places:searchNearby"
GOOGLE_PLACES_TEXT_URL = "https://places.googleapis.com/v1/places:searchText"


def _build_overpass_query(lat: float, lon: float, radius_m: int = 10000) -> str:
    return f"""
[out:json][timeout:25];
(
  node["amenity"="hospital"](around:{radius_m},{lat},{lon});
  way["amenity"="hospital"](around:{radius_m},{lat},{lon});
  node["amenity"="clinic"](around:{radius_m},{lat},{lon});
  way["amenity"="clinic"](around:{radius_m},{lat},{lon});
);
out center;
"""


async def _query_overpass(query: str) -> dict:
    async with httpx.AsyncClient(timeout=35, follow_redirects=True) as client:
        for endpoint in OVERPASS_ENDPOINTS:
            try:
                resp = await client.post(
                    endpoint,
                    data={"data": query},
                    headers={
                        "User-Agent": "TonyHealthApp/1.0 (health analysis platform)",
                        "Accept": "application/json",
                    },
                )
                if resp.status_code == 200:
                    return resp.json()
            except Exception:
                continue
    raise RuntimeError("All Overpass mirrors failed or timed out.")


async def _query_custom_hospital_api(
    lat: float,
    lon: float,
    radius_km: float,
    specialty: Optional[str],
    api_url: str,
    api_key: Optional[str],
) -> List[Dict[str, Any]]:
    """Fetch real-time hospital directory data from a configured external HIS/FHIR/Hospital API."""
    headers = {"Accept": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
        headers["X-API-Key"] = api_key

    params: Dict[str, Any] = {"lat": lat, "lon": lon, "radius_km": radius_km}
    if specialty:
        params["specialty"] = specialty

    async with httpx.AsyncClient(timeout=20, follow_redirects=True) as client:
        resp = await client.get(api_url, params=params, headers=headers)
        resp.raise_for_status()
        payload = resp.json()

    raw_items = payload.get("hospitals") or payload.get("results") or payload.get("entry") or []
    hospitals: List[Dict[str, Any]] = []
    for idx, item in enumerate(raw_items):
        if not isinstance(item, dict):
            continue
        el_lat = item.get("latitude") or item.get("lat")
        el_lon = item.get("longitude") or item.get("lon") or item.get("lng")
        if el_lat is None or el_lon is None:
            continue
        name = str(item.get("name") or item.get("facility_name") or f"Hospital {idx + 1}").strip()
        hospitals.append({
            "id": item.get("id") or f"his-{idx + 1}",
            "name": name,
            "type": item.get("type") or "Hospital",
            "address": item.get("address"),
            "phone": item.get("phone") or item.get("contact_phone"),
            "website": item.get("website"),
            "emergency": item.get("emergency"),
            "open_now": item.get("open_now"),
            "business_status": item.get("status") or "OPERATIONAL",
            "rating": item.get("rating"),
            "opening_hours": item.get("opening_hours"),
            "latitude": float(el_lat),
            "longitude": float(el_lon),
            "distance_km": haversine(lat, lon, float(el_lat), float(el_lon)),
            "maps_url": f"https://www.google.com/maps/dir/?api=1&destination={el_lat},{el_lon}",
            "data_source": "Hospital Live API",
        })
    hospitals.sort(key=lambda x: x["distance_km"])
    return hospitals


async def _query_google_places(
    lat: float,
    lon: float,
    radius_m: int,
    specialty: Optional[str],
    api_key: str,
) -> List[Dict[str, Any]]:
    """Query Google Places API (New v1) with an API key for live hospital operational details."""
    field_mask = ",".join([
        "places.id",
        "places.displayName",
        "places.formattedAddress",
        "places.location",
        "places.nationalPhoneNumber",
        "places.internationalPhoneNumber",
        "places.websiteUri",
        "places.currentOpeningHours",
        "places.businessStatus",
        "places.types",
        "places.googleMapsUri",
        "places.rating",
    ])
    headers = {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": api_key,
        "X-Goog-FieldMask": field_mask,
    }

    async with httpx.AsyncClient(timeout=20, follow_redirects=True) as client:
        if specialty and specialty.strip():
            body = {
                "textQuery": f"{specialty.strip()} hospital clinic emergency",
                "maxResultCount": 15,
                "locationBias": {
                    "circle": {
                        "center": {"latitude": lat, "longitude": lon},
                        "radius": float(min(radius_m, 50000)),
                    }
                },
            }
            resp = await client.post(GOOGLE_PLACES_TEXT_URL, json=body, headers=headers)
        else:
            body = {
                "includedTypes": ["hospital", "medical_clinic", "doctor"],
                "maxResultCount": 15,
                "locationRestriction": {
                    "circle": {
                        "center": {"latitude": lat, "longitude": lon},
                        "radius": float(min(radius_m, 50000)),
                    }
                },
            }
            resp = await client.post(GOOGLE_PLACES_NEARBY_URL, json=body, headers=headers)

        if resp.status_code >= 400:
            raise RuntimeError(f"Google Places API returned HTTP {resp.status_code}: {resp.text[:250]}")
        data = resp.json()

    hospitals: List[Dict[str, Any]] = []
    for place in data.get("places", []):
        loc = place.get("location") or {}
        p_lat = loc.get("latitude")
        p_lon = loc.get("longitude")
        if p_lat is None or p_lon is None:
            continue

        display_name = (place.get("displayName") or {}).get("text") or "Healthcare Facility"
        opening = place.get("currentOpeningHours") or {}
        weekday_desc = opening.get("weekdayDescriptions") or []
        place_types = place.get("types") or []
        is_hospital = "hospital" in place_types or "hospital" in display_name.lower()

        hospitals.append({
            "id": place.get("id"),
            "name": display_name,
            "type": "Hospital" if is_hospital else "Clinic",
            "address": place.get("formattedAddress"),
            "phone": place.get("internationalPhoneNumber") or place.get("nationalPhoneNumber"),
            "website": place.get("websiteUri"),
            "emergency": "yes" if ("emergency" in display_name.lower() or is_hospital) else None,
            "open_now": opening.get("openNow"),
            "business_status": place.get("businessStatus"),
            "rating": place.get("rating"),
            "opening_hours": "; ".join(weekday_desc[:2]) if weekday_desc else None,
            "latitude": p_lat,
            "longitude": p_lon,
            "distance_km": haversine(lat, lon, p_lat, p_lon),
            "maps_url": place.get("googleMapsUri") or (
                f"https://www.google.com/maps/dir/?api=1&destination={p_lat},{p_lon}"
            ),
            "data_source": "Google Places Live API",
        })

    hospitals.sort(key=lambda x: x["distance_km"])
    return hospitals[:15]


def _parse_overpass_elements(
    data: dict,
    lat: float,
    lon: float,
    specialty: Optional[str] = None,
) -> List[Dict[str, Any]]:
    hospitals: List[Dict[str, Any]] = []
    seen_names: set[str] = set()
    spec_lower = specialty.strip().lower() if specialty else ""

    for el in data.get("elements", []):
        tags = el.get("tags", {})
        name = tags.get("name", "").strip()
        if not name or name in seen_names:
            continue
        seen_names.add(name)

        el_lat = el.get("lat") or (el.get("center") or {}).get("lat")
        el_lon = el.get("lon") or (el.get("center") or {}).get("lon")
        if not el_lat or not el_lon:
            continue

        if spec_lower:
            searchable = " ".join([
                name.lower(),
                str(tags.get("healthcare:speciality", "")).lower(),
                str(tags.get("amenity", "")).lower(),
                str(tags.get("emergency", "")).lower(),
            ])
            if spec_lower == "emergency" and str(tags.get("emergency", "")).lower() != "yes" and "emergency" not in searchable:
                continue
            elif spec_lower != "emergency" and spec_lower not in searchable and str(tags.get("amenity", "")).lower() != "hospital":
                continue

        distance = haversine(lat, lon, el_lat, el_lon)
        maps_url = (
            f"https://www.google.com/maps/dir/?api=1"
            f"&destination={el_lat},{el_lon}"
        )
        hospitals.append({
            "id": el.get("id"),
            "name": name,
            "type": tags.get("amenity", "hospital").capitalize(),
            "address": ", ".join(filter(None, [
                tags.get("addr:street"),
                tags.get("addr:housenumber"),
                tags.get("addr:city"),
            ])) or None,
            "phone": tags.get("phone") or tags.get("contact:phone") or tags.get("telephone"),
            "website": tags.get("website") or tags.get("contact:website"),
            "emergency": tags.get("emergency"),
            "open_now": None,
            "business_status": None,
            "rating": None,
            "opening_hours": tags.get("opening_hours"),
            "latitude": el_lat,
            "longitude": el_lon,
            "distance_km": distance,
            "maps_url": maps_url,
            "data_source": "OpenStreetMap Overpass Live",
        })

    hospitals.sort(key=lambda x: x["distance_km"])
    return hospitals[:15]


@router.get("/hospital-connection-status")
def get_hospital_connection_status():
    """Report whether a real-time Hospital API / Google Places API key is configured."""
    places_configured = bool(config.GOOGLE_PLACES_API_KEY)
    custom_configured = bool(config.HOSPITAL_LIVE_API_URL)
    return {
        "real_time_api_key_configured": places_configured or custom_configured,
        "google_places_configured": places_configured,
        "custom_hospital_api_configured": custom_configured,
        "fallback_provider": "OpenStreetMap Overpass API",
    }


@router.post("/nearby-hospitals")
async def get_nearby_hospitals(location: schemas.LocationRequest):
    """
    Fetch real-time nearby hospital & clinic data:
      1. Custom Hospital Live API (`HOSPITAL_LIVE_API_URL` + `HOSPITAL_LIVE_API_KEY`), if configured.
      2. Google Places API (`GOOGLE_PLACES_API_KEY` or request `api_key`), if configured.
      3. OpenStreetMap Overpass API live fallback if no API key is set or key call fails.
    Never returns fabricated hospital status or bed availability.
    """
    lat = location.latitude
    lon = location.longitude
    radius_m = int(min(max(location.radius_km, 1.0), 50.0) * 1000)
    fetched_at = datetime.now(timezone.utc).isoformat()
    fallback_note: Optional[str] = None

    effective_places_key = (location.api_key or "").strip() or config.GOOGLE_PLACES_API_KEY

    if config.HOSPITAL_LIVE_API_URL:
        try:
            hospitals = await _query_custom_hospital_api(
                lat=lat,
                lon=lon,
                radius_km=location.radius_km,
                specialty=location.specialty,
                api_url=config.HOSPITAL_LIVE_API_URL,
                api_key=config.HOSPITAL_LIVE_API_KEY,
            )
            return {
                "hospitals": hospitals,
                "total": len(hospitals),
                "provider": "Hospital Live API",
                "real_time_api_key_configured": True,
                "live_open_status_available": True,
                "fetched_at": fetched_at,
            }
        except Exception as exc:
            logger.warning(f"[Hospitals] Custom live API failed, trying next provider: {exc}")
            fallback_note = "Configured Hospital Live API failed; switched to next live source."

    if effective_places_key:
        try:
            hospitals = await _query_google_places(
                lat=lat,
                lon=lon,
                radius_m=radius_m,
                specialty=location.specialty,
                api_key=effective_places_key,
            )
            return {
                "hospitals": hospitals,
                "total": len(hospitals),
                "provider": "Google Places Live API",
                "real_time_api_key_configured": True,
                "live_open_status_available": True,
                "fetched_at": fetched_at,
            }
        except Exception as exc:
            logger.warning(f"[Hospitals] Google Places API failed, falling back to Overpass: {exc}")
            fallback_note = f"API key lookup failed ({str(exc)[:120]}); showing live OpenStreetMap hospital records."

    query = _build_overpass_query(lat, lon, radius_m=radius_m)
    try:
        data = await _query_overpass(query)
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Hospital search failed: {str(e)}")

    hospitals = _parse_overpass_elements(data, lat, lon, specialty=location.specialty)
    return {
        "hospitals": hospitals,
        "total": len(hospitals),
        "provider": "OpenStreetMap Overpass Live",
        "real_time_api_key_configured": bool(effective_places_key or config.HOSPITAL_LIVE_API_URL),
        "live_open_status_available": False,
        "fallback_note": fallback_note,
        "fetched_at": fetched_at,
    }
