import axios from "axios";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getValue } from "../helpers/localstorage";
import { BASE_URL_ENV } from "../constants/config";
import * as AxiosLogger from "axios-logger";
import { Alert } from "react-native";
import store from "../store";

import { useNavigation } from "@react-navigation/native";
import { navigationRef } from "../utils/navigation";
import { ROUTES } from "../core/constants/routes";
import { resetToken } from "../store/slices/auth.slice";
let headers = { "Content-Type": "application/json" };

const client = axios.create({
  baseURL: `${BASE_URL_ENV}/api/`,
  headers,
});

client.interceptors.request.use(
  async (config) => {
    try {
      const token = await getValue("token");
      config.headers.Accept = `application/json`;

      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      AxiosLogger.requestLogger(config);
      config.timeout = config.timeout || 25000;
      return config;
    } catch (error) {
      console.log("axios token exception", error);
      return Promise.reject(error);
    }
  },
  (error) => error
);

let isHandling401 = false;

client.interceptors.response.use(
  (response) =>
    new Promise((resolve, reject) => {
      AxiosLogger.responseLogger(response);
      resolve(response);
    }),

  (error) => {
    console.log("Error!!!!!!!!!!INTOPLEVEL", error?.response?.data);
    if (error?.response?.status === 401 && !isHandling401) {
      isHandling401 = true;
      console.log("Token Expired!!");
      Alert.alert("Session expired", "Session expired, please log in again", [
        {
          text: "OK",
          onPress: () => {
            isHandling401 = false;
          },
        },
      ]);
      logout();
      setTimeout(() => {
        isHandling401 = false;
      }, 3000);
    }
    return Promise.reject(error);
  }
);
const logout = async () => {
  store.dispatch(resetToken());
};
export default client;
