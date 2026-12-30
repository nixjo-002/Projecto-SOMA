import { useNavigation } from "expo-router";
import { useLayoutEffect, useRef } from "react";
import { BackHandler } from "react-native";

// Register before panel effects so an open editor can consume Back first.
export function useManagementBack(goBack: (() => void) | undefined) {
  const navigation = useNavigation();
  const current = useRef(goBack);
  useLayoutEffect(() => {
    current.current = goBack;
  }, [goBack]);
  useLayoutEffect(() => {
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!navigation.isFocused() || !current.current) return false;
      current.current();
      return true;
    });
    return () => listener.remove();
  }, [navigation]);
}
