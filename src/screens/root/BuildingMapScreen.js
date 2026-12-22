import { FAB, Text } from "react-native-paper";
import { useDispatch, useSelector } from "react-redux";
import {
  Alert,
  Dimensions,
  Image,
  Platform,
  StyleSheet,
  View,
} from "react-native";
import React, { useRef, useEffect, useState, useCallback } from "react";
import { Marker, Polygon, WMSTile } from "react-native-maps";
import IonIcon from "react-native-vector-icons/Ionicons";
import { getDistance } from "geolib";

import { COLORS } from "../../core/theme";

import {
  resetBuildingCoords,
  addBuildingCoordsData,
} from "../../store/slices/map.slice";
import { askStoragePermission } from "../../helpers/permissions";

import MapInfoButton from "../../components/buildings_map/MapInfoButton";
import MapInfoModal from "../../components/buildings_map/MapInfoModal";
import SaveDataModal from "../../components/buildings_map/SaveDataModal";
import {
  extractWmsUrl,
  getBuildingWmslink,
  getContainmentWmslink,
  getRoadWmsLink,
  getSewerWmsLink,
  getWardWmsLink,
  getWaterSupplyWmsLink,
} from "../../service/building_service";
import { useNavigation } from "@react-navigation/native";
import { ROUTES } from "../../core/constants/routes";
import WmsView from "../../components/common/WmsView";

import MapComponent from "../../components/mapcomponent/MapComponent";
import { usePermissionContext } from "../../hooks/PermissionContext";
import { ErrorMessage } from "../../components/errorComponent";
import { Header } from "../../components/headers";

const BuildingMapScreen = () => {
  const navigation = useNavigation();
  const { contentsLabel } = useSelector((state) => state.auth);
  const { permissionStatus, locationEnabled, requestPermissions } =
    usePermissionContext();
  const { buildingCoords } = useSelector((state) => state.map);
  const dispatch = useDispatch();
  const [isInfoModalVisible, setisInfoModalVisible] = useState(false);
  const [isSaveModalVisible, setIsSaveModalVisible] = useState(false);
  const [buildingCoordsState, setBuildingCoordsState] = useState([]);

  const [showWmsLink, setShowWmsLink] = useState(true);
  const [roadWms, setRoadWms] = useState(true);
  const [wardWms, setWardWms] = useState(true);
  const [containmentWms, setContainmentWms] = useState(false);
  const [sewerWms, setSewerWms] = useState(false);
  const [waterSupplyWms, setWaterSupplyWms] = useState(false);

  const [wmslinks, setWmslink] = useState("");
  const [roadWmsLink, setRoadWmsLink] = useState("");
  const [wardWmsLink, setWardWmsLink] = useState("");
  const [containmentWmsLink, setContainmentWmsLink] = useState("");
  const [sewerWmsLink, setSewerWmsLink] = useState("");
  const [waterSupplyWmsLink, setWaterSupplyWmsLink] = useState("");

  const [showWmsDialog, setShowWmsDialog] = useState(false);

  useEffect(() => {
    if (!permissionStatus || !locationEnabled) {
      requestPermissions();
    }
  }, [permissionStatus, locationEnabled]);

  useEffect(() => {
    if (!!buildingCoords) {
      setBuildingCoordsState(buildingCoords);
    }
  }, [buildingCoords]);

  useEffect(() => {
    if (Platform.constants.Release < 13) {
      askStoragePermission();
    }
    getWmsLink();
    roadLink();
    wardLink();
    containmentLink();
    sewerLink();
    waterSupplyLink();
  }, []);

  const getWmsLink = () => {
    getBuildingWmslink()
      .then((response) => {
        setWmslink(extractWmsUrl(response.data, ["buildings"]));
      })
      .catch((err) => {
        console.log("Error!!", err);

        if (err?.response?.status === 500) {
          Alert.alert(
            "500",
            "Something is wrong, please try again or at a later time."
          );
        }
      });
  };

  const roadLink = () => {
    getRoadWmsLink()
      .then((response) => {
        setRoadWmsLink(extractWmsUrl(response.data, ["roads"]));
      })
      .catch((err) => {
        console.log("Error", err);
        if (err?.response?.status === 500) {
          Alert.alert(
            "500",
            "Something is wrong, please try again or at a later time."
          );
        }
      });
  };

  const wardLink = () => {
    getWardWmsLink()
      .then((response) => {
        setWardWmsLink(extractWmsUrl(response.data, ["wards"]));
      })
      .catch((err) => {
        console.log("error", err);
        if (err?.response?.status === 500) {
          Alert.alert(
            "500",
            "Something is wrong, please try again or at a later time."
          );
        }
      });
  };

  const containmentLink = () => {
    getContainmentWmslink()
      .then((response) => {
        setContainmentWmsLink(
          extractWmsUrl(response.data, ["containments", "containment"])
        );
      })
      .catch((err) => {
        console.log("containment wms error", err);
      });
  };

  const sewerLink = () => {
    getSewerWmsLink()
      .then((response) => {
        setSewerWmsLink(extractWmsUrl(response.data, ["sewers", "sewer"]));
      })
      .catch((err) => {
        console.log("sewer wms error", err);
      });
  };

  const waterSupplyLink = () => {
    getWaterSupplyWmsLink()
      .then((response) => {
        setWaterSupplyWmsLink(
          extractWmsUrl(response.data, [
            "water_supply",
            "waterSupply",
            "water-supply",
            "water_supplys",
          ])
        );
      })
      .catch((err) => {
        console.log("water supply wms error", err);
      });
  };

  const markerPressedRef = useRef(false);

  const handlePressOnMap = (event) => {
    if (!markerPressedRef.current) {
      const { latitude, longitude } = event.nativeEvent.coordinate;
      setBuildingCoordsState([...buildingCoordsState, { latitude, longitude }]);
    }
    markerPressedRef.current = false;
  };

  // const renderMarkers = (coordinate, index) => {
  //   const distance = index > 0 ? coordinate.distance : 0;
  //   return (
  //     <Marker
  //       key={index}
  //       coordinate={coordinate}
  //       draggable
  //       onDragStart={handleMarkerDragStart}
  //       onDragEnd={(event) => {
  //         setDragging(false);
  //         onDragEnd(index, event);
  //       }}
  //       onPress={() => handlePressOnMarker(index)}
  //     >
  //       <View style={{ position: "relative" }}>
  //         <View
  //           style={{
  //             backgroundColor: "#FFFFFF",
  //             position: "absolute",
  //             zIndex: 1,
  //             top: 7,
  //             left: 13,
  //             height: 26,
  //             width: 26,
  //             borderRadius: 24,
  //             justifyContent: "center",
  //             alignItems: "center",
  //           }}
  //         ></View>
  //         <Icon name="map-marker" size={52} color={COLORS.primary} />
  //       </View>
  //     </Marker>
  //   );
  // };

  const handlePressOnMarker = (index) => {
    markerPressedRef.current = true;
    const markerNum = index + 1;
    Alert.alert(
      getLabel("DELETE"),
      getLabel(
        "Are you sure you want to remove marker number 1 from the map?"
      ).replace("1", markerNum),
      [
        {
          text: getLabel("YES"),
          onPress: () => {
            setBuildingCoordsState(
              buildingCoordsState.filter((_, i) => i !== index)
            );
          },
        },
        {
          text: getLabel("CANCEL"),
        },
      ]
    );
  };

  const onDragEnd = (index, event) => {
    const { latitude, longitude } = event.nativeEvent.coordinate;

    setBuildingCoordsState((prevState) =>
      prevState.map((coord, i) =>
        i === index ? { latitude, longitude } : coord
      )
    );
  };

  const showSaveDataModal = () => {
    setisInfoModalVisible(false);
    const coordsSnapshot = buildingCoordsState;
    Alert.alert(
      getLabel("Building Footprint"),
      getLabel("How would you like to proceed with this building footprint?"),
      [
        {
          text: getLabel("Fill Building Form"),
          onPress: () => {
            navigation.navigate(ROUTES.add_building, {
              buildingCoords: coordsSnapshot,
            });
          },
        },
        {
          text: getLabel("Save Offline KML"),
          onPress: () => setIsSaveModalVisible(true),
        },
        {
          text: getLabel("Cancel"),
          style: "cancel",
        },
      ]
    );
  };

  const closeVisibleModals = () => {
    dispatch(resetBuildingCoords());
    setIsSaveModalVisible(false);
    setisInfoModalVisible(false);
  };
  const getMidpoint = (point1, point2) => ({
    latitude: (point1.latitude + point2.latitude) / 2,
    longitude: (point1.longitude + point2.longitude) / 2,
  });

  const getDistanceBetweenPoints = (point1, point2) => {
    return getDistance(point1, point2);
  };

  const [dragging, setDragging] = useState(false);
  const handleMarkerDragStart = () => {
    setDragging(true);
  };

  // const handleMarkerDragEnd = (index, event) => {
  //   setDragging(false);
  //   // handleMarkerDrag(index, event);
  // };

  const getLabel = (key) => contentsLabel?.[key] || key;

  return (
    <View style={styles.container}>
      <Header
        title={getLabel("Building Map")}
        showRemoveMarker={locationEnabled && permissionStatus}
        showMapStyle={locationEnabled && permissionStatus}
      />
      {locationEnabled && permissionStatus ? (
        <>
          <MapComponent
            handleMarkerPress={handlePressOnMap}
            markerdrag={!dragging}
          >
            {buildingCoordsState.map((marker, index) => (
              <Marker
                zIndex={marker.zIndex}
                draggable
                poiClickEnabled={false}
                onDragStart={handleMarkerDragStart}
                onDragEnd={(event) => {
                  setDragging(false);
                  onDragEnd(index, event);
                }}
                onPress={() => handlePressOnMarker(index)}
                coordinate={{
                  latitude: marker.latitude,
                  longitude: marker.longitude,
                }}
                key={marker.latitude + "-" + marker.longitude + "-" + index}
              >
                <View
                  style={{
                    width: marker.width,
                    height: marker.height,
                  }}
                >
                  <Image
                    source={require("../../../assets/images/marker1.png")}
                    style={{ height: 34, width: 34 }}
                  />
                </View>
              </Marker>
            ))}
            {buildingCoordsState.length > 0 && (
              <>
                <Polygon
                  coordinates={buildingCoordsState}
                  geodesic={false}
                  strokeWidth={2}
                  strokeColor={COLORS.success}
                  fillColor="rgba(45,87,250,0.15)"
                />

                {buildingCoordsState.length > 0 && (
                  <>
                    <Polygon
                      coordinates={buildingCoordsState}
                      geodesic={false}
                      strokeWidth={2}
                      strokeColor={COLORS.success}
                      fillColor="rgba(45,87,250,0.15)"
                    />
                    {buildingCoordsState.length > 1 &&
                      buildingCoordsState.map((point, index) => {
                        const nextPoint =
                          buildingCoordsState[
                            (index + 1) % buildingCoordsState.length
                          ];
                        const midpoint = getMidpoint(point, nextPoint);
                        const distance = getDistanceBetweenPoints(
                          point,
                          nextPoint
                        );
                        return (
                          <Marker
                            key={index}
                            coordinate={midpoint}
                            pinColor="transparent"
                          >
                            <Text
                              variant="labelLarge"
                              style={{
                                color: colors.dark,
                                fontWeight: "800",
                                textShadowColor: "#FFFFFF",
                                textShadowOffset: { width: 0, height: 0 },
                                textShadowRadius: 12,
                              }}
                            >
                              {distance}m
                            </Text>
                          </Marker>
                        );
                      })}
                  </>
                )}
              </>
            )}
            {showWmsLink && wmslinks && (
              <WMSTile
                urlTemplate={wmslinks}
                zIndex={1}
                opacity={0.5}
                tileSize={256}
                minimumZ={10}
                maximumZ={22}
              />
            )}
            {roadWms && roadWmsLink && (
              <WMSTile
                urlTemplate={roadWmsLink}
                zIndex={1}
                opacity={0.5}
                tileSize={256}
                minimumZ={10}
                maximumZ={22}
              />
            )}
            {wardWms && wardWmsLink && (
              <WMSTile
                urlTemplate={wardWmsLink}
                zIndex={1}
                opacity={0.5}
                tileSize={256}
                minimumZ={10}
                maximumZ={22}
              />
            )}
            {containmentWms && containmentWmsLink && (
              <WMSTile
                urlTemplate={containmentWmsLink}
                zIndex={2}
                opacity={0.6}
                tileSize={256}
                minimumZ={10}
                maximumZ={22}
              />
            )}
            {sewerWms && sewerWmsLink && (
              <WMSTile
                urlTemplate={sewerWmsLink}
                zIndex={2}
                opacity={0.7}
                tileSize={256}
                minimumZ={10}
                maximumZ={22}
              />
            )}
            {waterSupplyWms && waterSupplyWmsLink && (
              <WMSTile
                urlTemplate={waterSupplyWmsLink}
                zIndex={2}
                opacity={0.7}
                tileSize={256}
                minimumZ={10}
                maximumZ={22}
              />
            )}
          </MapComponent>

          <MapInfoButton
            onPress={() => {
              setisInfoModalVisible(true),
                dispatch(addBuildingCoordsData(buildingCoordsState));
            }}
            buildingCoords={buildingCoordsState}
          />

          <FAB
            animated={false}
            style={styles.fab}
            icon={() => <IonIcon name="layers" size={25} color="white" />}
            onPress={() => {
              setShowWmsDialog(true);
            }}
          />
          <WmsView
            visible={showWmsDialog}
            mode="Building"
            onDismiss={() => setShowWmsDialog(false)}
            onWmsPress={() => setShowWmsLink(!showWmsLink)}
            onContainmentWmsPress={() => setContainmentWms(!containmentWms)}
            onRoadWmsPress={() => setRoadWms(!roadWms)}
            onWardWmsPress={() => setWardWms(!wardWms)}
            onSewerWmsPress={() => setSewerWms(!sewerWms)}
            onWaterSupplyWmsPress={() => setWaterSupplyWms(!waterSupplyWms)}
            isWmsOn={showWmsLink}
            isContainmentWmsOn={containmentWms}
            isRoadWmsOn={roadWms}
            isWardWmsOn={wardWms}
            isSewerWmsOn={sewerWms}
            isWaterSupplyWmsOn={waterSupplyWms}
          />

          <MapInfoModal
            buildingCoords={buildingCoordsState}
            visible={isInfoModalVisible}
            onClose={setisInfoModalVisible}
            onNext={showSaveDataModal}
          />
          <SaveDataModal
            visible={isSaveModalVisible}
            onClose={setIsSaveModalVisible}
            onDataSaved={closeVisibleModals}
          />
        </>
      ) : (
        <ErrorMessage message={getLabel("Error: Location Permission Denied")} />
      )}
    </View>
  );
};

export default BuildingMapScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  map: {
    flex: 1,
  },

  markerBadge: {
    top: 25,
    alignSelf: "center",
    position: "absolute",
    backgroundColor: COLORS.light,
  },
  fab: {
    position: "absolute",
    bottom: 110,
    marginLeft: 15,
    backgroundColor: COLORS.primary,
  },
});
