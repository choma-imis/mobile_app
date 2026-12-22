import React, { useMemo, useState, useCallback } from "react";
import { useFocusEffect } from "@react-navigation/native";
import {
  FlatList,
  StyleSheet,
  Text,
  View,
  ScrollView,
  Alert,
  RefreshControl,
  Linking,
  Platform,
} from "react-native";
import ApplicationCard from "../../components/common/ApplicationCard";
import { ROUTES } from "../../core/constants/routes";
import {
  assessmentService,
  getAllEmptyingApplications,
} from "../../service/supervisor_service";
import { useDispatch, useSelector } from "react-redux";
import { resetToken } from "../../store/slices/auth.slice";
import ApplicationListCard from "../../components/common/ApplicationListCard";
import { List } from "react-native-paper";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import PrimarySpinner from "../../components/common/PrimarySpinner";
import SearchFilterBar from "../../components/common/SearchFilterBar";
import {
  EMPTYING_SEARCH_FIELDS,
  filterApplications,
} from "../../helpers/applicationFilters";
import { ErrorMessage } from "../../components/errorComponent";
import { Header } from "../../components/headers";

export default function ApplicationListScreen({ navigation, route }) {
  const [data, setData] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const { assessment, emptying } = route.params;
  const dispatch = useDispatch();
  const [query, setQuery] = useState("");
  const [searchFields, setSearchFields] = useState(
    EMPTYING_SEARCH_FIELDS.map((f) => f.key)
  );
  const [anfOnly, setAnfOnly] = useState(false);
  const visibleApplications = useMemo(
    () => filterApplications(data, { query, fields: searchFields, anfOnly }),
    [data, query, searchFields, anfOnly]
  );

  console.log("Data Of Application List", data);
  //Application Emptying Service api
  const getApplicationEmptyingService = () => {
    setIsLoading(true);
    getAllEmptyingApplications()
      .then(setData)
      .catch((err) => {
        console.log("errr", err);

        if (err?.response?.status === 500) {
          Alert.alert(
            "500",
            "Something is wrong, please try again or at a later time."
          );
        }
      })
      .finally(() => setIsLoading(false));
  };

  //Application Assessment api
  const getApplicationAssessment = () => {
    setIsLoading(true);
    assessmentService()
      .then((res) => {
        const { data, success, error } = res.data;

        if (success) {
          setData(data.applications);
        } else {
          console.log(error);
        }
      })
      .catch((err) => {
        console.log("Error", err);
        if (err?.response?.status === 500) {
          Alert.alert(
            "500",
            "Something is wrong, please try again or at a later time."
          );
        }
      })
      .finally(() => setIsLoading(false));
  };

  useFocusEffect(
    useCallback(() => {
      if (emptying) {
        getApplicationEmptyingService();
      }
      if (assessment) {
        getApplicationAssessment();
      }
    }, [navigation])
  );

  const onClick = (item) => {
    if (emptying && item?.is_anf) {
      // The server rejects an emptying record until the building is linked
      Alert.alert(
        getLabel("Address Not Found (ANF)"),
        getLabel("Link this application to a building before emptying."),
        [
          { text: getLabel("Cancel"), style: "cancel" },
          {
            text: getLabel("Resolve ANF on Map"),
            onPress: () =>
              navigation.navigate(ROUTES.anf_resolve_map, {
                application: item,
              }),
          },
        ]
      );
      return;
    }
    if (emptying) {
      navigation.navigate(ROUTES.empty_submission, { item });
    }
    if (assessment) {
      navigation.navigate(ROUTES.containment_assessment, { item });
    }
  };

  const openPhone = (item) => {
    Linking.openURL(`tel:${item?.applicant_contact}`);
  };

  const openGoogleMap = (item) => {
    const coords = item?.geometry?.coordinates?.[0]?.[0]?.[0];
    if (!coords) {
      if (item?.is_anf) {
        navigation.navigate(ROUTES.anf_resolve_map, { application: item });
      } else {
        Alert.alert("Location Unavailable", "No coordinates found for this application.");
      }
      return;
    }
    const scheme = Platform.select({
      ios: "maps://0,0?q=",
      android: "geo:0,0?q=",
    });
    const latLng = `${coords[1]},${coords[0]}`;
    const label = `${item?.applicant_name}'s location`;
    const url = Platform.select({
      ios: `${scheme}${label}@${latLng}`,
      android: `${scheme}${latLng}(${label})`,
    });

    Linking.openURL(url);
  };
  const { contentsLabel } = useSelector((state) => state.auth);
  const getLabel = (key) => contentsLabel?.[key] || key;
  return (
    <View style={styles.container}>
      <Header title={getLabel("Application List")} />
      {emptying ? (
        <SearchFilterBar
          fields={EMPTYING_SEARCH_FIELDS}
          query={query}
          onChangeQuery={setQuery}
          activeFields={searchFields}
          onChangeFields={setSearchFields}
          anfOnly={anfOnly}
          anfCount={data.filter((item) => item?.is_anf).length}
          onToggleAnf={() => setAnfOnly((value) => !value)}
        />
      ) : null}
      {!!isLoading ? (
        <PrimarySpinner />
      ) : visibleApplications.length > 0 ? (
        // <List.Section>
        <FlatList
          data={visibleApplications}
          keyExtractor={(item) => String(item.id)}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <ApplicationListCard
              item={item}
              onCall={() => openPhone(item)}
              onLocation={() => openGoogleMap(item)}
              onStart={() => onClick(item)}
              onResolveAnf={
                item?.is_anf
                  ? () =>
                      navigation.navigate(ROUTES.anf_resolve_map, {
                        application: item,
                      })
                  : undefined
              }
            />
          )}
          onRefresh={
            emptying
              ? () => getApplicationEmptyingService()
              : () => getApplicationAssessment()
          }
          refreshing={isLoading}
          contentContainerStyle={{ paddingHorizontal: 12 }}
        />
      ) : (
        // </List.Section>
        <ErrorMessage
          message={getLabel(
            data.length > 0
              ? "No applications match your search."
              : "No suitable applications available for this service."
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  emptyText: {
    alignSelf: "center",
  },
});
