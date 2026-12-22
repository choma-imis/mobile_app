const METERS_PER_DEGREE = 111320;

// Septic Tank and Pit/Holding Tank: the connections that create a containment
const CONTAINMENT_SANITATION_IDS = [3, 4];

/** Corners of a square footprint centred on a point tapped on the map. */
export const squareAround = ({ latitude, longitude }, sideMeters = 10) => {
  const dLat = sideMeters / 2 / METERS_PER_DEGREE;
  const dLng = dLat / Math.cos((latitude * Math.PI) / 180);
  return [
    { latitude: latitude - dLat, longitude: longitude - dLng },
    { latitude: latitude - dLat, longitude: longitude + dLng },
    { latitude: latitude + dLat, longitude: longitude + dLng },
    { latitude: latitude + dLat, longitude: longitude - dLng },
  ];
};

/** An application can only be resolved against a building with a containment. */
export const applyAnfBuildingRules = entries =>
  entries.map(entry => {
    if (entry.name === 'toilet_status') {
      return { ...entry, value: 1, disabled: true };
    }
    if (entry.name === 'sanitation_system_id') {
      return {
        ...entry,
        options: (entry.options || []).filter(option =>
          CONTAINMENT_SANITATION_IDS.includes(Number(option.value)),
        ),
      };
    }
    return entry;
  });

export const applyAnfContainmentRules = (entries, applicationId) =>
  entries.map(entry => {
    if (entry.name === 'id') {
      return { ...entry, value: applicationId };
    }
    // addContainment requires the date, though the form marks it optional
    if (entry.name === 'construction_date') {
      return { ...entry, required: true };
    }
    return entry;
  });
