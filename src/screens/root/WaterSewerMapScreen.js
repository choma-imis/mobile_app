import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Marker, WMSTile } from 'react-native-maps';
import { ActivityIndicator, Button, Card, FAB, Text } from 'react-native-paper';
import IonIcon from 'react-native-vector-icons/Ionicons';
import { useSelector } from 'react-redux';

import { Header } from '../../components/headers';
import MapComponent from '../../components/mapcomponent/MapComponent';
import WmsView from '../../components/common/WmsView';
import { ErrorMessage } from '../../components/errorComponent';
import { usePermissionContext } from '../../hooks/PermissionContext';
import useMapCardPadding from '../../hooks/useMapCardPadding';
import { getCurrentLocation } from '../../helpers/location';
import {
  extractWmsUrl,
  getBuildingWmslink,
  getContainmentWmslink,
  getRoadWmsLink,
  getSewerWmsLink,
  getWardWmsLink,
  getWaterSupplyWmsLink,
} from '../../service/building_service';
import { getBuildingByPoint } from '../../service/water_sewer_service';
import { ROUTES } from '../../core/constants/routes';
import { COLORS } from '../../core/theme';

const WaterSewerMapScreen = ({ navigation }) => {
  const { contentsLabel } = useSelector(state => state.auth);
  const getLabel = key => contentsLabel?.[key] || key;

  const { permissionStatus, locationEnabled, requestPermissions } =
    usePermissionContext();
  const { mapPadding, onCardLayout } = useMapCardPadding();
  // Ignores lookups that finish after a newer tap or after Remove Marker
  const lookupSeqRef = useRef(0);

  // Keep device location and map tap point separate as required
  const [deviceLocation, setDeviceLocation] = useState(null);
  const [tappedPoint, setTappedPoint] = useState(null);

  const [lookupLoading, setLookupLoading] = useState(false);
  const [foundBin, setFoundBin] = useState(null);
  const [lookupMessage, setLookupMessage] = useState(null);
  const [lookupFailed, setLookupFailed] = useState(false);

  // WMS layer state (all 6 Zambia Functional Map layers)
  const [showWmsDialog, setShowWmsDialog] = useState(false);
  const [showBuildings, setShowBuildings] = useState(true);
  const [showWaterSupply, setShowWaterSupply] = useState(true);
  const [showSewers, setShowSewers] = useState(true);
  const [showRoads, setShowRoads] = useState(false);
  const [showWards, setShowWards] = useState(false);
  const [showContainments, setShowContainments] = useState(false);

  const [wmsUrls, setWmsUrls] = useState({
    buildings: '',
    waterSupply: '',
    sewers: '',
    roads: '',
    wards: '',
    containments: '',
  });

  const fetchDeviceLocation = useCallback(async () => {
    try {
      const response = await getCurrentLocation(false);
      if (response?.coords) {
        setDeviceLocation(response.coords);
      }
    } catch (error) {
      console.log('WaterSewerMapScreen location error:', error);
    }
  }, []);

  useEffect(() => {
    if (permissionStatus && locationEnabled) {
      fetchDeviceLocation();
    } else {
      requestPermissions();
    }
  }, [permissionStatus, locationEnabled, fetchDeviceLocation, requestPermissions]);

  useEffect(() => {
    Promise.allSettled([
      getBuildingWmslink(),
      getWaterSupplyWmsLink(),
      getSewerWmsLink(),
      getRoadWmsLink(),
      getWardWmsLink(),
      getContainmentWmslink(),
    ]).then(([bRes, wsRes, sRes, rRes, wRes, cRes]) => {
      setWmsUrls({
        buildings:
          bRes.status === 'fulfilled'
            ? extractWmsUrl(bRes.value.data, ['buildings'])
            : '',
        waterSupply:
          wsRes.status === 'fulfilled'
            ? extractWmsUrl(wsRes.value.data, [
                'water_supply',
                'waterSupply',
                'water-supply',
                'water_supplys',
              ])
            : '',
        sewers:
          sRes.status === 'fulfilled'
            ? extractWmsUrl(sRes.value.data, ['sewers', 'sewer'])
            : '',
        roads:
          rRes.status === 'fulfilled'
            ? extractWmsUrl(rRes.value.data, ['roads'])
            : '',
        wards:
          wRes.status === 'fulfilled'
            ? extractWmsUrl(wRes.value.data, ['wards'])
            : '',
        containments:
          cRes.status === 'fulfilled'
            ? extractWmsUrl(cRes.value.data, ['containments', 'containment'])
            : '',
      });
    });
  }, []);

  const lookupBuildingAtPoint = useCallback(async (lat, lng) => {
    const seq = ++lookupSeqRef.current;
    setLookupLoading(true);
    setFoundBin(null);
    setLookupMessage(null);
    setLookupFailed(false);

    try {
      const res = await getBuildingByPoint(lat, lng);
      if (seq !== lookupSeqRef.current) {
        return;
      }
      const body = res?.data || {};
      const data = body.data || {};

      if (data.found === true && data.building?.bin) {
        // Keep BIN strictly as a string so leading zeros (e.g. "000123") stay intact
        setFoundBin(String(data.building.bin));
        setLookupMessage(null);
      } else {
        setFoundBin(null);
        setLookupMessage(
          body.message ||
            data.message ||
            'No building was found at that point. Tap another building on the map.',
        );
      }
    } catch (err) {
      if (seq !== lookupSeqRef.current) {
        return;
      }
      setFoundBin(null);
      setLookupFailed(true);
      setLookupMessage(
        err?.response?.data?.message ||
          'Failed to look up building at this point. Please retry.',
      );
    } finally {
      if (seq === lookupSeqRef.current) {
        setLookupLoading(false);
      }
    }
  }, []);

  const handleMapPress = event => {
    const { latitude, longitude } = event.nativeEvent.coordinate;
    setTappedPoint({ latitude, longitude });
    lookupBuildingAtPoint(latitude, longitude);
  };

  const handleClearMarker = useCallback(() => {
    lookupSeqRef.current += 1;
    setLookupLoading(false);
    setTappedPoint(null);
    setFoundBin(null);
    setLookupMessage(null);
    setLookupFailed(false);
  }, []);

  const handleOpenForm = () => {
    if (!foundBin) {
      return;
    }
    const fallbackLat =
      deviceLocation?.latitude ?? tappedPoint?.latitude ?? null;
    const fallbackLng =
      deviceLocation?.longitude ?? tappedPoint?.longitude ?? null;

    navigation.navigate(ROUTES.water_sewer_form, {
      bin: foundBin,
      lat: fallbackLat,
      lng: fallbackLng,
      tapLat: tappedPoint?.latitude ?? null,
      tapLng: tappedPoint?.longitude ?? null,
    });
  };

  return (
    <View style={styles.container}>
      <Header
        title={getLabel('Select Building on Map')}
        showRemoveMarker={Boolean(tappedPoint)}
        onRemoveMarker={handleClearMarker}
        showMapStyle={Boolean(locationEnabled && permissionStatus)}
      />

      {locationEnabled && permissionStatus ? (
        <View style={styles.mapWrapper}>
          <MapComponent
            handleMarkerPress={handleMapPress}
            mapPadding={mapPadding}
            defaultLocationFabStyle={styles.defaultLocFab}
          >
            {tappedPoint ? (
              <Marker
                coordinate={tappedPoint}
                title={foundBin ? `BIN: ${foundBin}` : 'Selected Point'}
              />
            ) : null}

            {showBuildings && wmsUrls.buildings ? (
              <WMSTile
                urlTemplate={wmsUrls.buildings}
                zIndex={1}
                opacity={0.55}
                tileSize={256}
                minimumZ={10}
                maximumZ={22}
              />
            ) : null}
            {showWaterSupply && wmsUrls.waterSupply ? (
              <WMSTile
                urlTemplate={wmsUrls.waterSupply}
                zIndex={2}
                opacity={0.75}
                tileSize={256}
                minimumZ={10}
                maximumZ={22}
              />
            ) : null}
            {showSewers && wmsUrls.sewers ? (
              <WMSTile
                urlTemplate={wmsUrls.sewers}
                zIndex={2}
                opacity={0.75}
                tileSize={256}
                minimumZ={10}
                maximumZ={22}
              />
            ) : null}
            {showRoads && wmsUrls.roads ? (
              <WMSTile
                urlTemplate={wmsUrls.roads}
                zIndex={1}
                opacity={0.5}
                tileSize={256}
                minimumZ={10}
                maximumZ={22}
              />
            ) : null}
            {showWards && wmsUrls.wards ? (
              <WMSTile
                urlTemplate={wmsUrls.wards}
                zIndex={1}
                opacity={0.5}
                tileSize={256}
                minimumZ={10}
                maximumZ={22}
              />
            ) : null}
            {showContainments && wmsUrls.containments ? (
              <WMSTile
                urlTemplate={wmsUrls.containments}
                zIndex={2}
                opacity={0.65}
                tileSize={256}
                minimumZ={10}
                maximumZ={22}
              />
            ) : null}
          </MapComponent>

          <FAB
            animated={false}
            style={styles.layersFab}
            icon={() => <IonIcon name="layers" size={24} color="white" />}
            onPress={() => setShowWmsDialog(true)}
          />

          <WmsView
            visible={showWmsDialog}
            mode="Building"
            onDismiss={() => setShowWmsDialog(false)}
            onWmsPress={() => setShowBuildings(v => !v)}
            onWaterSupplyWmsPress={() => setShowWaterSupply(v => !v)}
            onSewerWmsPress={() => setShowSewers(v => !v)}
            onRoadWmsPress={() => setShowRoads(v => !v)}
            onWardWmsPress={() => setShowWards(v => !v)}
            onContainmentWmsPress={() => setShowContainments(v => !v)}
            isWmsOn={showBuildings}
            isWaterSupplyWmsOn={showWaterSupply}
            isSewerWmsOn={showSewers}
            isRoadWmsOn={showRoads}
            isWardWmsOn={showWards}
            isContainmentWmsOn={showContainments}
          />

          <Card
            style={styles.bottomCard}
            mode="elevated"
            onLayout={onCardLayout}
          >
            <Card.Content>
              {lookupLoading ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator size="small" color={COLORS.primary} />
                  <Text style={styles.statusText}>
                    Looking up building at tapped point...
                  </Text>
                </View>
              ) : foundBin ? (
                <View>
                  <Text style={styles.binLabel}>Building Found</Text>
                  <Text style={styles.binValue}>BIN: {foundBin}</Text>
                  {tappedPoint ? (
                    <Text style={styles.coordText}>
                      Tap: {tappedPoint.latitude.toFixed(6)},{' '}
                      {tappedPoint.longitude.toFixed(6)}
                    </Text>
                  ) : null}
                  <Button
                    mode="contained"
                    style={styles.continueBtn}
                    onPress={handleOpenForm}
                  >
                    Continue to Customer Form
                  </Button>
                </View>
              ) : lookupMessage ? (
                <View>
                  <Text style={styles.errorText}>{lookupMessage}</Text>
                  {lookupFailed && tappedPoint ? (
                    <Button
                      mode="outlined"
                      style={styles.retryBtn}
                      onPress={() =>
                        lookupBuildingAtPoint(
                          tappedPoint.latitude,
                          tappedPoint.longitude,
                        )
                      }
                    >
                      Retry Lookup
                    </Button>
                  ) : null}
                </View>
              ) : (
                <Text style={styles.statusText}>
                  Tap any building on the map to look up its BIN and open the
                  Water & Sewer Customer form.
                </Text>
              )}
            </Card.Content>
          </Card>
        </View>
      ) : (
        <ErrorMessage message={getLabel('Error: Location Permission Denied')} />
      )}
    </View>
  );
};

export default WaterSewerMapScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  mapWrapper: {
    flex: 1,
  },
  layersFab: {
    position: 'absolute',
    top: 16,
    left: 14,
    backgroundColor: COLORS.primary,
  },
  defaultLocFab: {
    top: 84,
    left: 14,
    bottom: undefined,
  },
  bottomCard: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 16,
    backgroundColor: COLORS.light,
    borderRadius: 12,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statusText: {
    fontSize: 14,
    color: COLORS.darkGrey,
  },
  binLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.success,
    textTransform: 'uppercase',
  },
  binValue: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 2,
  },
  coordText: {
    fontSize: 12,
    color: COLORS.darkGrey,
    marginTop: 2,
  },
  continueBtn: {
    marginTop: 10,
  },
  errorText: {
    fontSize: 14,
    color: COLORS.error,
  },
  retryBtn: {
    marginTop: 8,
    alignSelf: 'flex-start',
  },
});
