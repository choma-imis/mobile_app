export const MAP_TYPES = {
  STANDARD: "standard",
  HYBRID: "hybrid",
};

// Choma's mapped area: the server's GEOSERVER_BBOX converted to degrees
export const INITIAL_LOCATION = {
  latitude: -16.827,
  longitude: 26.974,
  latitudeDelta: 0.0176,
  longitudeDelta: 0.0224,
};

// Half-width, in degrees, of the area around Choma that has map data
const DEFAULT_AREA_RADIUS = 0.5;

export const isInsideDefaultArea = coords =>
  Boolean(coords) &&
  Math.abs(coords.latitude - INITIAL_LOCATION.latitude) <=
    DEFAULT_AREA_RADIUS &&
  Math.abs(coords.longitude - INITIAL_LOCATION.longitude) <=
    DEFAULT_AREA_RADIUS;
