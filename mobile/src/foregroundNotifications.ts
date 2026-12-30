import { Platform } from "react-native";
import * as Notifications from "expo-notifications";

if (Platform.OS === "android")
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
