import React, { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import MapView, { PROVIDER_GOOGLE } from "react-native-maps";
import { FAB } from "react-native-paper";
import Icon from "react-native-vector-icons/MaterialCommunityIcons";
import { useSelector } from "react-redux";
import { getCurrentLocation } from "../../helpers/location";
import { COLORS } from "../../core/theme";
import {
  INITIAL_LOCATION,
  isInsideDefaultArea,
} from "../../core/constants/map";

export default function MapComponent({
  handleMarkerPress,
  children,
  markerdrag,
  mapPadding,
  defaultLocationFabStyle,
  showDefaultLocationButton = true,
  initialRegionOverride = null,
}) {
  const mapRef = useRef(null);
  const didAnimateToUserRef = useRef(false);
  const { mapType } = useSelector((state) => state.map);

  useEffect(() => {
    const fetchLocation = async () => {
      try {
        const { coords } = await getCurrentLocation(false);
        // Outside Choma there is no map data, so stay on the default extent
        if (isInsideDefaultArea(coords) && !didAnimateToUserRef.current && mapRef.current) {
          didAnimateToUserRef.current = true;
          // Animate smoothly to user location once without locking/re-rendering map region
          mapRef.current.animateToRegion(
            {
              latitude: coords.latitude,
              longitude: coords.longitude,
              latitudeDelta: 0.01,
              longitudeDelta: 0.01,
            },
            500
          );
        }
      } catch (error) {}
    };
    if (!initialRegionOverride) {
      fetchLocation();
    }
  }, [initialRegionOverride]);

  const handleZoomToDefaultLocation = useCallback(() => {
    mapRef.current?.animateToRegion(INITIAL_LOCATION, 600);
  }, []);

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        style={styles.map}
        initialRegion={initialRegionOverride || INITIAL_LOCATION}
        maxZoomLevel={22}
        poiClickEnabled={false}
        onPress={handleMarkerPress}
        onLongPress={handleMarkerPress}
        provider={PROVIDER_GOOGLE}
        showsUserLocation
        zoomControlEnabled
        mapPadding={mapPadding}
        mapType={mapType}
        showsIndoors={false}
        showsBuildings={false}
        moveOnMarkerPress={false}
        scrollEnabled={markerdrag ?? true}
        zoomEnabled={markerdrag ?? true}
        rotateEnabled={markerdrag ?? true}
        showsPointsOfInterest={false}
      >
        {children}
      </MapView>

      {showDefaultLocationButton ? (
        <FAB
          animated={false}
          style={[styles.defaultLocationFab, defaultLocationFabStyle]}
          icon={() => <Icon name="city" size={24} color="white" />}
          onPress={handleZoomToDefaultLocation}
          accessibilityLabel="Zoom to Choma Default Location"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  map: {
    flex: 1,
  },
  defaultLocationFab: {
    position: "absolute",
    left: 15,
    bottom: 180,
    backgroundColor: COLORS.primary,
  },
});
