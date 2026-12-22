import {
  Image,
  Alert,
  Keyboard,
  ScrollView,
  Dimensions,
  StyleSheet,
  TouchableOpacity,
  ToastAndroid,
  View,
  StatusBar,
} from "react-native";
import {
  Text,
  Title,
  Button,
  Checkbox,
  TextInput,
  HelperText,
} from "react-native-paper";
import { useDispatch, useSelector } from "react-redux";
import React, { useEffect, useRef, useState } from "react";
import DeviceInfo from "react-native-device-info";

import {
  storeAccount,
  storePermissions,
  storeToken,
  storeUsername,
} from "../../store/slices/auth.slice";
import { loginService } from "../../service/auth_service";

import { COLORS, SPACINGS } from "../../core/theme";
import { IMAGES } from "../../core/constants/images";
import { ROUTES } from "../../core/constants/routes";

import VerticalSpacer from "../../components/common/VerticalSpacer";
import { setValue } from "../../helpers/localstorage";
import { SafeAreaView } from "react-native-safe-area-context";
import { KeyboardAwareScrollView } from "react-native-keyboard-aware-scroll-view";
import { Spacer } from "../../components/Layout";

const SigninScreen = ({ navigation }) => {
  const emailRef = useRef();
  const passwordRef = useRef();
  const dispatch = useDispatch();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState(null);
  const [passwordError, setPasswordError] = useState(null);

  const [isLoading, setIsLoading] = useState(false);
  const [pwdHidden, setPwdHidden] = useState(true);
  const [rememberMe, setRememberMe] = useState(false);

  const { username } = useSelector((state) => state.auth);
  const buildNumber = DeviceInfo.getVersion();

  useEffect(() => {
    if (username) {
      setRememberMe(true);
      setEmail(username);
    }
  }, []);

  const toggleRememberMe = () => {
    setRememberMe(!rememberMe);
  };

  const onLoginPressed = () => {
    Keyboard.dismiss();
    const isValid = validateLoginDetails();
    if (isValid) {
      login();
    }
  };

  const validateLoginDetails = () => {
    setEmailError(null);
    setPasswordError(null);

    if (email === "") {
      setEmailError("Email address is required");
      emailRef.current.focus();

      return false;
    }

    if (password === "") {
      setPasswordError("Password is required*");
      passwordRef.current.focus();

      return false;
    }

    return true;
  };

  const login = async () => {
    setIsLoading(true);

    loginService({ email, password })
      .then((res) => {
        const { status, token, data, error } = res.data;

        console.log("login==>>", res.data?.data?.permissions);

        if (status) {
          setValue("token", token);
          dispatch(storePermissions(data?.permissions));
          dispatch(storeAccount(data));
          dispatch(storeToken(token));

          if (rememberMe) {
            dispatch(storeUsername(email));
          } else {
            dispatch(storeUsername(null));
          }

          setIsLoading(false);
          // navigation.replace(ROUTES.root_stack);
        } else {
          // new Error(error);

          if (error?.login) {
            Alert.alert("Login failed", "Email or password is incorrect");
            return;
          }
        }
      })
      .catch((err) => {
        setIsLoading(false);

        console.log("errr", err?.response?.data);
        const errorMessage = err?.response?.data?.message;

        if (errorMessage) {
          Alert.alert(null, errorMessage);
          return;
        }
      });
  };

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.container}>
      <StatusBar backgroundColor={"#FFFFFF"} barStyle="dark-content" />

      <KeyboardAwareScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollView}
      >
        <View style={styles.partnerHeader}>
          <View style={styles.partnerLogosCrop}>
            <Image source={IMAGES.partner_logos} style={styles.partnerLogos} />
          </View>
          <View style={styles.partnerDivider} />
        </View>
        <VerticalSpacer size={16} />
        <Text style={styles.brandTitle}>Choma IMIS</Text>
        <Image source={IMAGES.fulllogo} style={styles.logo} />
        <VerticalSpacer size={16} />
        <TextInput
          value={email}
          mode="outlined"
          label="Email Address"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect={false}
          ref={emailRef}
          returnKeyType="next"
          onChangeText={setEmail}
          keyboardType="email-address"
          placeholder="e.g. email@address.com"
          error={emailError ? true : false}
          onSubmitEditing={() => passwordRef.current.focus()}
        />
        {emailError && (
          <HelperText style={styles.errorText}>{emailError}</HelperText>
        )}
        <VerticalSpacer />
        <TextInput
          mode="outlined"
          ref={passwordRef}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect={false}
          value={password}
          label="Password"
          returnKeyType="done"
          placeholder="*********"
          onChangeText={setPassword}
          secureTextEntry={pwdHidden}
          error={passwordError ? true : false}
          right={
            <TextInput.Icon
              icon={pwdHidden ? "eye" : "eye-off"}
              onPress={() => setPwdHidden(!pwdHidden)}
            />
          }
        />
        {passwordError && (
          <HelperText style={styles.errorText}>{passwordError}</HelperText>
        )}
        <VerticalSpacer />
        <TouchableOpacity
          activeOpacity={0.6}
          style={styles.checkboxRow}
          onPress={toggleRememberMe}
        >
          <Checkbox
            color={COLORS.primary}
            status={rememberMe ? "checked" : "unchecked"}
            onPress={toggleRememberMe}
          />
          <Text>Remember me</Text>
        </TouchableOpacity>
        <VerticalSpacer size={15} />
        <Button
          icon="login"
          mode="contained"
          loading={isLoading}
          disabled={isLoading}
          onPress={onLoginPressed}
          contentStyle={styles.btnContentStyle}
        >
          Log In
        </Button>

        <View style={styles.footer}>
          <Text style={styles.buildNumber}>{buildNumber ?? ""}</Text>
        </View>
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
};

export default SigninScreen;

const size = Dimensions.get("window").width;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  partnerHeader: {
    paddingTop: 12,
    alignItems: "center",
  },
  // Hides the coloured bands along the top and bottom edges of the artwork
  partnerLogosCrop: {
    width: "100%",
    aspectRatio: 926 / 142,
    overflow: "hidden",
  },
  partnerLogos: {
    position: "absolute",
    top: "-11.5%",
    width: "100%",
    height: undefined,
    aspectRatio: 926 / 180,
  },
  brandTitle: {
    textAlign: "center",
    fontSize: 28,
    fontWeight: "700",
    color: "rgb(30, 77, 120)",
  },
  partnerDivider: {
    width: "100%",
    height: 2,
    backgroundColor: "rgb(30, 77, 120)",
    marginTop: 8,
  },
  scrollView: {
    flexGrow: 1,
    paddingHorizontal: 16,
  },
  footer: {
    justifyContent: "flex-end",
    alignSelf: "center",
    flex: 1,
  },

  buildNumber: {
    fontSize: 16,
    color: COLORS.gray,
    paddingVertical: 18,
  },
  logo: {
    width: size * 0.85,
    height: size * 0.45,
    resizeMode: "contain",
    alignSelf: "center",
  },

  contentContainer: {
    flex: 1,
    padding: SPACINGS.md,
    justifyContent: "center",
    position: "relative",
  },

  checkboxRow: {
    flexDirection: "row",
    alignItems: "center",
  },

  btnContentStyle: {
    paddingVertical: SPACINGS.xxs,
  },

  errorText: {
    color: COLORS.error,
  },
});
