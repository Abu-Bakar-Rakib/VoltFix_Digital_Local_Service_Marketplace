import math

def calculate_distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    R = 6371.0  # Earth's radius in kilometers
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    a = (
        math.sin(d_lat / 2.0) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(d_lon / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return round(R * c, 1)

def calculate_bounding_box(lat: float, lon: float, radius_km: float):
    earth_radius_km = 6371.0
    rad_dist = radius_km / earth_radius_km
    rad_lat = math.radians(lat)
    rad_lon = math.radians(lon)

    min_lat = rad_lat - rad_dist
    max_lat = rad_lat + rad_dist

    delta_lon = math.asin(math.sin(rad_dist) / math.cos(rad_lat))
    min_lon = rad_lon - delta_lon
    max_lon = rad_lon + delta_lon

    return {
        'min_lat': math.degrees(min_lat),
        'max_lat': math.degrees(max_lat),
        'min_lon': math.degrees(min_lon),
        'max_lon': math.degrees(max_lon),
    }
